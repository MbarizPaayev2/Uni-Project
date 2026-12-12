// ============================================================
// Procedural Terrain Heightmap, Normals, Slope & Biome Masks
// Deterministic CPU math shared identically by:
//   - ForestTerrain geometry builder
//   - Forest tree/rock/log placement
//   - Camera ground clearance clamping
//   - Future Phase 5 fire alignment
// ============================================================

import { TERRAIN_SKIRT_SIZE, WORLD_HALF_SIZE } from '@/lib/worldGrid';
import {
  applyRiverValley,
  carveRiverChannel,
  distanceToRiverBank,
  gladePlaneY,
  gladeWeight,
  riverCenterX,
} from './riverMath';

export const STATION_POS: [number, number] = [230, -130];
export const STATION_YAW_RAD = -0.58;
const STATION_PAD_ELEVATION = 46.0;
/** Flat out to here (covers the terrace plus one terrain triangle), then a slope. */
const STATION_SHELF_FLAT = 56;
const STATION_SHELF_OUTER = 128;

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
export function sampleTerrainHeight(x: number, z: number): number {
  return carveRiverChannel(sampleTerrainBaseHeight(x, z), x, z);
}

/**
 * Ground height without the river channel cut into it. The coarse terrain mesh
 * is built from this: its 15 m triangles cannot hold an 8 m channel, so the
 * channel is drawn by a separate fine strip (see riverBedGeometry.ts).
 */
export function sampleTerrainBaseHeight(x: number, z: number): number {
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

  // Evenly sloping picnic meadow, then the valley the river has cut
  const gw = gladeWeight(x, z);
  const valley = gw < 1 ? applyRiverValley(rawHeight, x, z) : 0;
  let ground = gw > 0 ? lerp(valley, gladePlaneY(x, z), gw) : valley;

  // Level shelf for the mountain rescue base. Applied last: the river valley
  // used to tilt it, which buried half of the helipad in the hillside.
  const stDist = Math.hypot(x - STATION_POS[0], z - STATION_POS[1]);
  if (stDist < STATION_SHELF_OUTER) {
    ground = lerp(
      ground,
      STATION_PAD_ELEVATION,
      1 - smoothstep(STATION_SHELF_FLAT, STATION_SHELF_OUTER, stDist)
    );
  }
  return Math.max(0.5, ground);
}

/**
 * Evaluates the exact linearly-interpolated height of the coarse ForestTerrain
 * mesh at world (x, z) so overlaid ground meshes (river bed, dirt road, scorch mat)
 * align seamlessly with coarse terrain triangles with zero ridge slicing.
 */
export function sampleCoarseTerrainHeight(x: number, z: number, segs: number): number {
  const half = TERRAIN_SKIRT_SIZE * 0.5;
  const step = TERRAIN_SKIRT_SIZE / segs;
  const kx = Math.max(0, Math.min(segs - 1, Math.floor((x + half) / step)));
  const kz = Math.max(0, Math.min(segs - 1, Math.floor((z + half) / step)));
  const x0 = kx * step - half;
  const x1 = (kx + 1) * step - half;
  const z0 = kz * step - half;
  const z1 = (kz + 1) * step - half;

  const h00 = sampleTerrainBaseHeight(x0, z0);
  const h10 = sampleTerrainBaseHeight(x1, z0);
  const h01 = sampleTerrainBaseHeight(x0, z1);
  const h11 = sampleTerrainBaseHeight(x1, z1);

  const u = Math.max(0, Math.min(1, (x - x0) / step));
  const v = Math.max(0, Math.min(1, (z - z0) / step));
  return u + v <= 1
    ? h00 + u * (h10 - h00) + v * (h01 - h00)
    : h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
}

/**
 * Computes normalized terrain surface normal at world (x, z) via central finite differences.
 */
export function sampleTerrainNormal(
  x: number,
  z: number,
  eps = 2.0
): [number, number, number] {
  const hL = sampleTerrainHeight(x - eps, z);
  const hR = sampleTerrainHeight(x + eps, z);
  const hD = sampleTerrainHeight(x, z - eps);
  const hU = sampleTerrainHeight(x, z + eps);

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

  // River corridor: open banks by the glade, widening into a meadow floodplain
  // upstream so the mountain and its waterfall stay in sight from the picnic.
  // The bank facing the film's fire front keeps its trees closer to the water.
  let riverClearMask = 1;
  const bankDist = distanceToRiverBank(x, z);
  if (bankDist < 70) {
    const onFireSide = x < riverCenterX(z) && z > 38 && z < 86;
    const clear = onFireSide ? 2.5 : 6 + Math.min(36, Math.max(0, 78 - z) * 0.16);
    const ragged = onFireSide ? 0 : fbm2D(x * 0.021 + 5.2, z * 0.021 - 3.8, 3) * clear * 0.85;
    riverClearMask = smoothstep(clear + ragged, clear + ragged + 7, bankDist);
  }

  // Keep curved forest access road corridor drivable + K-turn apron clear at [-7.5, 110.5]
  const roadDist = distanceToAccessRoadMeters(x, z);
  const roadClearMask = roadDist < 9 ? smoothstep(4.6, 7.6, roadDist) : 1;
  let kTurnClearMask = 1;
  if (x > -20 && x < 6 && z > 102 && z < 130) {
    const kDist = Math.hypot((x + 6.5) * 0.92, (z - 112.5) * 0.92);
    const rayDist = Math.sqrt(distToForestRoadSegmentSq(x, z, -1.0, 119.5, -16.0, 121.0));
    kTurnClearMask = smoothstep(7.2, 11.2, Math.min(kDist, rayDist));
  }

  // Low gliding shot up the river (Act 1) and the picnic's view of the falls
  let riverViewMask = 1;
  if (x > -6 && x < 44 && z > 60 && z < 160) {
    const dSq = distToForestRoadSegmentSq(x, z, 13.0, 150.0, 14.0, 108.0);
    riverViewMask = smoothstep(6.0, 10.0, Math.sqrt(dSq));
  }

  // Act 5/6/7 firefront & firefighter hose attack sightline glade corridor [-2.5, 97.5] -> [14, 82] & [2, 104] -> [14.5, 76]
  let fireSightMask = 1;
  if (x > -10 && x < 26 && z > 70 && z < 110) {
    const dSq1 = distToForestRoadSegmentSq(x, z, -2.5, 97.5, 14.0, 82.0);
    const dSq2 = distToForestRoadSegmentSq(x, z, 2.0, 104.0, 14.5, 76.0);
    fireSightMask = smoothstep(7.2, 11.5, Math.sqrt(Math.min(dSq1, dSq2)));
  }

  // Compact tripod & immediate forward sightline clearance at hero camera [-14, 134]
  let camClearMask = 1;
  if (x > -26 && x < 2 && z > 114 && z < 146) {
    const camDist = Math.hypot((x + 12.2) * 0.92, (z - 127.5) * 0.92);
    camClearMask = smoothstep(5.5, 11.4, camDist);
  }

  // Mountain Emergency Radio Station pad, SW helipad flight-path & SE camera overlook clearing
  let stationClearMask = 1;
  if (
    x > STATION_POS[0] - 78 &&
    x < STATION_POS[0] + 78 &&
    z > STATION_POS[1] - 78 &&
    z < STATION_POS[1] + 78
  ) {
    const stDist = Math.hypot(x - STATION_POS[0], z - STATION_POS[1]);
    const stPadClear = smoothstep(45.0, 56.0, stDist);
    const flightCorridorDist = Math.sqrt(
      distToForestRoadSegmentSq(
        x,
        z,
        STATION_POS[0] + 6.8,
        STATION_POS[1] + 6.9,
        STATION_POS[0] - 32.0,
        STATION_POS[1] + 38.0
      )
    );
    const flightClear = smoothstep(11.0, 19.0, flightCorridorDist);
    const camDist = Math.sqrt(
      distToForestRoadSegmentSq(
        x,
        z,
        STATION_POS[0] + 46.0,
        STATION_POS[1] + 62.0,
        STATION_POS[0],
        STATION_POS[1]
      )
    );
    const camSweep = Math.sqrt(
      distToForestRoadSegmentSq(
        x,
        z,
        STATION_POS[0] + 30.0,
        STATION_POS[1] + 64.0,
        STATION_POS[0] + 4.0,
        STATION_POS[1] + 30.0
      )
    );
    const camClear = smoothstep(14.0, 22.0, Math.min(camDist, camSweep));
    stationClearMask = stPadClear * flightClear * camClear;
  }

  const slope = precomputedSlopeDeg ?? sampleTerrainSlopeDegrees(x, z);
  const slopeSuitability = slope <= 26 ? 1 : 1 - smoothstep(26, 40, slope);

  let density =
    0.84 +
    macroMask * 0.24 +
    (gladeNoise < -0.48 ? (gladeNoise + 0.48) * 1.45 : 0);

  density *=
    picnicClearMask *
    riverClearMask *
    riverViewMask *
    fireSightMask *
    roadClearMask *
    kTurnClearMask *
    camClearMask *
    stationClearMask *
    slopeSuitability;
  return Math.max(0, Math.min(1, density));
}
