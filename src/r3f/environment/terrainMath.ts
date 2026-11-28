// ============================================================
// Procedural Terrain Heightmap, Normals, Slope & Biome Masks
// Deterministic CPU math shared identically by:
//   - ForestTerrain geometry builder
//   - Forest tree/rock/log placement
//   - Camera ground clearance clamping
//   - Future Phase 5 fire alignment
// ============================================================

import { WORLD_HALF_SIZE } from '@/lib/worldGrid';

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
  return Math.max(0.5, rawHeight);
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
 * Computes an organic forest density weight in [0, 1] for world (x, z).
 * Encodes natural meadows/clearings, steep scree exclusion, and foreground vista framing.
 */
export function sampleForestDensityMask(x: number, z: number): number {
  const warpX = fbm2D(x * 0.003 + 31.2, z * 0.003 - 12.8, 2) * 55;
  const warpZ = fbm2D(x * 0.003 - 9.4, z * 0.003 + 24.1, 2) * 55;

  // Large forest groves vs open mountain meadows
  const macroMask = fbm2D((x + warpX) * 0.0028, (z + warpZ) * 0.0028, 3);
  // Secondary medium clearings
  const clearingNoise = fbm2D(
    (x - warpZ * 0.5) * 0.007 + 44.1,
    (z + warpX * 0.5) * 0.007 - 18.6,
    2
  );

  // Compact foreground vista opening around [x: 4, z: 98] so foreground trees frame the left/right edges
  // while opening an unobstructed corridor toward sunlit midground hillsides
  const vistaRadius = Math.hypot((x - 4) * 1.15, (z - 98) * 0.9);
  const vistaOpening = smoothstep(16, 46, vistaRadius);

  // Secondary organic glades scattered across the 2km world
  const slope = sampleTerrainSlopeDegrees(x, z);
  const slopeSuitability = 1 - smoothstep(22, 36, slope);

  let density =
    0.58 +
    macroMask * 0.55 +
    (clearingNoise < -0.22 ? (clearingNoise + 0.22) * 1.9 : 0);

  density *= vistaOpening * slopeSuitability;
  return Math.max(0, Math.min(1, density));
}
