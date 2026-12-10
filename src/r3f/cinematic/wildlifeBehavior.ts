// ============================================================
// Deterministic Wildlife Choreography, Terrain Grounding & Avoidance
// Stateless evaluator for 12 wildlife actors across the 200s film:
//   - Act 1 (0–24s):   Serene pondside browsing, fox patrol & soaring birds
//   - Act 2–3 (24–92s):Calm coexistence well outside picnic, SUV & road
//   - Act 4–5 (92–144s):Alert reaction, bird flush & coordinated south/SW flee
//   - Act 6 (144–176s):Culled safely away during fire suppression
//   - Act 7–8 (176–200s):Deer & birds return over unburned green woodland
// ============================================================

import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import type { WildlifeAnimState, WildlifeSpecies } from './assets/wildlifeModels';
import {
  CAMPFIRE_POS,
  EMBER_LANDING_POS,
  PICNIC_CENTER_X,
  PICNIC_CENTER_Z,
  POND_CENTER_POS,
  WILDFIRE_CENTER_X,
  WILDFIRE_CENTER_Z,
  type CinematicStoryState,
} from './timeline';

export interface WildlifeActorFrame {
  id: string;
  species: WildlifeSpecies;
  visible: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number; // terrain slope pitch for ground animals, climb/dive pitch for birds
  roll: number; // banking roll for turning birds, 0 for ground animals
  animState: WildlifeAnimState;
  speedMps: number;
  animSpeedScale: number;
}

export interface WildlifeAudioCues {
  peacefulBirdsActive: boolean;
  birdFlushActive: boolean;
  wildlifeFleeIntensity: number;
  birdFlockCenter: [number, number, number];
}

export interface WildlifeFrameState {
  actors: WildlifeActorFrame[];
  audio: WildlifeAudioCues;
}

interface HoldPhase {
  kind: 'hold';
  tStart: number;
  tEnd: number;
  x: number;
  z: number;
  lookX: number;
  lookZ: number;
  animState: 'idle' | 'eat';
}

interface BakedSpline {
  xs: Float64Array;
  zs: Float64Array;
  cumS: Float64Array;
  totalLength: number;
}

interface MovePhase {
  kind: 'move';
  tStart: number;
  tEnd: number;
  animState: 'walk' | 'run';
  spline: BakedSpline;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
}

type GroundPhase = HoldPhase | MovePhase;

interface GroundActorSchedule {
  id: string;
  species: Exclude<WildlifeSpecies, 'forest_bird'>;
  bodyRadius: number;
  cullAfter?: number;
  returnAt?: number;
  phases: GroundPhase[];
}

const POND_RX = 7.1;
const POND_RZ = 5.6;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * clamp01(t);
}

function yawTo(fx: number, fz: number, tx: number, tz: number, fallback = 0): number {
  const dx = tx - fx;
  const dz = tz - fz;
  return dx * dx + dz * dz > 1e-8 ? Math.atan2(dx, dz) : fallback;
}

/**
 * C1-continuous trapezoidal ease (smoothstep accel -> constant cruise -> smoothstep decel).
 */
function easeTrapezoid(uRaw: number, edge = 0.14): number {
  const u = clamp01(uRaw);
  const e = clamp(edge, 0.05, 0.45);
  const v = 1 / (1 - e);
  if (u <= e) {
    const s = u / e;
    return v * e * (s * s * s - 0.5 * s * s * s * s);
  }
  if (u >= 1 - e) {
    const s = (1 - u) / e;
    return 1 - v * e * (s * s * s - 0.5 * s * s * s * s);
  }
  return v * (u - 0.5 * e);
}

function easeTrapezoidDeriv(uRaw: number, edge = 0.14): number {
  const u = clamp01(uRaw);
  const e = clamp(edge, 0.05, 0.45);
  const v = 1 / (1 - e);
  if (u <= e) {
    const s = u / e;
    return v * (3 * s * s - 2 * s * s * s);
  }
  if (u >= 1 - e) {
    const s = (1 - u) / e;
    return v * (3 * s * s - 2 * s * s * s);
  }
  return v;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function bakeSpline(waypoints: Array<[number, number]>): BakedSpline {
  const segCount = Math.max(1, waypoints.length - 1);
  const samplesPerSeg = 32;
  const totalSamples = segCount * samplesPerSeg + 1;
  const xs = new Float64Array(totalSamples);
  const zs = new Float64Array(totalSamples);
  const cumS = new Float64Array(totalSamples);

  let idx = 0;
  for (let seg = 0; seg < segCount; seg++) {
    const p0 = waypoints[Math.max(0, seg - 1)];
    const p1 = waypoints[seg];
    const p2 = waypoints[Math.min(waypoints.length - 1, seg + 1)];
    const p3 = waypoints[Math.min(waypoints.length - 1, seg + 2)];

    const limit = seg === segCount - 1 ? samplesPerSeg : samplesPerSeg - 1;
    for (let k = 0; k <= limit; k++) {
      const u = k / samplesPerSeg;
      xs[idx] = catmullRom(p0[0], p1[0], p2[0], p3[0], u);
      zs[idx] = catmullRom(p0[1], p1[1], p2[1], p3[1], u);
      if (idx > 0) {
        const d = Math.hypot(xs[idx] - xs[idx - 1], zs[idx] - zs[idx - 1]);
        cumS[idx] = cumS[idx - 1] + d;
      }
      idx++;
    }
  }

  return {
    xs,
    zs,
    cumS,
    totalLength: cumS[totalSamples - 1],
  };
}

function sampleSplineAtArcLength(
  spline: BakedSpline,
  sTarget: number
): { x: number; z: number; tx: number; tz: number } {
  const n = spline.cumS.length;
  const s = clamp(sTarget, 0, spline.totalLength);

  let lo = 0;
  let hi = n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (spline.cumS[mid] <= s) lo = mid;
    else hi = mid;
  }

  const s0 = spline.cumS[lo];
  const s1 = spline.cumS[hi];
  const frac = s1 > s0 + 1e-8 ? (s - s0) / (s1 - s0) : 0;

  const x = spline.xs[lo] + (spline.xs[hi] - spline.xs[lo]) * frac;
  const z = spline.zs[lo] + (spline.zs[hi] - spline.zs[lo]) * frac;

  const prevIdx = Math.max(0, lo - 1);
  const nextIdx = Math.min(n - 1, hi + 1);
  const dx = spline.xs[nextIdx] - spline.xs[prevIdx];
  const dz = spline.zs[nextIdx] - spline.zs[prevIdx];
  const len = Math.hypot(dx, dz) || 1;

  return { x, z, tx: dx / len, tz: dz / len };
}

function hold(
  tStart: number,
  tEnd: number,
  x: number,
  z: number,
  lookX: number,
  lookZ: number,
  animState: 'idle' | 'eat'
): HoldPhase {
  return { kind: 'hold', tStart, tEnd, x, z, lookX, lookZ, animState };
}

function move(
  tStart: number,
  tEnd: number,
  waypoints: Array<[number, number]>,
  animState: 'walk' | 'run'
): MovePhase {
  const last = waypoints[waypoints.length - 1];
  return {
    kind: 'move',
    tStart,
    tEnd,
    animState,
    spline: bakeSpline(waypoints),
    startX: waypoints[0][0],
    startZ: waypoints[0][1],
    endX: last[0],
    endZ: last[1],
  };
}

function pushOutCircle(
  px: number,
  pz: number,
  cx: number,
  cz: number,
  minR: number
): [number, number] {
  const dx = px - cx;
  const dz = pz - cz;
  const d = Math.hypot(dx, dz);
  if (d >= minR) return [px, pz];
  if (d < 1e-6) return [cx - minR, cz];
  const s = (minR + 0.005) / d;
  return [cx + dx * s, cz + dz * s];
}

/**
 * Enforces hard obstacle & fire exclusion for all visible ground wildlife:
 *   - Elliptical woodland pond (15.5, 102.0, rx=7.1, rz=5.6)
 *   - Campfire (7.6, 95.6, r >= 3.2m)
 *   - Fallen log (10.8, 95.8) & stump (8.3, 94.6)
 *   - Picnic core (4.0, 96.5) & (3.5, 97.5) during t=24..76s (r >= 10.5m)
 *   - Dry grass ignition (8.4, 89.2) for t >= 98s & northern wildfire zone for t=102..176s
 */
export function resolveWildlifeCollisions(
  x: number,
  z: number,
  bodyRadius: number,
  tSec: number
): [number, number] {
  let px = x;
  let pz = z;
  const pad = Math.max(0.05, bodyRadius);

  for (let iter = 0; iter < 3; iter++) {
    // Natural clearing props (always present)
    [px, pz] = pushOutCircle(px, pz, 10.8, 95.8, 1.35 + pad * 0.4); // fallen log
    [px, pz] = pushOutCircle(px, pz, 8.3, 94.6, 0.85 + pad * 0.4); // tree stump

    // Picnic exclusion during Act 2-3 family presence (24..76s)
    if (tSec >= 24.0 && tSec <= 76.0) {
      [px, pz] = pushOutCircle(px, pz, PICNIC_CENTER_X, PICNIC_CENTER_Z, 10.55);
      [px, pz] = pushOutCircle(px, pz, 3.5, 97.5, 10.55);
    }

    // Dry grass ignition & active wildfire exclusion
    if (tSec >= 98.0) {
      const emberRadius = tSec >= 102.0 && tSec <= 176.0 ? 12.0 : 4.2;
      [px, pz] = pushOutCircle(px, pz, EMBER_LANDING_POS[0], EMBER_LANDING_POS[2], emberRadius);
    }
    if (tSec >= 102.0 && tSec <= 176.0) {
      [px, pz] = pushOutCircle(px, pz, WILDFIRE_CENTER_X, WILDFIRE_CENTER_Z, 22.0);
      if (px > -15.0 && px < 45.0 && pz < 92.2) {
        pz = 92.2;
      }
    }

    // Elliptical woodland pond shoreline exclusion (rx=7.1, rz=5.6)
    const erx = POND_RX + pad;
    const erz = POND_RZ + pad;
    const enx = (px - POND_CENTER_POS[0]) / erx;
    const enz = (pz - POND_CENTER_POS[2]) / erz;
    const rn = Math.hypot(enx, enz);
    if (rn < 1.0) {
      if (rn < 1e-6) {
        px = POND_CENTER_POS[0] - erx;
        pz = POND_CENTER_POS[2];
      } else {
        px = POND_CENTER_POS[0] + (enx / rn) * erx * 1.002;
        pz = POND_CENTER_POS[2] + (enz / rn) * erz * 1.002;
      }
    }

    // Hard campfire keep-out (>= 3.2m strictly enforced)
    [px, pz] = pushOutCircle(px, pz, CAMPFIRE_POS[0], CAMPFIRE_POS[2], Math.max(3.2, 3.2 + pad * 0.25));
  }

  return [px, pz];
}

function sampleTerrainPitch(x: number, z: number, yaw: number): number {
  const sx = Math.sin(yaw);
  const sz = Math.cos(yaw);
  const hFwd = sampleTerrainHeight(x + sx * 0.6, z + sz * 0.6);
  const hBack = sampleTerrainHeight(x - sx * 0.6, z - sz * 0.6);
  return clamp(Math.atan2(hFwd - hBack, 1.2), -0.38, 0.38);
}

// ─── Ground Wildlife Schedules (100% Deterministic, C0-Continuous) ───
const GROUND_SCHEDULES: GroundActorSchedule[] = [
  {
    id: 'stag_1',
    species: 'stag',
    bodyRadius: 0.35,
    cullAfter: 125.0,
    returnAt: 176.0,
    phases: [
      hold(0.0, 6.5, 14.0, 95.3, 15.2, 100.5, 'eat'),
      move(6.5, 12.0, [[14.0, 95.3], [13.2, 94.9], [12.4, 95.0]], 'walk'),
      hold(12.0, 16.5, 12.4, 95.0, 15.0, 99.0, 'eat'),
      hold(16.5, 20.5, 12.4, 95.0, -14.0, 108.0, 'idle'),
      move(20.5, 29.5, [[12.4, 95.0], [16.5, 94.4], [21.0, 94.6], [24.5, 95.5]], 'walk'),
      hold(29.5, 42.0, 24.5, 95.5, 16.5, 100.0, 'eat'),
      hold(42.0, 46.5, 24.5, 95.5, 8.0, 97.5, 'idle'),
      hold(46.5, 55.0, 24.5, 95.5, 17.5, 99.5, 'eat'),
      move(55.0, 59.0, [[24.5, 95.5], [25.3, 94.8]], 'walk'),
      hold(59.0, 72.0, 25.3, 94.8, 17.0, 99.0, 'eat'),
      hold(72.0, 78.0, 25.3, 94.8, 4.0, 102.0, 'idle'),
      hold(78.0, 95.0, 25.3, 94.8, 16.0, 98.5, 'eat'),
      move(95.0, 100.0, [[25.3, 94.8], [24.5, 95.5]], 'walk'),
      hold(100.0, 103.5, 24.5, 95.5, EMBER_LANDING_POS[0], EMBER_LANDING_POS[2], 'idle'),
      move(
        103.5,
        125.0,
        [
          [24.5, 95.5],
          [24.2, 103.5],
          [18.0, 112.0],
          [2.0, 122.0],
          [-20.0, 132.0],
          [-42.0, 146.0],
        ],
        'run'
      ),
      hold(125.0, 176.0, -42.0, 146.0, -45.0, 150.0, 'idle'),
      move(176.0, 183.5, [[-26.5, 121.0], [-23.0, 116.5], [-19.8, 113.5]], 'walk'),
      hold(183.5, 191.5, -19.8, 113.5, -8.0, 105.0, 'eat'),
      hold(191.5, 200.5, -19.8, 113.5, -6.0, 102.0, 'idle'),
    ],
  },
  {
    id: 'doe_1',
    species: 'deer',
    bodyRadius: 0.3,
    cullAfter: 125.5,
    returnAt: 176.5,
    phases: [
      hold(0.0, 7.0, 16.8, 95.6, 15.5, 100.5, 'eat'),
      move(7.0, 12.5, [[16.8, 95.6], [15.6, 95.4]], 'walk'),
      hold(12.5, 17.0, 15.6, 95.4, 14.2, 99.5, 'eat'),
      hold(17.0, 21.0, 15.6, 95.4, -12.0, 106.0, 'idle'),
      move(21.0, 29.5, [[15.6, 95.4], [21.2, 95.6], [26.2, 97.4]], 'walk'),
      hold(29.5, 48.0, 26.2, 97.4, 18.0, 101.0, 'eat'),
      move(48.0, 52.0, [[26.2, 97.4], [27.0, 98.2]], 'walk'),
      hold(52.0, 68.0, 27.0, 98.2, 19.0, 102.0, 'eat'),
      hold(68.0, 82.0, 27.0, 98.2, 10.0, 101.0, 'idle'),
      move(82.0, 86.0, [[27.0, 98.2], [26.2, 97.4]], 'walk'),
      hold(86.0, 102.0, 26.2, 97.4, 17.0, 100.0, 'eat'),
      hold(102.0, 103.8, 26.2, 97.4, EMBER_LANDING_POS[0], EMBER_LANDING_POS[2], 'idle'),
      move(
        103.8,
        125.5,
        [
          [26.2, 97.4],
          [25.8, 104.5],
          [20.2, 113.2],
          [4.5, 123.5],
          [-17.5, 133.8],
          [-39.5, 147.8],
        ],
        'run'
      ),
      hold(125.5, 176.5, -39.5, 147.8, -42.0, 151.0, 'idle'),
      move(176.5, 184.0, [[-28.0, 122.5], [-24.5, 118.2], [-21.6, 115.2]], 'walk'),
      hold(184.0, 189.5, -21.6, 115.2, -10.0, 104.0, 'idle'),
      hold(189.5, 200.5, -21.6, 115.2, -12.0, 108.0, 'eat'),
    ],
  },
  {
    id: 'doe_2',
    species: 'deer',
    bodyRadius: 0.28,
    cullAfter: 126.0,
    returnAt: 177.0,
    phases: [
      hold(0.0, 5.0, 9.4, 98.8, 14.5, 101.5, 'idle'),
      move(5.0, 11.0, [[9.4, 98.8], [8.8, 97.8], [9.6, 94.2], [11.8, 93.5]], 'walk'),
      hold(11.0, 16.0, 11.8, 93.5, 14.5, 99.0, 'eat'),
      hold(16.0, 18.5, 11.8, 93.5, -10.0, 105.0, 'idle'),
      move(18.5, 29.5, [[11.8, 93.5], [17.5, 93.2], [24.6, 93.4]], 'walk'),
      hold(29.5, 62.0, 24.6, 93.4, 16.5, 98.0, 'eat'),
      move(62.0, 66.0, [[24.6, 93.4], [25.4, 93.0]], 'walk'),
      hold(66.0, 90.0, 25.4, 93.0, 16.0, 98.0, 'idle'),
      move(90.0, 94.0, [[25.4, 93.0], [24.6, 93.4]], 'walk'),
      hold(94.0, 102.2, 24.6, 93.4, 15.0, 96.0, 'eat'),
      hold(102.2, 104.0, 24.6, 93.4, EMBER_LANDING_POS[0], EMBER_LANDING_POS[2], 'idle'),
      move(
        104.0,
        126.0,
        [
          [24.6, 93.4],
          [24.9, 98.5],
          [23.6, 105.8],
          [17.2, 113.6],
          [1.0, 123.8],
          [-21.0, 134.2],
          [-43.0, 148.0],
        ],
        'run'
      ),
      hold(126.0, 177.0, -43.0, 148.0, -46.0, 152.0, 'idle'),
      move(177.0, 184.5, [[-25.0, 123.0], [-21.5, 119.0], [-18.2, 116.2]], 'walk'),
      hold(184.5, 193.0, -18.2, 116.2, -7.0, 106.0, 'eat'),
      hold(193.0, 200.5, -18.2, 116.2, -6.0, 104.0, 'idle'),
    ],
  },
  {
    id: 'fox_1',
    species: 'fox',
    bodyRadius: 0.22,
    cullAfter: 118.0,
    phases: [
      move(0.0, 12.0, [[-1.5, 107.0], [3.5, 105.0], [6.8, 103.5]], 'walk'),
      hold(12.0, 17.5, 6.8, 103.5, 14.5, 98.0, 'idle'),
      move(17.5, 26.5, [[6.8, 103.5], [9.8, 108.2], [13.5, 115.5]], 'walk'),
      hold(26.5, 44.0, 13.5, 115.5, 5.0, 99.0, 'idle'),
      move(44.0, 48.0, [[13.5, 115.5], [14.4, 116.2]], 'walk'),
      hold(48.0, 70.0, 14.4, 116.2, 8.0, 104.0, 'eat'),
      move(70.0, 74.0, [[14.4, 116.2], [13.5, 115.5]], 'walk'),
      hold(74.0, 86.0, 13.5, 115.5, 4.0, 101.0, 'idle'),
      move(86.0, 96.0, [[13.5, 115.5], [8.0, 111.0], [2.5, 108.5]], 'walk'),
      hold(96.0, 99.0, 2.5, 108.5, 4.5, 102.0, 'eat'),
      hold(99.0, 101.2, 2.5, 108.5, CAMPFIRE_POS[0], CAMPFIRE_POS[2], 'idle'),
      hold(101.2, 102.0, 2.5, 108.5, EMBER_LANDING_POS[0], EMBER_LANDING_POS[2], 'idle'),
      move(
        102.0,
        118.0,
        [
          [2.5, 108.5],
          [-12.0, 120.0],
          [-32.0, 138.0],
          [-48.0, 152.0],
        ],
        'run'
      ),
      hold(118.0, 200.5, -48.0, 152.0, -52.0, 155.0, 'idle'),
    ],
  },
  {
    id: 'rabbit_1',
    species: 'rabbit',
    bodyRadius: 0.14,
    cullAfter: 116.0,
    phases: [
      hold(0.0, 4.5, 11.8, 107.6, 14.2, 106.0, 'eat'),
      move(4.5, 7.5, [[11.8, 107.6], [12.8, 108.2]], 'walk'),
      hold(7.5, 10.0, 12.8, 108.2, 15.0, 104.0, 'idle'),
      hold(10.0, 13.5, 12.8, 108.2, 15.0, 104.0, 'eat'),
      move(13.5, 16.5, [[12.8, 108.2], [11.9, 107.8]], 'walk'),
      hold(16.5, 22.0, 11.9, 107.8, -10.0, 108.0, 'idle'),
      move(22.0, 30.0, [[11.9, 107.8], [16.8, 110.2], [21.5, 111.5]], 'walk'),
      hold(30.0, 46.0, 21.5, 111.5, 18.0, 107.0, 'eat'),
      move(46.0, 49.0, [[21.5, 111.5], [22.4, 112.1]], 'walk'),
      hold(49.0, 74.0, 22.4, 112.1, 18.5, 107.5, 'idle'),
      move(74.0, 77.0, [[22.4, 112.1], [21.5, 111.5]], 'walk'),
      hold(77.0, 101.5, 21.5, 111.5, 17.5, 107.0, 'eat'),
      hold(101.5, 102.5, 21.5, 111.5, EMBER_LANDING_POS[0], EMBER_LANDING_POS[2], 'idle'),
      move(102.5, 116.0, [[21.5, 111.5], [25.0, 126.0], [29.0, 144.0]], 'run'),
      hold(116.0, 200.5, 29.0, 144.0, 30.0, 148.0, 'idle'),
    ],
  },
  {
    id: 'rabbit_2',
    species: 'rabbit',
    bodyRadius: 0.13,
    cullAfter: 116.0,
    phases: [
      hold(0.0, 5.5, 13.8, 108.4, 15.5, 105.0, 'idle'),
      move(5.5, 8.5, [[13.8, 108.4], [14.8, 108.6]], 'walk'),
      hold(8.5, 12.5, 14.8, 108.6, 15.5, 104.0, 'eat'),
      hold(12.5, 15.0, 14.8, 108.6, 15.5, 104.0, 'idle'),
      move(15.0, 18.0, [[14.8, 108.6], [13.9, 108.5]], 'walk'),
      hold(18.0, 22.5, 13.9, 108.5, -8.0, 108.0, 'idle'),
      move(22.5, 30.5, [[13.9, 108.5], [18.6, 111.0], [23.0, 113.0]], 'walk'),
      hold(30.5, 52.0, 23.0, 113.0, 19.0, 108.0, 'eat'),
      move(52.0, 55.0, [[23.0, 113.0], [23.9, 113.7]], 'walk'),
      hold(55.0, 80.0, 23.9, 113.7, 19.5, 108.5, 'eat'),
      move(80.0, 83.0, [[23.9, 113.7], [23.0, 113.0]], 'walk'),
      hold(83.0, 101.6, 23.0, 113.0, 18.0, 107.0, 'idle'),
      hold(101.6, 102.6, 23.0, 113.0, EMBER_LANDING_POS[0], EMBER_LANDING_POS[2], 'idle'),
      move(102.6, 116.0, [[23.0, 113.0], [28.0, 128.0], [33.5, 146.0]], 'run'),
      hold(116.0, 200.5, 33.5, 146.0, 35.0, 150.0, 'idle'),
    ],
  },
];

function evaluateGroundActor(schedule: GroundActorSchedule, tSec: number): WildlifeActorFrame {
  const { id, species, bodyRadius, cullAfter, returnAt, phases } = schedule;

  const isCulled =
    cullAfter !== undefined &&
    tSec >= cullAfter &&
    (returnAt === undefined || tSec < returnAt);

  if (isCulled) {
    const fallback = phases[phases.length - 1];
    const fx = fallback.kind === 'hold' ? fallback.x : fallback.endX;
    const fz = fallback.kind === 'hold' ? fallback.z : fallback.endZ;
    return {
      id,
      species,
      visible: false,
      x: fx,
      y: sampleTerrainHeight(fx, fz),
      z: fz,
      yaw: 0,
      pitch: 0,
      roll: 0,
      animState: 'idle',
      speedMps: 0,
      animSpeedScale: 1.0,
    };
  }

  let phaseIdx = 0;
  for (let i = 0; i < phases.length; i++) {
    if (tSec >= phases[i].tStart && tSec < phases[i].tEnd) {
      phaseIdx = i;
      break;
    }
    if (tSec >= phases[i].tEnd) {
      phaseIdx = i;
    }
  }

  const phase = phases[phaseIdx];
  const prevPhase = phaseIdx > 0 ? phases[phaseIdx - 1] : null;
  const nextPhase = phaseIdx < phases.length - 1 ? phases[phaseIdx + 1] : null;

  let rawX = 0;
  let rawZ = 0;
  let yaw = 0;
  let speedMps = 0;
  let animState: WildlifeAnimState = phase.animState;
  let animSpeedScale = 1.0;

  if (phase.kind === 'hold') {
    rawX = phase.x;
    rawZ = phase.z;
    const baseLookYaw = yawTo(rawX, rawZ, phase.lookX, phase.lookZ, 0);
    yaw = baseLookYaw;

    // Smoothly turn from arriving movement heading into target gaze
    if (prevPhase && prevPhase.kind === 'move' && tSec - phase.tStart < 0.65) {
      const endSample = sampleSplineAtArcLength(prevPhase.spline, prevPhase.spline.totalLength);
      const arriveYaw = Math.atan2(endSample.tx, endSample.tz);
      yaw = lerpAngle(arriveYaw, baseLookYaw, smoothstep(0, 0.65, tSec - phase.tStart));
    }

    // Smoothly turn toward departing movement heading just before stepping off
    if (nextPhase && nextPhase.kind === 'move' && phase.tEnd - tSec < 0.45) {
      const startSample = sampleSplineAtArcLength(nextPhase.spline, 0);
      const departYaw = Math.atan2(startSample.tx, startSample.tz);
      yaw = lerpAngle(yaw, departYaw, smoothstep(0.45, 0, phase.tEnd - tSec));
    }
  } else {
    const span = Math.max(0.001, phase.tEnd - phase.tStart);
    const u = clamp01((tSec - phase.tStart) / span);
    const sFrac = easeTrapezoid(u, 0.14);
    const sDeriv = easeTrapezoidDeriv(u, 0.14);
    const sample = sampleSplineAtArcLength(phase.spline, sFrac * phase.spline.totalLength);

    rawX = sample.x;
    rawZ = sample.z;
    yaw = Math.atan2(sample.tx, sample.tz);
    speedMps = (phase.spline.totalLength / span) * sDeriv;

    if (speedMps < 0.08) {
      animState = 'idle';
      animSpeedScale = 1.0;
    } else if (phase.animState === 'run') {
      const refRun = species === 'rabbit' ? 2.6 : 4.4;
      animSpeedScale = clamp(0.85 + (speedMps / refRun) * 0.45, 0.8, 1.65);
    } else {
      const refWalk = species === 'rabbit' ? 0.9 : 1.3;
      animSpeedScale = clamp(0.75 + (speedMps / refWalk) * 0.4, 0.7, 1.45);
    }
  }

  const [x, z] = resolveWildlifeCollisions(rawX, rawZ, bodyRadius, tSec);
  const y = sampleTerrainHeight(x, z);
  const pitch = sampleTerrainPitch(x, z, yaw);

  return {
    id,
    species,
    visible: true,
    x,
    y,
    z,
    yaw,
    pitch,
    roll: 0,
    animState,
    speedMps,
    animSpeedScale,
  };
}

// ─── 6 Forest Birds (Smooth Figure-8 Soaring, Flush Climb & Act 7 Return) ───
interface BirdOrbitParams {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  rx2: number;
  omega: number;
  phase: number;
  baseClearance: number;
  escapeTargetX: number;
  escapeTargetZ: number;
  escapeClimb: number;
  returnCx: number;
  returnCz: number;
  returnRx: number;
  returnRz: number;
}

const BIRD_ORBITS: BirdOrbitParams[] = [
  {
    cx: 6.0,
    cz: 101.0,
    rx: 14.5,
    rz: 17.5,
    rx2: 3.2,
    omega: 0.19,
    phase: 0.2,
    baseClearance: 14.2,
    escapeTargetX: -56.0,
    escapeTargetZ: 144.0,
    escapeClimb: 10.5,
    returnCx: -15.0,
    returnCz: 120.0,
    returnRx: 10.5,
    returnRz: 12.5,
  },
  {
    cx: 8.5,
    cz: 99.5,
    rx: 15.5,
    rz: 16.0,
    rx2: 2.8,
    omega: 0.175,
    phase: 1.35,
    baseClearance: 16.4,
    escapeTargetX: -62.0,
    escapeTargetZ: 136.0,
    escapeClimb: 12.2,
    returnCx: -12.5,
    returnCz: 118.0,
    returnRx: 9.5,
    returnRz: 11.5,
  },
  {
    cx: 4.5,
    cz: 104.0,
    rx: 13.0,
    rz: 18.0,
    rx2: 3.4,
    omega: 0.205,
    phase: 2.45,
    baseClearance: 18.2,
    escapeTargetX: -50.0,
    escapeTargetZ: 152.0,
    escapeClimb: 13.4,
    returnCx: -17.5,
    returnCz: 123.5,
    returnRx: 9.0,
    returnRz: 11.0,
  },
  {
    cx: 9.5,
    cz: 103.5,
    rx: 14.0,
    rz: 15.5,
    rx2: 2.6,
    omega: 0.182,
    phase: 3.55,
    baseClearance: 15.1,
    escapeTargetX: -68.0,
    escapeTargetZ: 148.0,
    escapeClimb: 9.8,
    returnCx: -14.0,
    returnCz: 124.5,
    returnRx: 10.2,
    returnRz: 10.5,
  },
  {
    cx: 5.0,
    cz: 98.5,
    rx: 15.0,
    rz: 16.8,
    rx2: 3.0,
    omega: 0.168,
    phase: 4.65,
    baseClearance: 19.6,
    escapeTargetX: -58.0,
    escapeTargetZ: 158.0,
    escapeClimb: 14.0,
    returnCx: -16.0,
    returnCz: 117.5,
    returnRx: 9.8,
    returnRz: 11.2,
  },
  {
    cx: 7.5,
    cz: 105.0,
    rx: 12.5,
    rz: 17.0,
    rx2: 2.5,
    omega: 0.195,
    phase: 5.5,
    baseClearance: 17.0,
    escapeTargetX: -72.0,
    escapeTargetZ: 132.0,
    escapeClimb: 11.4,
    returnCx: -13.0,
    returnCz: 122.0,
    returnRx: 9.2,
    returnRz: 12.0,
  },
];

const FLUSH_START_T = 100.5;
const FLUSH_CULL_T = 132.0;
const BIRD_RETURN_T = 178.0;

function sampleSoaringPosition(
  orbit: BirdOrbitParams,
  t: number
): [number, number, number] {
  const a = orbit.omega * t + orbit.phase;
  const x =
    orbit.cx +
    orbit.rx * Math.cos(a) +
    orbit.rx2 * Math.sin(2 * a + orbit.phase * 0.5);
  const z = orbit.cz + orbit.rz * Math.sin(a);
  const picnicLift = smoothstep(22.0, 30.0, t) * 2.8;
  const bob = Math.sin(a * 1.3 + orbit.phase) * 1.4;
  const groundY = sampleTerrainHeight(x, z);
  const y = groundY + orbit.baseClearance + picnicLift + bob;
  return [x, y, z];
}

function sampleReturnPosition(
  orbit: BirdOrbitParams,
  t: number
): [number, number, number] {
  const a = orbit.omega * t + orbit.phase;
  const x = orbit.returnCx + orbit.returnRx * Math.cos(a);
  const z = orbit.returnCz + orbit.returnRz * Math.sin(a) + Math.sin(2 * a) * 1.4;
  const groundY = sampleTerrainHeight(x, z);
  const y = groundY + orbit.baseClearance + 1.8 + Math.sin(a * 1.2) * 1.3;
  return [x, y, z];
}

function sampleBirdPosAt(
  orbit: BirdOrbitParams,
  t: number
): [number, number, number] {
  if (t < FLUSH_START_T) {
    return sampleSoaringPosition(orbit, t);
  }
  if (t < FLUSH_CULL_T) {
    const h = 0.04;
    const [x0, y0, z0] = sampleSoaringPosition(orbit, FLUSH_START_T);
    const [xp, yp, zp] = sampleSoaringPosition(orbit, FLUSH_START_T + h);
    const vx0 = (xp - x0) / h;
    const vy0 = (yp - y0) / h;
    const vz0 = (zp - z0) / h;

    const dt = t - FLUSH_START_T;
    const dur = FLUSH_CULL_T - FLUSH_START_T;
    const u = clamp01(dt / dur);
    // Smooth velocity transition at t = FLUSH_START_T so s(0)=0, s'(0)=0 (C1 continuous)
    const s = smoothstep(0, 4.5, dt);

    const xInertial = x0 + vx0 * dt;
    const yInertial = y0 + vy0 * dt;
    const zInertial = z0 + vz0 * dt;

    const xTarget = x0 + (orbit.escapeTargetX - x0) * u;
    const zTarget = z0 + (orbit.escapeTargetZ - z0) * u;
    const terrainTarget = sampleTerrainHeight(xTarget, zTarget);
    const yTarget = Math.max(
      terrainTarget + 16.0,
      y0 + orbit.escapeClimb * smoothstep(0, 0.75, u)
    );

    return [
      xInertial + (xTarget - xInertial) * s,
      yInertial + (yTarget - yInertial) * s,
      zInertial + (zTarget - zInertial) * s,
    ];
  }
  return sampleReturnPosition(orbit, t);
}

function evaluateBirdActor(index: number, tSec: number): WildlifeActorFrame {
  const orbit = BIRD_ORBITS[index];
  const id = `bird_${index + 1}`;
  const visible = tSec < FLUSH_CULL_T || tSec >= BIRD_RETURN_T;

  if (!visible) {
    const [rx, ry, rz] = sampleReturnPosition(orbit, BIRD_RETURN_T);
    return {
      id,
      species: 'forest_bird',
      visible: false,
      x: rx,
      y: ry,
      z: rz,
      yaw: 0,
      pitch: 0,
      roll: 0,
      animState: 'fly',
      speedMps: 0,
      animSpeedScale: 1.0,
    };
  }

  const h = 0.05;
  const [x, y, z] = sampleBirdPosAt(orbit, tSec);
  const [xNext, yNext, zNext] = sampleBirdPosAt(orbit, tSec + h);
  const [xPrev, yPrev, zPrev] = sampleBirdPosAt(orbit, Math.max(0, tSec - h));

  const span = tSec >= h ? 2 * h : h;
  const vx = (xNext - xPrev) / span;
  const vy = (yNext - yPrev) / span;
  const vz = (zNext - zPrev) / span;

  const horizSpeed = Math.hypot(vx, vz);
  const speedMps = Math.hypot(horizSpeed, vy);
  const yaw = horizSpeed > 1e-4 ? Math.atan2(vx, vz) : 0;
  const pitch = clamp(Math.atan2(vy, Math.max(0.1, horizSpeed)), -0.55, 0.55);

  const yawNext = Math.atan2(xNext - x, zNext - z);
  const yawPrev = tSec >= h ? Math.atan2(x - xPrev, z - zPrev) : yawNext;
  const yawRate = wrapAngle(yawNext - yawPrev) / Math.max(0.02, span * 0.5);
  const roll = clamp(-yawRate * 0.65, -0.52, 0.52);

  const animSpeedScale = clamp(
    1.0 + pitch * 0.75 + (tSec >= FLUSH_START_T && tSec < FLUSH_CULL_T ? 0.35 : 0),
    0.72,
    1.75
  );

  // Enforce minimum canopy clearance >= terrain + 9m for visible birds
  const safeY = Math.max(y, sampleTerrainHeight(x, z) + 9.2);

  return {
    id,
    species: 'forest_bird',
    visible: true,
    x,
    y: safeY,
    z,
    yaw,
    pitch,
    roll,
    animState: 'fly',
    speedMps,
    animSpeedScale,
  };
}

export function evaluateWildlifeSystem(
  tSec: number,
  story: CinematicStoryState
): WildlifeFrameState {
  const t = clamp(tSec, 0, 200.0);
  const actors: WildlifeActorFrame[] = new Array(12);

  for (let i = 0; i < GROUND_SCHEDULES.length; i++) {
    actors[i] = evaluateGroundActor(GROUND_SCHEDULES[i], t);
  }

  let birdSumX = 0;
  let birdSumY = 0;
  let birdSumZ = 0;
  let birdVisCount = 0;

  for (let i = 0; i < 6; i++) {
    const bird = evaluateBirdActor(i, t);
    actors[6 + i] = bird;
    if (bird.visible) {
      birdSumX += bird.x;
      birdSumY += bird.y;
      birdSumZ += bird.z;
      birdVisCount++;
    }
  }

  const birdFlockCenter: [number, number, number] =
    birdVisCount > 0
      ? [birdSumX / birdVisCount, birdSumY / birdVisCount, birdSumZ / birdVisCount]
      : [-15.0, sampleTerrainHeight(-15.0, 120.0) + 18.0, 120.0];

  const peacefulBirdsActive =
    !story.grassIgnitionActive &&
    ((t >= 0 && t < FLUSH_START_T) || (t >= BIRD_RETURN_T && t <= 198.0));
  const birdFlushActive =
    story.grassIgnitionActive && t >= FLUSH_START_T && t <= 106.5;

  let wildlifeFleeIntensity = 0;
  if (t >= 100.5 && t <= 126.0) {
    wildlifeFleeIntensity =
      smoothstep(100.5, 104.5, t) * (1 - smoothstep(116.0, 126.0, t));
  }

  return {
    actors,
    audio: {
      peacefulBirdsActive,
      birdFlushActive,
      wildlifeFleeIntensity,
      birdFlockCenter,
    },
  };
}
