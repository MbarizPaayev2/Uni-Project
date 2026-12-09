// ============================================================
// Procedural Terrain Heightmap, Normals, Slope & Biome Masks
// Deterministic CPU math shared identically by:
//   - ForestTerrain geometry builder
//   - Forest tree/rock/log placement
//   - Camera ground clearance clamping
//   - Future Phase 5 fire alignment
// ============================================================

import { TERRAIN_SKIRT_SIZE, WORLD_HALF_SIZE } from '@/lib/worldGrid';

// ─── Deterministic PRNG (Mulberry32) ───────────────────────────
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── 2D Smooth Value/Gradient Noise ───────────────────────────
function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function noise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  const u = fade(fx);
  const v = fade(fz);

  const n00 = hash2(ix, iz);
  const n10 = hash2(ix + 1, iz);
  const n01 = hash2(ix, iz + 1);
  const n11 = hash2(ix + 1, iz + 1);

  return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v) * 2 - 1;
}

export function fbm2D(
  x: number,
  z: number,
  octaves = 4,
  lacunarity = 2.04,
  gain = 0.5
): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, z * freq);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }

  return norm > 0 ? sum / norm : 0;
}

export function ridged2D(x: number, z: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise2D(x * freq, z * freq));
    sum += amp * (n * n);
    norm += amp;
    amp *= 0.5;
    freq *= 2.08;
  }

  return norm > 0 ? sum / norm : 0;
}

/**
 * Samples realistic mountain-valley elevation in meters at world (x, z).
 * Central valley sits around +4..+18m; surrounding foothills & ridges rise +45..+95m.
 */
/** Exact analytic height (smooth). Used to build the terrain mesh vertices. */
export function sampleTerrainHeightAnalytic(x: number, z: number): number {
  // Organic domain warp breaks up axis alignment
  const warpX = fbm2D(x * 0.0016 + 11.3, z * 0.0016 - 4.7, 2) * 115;
  const warpZ = fbm2D(x * 0.0016 - 7.1, z * 0.0016 + 19.2, 2) * 115;
  const px = x + warpX;
  const pz = z + warpZ;

  // Broad rolling hills
  const hills = fbm2D(px * 0.0022 + 3.4, pz * 0.0022 + 8.1, 4) * 28;

  // Flanking mountain ridges rising softly outward from valley axis
  const valleyDist = Math.abs(px * 0.85 + pz * 0.25) / WORLD_HALF_SIZE;
  const outerRadial = Math.sqrt(px * px + pz * pz) / (WORLD_HALF_SIZE * 1.15);
  const rimFactor = smoothstep(0.22, 1.05, valleyDist * 0.65 + outerRadial * 0.55);

  const ridgeMass = ridged2D(px * 0.0019 + 21.7, pz * 0.0019 - 13.4, 3);
  const mountains = rimFactor * (26 + ridgeMass * 58);

  // Mid-scale knolls and shallow saddles
  const midRolls = fbm2D(px * 0.0065 - 2.9, pz * 0.0065 + 5.6, 3) * 7.5;

  // Subtle forest floor micro-undulations
  const micro = noise2D(x * 0.025 + 1.1, z * 0.025 - 3.3) * 0.75;

  // Gentle foreground meadow depression near camera vista (~z: 40..190)
  const vistaDist = Math.hypot((x + 5) * 0.9, z - 85);
  const vistaFlatten = 1 - 0.45 * (1 - smoothstep(25, 160, vistaDist));

  // Seamless outer alpine backdrop ridges strictly outside the 2km simulation domain (|r| > 980m)
  const distNorm = Math.hypot(x, z) / WORLD_HALF_SIZE;
  const outerBackdropMask = smoothstep(0.98, 1.38, distNorm);
  const outerRidges =
    outerBackdropMask *
    (18 + ridged2D(px * 0.0014 - 8.2, pz * 0.0014 + 14.5, 3) * 58);

  const rawHeight =
    (12 + hills + mountains + midRolls) * vistaFlatten + micro + outerRidges;

  // Smooth oval depression for Woodland Spring Pond at (15.5, 102.0)
  const pondDx = (x - 15.5) / 5.4;
  const pondDz = (z - 102.0) / 4.6;
  const pondR = Math.hypot(pondDx, pondDz);
  const pondDip = pondR < 1.35 ? (1 - smoothstep(0.35, 1.35, pondR)) * 0.65 : 0;

  return Math.max(0.5, rawHeight - pondDip);
}

// ─── Rendered-surface height sampler ──────────────────────────
// The terrain is drawn as a PlaneGeometry grid (~15 m cells). Between grid
// vertices the drawn surface is a flat triangle, NOT the smooth analytic
// function, so objects placed with the analytic height floated or sank by up
// to ~1 m (the access road was almost fully buried). Everything now samples
// the exact triangles that are rendered.
export const TERRAIN_MESH_SEGMENTS = 180;
const GRID_N = TERRAIN_MESH_SEGMENTS + 1;
const CELL = TERRAIN_SKIRT_SIZE / TERRAIN_MESH_SEGMENTS;
const HALF = TERRAIN_SKIRT_SIZE / 2;
let heightGrid: Float32Array | null = null;

/** Heights at every terrain mesh vertex (row-major: iz * GRID_N + ix). */
export function getTerrainHeightGrid(): Float32Array {
  if (heightGrid) return heightGrid;
  const g = new Float32Array(GRID_N * GRID_N);
  for (let iz = 0; iz < GRID_N; iz++) {
    const z = iz * CELL - HALF;
    for (let ix = 0; ix < GRID_N; ix++) {
      g[iz * GRID_N + ix] = sampleTerrainHeightAnalytic(ix * CELL - HALF, z);
    }
  }
  heightGrid = g;
  return g;
}

/** Height of the RENDERED terrain surface at world (x, z). */
export function sampleTerrainHeight(x: number, z: number): number {
  const fx = (x + HALF) / CELL;
  const fz = (z + HALF) / CELL;
  if (fx < 0 || fz < 0 || fx >= TERRAIN_MESH_SEGMENTS || fz >= TERRAIN_MESH_SEGMENTS) {
    return sampleTerrainHeightAnalytic(x, z);
  }
  const g = getTerrainHeightGrid();
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const u = fx - ix;
  const v = fz - iz;
  const i00 = iz * GRID_N + ix;
  const ha = g[i00]; // (ix, iz)
  const hd = g[i00 + 1]; // (ix+1, iz)
  const hb = g[i00 + GRID_N]; // (ix, iz+1)
  const hc = g[i00 + GRID_N + 1]; // (ix+1, iz+1)
  // PlaneGeometry splits each cell along the (ix, iz+1)-(ix+1, iz) diagonal
  if (u + v <= 1) {
    return ha + (hd - ha) * u + (hb - ha) * v;
  }
  return hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
}

/**
 * Computes normalized terrain surface normal at world (x, z) via central finite differences.
 */
export function sampleTerrainNormal(
  x: number,
  z: number,
  eps = 2.0
): [number, number, number] {
  const hL = sampleTerrainHeightAnalytic(x - eps, z);
  const hR = sampleTerrainHeightAnalytic(x + eps, z);
  const hD = sampleTerrainHeightAnalytic(x, z - eps);
  const hU = sampleTerrainHeightAnalytic(x, z + eps);

  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

/**
 * Returns local terrain slope angle in degrees [0..90].
 */
export function sampleTerrainSlopeDegrees(x: number, z: number): number {
  const [, ny] = sampleTerrainNormal(x, z, 2.5);
  const clamped = Math.max(-1, Math.min(1, ny));
  return (Math.acos(clamped) * 180) / Math.PI;
}

/**
 * Minimum distance from world (x, z) to the dirt forest access track centerline.
 */
function distToForestRoadSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const qx = ax + t * dx;
  const qz = az + t * dz;
  return (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
}

const ROAD_SPINE_WAYPOINTS: Array<[number, number]> = [
  [-34, 178],
  [-24, 146],
  [-16, 122],
  [-13.5, 106],
  [-14.5, 92],
];

export function distanceToAccessRoadMeters(x: number, z: number): number {
  if (x < -42 || x > -5 || z < 84 || z > 186) return 999;
  let minSq = 1e9;
  for (let i = 0; i < ROAD_SPINE_WAYPOINTS.length - 1; i++) {
    const [ax, az] = ROAD_SPINE_WAYPOINTS[i];
    const [bx, bz] = ROAD_SPINE_WAYPOINTS[i + 1];
    const dSq = distToForestRoadSegmentSq(x, z, ax, az, bx, bz);
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

/**
 * Computes an organic forest density weight in [0, 1] for world (x, z).
 * Encodes continuous dense conifer/mixed forests, thicker woodland clusters,
 * rare small mountain glades, steep rocky scree thinning, and the compact
 * picnic clearing [x:4, z:98] + forest access road corridor.
 */
export function sampleForestDensityMask(x: number, z: number, precomputedSlopeDeg?: number): number {
  const warpX = fbm2D(x * 0.003 + 31.2, z * 0.003 - 12.8, 2) * 48;
  const warpZ = fbm2D(x * 0.003 - 9.4, z * 0.003 + 24.1, 2) * 48;

  // Dense woodland groves shifting smoothly between heavy timber and deep thickets
  const macroMask = fbm2D((x + warpX) * 0.0032, (z + warpZ) * 0.0032, 3);
  // Only rare tight natural glades (eliminates bare pasture fields)
  const gladeNoise = fbm2D(
    (x - warpZ * 0.5) * 0.009 + 44.1,
    (z + warpX * 0.5) * 0.009 - 18.6,
    2
  );

  // Compact intimate picnic glade around [x: 4, z: 96.5] (~12m clear core, densely forested rim by 19m)
  let picnicClearMask = 1;
  if (x > -20 && x < 28 && z > 72 && z < 120) {
    const gladeRadius = Math.hypot((x - 4) * 0.96, (z - 96.5) * 1.04);
    picnicClearMask = smoothstep(11.5, 18.5, gladeRadius);
  }

  // Woodland Spring Pond clearing at [x: 15.5, z: 102.0] (~5.2m clear core so no trees grow in water)
  let pondClearMask = 1;
  if (x > 6 && x < 25 && z > 92 && z < 112) {
    const pondDist = Math.hypot(x - 15.5, z - 102.0);
    pondClearMask = smoothstep(5.2, 7.6, pondDist);
  }

  // Keep curved forest access road corridor drivable while framing road tightly with trees
  const roadDist = distanceToAccessRoadMeters(x, z);
  const roadClearMask = roadDist < 8 ? smoothstep(3.6, 6.2, roadDist) : 1;

  // Compact tripod & immediate forward sightline clearance at hero camera [-14, 134]
  let camClearMask = 1;
  if (x > -26 && x < 2 && z > 114 && z < 146) {
    const camDist = Math.hypot((x + 12.2) * 0.92, (z - 127.5) * 0.92);
    camClearMask = smoothstep(5.5, 11.4, camDist);
  }

  const slope = precomputedSlopeDeg ?? sampleTerrainSlopeDegrees(x, z);
  const slopeSuitability = slope <= 26 ? 1 : 1 - smoothstep(26, 40, slope);

  let density =
    0.84 +
    macroMask * 0.24 +
    (gladeNoise < -0.48 ? (gladeNoise + 0.48) * 1.45 : 0);

  density *= picnicClearMask * pondClearMask * roadClearMask * camClearMask * slopeSuitability;
  return Math.max(0, Math.min(1, density));
}
