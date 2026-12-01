// ============================================================
// Deterministic Seeded Forest Layout, Distribution & Cell Metadata
// Generates up to 11,500 trees + 1,180 rocks + 480 fallen logs across
// the 2,000 × 2,000 m terrain. Instances are stratified-ordered so
// Quality Presets (High / Medium / Low) slice active counts smoothly
// without regenerating the forest.
// ============================================================

import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import type { QualityPreset } from '@/types';
import { WORLD_HALF_SIZE, worldToGrid } from '@/lib/worldGrid';
import {
  createSeededRng,
  sampleForestDensityMask,
  sampleTerrainHeight,
  sampleTerrainNormal,
  sampleTerrainSlopeDegrees,
} from './terrainMath';
import { TREE_ARCHETYPES, type TreeArchetype } from './treeGeometries';

export interface TreeInstanceRecord {
  index: number;
  archetype: TreeArchetype;
  x: number;
  y: number;
  z: number;
  scaleY: number;
  scaleXZ: number;
  rotY: number;
  tiltX: number;
  tiltZ: number;
  tint: Color;
  cellCol: number;
  cellRow: number;
  cellIndex: number;
  matrix: Matrix4;
}

export interface PropInstanceRecord {
  x: number;
  y: number;
  z: number;
  matrix: Matrix4;
  tint: Color;
}

export interface ForestLayoutData {
  trees: TreeInstanceRecord[];
  treesByArchetype: Record<TreeArchetype, TreeInstanceRecord[]>;
  cellToTreeIndices: Map<number, number[]>;
  rocks: PropInstanceRecord[];
  logs: PropInstanceRecord[];
}

export const PRESET_FRACTIONS: Record<QualityPreset, number> = {
  high: 1.0,
  medium: 0.72,
  low: 0.5,
};

let cachedLayout: ForestLayoutData | null = null;

function pickArchetype(
  elevation: number,
  slope: number,
  density: number,
  roll: number
): TreeArchetype {
  // Sunlit clearing borders favor bushy Caucasus oaks & mountain pines
  if (density < 0.44) {
    if (roll < 0.34) return 'broadleaf';
    if (roll < 0.68) return 'densePine';
    if (roll < 0.88) return 'tallPine';
    return 'youngTree';
  }
  // High elevations & steeper hillsides favor rugged conifers
  if (elevation > 38 || slope > 18) {
    if (roll < 0.42) return 'spruce';
    if (roll < 0.78) return 'tallPine';
    return 'densePine';
  }
  // Mid/lower groves host dense tall conifers, oaks, and lush understory saplings
  if (roll < 0.28) return 'tallPine';
  if (roll < 0.54) return 'spruce';
  if (roll < 0.74) return 'densePine';
  if (roll < 0.89) return 'broadleaf';
  return 'youngTree';
}

function buildTreeTint(archetype: TreeArchetype, rng: () => number): Color {
  const shade = 0.85 + rng() * 0.28;
  const c = new Color(shade, shade, shade);
  if (archetype === 'broadleaf') {
    // Subtle seasonal olive/ochre variation across broadleaf oaks
    c.r *= 1.04 + rng() * 0.1;
    c.g *= 1.0 + rng() * 0.06;
    c.b *= 0.9;
  } else {
    c.r *= 0.96 + rng() * 0.07;
    c.g *= 0.98 + rng() * 0.08;
    c.b *= 0.95 + rng() * 0.07;
  }
  return c;
}

function generateForestLayout(): ForestLayoutData {
  const rng = createSeededRng(20261127);
  const rawTrees: Omit<TreeInstanceRecord, 'index'>[] = [];
  const rocks: PropInstanceRecord[] = [];
  const logs: PropInstanceRecord[] = [];

  // Spatial occupancy hash (cell = 5m) supports tight multi-story dense conifer clusters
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

  // Pass 1: Dense jittered candidate sweep across [-980..+980] (~98,000 candidates)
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

  // Fisher-Yates shuffle candidates so density zones & preset slicing distribute seamlessly
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const dummyPos = new Vector3();
  const dummyQuat = new Quaternion();
  const dummyScale = new Vector3();

  // Layer A: Dense Overstory & Mid-Story Forest Canopy (23,500 mature trees)
  for (const pt of candidates) {
    if (rawTrees.length >= maxOverstory) break;

    const x = Math.max(-980, Math.min(980, pt.x));
    const z = Math.max(-980, Math.min(980, pt.z));
    const slope = sampleTerrainSlopeDegrees(x, z);
    if (slope > 35) continue;

    const density = sampleForestDensityMask(x, z, slope);
    if (density < 0.14 || rng() > Math.min(0.98, 0.28 + density * 0.82)) continue;

    // Tighter organic cluster spacing in thick woodland; wider only near glade margins
    const minSpacing = density > 0.78 ? 2.7 : density > 0.52 ? 3.4 : 4.3;
    if (!canPlaceInMap(occupiedOverstory, x, z, minSpacing)) continue;

    const y = sampleTerrainHeight(x, z);

    const archetype = pickArchetype(y, slope, density, rng());
    const scaleBase =
      archetype === 'youngTree'
        ? 0.85 + rng() * 0.58
        : 0.98 + rng() * 0.65 + density * 0.24;
    const scaleXZ = scaleBase * (1.05 + rng() * 0.44);
    const scaleY = scaleBase * (0.92 + rng() * 0.34);
    const rotY = rng() * Math.PI * 2;
    const tiltX = (rng() - 0.5) * 0.06;
    const tiltZ = (rng() - 0.5) * 0.06;

    registerInMap(occupiedOverstory, x, z, minSpacing);

    // Slightly embed base into slope so uphill/downhill trunk collars never float
    const groundY = y - Math.min(0.45, (slope / 45) * 0.45);
    dummyPos.set(x, groundY, z);
    dummyQuat.setFromAxisAngle(new Vector3(0, 1, 0), rotY);
    const leanQuat = new Quaternion().setFromUnitVectors(
      new Vector3(0, 1, 0),
      new Vector3(tiltX, 1, tiltZ).normalize()
    );
    dummyQuat.premultiply(leanQuat);
    dummyScale.set(scaleXZ, scaleY, scaleXZ);

    const matrix = new Matrix4().compose(dummyPos, dummyQuat, dummyScale);
    const grid = worldToGrid(x, z);

    rawTrees.push({
      archetype,
      x,
      y: groundY,
      z,
      scaleY,
      scaleXZ,
      rotY,
      tiltX,
      tiltZ,
      tint: buildTreeTint(archetype, rng),
      cellCol: grid.col,
      cellRow: grid.row,
      cellIndex: grid.cellIndex,
      matrix,
    });
  }

  // Layer B: Multi-Story Understory Young Trees & Dense Pine Thickets (+8,500 mid-low trees)
  for (let i = candidates.length - 1; i >= 0 && rawTrees.length < maxTreesTotal; i--) {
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
    const archetype: TreeArchetype =
      rArch < 0.6 ? 'youngTree' : rArch < 0.85 ? 'densePine' : 'broadleaf';
    const scaleBase =
      archetype === 'youngTree' ? 0.65 + rng() * 0.55 : 0.6 + rng() * 0.45;
    const scaleXZ = scaleBase * (0.95 + rng() * 0.35);
    const scaleY = scaleBase * (0.85 + rng() * 0.3);
    const rotY = rng() * Math.PI * 2;
    const tiltX = (rng() - 0.5) * 0.08;
    const tiltZ = (rng() - 0.5) * 0.08;

    registerInMap(occupiedSapling, x, z, 1.95);

    const groundY = y - Math.min(0.45, (slope / 45) * 0.45);
    dummyPos.set(x, groundY, z);
    dummyQuat.setFromAxisAngle(new Vector3(0, 1, 0), rotY);
    const leanQuat = new Quaternion().setFromUnitVectors(
      new Vector3(0, 1, 0),
      new Vector3(tiltX, 1, tiltZ).normalize()
    );
    dummyQuat.premultiply(leanQuat);
    dummyScale.set(scaleXZ, scaleY, scaleXZ);

    const matrix = new Matrix4().compose(dummyPos, dummyQuat, dummyScale);
    const grid = worldToGrid(x, z);

    rawTrees.push({
      archetype,
      x,
      y: groundY,
      z,
      scaleY,
      scaleXZ,
      rotY,
      tiltX,
      tiltZ,
      tint: buildTreeTint(archetype, rng),
      cellCol: grid.col,
      cellRow: grid.row,
      cellIndex: grid.cellIndex,
      matrix,
    });
  }

  // Interleaved Fisher-Yates shuffle, then prioritize central visual basin trees (~600m radius)
  // in the early array slots so Medium & Low presets keep lush dense stands near the camera
  for (let i = rawTrees.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rawTrees[i], rawTrees[j]] = [rawTrees[j], rawTrees[i]];
  }
  const lowBand: typeof rawTrees = [];
  const highBand: typeof rawTrees = [];
  for (let i = 0; i < rawTrees.length; i++) {
    const t = rawTrees[i];
    const rSq = t.x * t.x + t.z * t.z;
    const keepInLow = rSq < 580 * 580 ? rng() < 0.78 : rng() < 0.28;
    if (keepInLow) lowBand.push(t);
    else highBand.push(t);
  }
  const orderedTrees = lowBand.concat(highBand);

  // Build final indexed arrays & cell -> tree index map (for Phase 5 sync)
  const trees: TreeInstanceRecord[] = orderedTrees.map((t, index) => ({
    ...t,
    index,
  }));

  const treesByArchetype: Record<TreeArchetype, TreeInstanceRecord[]> = {
    tallPine: [],
    spruce: [],
    densePine: [],
    broadleaf: [],
    youngTree: [],
  };

  const cellToTreeIndices = new Map<number, number[]>();

  for (const tree of trees) {
    treesByArchetype[tree.archetype].push(tree);
    const list = cellToTreeIndices.get(tree.cellIndex);
    if (list) {
      list.push(tree.index);
    } else {
      cellToTreeIndices.set(tree.cellIndex, [tree.index]);
    }
  }

  // Rocks & boulders: cluster along steeper slopes, ridges & clearing borders
  for (let i = 0; i < 6500 && rocks.length < 2400; i++) {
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
    dummyQuat.setFromAxisAngle(
      new Vector3(rng() - 0.5, rng(), rng() - 0.5).normalize(),
      rng() * Math.PI * 2
    );
    dummyScale.set(s * (0.85 + rng() * 0.4), sy, s * (0.85 + rng() * 0.4));

    const tone = 0.84 + rng() * 0.32;
    rocks.push({
      x,
      y,
      z,
      matrix: new Matrix4().compose(dummyPos, dummyQuat, dummyScale),
      tint: new Color(tone, tone * 0.99, tone * 0.96),
    });
  }

  // Fallen logs grounded along terrain surface tangent
  const up = new Vector3(0, 1, 0);
  const surfNorm = new Vector3();

  for (let i = 0; i < 5200 && logs.length < 1400; i++) {
    const x = (rng() - 0.5) * 1880;
    const z = (rng() - 0.5) * 1880;
    const slope = sampleTerrainSlopeDegrees(x, z);
    const density = sampleForestDensityMask(x, z);
    if (slope > 24 || density < 0.28) continue;

    const y = sampleTerrainHeight(x, z);
    const [nx, ny, nz] = sampleTerrainNormal(x, z);
    surfNorm.set(nx, ny, nz);

    const yawQuat = new Quaternion().setFromAxisAngle(up, rng() * Math.PI * 2);
    const alignQuat = new Quaternion().setFromUnitVectors(up, surfNorm);
    dummyQuat.multiplyQuaternions(alignQuat, yawQuat);

    const thickness = 0.75 + rng() * 0.55;
    const lengthScale = 0.8 + rng() * 0.7;
    dummyPos.set(x, y + thickness * 0.14, z);
    dummyScale.set(thickness, thickness, lengthScale);

    const tone = 0.8 + rng() * 0.25;
    logs.push({
      x,
      y,
      z,
      matrix: new Matrix4().compose(dummyPos, dummyQuat, dummyScale),
      tint: new Color(tone, tone * 0.96, tone * 0.9),
    });
  }

  // Keep archetypes ordered consistently
  for (const arch of TREE_ARCHETYPES) {
    // Stratified already by candidate Fisher-Yates order
    void arch;
  }

  return {
    trees,
    treesByArchetype,
    cellToTreeIndices,
    rocks,
    logs,
  };
}

export function getForestLayout(): ForestLayoutData {
  if (!cachedLayout) {
    cachedLayout = generateForestLayout();
  }
  return cachedLayout;
}
