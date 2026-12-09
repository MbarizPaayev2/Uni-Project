// ============================================================
// Deterministic Seeded Forest Layout, Distribution & Cell Metadata
// Uses zero-copy flat TypedArrays (32,000 trees + 2,400 rocks + 1,400 logs)
// hydrated incrementally from forestPrep.worker.ts without allocating
// 35,000+ Matrix4/Color objects on the main thread.
// ============================================================

import { Matrix4, Quaternion, Vector3 } from 'three';
import type { QualityPreset } from '@/types';
import { WORLD_HALF_SIZE, worldToGrid } from '@/lib/worldGrid';
import type { ForestLayoutWorkerBuffers } from './forestWorkerTypes';
import {
  createSeededRng,
  sampleForestDensityMask,
  sampleTerrainHeight,
  sampleTerrainNormal,
  sampleTerrainSlopeDegrees,
} from './terrainMath';
import { TREE_ARCHETYPES, type TreeArchetype } from './treeGeometries';

export interface ForestLayoutData {
  treeCount: number;
  treeMatrices: Float32Array;
  treeTints: Float32Array;
  treePositions: Float32Array;
  treeScalesXZ: Float32Array;
  treeScalesY: Float32Array;
  treeArchetypeIndices: Uint8Array;
  treeCellIndices: Uint16Array;
  indicesByArchetype: Record<TreeArchetype, Uint32Array>;
  cellToTreeIndices: Map<number, number[]>;
  rockCount: number;
  rockMatrices: Float32Array;
  rockTints: Float32Array;
  logCount: number;
  logMatrices: Float32Array;
  logTints: Float32Array;
}

export const PRESET_FRACTIONS: Record<QualityPreset, number> = {
  high: 1.0,
  medium: 0.72,
  low: 0.5,
};

let cachedLayout: ForestLayoutData | null = null;

export function hasForestLayoutCached(): boolean {
  return cachedLayout !== null;
}

function nextFrameYield(): Promise<void> {
  if (typeof requestAnimationFrame === 'undefined') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

/**
 * Hydrates ForestLayoutData from Worker-transferred TypedArrays in bounded
 * requestAnimationFrame chunks (~8,000 trees/frame = <4 ms/frame) so building
 * cellToTreeIndices & per-archetype index lists never blocks the main thread.
 */
export async function hydrateForestLayoutIncremental(
  bufs: ForestLayoutWorkerBuffers
): Promise<ForestLayoutData> {
  if (cachedLayout) return cachedLayout;

  const {
    treeCount,
    treeMatrices,
    treeTints,
    treePositions,
    treeScalesXZ,
    treeScalesY,
    treeArchetypeIdx,
    treeCellIndex,
    rockCount,
    rockMatrices,
    rockTints,
    logCount,
    logMatrices,
    logTints,
  } = bufs;

  const buckets: [number[], number[], number[], number[], number[]] = [[], [], [], [], []];
  const cellToTreeIndices = new Map<number, number[]>();

  const chunkSize = 7500;
  for (let start = 0; start < treeCount; start += chunkSize) {
    const end = Math.min(treeCount, start + chunkSize);
    for (let idx = start; idx < end; idx++) {
      const a = treeArchetypeIdx[idx];
      if (a < 5) buckets[a].push(idx);
      const cellIdx = treeCellIndex[idx];
      let list = cellToTreeIndices.get(cellIdx);
      if (!list) {
        list = [];
        cellToTreeIndices.set(cellIdx, list);
      }
      list.push(idx);
    }
    if (end < treeCount) {
      await nextFrameYield();
    }
  }

  const indicesByArchetype: Record<TreeArchetype, Uint32Array> = {
    tallPine: Uint32Array.from(buckets[0]),
    spruce: Uint32Array.from(buckets[1]),
    densePine: Uint32Array.from(buckets[2]),
    broadleaf: Uint32Array.from(buckets[3]),
    youngTree: Uint32Array.from(buckets[4]),
  };

  cachedLayout = {
    treeCount,
    treeMatrices,
    treeTints,
    treePositions,
    treeScalesXZ,
    treeScalesY,
    treeArchetypeIndices: treeArchetypeIdx,
    treeCellIndices: treeCellIndex,
    indicesByArchetype,
    cellToTreeIndices,
    rockCount,
    rockMatrices,
    rockTints,
    logCount,
    logMatrices,
    logTints,
  };

  if (typeof window !== 'undefined') {
    (window as unknown as { __FOREST_TREE_COUNT__?: number }).__FOREST_TREE_COUNT__ = treeCount;
  }

  return cachedLayout;
}

// ─── Main-Thread Chunked Fallback Generator (used only if Worker fails) ────
function pickArchetypeIdx(
  elevation: number,
  slope: number,
  density: number,
  roll: number
): 0 | 1 | 2 | 3 | 4 {
  if (density < 0.44) {
    if (roll < 0.34) return 3;
    if (roll < 0.68) return 2;
    if (roll < 0.88) return 0;
    return 4;
  }
  if (elevation > 38 || slope > 18) {
    if (roll < 0.42) return 1;
    if (roll < 0.78) return 0;
    return 2;
  }
  if (roll < 0.28) return 0;
  if (roll < 0.54) return 1;
  if (roll < 0.74) return 2;
  if (roll < 0.89) return 3;
  return 4;
}

export async function generateForestLayoutChunkedFallback(): Promise<ForestLayoutWorkerBuffers> {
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
          if ((other.x - x) ** 2 + (other.z - z) ** 2 < req * req) return false;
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

  const pushRaw = (
    x: number,
    groundY: number,
    z: number,
    scaleXZ: number,
    scaleY: number,
    rotY: number,
    tiltX: number,
    tiltZ: number,
    archIdx: 0 | 1 | 2 | 3 | 4
  ) => {
    dummyPos.set(x, groundY, z);
    dummyQuat.setFromAxisAngle(upVec, rotY);
    tiltVec.set(tiltX, 1, tiltZ).normalize();
    leanQuat.setFromUnitVectors(upVec, tiltVec);
    dummyQuat.premultiply(leanQuat);
    dummyScale.set(scaleXZ, scaleY, scaleXZ);
    matScratch.compose(dummyPos, dummyQuat, dummyScale);
    matScratch.toArray(tmpMats, rawCount * 16);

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
    tmpTints[rawCount * 3] = r;
    tmpTints[rawCount * 3 + 1] = g;
    tmpTints[rawCount * 3 + 2] = b;
    tmpPos[rawCount * 3] = x;
    tmpPos[rawCount * 3 + 1] = groundY;
    tmpPos[rawCount * 3 + 2] = z;
    tmpScaleXZ[rawCount] = scaleXZ;
    tmpScaleY[rawCount] = scaleY;
    tmpArch[rawCount] = archIdx;
    tmpCell[rawCount] = worldToGrid(x, z).cellIndex;
    rawCount++;
  };

  let chunkStartMs = performance.now();
  const yieldIfBudgetExceeded = async () => {
    if (performance.now() - chunkStartMs >= 6.0) {
      await nextFrameYield();
      chunkStartMs = performance.now();
    }
  };

  for (let ci = 0; ci < candidates.length && rawCount < maxOverstory; ci++) {
    const pt = candidates[ci];
    const x = Math.max(-980, Math.min(980, pt.x));
    const z = Math.max(-980, Math.min(980, pt.z));
    const slope = sampleTerrainSlopeDegrees(x, z);
    if (slope <= 35) {
      const density = sampleForestDensityMask(x, z, slope);
      if (
        density >= 0.14 &&
        rng() <= Math.min(0.98, 0.28 + density * 0.82)
      ) {
        const minSpacing = density > 0.78 ? 2.7 : density > 0.52 ? 3.4 : 4.3;
        if (canPlaceInMap(occupiedOverstory, x, z, minSpacing)) {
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
          pushRaw(
            x,
            y - Math.min(0.45, (slope / 45) * 0.45),
            z,
            scaleXZ,
            scaleY,
            rotY,
            tiltX,
            tiltZ,
            archIdx
          );
        }
      }
    }
    if ((ci & 511) === 511) await yieldIfBudgetExceeded();
  }

  for (let i = candidates.length - 1; i >= 0 && rawCount < maxTreesTotal; i--) {
    const pt = candidates[i];
    const x = Math.max(-980, Math.min(980, pt.x + (rng() - 0.5) * 3.8));
    const z = Math.max(-980, Math.min(980, pt.z + (rng() - 0.5) * 3.8));
    const slope = sampleTerrainSlopeDegrees(x, z);
    if (slope <= 34) {
      const density = sampleForestDensityMask(x, z, slope);
      if (
        density >= 0.25 &&
        rng() <= Math.min(0.9, density * 0.92) &&
        canPlaceInMap(occupiedOverstory, x, z, 1.45) &&
        canPlaceInMap(occupiedSapling, x, z, 1.95)
      ) {
        const y = sampleTerrainHeight(x, z);
        const rArch = rng();
        const archIdx: 0 | 1 | 2 | 3 | 4 = rArch < 0.6 ? 4 : rArch < 0.85 ? 2 : 3;
        const scaleBase = archIdx === 4 ? 0.65 + rng() * 0.55 : 0.6 + rng() * 0.45;
        registerInMap(occupiedSapling, x, z, 1.95);
        pushRaw(
          x,
          y - Math.min(0.45, (slope / 45) * 0.45),
          z,
          scaleBase * (0.95 + rng() * 0.35),
          scaleBase * (0.85 + rng() * 0.3),
          rng() * Math.PI * 2,
          (rng() - 0.5) * 0.08,
          (rng() - 0.5) * 0.08,
          archIdx
        );
      }
    }
    if ((i & 511) === 0) await yieldIfBudgetExceeded();
  }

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
    const keepInLow = tx * tx + tz * tz < 580 * 580 ? rng() < 0.78 : rng() < 0.28;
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

  await yieldIfBudgetExceeded();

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

  await yieldIfBudgetExceeded();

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
    dummyPos.set(x, y + thickness * 0.14, z);
    dummyScale.set(thickness, thickness, 0.8 + rng() * 0.7);
    matScratch.compose(dummyPos, dummyQuat, dummyScale);
    matScratch.toArray(lMats, logCount * 16);
    const tone = 0.8 + rng() * 0.25;
    lTints[logCount * 3] = tone;
    lTints[logCount * 3 + 1] = tone * 0.96;
    lTints[logCount * 3 + 2] = tone * 0.9;
    logCount++;
  }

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

export function getForestLayout(): ForestLayoutData {
  if (!cachedLayout) {
    throw new Error(
      'getForestLayout() called before async Worker/chunked hydration completed'
    );
  }
  return cachedLayout;
}

export { TREE_ARCHETYPES };
