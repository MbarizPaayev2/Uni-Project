// ============================================================
// Web Worker — Off-Main-Thread Procedural Forest Preparation
// Computes deterministic terrain buffers, ground/bark height & normal
// pixel arrays, 32,000-tree forest layout + rocks/logs, and
// 16,500-fern / 1,800-stone understory matrices off main thread,
// transferring zero-copy ArrayBuffers back to R3F hydration.
// ============================================================

import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import {
  TERRAIN_SKIRT_SIZE,
  WORLD_HALF_SIZE,
  isInsideWorld,
  worldToGrid,
} from '@/lib/worldGrid';
import {
  createSeededRng,
  fbm2D,
  sampleForestDensityMask,
  sampleTerrainBaseHeight,
  sampleTerrainHeight,
  sampleTerrainNormal,
  sampleTerrainSlopeDegrees,
} from '@/r3f/environment/terrainMath';
import type {
  ForestLayoutWorkerBuffers,
  ForestPrepWorkerIn,
  ForestPrepWorkerOut,
  TerrainWorkerBuffers,
  TexturePixelWorkerBuffers,
  UnderstoryWorkerBuffers,
} from '@/r3f/environment/forestWorkerTypes';

const TREE_ARCHETYPE_ORDER = [
  'tallPine',
  'spruce',
  'densePine',
  'broadleaf',
  'youngTree',
] as const;

type ArchetypeIdx = 0 | 1 | 2 | 3 | 4;

interface WorkerScope {
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<unknown>) => void
  ) => void;
  postMessage: (message: ForestPrepWorkerOut, transfer?: Transferable[]) => void;
}

const workerScope = self as unknown as WorkerScope;

function pickArchetypeIdx(
  elevation: number,
  slope: number,
  density: number,
  roll: number
): ArchetypeIdx {
  if (density < 0.44) {
    if (roll < 0.34) return 3; // broadleaf
    if (roll < 0.68) return 2; // densePine
    if (roll < 0.88) return 0; // tallPine
    return 4; // youngTree
  }
  if (elevation > 38 || slope > 18) {
    if (roll < 0.42) return 1; // spruce
    if (roll < 0.78) return 0; // tallPine
    return 2; // densePine
  }
  if (roll < 0.28) return 0;
  if (roll < 0.54) return 1;
  if (roll < 0.74) return 2;
  if (roll < 0.89) return 3;
  return 4;
}

function buildTreeTintRGB(
  archIdx: ArchetypeIdx,
  rng: () => number,
  out: Float32Array,
  offset3: number
) {
  const shade = 0.85 + rng() * 0.28;
  let r = shade;
  let g = shade;
  let b = shade;
  if (archIdx === 3) {
    r *= 1.04 + rng() * 0.1;
    g *= 1.0 + rng() * 0.06;
    b *= 0.9;
  } else {
    r *= 0.96 + rng() * 0.07;
    g *= 0.98 + rng() * 0.08;
    b *= 0.95 + rng() * 0.07;
  }
  out[offset3] = r;
  out[offset3 + 1] = g;
  out[offset3 + 2] = b;
}

function computeTerrainBuffers(segments: number): TerrainWorkerBuffers {
  const countPerSide = segments + 1;
  const totalVerts = countPerSide * countPerSide;
  const heights = new Float32Array(totalVerts);
  const colors = new Float32Array(totalVerts * 3);

  const half = TERRAIN_SKIRT_SIZE * 0.5;
  const step = TERRAIN_SKIRT_SIZE / segments;

  const canopyDuff = new Color('#352f1e');
  const clearingGrass = new Color('#56622f');
  const valleyMoss = new Color('#304628');
  const slopeScree = new Color('#7d7768');
  const outerFade = new Color('#3d4e38');
  const temp = new Color();

  let i = 0;
  for (let iz = 0; iz <= segments; iz++) {
    const z = -half + iz * step;
    for (let ix = 0; ix <= segments; ix++) {
      const x = -half + ix * step;
      const y = sampleTerrainBaseHeight(x, z);
      heights[i] = y;

      const slope = sampleTerrainSlopeDegrees(x, z);
      const density = sampleForestDensityMask(x, z, slope);
      const patch = fbm2D(x * 0.012 + 4.2, z * 0.012 - 7.5, 2) * 0.5 + 0.5;

      temp.copy(clearingGrass).lerp(canopyDuff, Math.min(1, density * 1.15));
      if (y < 14 && slope < 12) {
        temp.lerp(valleyMoss, (1 - y / 14) * 0.45 * patch);
      }
      if (slope > 17) {
        temp.lerp(slopeScree, Math.min(1, (slope - 17) / 16) * 0.88);
      }
      temp.multiplyScalar(0.9 + patch * 0.22);
      if (!isInsideWorld(x, z)) {
        temp.lerp(outerFade, 0.35);
      }

      colors[i * 3] = temp.r;
      colors[i * 3 + 1] = temp.g;
      colors[i * 3 + 2] = temp.b;
      i++;
    }
  }

  return { segments, heights, colors };
}

function buildNormalRGBA(
  height: Float32Array,
  size: number,
  strength: number
): Uint8ClampedArray {
  const d = new Uint8ClampedArray(size * size * 4);
  const at = (x: number, y: number) =>
    height[((y % size + size) % size) * size + ((x % size + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;

      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  return d;
}

function computeTexturePixelBuffers(): TexturePixelWorkerBuffers {
  // Ground 512x512 heightfield + base albedo + roughness + normal
  const groundSize = 512;
  const hRng = createSeededRng(4109);
  const gHeight = new Float32Array(groundSize * groundSize);

  for (let i = 0; i < 480; i++) {
    const cx = hRng() * groundSize;
    const cy = hRng() * groundSize;
    const radius = 6 + hRng() * 22;
    const amp = (hRng() - 0.45) * 0.48;
    const rCeil = Math.ceil(radius);
    const flY = Math.floor(cy);
    const flX = Math.floor(cx);

    for (let dy = -rCeil; dy <= rCeil; dy++) {
      const py = ((flY + dy) % groundSize + groundSize) % groundSize;
      for (let dx = -rCeil; dx <= rCeil; dx++) {
        const px = ((flX + dx) % groundSize + groundSize) % groundSize;
        const dist = Math.hypot(dx, dy) / radius;
        if (dist < 1) {
          const w = 1 - dist * dist;
          gHeight[py * groundSize + px] += amp * w * w;
        }
      }
    }
  }
  for (let i = 0; i < groundSize * groundSize; i++) {
    gHeight[i] += (hRng() - 0.5) * 0.28;
  }

  const pxRng = createSeededRng(4109);
  const groundAlbedoRGBA = new Uint8ClampedArray(groundSize * groundSize * 4);
  const groundRoughRGBA = new Uint8ClampedArray(groundSize * groundSize * 4);

  for (let i = 0; i < groundSize * groundSize; i++) {
    const h = gHeight[i];
    const grain = (pxRng() - 0.5) * 26;
    const base = Math.max(145, Math.min(252, Math.round(210 + h * 50 + grain)));
    const warm = Math.max(135, Math.min(248, Math.round(base * (0.96 + pxRng() * 0.06))));

    const idx = i * 4;
    groundAlbedoRGBA[idx] = warm;
    groundAlbedoRGBA[idx + 1] = base;
    groundAlbedoRGBA[idx + 2] = Math.round(base * 0.88);
    groundAlbedoRGBA[idx + 3] = 255;

    const rough = Math.max(185, Math.min(255, Math.round(230 - h * 30)));
    groundRoughRGBA[idx] = rough;
    groundRoughRGBA[idx + 1] = rough;
    groundRoughRGBA[idx + 2] = rough;
    groundRoughRGBA[idx + 3] = 255;
  }

  const groundNormalRGBA = buildNormalRGBA(gHeight, groundSize, 2.6);

  // Bark 256x256 heightfield + albedo + normal
  const barkSize = 256;
  const bRng = createSeededRng(7723);
  const bHeight = new Float32Array(barkSize * barkSize);
  const colPhase = new Float32Array(barkSize);
  for (let x = 0; x < barkSize; x++) {
    colPhase[x] =
      Math.sin((x / barkSize) * Math.PI * 18) * 0.45 +
      Math.sin((x / barkSize) * Math.PI * 44 + 1.3) * 0.25 +
      (bRng() - 0.5) * 0.22;
  }
  const barkAlbedoRGBA = new Uint8ClampedArray(barkSize * barkSize * 4);
  for (let y = 0; y < barkSize; y++) {
    const wave = Math.sin((y / barkSize) * Math.PI * 6) * 2.4;
    for (let x = 0; x < barkSize; x++) {
      const sampleX = ((Math.round(x + wave) % barkSize) + barkSize) % barkSize;
      const crack = Math.sin((y / barkSize) * Math.PI * 24 + sampleX * 0.2) * 0.16;
      const h = colPhase[sampleX] + crack + (bRng() - 0.5) * 0.16;
      const idx = y * barkSize + x;
      bHeight[idx] = h;
      const v = Math.max(0.3, Math.min(1.0, 0.74 + h * 0.35));
      const p = idx * 4;
      barkAlbedoRGBA[p] = Math.round(148 * v);
      barkAlbedoRGBA[p + 1] = Math.round(122 * v);
      barkAlbedoRGBA[p + 2] = Math.round(98 * v);
      barkAlbedoRGBA[p + 3] = 255;
    }
  }
  const barkNormalRGBA = buildNormalRGBA(bHeight, barkSize, 3.0);

  // Smoke 256x256 swirling soft puff sprite (zero Canvas2D getImageData stall on main thread)
  const smokeSize = 256;
  const sRng = createSeededRng(6502);
  const premulR = new Float32Array(smokeSize * smokeSize);
  const premulG = new Float32Array(smokeSize * smokeSize);
  const premulB = new Float32Array(smokeSize * smokeSize);
  const premulA = new Float32Array(smokeSize * smokeSize);

  for (let i = 0; i < 72; i++) {
    const angle = sRng() * Math.PI * 2;
    const dist = Math.pow(sRng(), 0.78) * smokeSize * 0.23;
    const cx = smokeSize * 0.5 + Math.cos(angle) * dist;
    const cy = smokeSize * 0.5 + Math.sin(angle) * dist;
    const rad = smokeSize * (0.14 + sRng() * 0.2);

    const verticalBias = cy < smokeSize * 0.48 ? 38 : -18;
    const lum = Math.max(115, Math.min(242, Math.round(184 + verticalBias + (sRng() - 0.5) * 34)));
    const baseAlpha = 0.16 + sRng() * 0.15;

    const minX = Math.max(0, Math.floor(cx - rad));
    const maxX = Math.min(smokeSize - 1, Math.ceil(cx + rad));
    const minY = Math.max(0, Math.floor(cy - rad));
    const maxY = Math.min(smokeSize - 1, Math.ceil(cy + rad));

    const c0 = lum / 255;
    const c1 = (lum - 14) / 255;
    const c2 = (lum - 10) / 255;
    const c3 = (lum - 26) / 255;
    const c4 = (lum - 22) / 255;

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const t = Math.hypot(dx, dy) / rad;
        if (t >= 1) continue;

        let sr = c0;
        let sg = c0;
        let sb = c0;
        let sa = baseAlpha;
        if (t > 0.5) {
          const k = (t - 0.5) / 0.5;
          sr = c1 + (c3 - c1) * k;
          sg = c1 + (c3 - c1) * k;
          sb = c2 + (c4 - c2) * k;
          sa = baseAlpha * 0.62 * (1 - k);
        } else if (t > 0.05) {
          const k = (t - 0.05) / 0.45;
          sr = c0 + (c1 - c0) * k;
          sg = c0 + (c1 - c0) * k;
          sb = c0 + (c2 - c0) * k;
          sa = baseAlpha * (1 - 0.38 * k);
        }

        const pIdx = y * smokeSize + x;
        const omt = 1 - sa;
        premulR[pIdx] = sr * sa + premulR[pIdx] * omt;
        premulG[pIdx] = sg * sa + premulG[pIdx] * omt;
        premulB[pIdx] = sb * sa + premulB[pIdx] * omt;
        premulA[pIdx] = sa + premulA[pIdx] * omt;
      }
    }
  }

  const smokeSpriteRGBA = new Uint8Array(smokeSize * smokeSize * 4);
  const sHalf = smokeSize * 0.5;
  for (let y = 0; y < smokeSize; y++) {
    const dy = (y - sHalf) / sHalf;
    for (let x = 0; x < smokeSize; x++) {
      const dx = (x - sHalf) / sHalf;
      const r = Math.hypot(dx, dy);
      const pIdx = y * smokeSize + x;
      const idx = pIdx * 4;
      const a = premulA[pIdx];
      if (r >= 0.94 || a <= 0.0001) continue;

      let outAlpha = a;
      if (r > 0.48) {
        const edgeFade = 1 - (r - 0.48) / 0.46;
        outAlpha *= edgeFade * edgeFade * edgeFade;
      }
      smokeSpriteRGBA[idx] = Math.min(255, Math.round((premulR[pIdx] / a) * 255));
      smokeSpriteRGBA[idx + 1] = Math.min(255, Math.round((premulG[pIdx] / a) * 255));
      smokeSpriteRGBA[idx + 2] = Math.min(255, Math.round((premulB[pIdx] / a) * 255));
      smokeSpriteRGBA[idx + 3] = Math.min(255, Math.round(outAlpha * 255));
    }
  }

  return {
    groundSize,
    groundAlbedoRGBA,
    groundRoughRGBA,
    groundNormalRGBA,
    barkSize,
    barkAlbedoRGBA,
    barkNormalRGBA,
    smokeSize,
    smokeSpriteRGBA,
  };
}

function computeForestLayoutBuffers(): ForestLayoutWorkerBuffers {
  const rng = createSeededRng(20261127);

  const spacingCell = 5;
  const gridDim = Math.ceil((WORLD_HALF_SIZE * 2) / spacingCell);
  const occupiedOverstory = new Map<number, Array<{ x: number; z: number; minDist: number }>>();
  const occupiedSapling = new Map<number, Array<{ x: number; z: number; minDist: number }>>();

  const canPlaceInMap = (
    map: Map<number, Array<{ x: number; z: number; minDist: number }>>,
    x: number,
    z: number,
    minDist: number
  ): boolean => {
    const gx = Math.floor((x + WORLD_HALF_SIZE) / spacingCell);
    const gz = Math.floor((z + WORLD_HALF_SIZE) / spacingCell);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const key = (gz + dz) * gridDim + (gx + dx);
        const bucket = map.get(key);
        if (!bucket) continue;
        for (const other of bucket) {
          const req = Math.max(minDist, other.minDist);
          if ((other.x - x) ** 2 + (other.z - z) ** 2 < req * req) {
            return false;
          }
        }
      }
    }
    return true;
  };

  const registerInMap = (
    map: Map<number, Array<{ x: number; z: number; minDist: number }>>,
    x: number,
    z: number,
    minDist: number
  ) => {
    const gx = Math.floor((x + WORLD_HALF_SIZE) / spacingCell);
    const gz = Math.floor((z + WORLD_HALF_SIZE) / spacingCell);
    const key = gz * gridDim + gx;
    const list = map.get(key) ?? [];
    list.push({ x, z, minDist });
    map.set(key, list);
  };

  const step = 6.2;
  const maxOverstory = 23500;
  const maxTreesTotal = 32000;
  const candidates: Array<{ x: number; z: number }> = [];

  for (let z = -975; z <= 975; z += step) {
    for (let x = -975; x <= 975; x += step) {
      candidates.push({
        x: x + (rng() - 0.5) * step * 1.55,
        z: z + (rng() - 0.5) * step * 1.55,
      });
    }
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  // Pack raw tree scalars into temporary typed buffers before final ordering
  const tmpMats = new Float32Array(maxTreesTotal * 16);
  const tmpTints = new Float32Array(maxTreesTotal * 3);
  const tmpPos = new Float32Array(maxTreesTotal * 3);
  const tmpScaleXZ = new Float32Array(maxTreesTotal);
  const tmpScaleY = new Float32Array(maxTreesTotal);
  const tmpArch = new Uint8Array(maxTreesTotal);
  const tmpCell = new Uint16Array(maxTreesTotal);
  let rawCount = 0;

  const dummyPos = new Vector3();
  const dummyQuat = new Quaternion();
  const leanQuat = new Quaternion();
  const upVec = new Vector3(0, 1, 0);
  const tiltVec = new Vector3();
  const dummyScale = new Vector3();
  const matScratch = new Matrix4();

  const pushRawTree = (
    x: number,
    groundY: number,
    z: number,
    scaleXZ: number,
    scaleY: number,
    rotY: number,
    tiltX: number,
    tiltZ: number,
    archIdx: ArchetypeIdx
  ) => {
    dummyPos.set(x, groundY, z);
    dummyQuat.setFromAxisAngle(upVec, rotY);
    tiltVec.set(tiltX, 1, tiltZ).normalize();
    leanQuat.setFromUnitVectors(upVec, tiltVec);
    dummyQuat.premultiply(leanQuat);
    dummyScale.set(scaleXZ, scaleY, scaleXZ);
    matScratch.compose(dummyPos, dummyQuat, dummyScale);

    matScratch.toArray(tmpMats, rawCount * 16);
    buildTreeTintRGB(archIdx, rng, tmpTints, rawCount * 3);
    tmpPos[rawCount * 3] = x;
    tmpPos[rawCount * 3 + 1] = groundY;
    tmpPos[rawCount * 3 + 2] = z;
    tmpScaleXZ[rawCount] = scaleXZ;
    tmpScaleY[rawCount] = scaleY;
    tmpArch[rawCount] = archIdx;
    tmpCell[rawCount] = worldToGrid(x, z).cellIndex;
    rawCount++;
  };

  for (const pt of candidates) {
    if (rawCount >= maxOverstory) break;
    const x = Math.max(-980, Math.min(980, pt.x));
    const z = Math.max(-980, Math.min(980, pt.z));
    const slope = sampleTerrainSlopeDegrees(x, z);
    if (slope > 35) continue;

    const density = sampleForestDensityMask(x, z, slope);
    if (density < 0.14 || rng() > Math.min(0.98, 0.28 + density * 0.82)) continue;

    const minSpacing = density > 0.78 ? 2.7 : density > 0.52 ? 3.4 : 4.3;
    if (!canPlaceInMap(occupiedOverstory, x, z, minSpacing)) continue;

    const y = sampleTerrainHeight(x, z);
    const archIdx = pickArchetypeIdx(y, slope, density, rng());
    const scaleBase =
      archIdx === 4 ? 0.85 + rng() * 0.58 : 0.98 + rng() * 0.65 + density * 0.24;
    const scaleXZ = scaleBase * (1.05 + rng() * 0.44);
    const scaleY = scaleBase * (0.92 + rng() * 0.34);
    const rotY = rng() * Math.PI * 2;
    const tiltX = (rng() - 0.5) * 0.06;
    const tiltZ = (rng() - 0.5) * 0.06;

    registerInMap(occupiedOverstory, x, z, minSpacing);
    const groundY = y - Math.min(0.45, (slope / 45) * 0.45);
    pushRawTree(x, groundY, z, scaleXZ, scaleY, rotY, tiltX, tiltZ, archIdx);
  }

  for (let i = candidates.length - 1; i >= 0 && rawCount < maxTreesTotal; i--) {
    const pt = candidates[i];
    const x = Math.max(-980, Math.min(980, pt.x + (rng() - 0.5) * 3.8));
    const z = Math.max(-980, Math.min(980, pt.z + (rng() - 0.5) * 3.8));
    const slope = sampleTerrainSlopeDegrees(x, z);
    if (slope > 34) continue;

    const density = sampleForestDensityMask(x, z, slope);
    if (density < 0.25 || rng() > Math.min(0.9, density * 0.92)) continue;

    if (!canPlaceInMap(occupiedOverstory, x, z, 1.45)) continue;
    if (!canPlaceInMap(occupiedSapling, x, z, 1.95)) continue;

    const y = sampleTerrainHeight(x, z);
    const rArch = rng();
    const archIdx: ArchetypeIdx = rArch < 0.6 ? 4 : rArch < 0.85 ? 2 : 3;
    const scaleBase = archIdx === 4 ? 0.65 + rng() * 0.55 : 0.6 + rng() * 0.45;
    const scaleXZ = scaleBase * (0.95 + rng() * 0.35);
    const scaleY = scaleBase * (0.85 + rng() * 0.3);
    const rotY = rng() * Math.PI * 2;
    const tiltX = (rng() - 0.5) * 0.08;
    const tiltZ = (rng() - 0.5) * 0.08;

    registerInMap(occupiedSapling, x, z, 1.95);
    const groundY = y - Math.min(0.45, (slope / 45) * 0.45);
    pushRawTree(x, groundY, z, scaleXZ, scaleY, rotY, tiltX, tiltZ, archIdx);
  }

  // Shuffle index order and stratify central basin trees first
  const order = new Uint32Array(rawCount);
  for (let i = 0; i < rawCount; i++) order[i] = i;
  for (let i = rawCount - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }

  const lowBand: number[] = [];
  const highBand: number[] = [];
  for (let i = 0; i < rawCount; i++) {
    const srcIdx = order[i];
    const tx = tmpPos[srcIdx * 3];
    const tz = tmpPos[srcIdx * 3 + 2];
    const rSq = tx * tx + tz * tz;
    const keepInLow = rSq < 580 * 580 ? rng() < 0.78 : rng() < 0.28;
    if (keepInLow) lowBand.push(srcIdx);
    else highBand.push(srcIdx);
  }
  const finalOrder = lowBand.concat(highBand);

  const treeMatrices = new Float32Array(rawCount * 16);
  const treeTints = new Float32Array(rawCount * 3);
  const treePositions = new Float32Array(rawCount * 3);
  const treeScalesXZ = new Float32Array(rawCount);
  const treeScalesY = new Float32Array(rawCount);
  const treeArchetypeIdx = new Uint8Array(rawCount);
  const treeCellIndex = new Uint16Array(rawCount);

  for (let dst = 0; dst < rawCount; dst++) {
    const src = finalOrder[dst];
    treeMatrices.set(tmpMats.subarray(src * 16, src * 16 + 16), dst * 16);
    treeTints.set(tmpTints.subarray(src * 3, src * 3 + 3), dst * 3);
    treePositions.set(tmpPos.subarray(src * 3, src * 3 + 3), dst * 3);
    treeScalesXZ[dst] = tmpScaleXZ[src];
    treeScalesY[dst] = tmpScaleY[src];
    treeArchetypeIdx[dst] = tmpArch[src];
    treeCellIndex[dst] = tmpCell[src];
  }

  // Rocks (up to 2400)
  const maxRocks = 2400;
  const rMats = new Float32Array(maxRocks * 16);
  const rTints = new Float32Array(maxRocks * 3);
  let rockCount = 0;
  const randAxis = new Vector3();

  for (let i = 0; i < 6500 && rockCount < maxRocks; i++) {
    const x = (rng() - 0.5) * 1940;
    const z = (rng() - 0.5) * 1940;
    const slope = sampleTerrainSlopeDegrees(x, z);
    const density = sampleForestDensityMask(x, z);
    const affinity = slope > 14 ? 0.58 : density < 0.35 ? 0.28 : 0.1;
    if (rng() > affinity) continue;

    const y = sampleTerrainHeight(x, z);
    const s = slope > 20 ? 1.15 + rng() * 2.4 : 0.6 + rng() * 1.45;
    const sy = s * (0.58 + rng() * 0.5);

    dummyPos.set(x, y - sy * 0.28, z);
    randAxis.set(rng() - 0.5, rng(), rng() - 0.5).normalize();
    dummyQuat.setFromAxisAngle(randAxis, rng() * Math.PI * 2);
    dummyScale.set(s * (0.85 + rng() * 0.4), sy, s * (0.85 + rng() * 0.4));
    matScratch.compose(dummyPos, dummyQuat, dummyScale);
    matScratch.toArray(rMats, rockCount * 16);

    const tone = 0.84 + rng() * 0.32;
    rTints[rockCount * 3] = tone;
    rTints[rockCount * 3 + 1] = tone * 0.99;
    rTints[rockCount * 3 + 2] = tone * 0.96;
    rockCount++;
  }

  // Fallen logs (up to 1400)
  const maxLogs = 1400;
  const lMats = new Float32Array(maxLogs * 16);
  const lTints = new Float32Array(maxLogs * 3);
  let logCount = 0;
  const surfNorm = new Vector3();
  const yawQuat = new Quaternion();
  const alignQuat = new Quaternion();

  for (let i = 0; i < 5200 && logCount < maxLogs; i++) {
    const x = (rng() - 0.5) * 1880;
    const z = (rng() - 0.5) * 1880;
    const slope = sampleTerrainSlopeDegrees(x, z);
    const density = sampleForestDensityMask(x, z);
    if (slope > 24 || density < 0.28) continue;

    const y = sampleTerrainHeight(x, z);
    const [nx, ny, nz] = sampleTerrainNormal(x, z);
    surfNorm.set(nx, ny, nz);

    yawQuat.setFromAxisAngle(upVec, rng() * Math.PI * 2);
    alignQuat.setFromUnitVectors(upVec, surfNorm);
    dummyQuat.multiplyQuaternions(alignQuat, yawQuat);

    const thickness = 0.75 + rng() * 0.55;
    const lengthScale = 0.8 + rng() * 0.7;
    dummyPos.set(x, y + thickness * 0.14, z);
    dummyScale.set(thickness, thickness, lengthScale);
    matScratch.compose(dummyPos, dummyQuat, dummyScale);
    matScratch.toArray(lMats, logCount * 16);

    const tone = 0.8 + rng() * 0.25;
    lTints[logCount * 3] = tone;
    lTints[logCount * 3 + 1] = tone * 0.96;
    lTints[logCount * 3 + 2] = tone * 0.9;
    logCount++;
  }

  void TREE_ARCHETYPE_ORDER;

  return {
    treeCount: rawCount,
    treeMatrices,
    treeTints,
    treePositions,
    treeScalesXZ,
    treeScalesY,
    treeArchetypeIdx,
    treeCellIndex,
    rockCount,
    rockMatrices: rMats.slice(0, rockCount * 16),
    rockTints: rTints.slice(0, rockCount * 3),
    logCount,
    logMatrices: lMats.slice(0, logCount * 16),
    logTints: lTints.slice(0, logCount * 3),
  };
}

function computeUnderstoryBuffers(): UnderstoryWorkerBuffers {
  const rng = createSeededRng(20261128);
  const maxFerns = 16500;
  const maxStones = 1800;

  const fMats = new Float32Array(maxFerns * 16);
  const fTints = new Float32Array(maxFerns * 3);
  const fCells = new Uint16Array(maxFerns);
  let fernCount = 0;

  const sMats = new Float32Array(maxStones * 16);
  const sTints = new Float32Array(maxStones * 3);
  let stoneCount = 0;

  const pos = new Vector3();
  const quat = new Quaternion();
  const scale = new Vector3();
  const up = new Vector3(0, 1, 0);
  const matScratch = new Matrix4();
  const randAxis = new Vector3();

  for (let i = 0; i < 36000 && fernCount < maxFerns; i++) {
    const nearCorridor = i < 10500;
    const x = nearCorridor ? (rng() - 0.5) * 560 : (rng() - 0.5) * 1880;
    const z = nearCorridor ? (rng() - 0.5) * 560 + 35 : (rng() - 0.5) * 1880;

    const slope = sampleTerrainSlopeDegrees(x, z);
    if (slope > 32) continue;

    const density = sampleForestDensityMask(x, z, slope);
    if (density < 0.08) continue;
    if (rng() > 0.4 + density * 0.58) continue;

    const y = sampleTerrainHeight(x, z);
    const isLargeShrub = rng() < 0.42;
    const s = isLargeShrub ? 1.45 + rng() * 1.55 : 0.82 + rng() * 0.98;
    pos.set(x, y - 0.06, z);
    quat.setFromAxisAngle(up, rng() * Math.PI * 2);
    scale.set(
      s * (0.92 + rng() * 0.38),
      s * (isLargeShrub ? 1.15 + rng() * 0.45 : 0.8 + rng() * 0.45),
      s * (0.92 + rng() * 0.38)
    );
    matScratch.compose(pos, quat, scale);
    matScratch.toArray(fMats, fernCount * 16);

    const tone = (isLargeShrub ? 0.68 : 0.78) + rng() * 0.32;
    fTints[fernCount * 3] = tone * 0.94;
    fTints[fernCount * 3 + 1] = tone * 1.04;
    fTints[fernCount * 3 + 2] = tone * 0.84;
    fCells[fernCount] = worldToGrid(x, z).cellIndex;
    fernCount++;
  }

  for (let i = 0; i < 4200 && stoneCount < maxStones; i++) {
    const nearCorridor = i < 1500;
    const x = nearCorridor ? (rng() - 0.5) * 460 : (rng() - 0.5) * 1860;
    const z = nearCorridor ? (rng() - 0.5) * 460 + 40 : (rng() - 0.5) * 1860;
    const slope = sampleTerrainSlopeDegrees(x, z);
    if (rng() > (slope > 15 ? 0.65 : 0.28)) continue;

    const y = sampleTerrainHeight(x, z);
    const s = 0.55 + rng() * 1.35;
    pos.set(x, y - 0.05, z);
    randAxis.set(rng() - 0.5, rng(), rng() - 0.5).normalize();
    quat.setFromAxisAngle(randAxis, rng() * Math.PI * 2);
    scale.set(s, s * (0.65 + rng() * 0.45), s * (0.85 + rng() * 0.35));
    matScratch.compose(pos, quat, scale);
    matScratch.toArray(sMats, stoneCount * 16);

    const shade = 0.8 + rng() * 0.3;
    sTints[stoneCount * 3] = shade;
    sTints[stoneCount * 3 + 1] = shade * 0.98;
    sTints[stoneCount * 3 + 2] = shade * 0.95;
    stoneCount++;
  }

  return {
    fernCount,
    fernMatrices: fMats.slice(0, fernCount * 16),
    fernTints: fTints.slice(0, fernCount * 3),
    fernCellIndex: fCells.slice(0, fernCount),
    stoneCount,
    stoneMatrices: sMats.slice(0, stoneCount * 16),
    stoneTints: sTints.slice(0, stoneCount * 3),
  };
}

workerScope.addEventListener('message', (event: MessageEvent<unknown>) => {
  const msg = event.data as Partial<ForestPrepWorkerIn> | null;
  if (!msg || msg.type !== 'PREPARE_FOREST') return;

  const { generationId, terrainSegments } = msg as ForestPrepWorkerIn;
  const tStart = performance.now();

  try {
    workerScope.postMessage({
      type: 'PROGRESS',
      generationId,
      progressPct: 12,
      stageLabelAz: 'Relyef və yüksəklik xəritəsi hesablanır...',
    });
    const terrain = computeTerrainBuffers(terrainSegments || 180);

    workerScope.postMessage({
      type: 'PROGRESS',
      generationId,
      progressPct: 30,
      stageLabelAz: 'Torpaq və ağac qabığı teksturaları yaradılır...',
    });
    const textures = computeTexturePixelBuffers();

    workerScope.postMessage({
      type: 'PROGRESS',
      generationId,
      progressPct: 52,
      stageLabelAz: '32,000 ağac və meşə relyefi paylanır...',
    });
    const forest = computeForestLayoutBuffers();

    workerScope.postMessage({
      type: 'PROGRESS',
      generationId,
      progressPct: 80,
      stageLabelAz: 'Alt bitki örtüyü və qaya detalları hesablanır...',
    });
    const understory = computeUnderstoryBuffers();

    const workerDurationMs = Math.round(performance.now() - tStart);

    const transfers: Transferable[] = [
      terrain.heights.buffer,
      terrain.colors.buffer,
      textures.groundAlbedoRGBA.buffer,
      textures.groundRoughRGBA.buffer,
      textures.groundNormalRGBA.buffer,
      textures.barkAlbedoRGBA.buffer,
      textures.barkNormalRGBA.buffer,
      textures.smokeSpriteRGBA.buffer,
      forest.treeMatrices.buffer,
      forest.treeTints.buffer,
      forest.treePositions.buffer,
      forest.treeScalesXZ.buffer,
      forest.treeScalesY.buffer,
      forest.treeArchetypeIdx.buffer,
      forest.treeCellIndex.buffer,
      forest.rockMatrices.buffer,
      forest.rockTints.buffer,
      forest.logMatrices.buffer,
      forest.logTints.buffer,
      understory.fernMatrices.buffer,
      understory.fernTints.buffer,
      understory.fernCellIndex.buffer,
      understory.stoneMatrices.buffer,
      understory.stoneTints.buffer,
    ];

    workerScope.postMessage(
      {
        type: 'FOREST_READY',
        generationId,
        payload: {
          terrain,
          textures,
          forest,
          understory,
          workerDurationMs,
        },
      },
      transfers
    );
  } catch (err) {
    workerScope.postMessage({
      type: 'FOREST_ERROR',
      generationId,
      message: err instanceof Error ? err.message : String(err),
    });
  }
});
