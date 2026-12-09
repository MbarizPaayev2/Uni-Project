// ============================================================
// Human Locomotion, Waypoint Spline Navigation & Camp Collision Avoidance
// Deterministic, stateless evaluator for Act 2–3 family choreography:
//   - Hard obstacle push-out (campfire >= 1.48m, grill, table, chairs, tent,
//     stump, fallen log, and elliptical woodland pond shoreline)
//   - Smooth cubic Hermite / Catmull-Rom polyline trajectories with arc-length
//     reparameterization for uniform speed & zero foot sliding
//   - Velocity-coupled yaw look-ahead blended gently into destination gaze
// ============================================================

import type { HumanPoseMode } from './assets/humanModels';
import {
  CAMPFIRE_POS,
  PICNIC_CENTER_X,
  PICNIC_CENTER_Z,
  POND_CENTER_POS,
  type CinematicStoryState,
} from './timeline';

export interface CircleObstacle {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface EllipseObstacle {
  readonly x: number;
  readonly z: number;
  readonly rx: number;
  readonly rz: number;
}

export const CAMP_OBSTACLES: {
  readonly campfire: CircleObstacle;
  readonly grill: CircleObstacle;
  readonly table: CircleObstacle;
  readonly chairs: readonly [CircleObstacle, CircleObstacle];
  readonly tent: CircleObstacle;
  readonly stump: CircleObstacle;
  readonly fallenLog: CircleObstacle;
} = {
  campfire: { x: CAMPFIRE_POS[0], z: CAMPFIRE_POS[2], radius: 1.48 },
  grill: { x: CAMPFIRE_POS[0] - 1.38, z: CAMPFIRE_POS[2] + 0.55, radius: 0.62 },
  table: { x: PICNIC_CENTER_X - 1.35, z: PICNIC_CENTER_Z - 0.15, radius: 1.18 },
  chairs: [
    {
      x: PICNIC_CENTER_X - 1.35 - 1.18,
      z: PICNIC_CENTER_Z - 0.15 + 0.35,
      radius: 0.42,
    },
    {
      x: PICNIC_CENTER_X - 1.35 + 0.28,
      z: PICNIC_CENTER_Z - 0.15 - 1.15,
      radius: 0.42,
    },
  ],
  tent: { x: PICNIC_CENTER_X - 3.6, z: PICNIC_CENTER_Z + 2.4, radius: 1.45 },
  stump: { x: PICNIC_CENTER_X + 4.3, z: PICNIC_CENTER_Z - 1.9, radius: 0.52 },
  fallenLog: { x: 10.8, z: 95.8, radius: 0.95 },
};

export const POND_EXCLUSION: EllipseObstacle = {
  x: POND_CENTER_POS[0],
  z: POND_CENTER_POS[2],
  rx: 6.9,
  rz: 5.4,
};

export type CampObstacleKey =
  | 'campfire'
  | 'grill'
  | 'table'
  | 'chair0'
  | 'chair1'
  | 'tent'
  | 'stump'
  | 'fallenLog'
  | 'pond';

export interface PathObstacleDistResult {
  minCenterDist: number;
  minClearance: number;
  closestIndex: number;
}

export interface CharacterNavState {
  x: number;
  z: number;
  lookX: number;
  lookZ: number;
  pose: HumanPoseMode;
  reach: number;
  stridePhase: number;
  carryProp: boolean;
}

export type FamilyRole = 'father' | 'mother' | 'son' | 'daughter';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smooth(v: number): number {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
}

/**
 * C1-continuous trapezoidal ease (smoothstep accel -> cruise -> smoothstep decel)
 * keeping peak traversal speed ~1.12x average instead of 1.5x for smoothstep.
 */
function easeTrapezoid(uRaw: number, edge = 0.14): number {
  const u = clamp01(uRaw);
  const e = Math.min(0.45, Math.max(0.05, edge));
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

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = wrapAngle(b - a);
  return a + diff * clamp01(t);
}

function yawTo(fromX: number, fromZ: number, toX: number, toZ: number, fallback = 0): number {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  if (dx * dx + dz * dz < 1e-8) return fallback;
  return Math.atan2(dx, dz);
}

/**
 * Enforces hard collision push-out outside campfire (>= 1.48 m STRICTLY enforced
 * even when ignoreChairs = true), grill, table, tent, stump, fallen log, chairs,
 * and the elliptical woodland pond exclusion zone.
 */
export function resolveCampCollisions(
  x: number,
  z: number,
  charRadius = 0.28,
  ignoreChairs = false
): [number, number] {
  let px = x;
  let pz = z;
  const pad = Math.max(0, charRadius);

  const circles: CircleObstacle[] = [
    CAMP_OBSTACLES.grill,
    CAMP_OBSTACLES.table,
    CAMP_OBSTACLES.tent,
    CAMP_OBSTACLES.stump,
    CAMP_OBSTACLES.fallenLog,
  ];
  if (!ignoreChairs) {
    circles.push(CAMP_OBSTACLES.chairs[0], CAMP_OBSTACLES.chairs[1]);
  }

  for (let iter = 0; iter < 4; iter++) {
    for (let i = 0; i < circles.length; i++) {
      const o = circles[i];
      const minR = o.radius + pad;
      const dx = px - o.x;
      const dz = pz - o.z;
      const d = Math.hypot(dx, dz);
      if (d < minR) {
        if (d < 1e-6) {
          px = o.x - minR;
          pz = o.z;
        } else {
          const s = (minR + 1e-4) / d;
          px = o.x + dx * s;
          pz = o.z + dz * s;
        }
      }
    }

    // Elliptical pond shoreline push-out
    const erx = POND_EXCLUSION.rx + pad;
    const erz = POND_EXCLUSION.rz + pad;
    const enx = (px - POND_EXCLUSION.x) / erx;
    const enz = (pz - POND_EXCLUSION.z) / erz;
    const rn = Math.hypot(enx, enz);
    if (rn < 1) {
      if (rn < 1e-6) {
        px = POND_EXCLUSION.x - erx;
        pz = POND_EXCLUSION.z;
      } else {
        px = POND_EXCLUSION.x + (enx / rn) * erx * 1.0005;
        pz = POND_EXCLUSION.z + (enz / rn) * erz * 1.0005;
      }
    }

    // Hard campfire keep-out applied last: >= 1.48 m strictly enforced
    const campMinR = Math.max(1.48, CAMP_OBSTACLES.campfire.radius + pad);
    const cdx = px - CAMP_OBSTACLES.campfire.x;
    const cdz = pz - CAMP_OBSTACLES.campfire.z;
    const cd = Math.hypot(cdx, cdz);
    if (cd < campMinR) {
      if (cd < 1e-6) {
        px = CAMP_OBSTACLES.campfire.x - campMinR;
        pz = CAMP_OBSTACLES.campfire.z;
      } else {
        const s = (campMinR + 1e-4) / cd;
        px = CAMP_OBSTACLES.campfire.x + cdx * s;
        pz = CAMP_OBSTACLES.campfire.z + cdz * s;
      }
    }
  }

  return [px, pz];
}

function resolveObstacleArg(
  obstacle: CampObstacleKey | CircleObstacle | EllipseObstacle
): CircleObstacle | EllipseObstacle {
  if (typeof obstacle !== 'string') return obstacle;
  switch (obstacle) {
    case 'campfire':
      return CAMP_OBSTACLES.campfire;
    case 'grill':
      return CAMP_OBSTACLES.grill;
    case 'table':
      return CAMP_OBSTACLES.table;
    case 'chair0':
      return CAMP_OBSTACLES.chairs[0];
    case 'chair1':
      return CAMP_OBSTACLES.chairs[1];
    case 'tent':
      return CAMP_OBSTACLES.tent;
    case 'stump':
      return CAMP_OBSTACLES.stump;
    case 'fallenLog':
      return CAMP_OBSTACLES.fallenLog;
    case 'pond':
      return POND_EXCLUSION;
  }
}

/**
 * Evaluates minimum center distance and minimum signed clearance (meters outside
 * obstacle boundary; >= 0 means zero overlap) across a path of XZ points.
 */
export function evaluatePathDistToObstacle(
  path: ReadonlyArray<readonly [number, number] | { x: number; z: number }>,
  obstacle: CampObstacleKey | CircleObstacle | EllipseObstacle
): PathObstacleDistResult {
  const obs = resolveObstacleArg(obstacle);
  let minCenterDist = Infinity;
  let minClearance = Infinity;
  let closestIndex = -1;

  for (let i = 0; i < path.length; i++) {
    const pt = path[i];
    const px = Array.isArray(pt) ? pt[0] : (pt as { x: number; z: number }).x;
    const pz = Array.isArray(pt) ? pt[1] : (pt as { x: number; z: number }).z;
    const dx = px - obs.x;
    const dz = pz - obs.z;
    const centerDist = Math.hypot(dx, dz);

    let clearance: number;
    if ('radius' in obs) {
      clearance = centerDist - obs.radius;
    } else {
      const rn = Math.hypot(dx / obs.rx, dz / obs.rz);
      clearance = rn < 1e-6 ? -Math.min(obs.rx, obs.rz) : centerDist * (1 - 1 / rn);
    }

    if (clearance < minClearance) {
      minClearance = clearance;
      minCenterDist = centerDist;
      closestIndex = i;
    }
  }

  return { minCenterDist, minClearance, closestIndex };
}

interface SplineSample {
  x: number;
  z: number;
  tangentYaw: number;
  arcMeters: number;
}

interface ArcSplinePath {
  readonly totalArc: number;
  readonly startX: number;
  readonly startZ: number;
  readonly endX: number;
  readonly endZ: number;
  readonly startYaw: number;
  readonly endYaw: number;
  evalAt: (sNorm: number) => SplineSample;
}

const SPLINE_LUT_STEPS = 64;

function buildCubicSplinePath(pts: ReadonlyArray<readonly [number, number]>): ArcSplinePath {
  const n = pts.length;
  const cum: number[] = [0];
  for (let i = 1; i < n; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const chordTotal = cum[n - 1] || 1;

  const sampleRaw = (u: number): [number, number] => {
    if (n <= 1) return [pts[0][0], pts[0][1]];
    const target = clamp01(u) * chordTotal;
    let seg = 0;
    while (seg < n - 2 && cum[seg + 1] < target) seg++;
    const segLen = Math.max(1e-5, cum[seg + 1] - cum[seg]);
    const s = (target - cum[seg]) / segLen;

    const p0 = pts[Math.max(0, seg - 1)];
    const p1 = pts[seg];
    const p2 = pts[seg + 1];
    const p3 = pts[Math.min(n - 1, seg + 2)];

    const d01 = Math.max(1e-4, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
    const d12 = Math.max(1e-4, Math.hypot(p2[0] - p1[0], p2[1] - p1[1]));
    const d23 = Math.max(1e-4, Math.hypot(p3[0] - p2[0], p3[1] - p2[1]));

    const m1x =
      seg === 0
        ? (p2[0] - p1[0]) * 0.75
        : 0.45 * ((p2[0] - p0[0]) / (d01 + d12)) * d12 * 1.4;
    const m1z =
      seg === 0
        ? (p2[1] - p1[1]) * 0.75
        : 0.45 * ((p2[1] - p0[1]) / (d01 + d12)) * d12 * 1.4;
    const m2x =
      seg === n - 2
        ? (p2[0] - p1[0]) * 0.75
        : 0.45 * ((p3[0] - p1[0]) / (d12 + d23)) * d12 * 1.4;
    const m2z =
      seg === n - 2
        ? (p2[1] - p1[1]) * 0.75
        : 0.45 * ((p3[1] - p1[1]) / (d12 + d23)) * d12 * 1.4;

    const s2 = s * s;
    const s3 = s2 * s;
    return [
      (2 * s3 - 3 * s2 + 1) * p1[0] +
        (s3 - 2 * s2 + s) * m1x +
        (-2 * s3 + 3 * s2) * p2[0] +
        (s3 - s2) * m2x,
      (2 * s3 - 3 * s2 + 1) * p1[1] +
        (s3 - 2 * s2 + s) * m1z +
        (-2 * s3 + 3 * s2) * p2[1] +
        (s3 - s2) * m2z,
    ];
  };

  const xs = new Float64Array(SPLINE_LUT_STEPS + 1);
  const zs = new Float64Array(SPLINE_LUT_STEPS + 1);
  const arcs = new Float64Array(SPLINE_LUT_STEPS + 1);
  let prev = sampleRaw(0);
  xs[0] = prev[0];
  zs[0] = prev[1];
  arcs[0] = 0;

  for (let i = 1; i <= SPLINE_LUT_STEPS; i++) {
    const p = sampleRaw(i / SPLINE_LUT_STEPS);
    xs[i] = p[0];
    zs[i] = p[1];
    arcs[i] = arcs[i - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
  }

  const totalArc = arcs[SPLINE_LUT_STEPS];

  const sampleAtArc = (arcQuery: number): [number, number] => {
    const targetArc = Math.max(0, Math.min(totalArc, arcQuery));
    let i = 0;
    while (i < SPLINE_LUT_STEPS - 1 && arcs[i + 1] < targetArc) i++;
    const span = Math.max(1e-6, arcs[i + 1] - arcs[i]);
    const f = (targetArc - arcs[i]) / span;
    return [xs[i] + (xs[i + 1] - xs[i]) * f, zs[i] + (zs[i + 1] - zs[i]) * f];
  };

  const evalAt = (sNorm: number): SplineSample => {
    const arcMeters = clamp01(sNorm) * totalArc;
    const [x, z] = sampleAtArc(arcMeters);
    const lookDelta = Math.min(0.7, Math.max(0.15, totalArc * 0.18));
    const backArc = Math.max(0, arcMeters - lookDelta * 0.35);
    const aheadArc = Math.min(totalArc, arcMeters + lookDelta);
    const [bx, bz] = sampleAtArc(backArc);
    const [ax, az] = sampleAtArc(aheadArc);
    const tangentYaw = yawTo(bx, bz, ax, az);
    return { x, z, tangentYaw, arcMeters };
  };

  const s0 = evalAt(0);
  const s1 = evalAt(1);

  return {
    totalArc,
    startX: xs[0],
    startZ: zs[0],
    endX: xs[SPLINE_LUT_STEPS],
    endZ: zs[SPLINE_LUT_STEPS],
    startYaw: s0.tangentYaw,
    endYaw: s1.tangentYaw,
    evalAt,
  };
}

// ── Static Campsite Coordinates ───────────────────────────────────────────────
const MAT_X = PICNIC_CENTER_X + 0.72; // 4.72
const MAT_Z = PICNIC_CENTER_Z + 0.95; // 97.45

const TABLE_X = CAMP_OBSTACLES.table.x; // 2.65
const TABLE_Z = CAMP_OBSTACLES.table.z; // 96.35
const COOLER_X = TABLE_X + 0.95; // 3.60
const COOLER_Z = TABLE_Z + 0.52; // 96.87
const BASKET_X = MAT_X - 0.55; // 4.17
const BASKET_Z = MAT_Z - 0.25; // 97.20
const SON_PACK_X = MAT_X + 0.82; // 5.54
const SON_PACK_Z = MAT_Z + 0.4; // 97.85
const SON_DROP_X = MAT_X + 1.28; // 6.00
const SON_DROP_Z = MAT_Z + 0.64; // 98.09
const SON_SHORE_X = 8.4;
const SON_SHORE_Z = 100.4;
const SON_WATCH_X = 3.15;
const SON_WATCH_Z = 98.45;
const SON_EAT_X = MAT_X + 0.56; // 5.28
const SON_EAT_Z = MAT_Z + 0.22; // 97.67

const DAUGHTER_PACK_X = TABLE_X - 0.52; // 2.13
const DAUGHTER_PACK_Z = TABLE_Z + 0.62; // 96.97
const DAUGHTER_STAND_X = 2.45;
const DAUGHTER_STAND_Z = 98.25;
const DAUGHTER_MAT_X = MAT_X - 0.08; // 4.64
const DAUGHTER_MAT_Z = MAT_Z + 0.36; // 97.81

const FATHER_GATE_X = -7.2;
const FATHER_GATE_Z = 106.35;
const FATHER_COOLER_STAND_X = 3.5;
const FATHER_COOLER_STAND_Z = 97.7;
const FATHER_BBQ_STAND_X = 3.55;
const FATHER_BBQ_STAND_Z = 97.15;

const MOTHER_DOOR_X = -6.2;
const MOTHER_DOOR_Z = 102.6;
const MOTHER_BASKET_STAND_X = 3.95;
const MOTHER_BASKET_STAND_Z = 98.05;
const MOTHER_CLEAN_STAND_X = 3.95;
const MOTHER_CLEAN_STAND_Z = 97.85;

const SON_DOOR_X = -5.9;
const SON_DOOR_Z = 104.15;
const DAUGHTER_DOOR_X = -5.5;
const DAUGHTER_DOOR_Z = 103.65;

// ── Precomputed Smooth Spline Legs ────────────────────────────────────────────
const FATHER_ARRIVE_PATH = buildCubicSplinePath([
  [FATHER_GATE_X, FATHER_GATE_Z],
  [-4.3, 105.5],
  [-2.7, 101.6],
  [-1.45, 97.65],
  [0.42, 96.72],
  [1.82, 97.68],
  [FATHER_COOLER_STAND_X, FATHER_COOLER_STAND_Z],
]);
const FATHER_BBQ_PATH = buildCubicSplinePath([
  [FATHER_COOLER_STAND_X, FATHER_COOLER_STAND_Z],
  [3.42, 97.42],
  [FATHER_BBQ_STAND_X, FATHER_BBQ_STAND_Z],
]);
const FATHER_CLEAN_PATH = buildCubicSplinePath([
  [FATHER_BBQ_STAND_X, FATHER_BBQ_STAND_Z],
  [3.42, 97.42],
  [FATHER_COOLER_STAND_X, FATHER_COOLER_STAND_Z],
]);
const FATHER_DEPART_PATH = buildCubicSplinePath([
  [FATHER_COOLER_STAND_X, FATHER_COOLER_STAND_Z],
  [1.85, 97.68],
  [1.1, 97.48],
  [0.32, 96.72],
  [-1.45, 97.65],
  [-3.6, 102.0],
  [FATHER_GATE_X - 0.35, FATHER_GATE_Z],
]);

const MOTHER_ARRIVE_PATH = buildCubicSplinePath([
  [MOTHER_DOOR_X, MOTHER_DOOR_Z],
  [-2.0, 101.2],
  [2.2, 100.8],
  [MOTHER_BASKET_STAND_X, MOTHER_BASKET_STAND_Z],
]);

const SON_ARRIVE_PATH = buildCubicSplinePath([
  [SON_DOOR_X, SON_DOOR_Z],
  [-1.5, 102.2],
  [3.2, 101.0],
  [5.8, 99.6],
  [SON_DROP_X, SON_DROP_Z],
]);
const SON_SHORE_PATH = buildCubicSplinePath([
  [SON_DROP_X, SON_DROP_Z],
  [7.2, 99.3],
  [SON_SHORE_X, SON_SHORE_Z],
]);
const SON_WATCH_PATH = buildCubicSplinePath([
  [SON_SHORE_X, SON_SHORE_Z],
  [6.8, 99.5],
  [4.6, 98.9],
  [SON_WATCH_X, SON_WATCH_Z],
]);
const SON_EAT_PATH = buildCubicSplinePath([
  [SON_WATCH_X, SON_WATCH_Z],
  [4.55, 98.58],
  [5.38, 98.25],
  [SON_EAT_X, SON_EAT_Z],
]);
const SON_PACK_PATH = buildCubicSplinePath([
  [SON_EAT_X, SON_EAT_Z],
  [5.8, 98.0],
  [SON_DROP_X, SON_DROP_Z],
]);
const SON_DEPART_PATH = buildCubicSplinePath([
  [SON_DROP_X, SON_DROP_Z],
  [5.8, 100.3],
  [2.5, 101.8],
  [-2.2, 102.8],
  [SON_DOOR_X - 0.35, SON_DOOR_Z],
]);

const DAUGHTER_ARRIVE_PATH = buildCubicSplinePath([
  [DAUGHTER_DOOR_X, DAUGHTER_DOOR_Z],
  [-2.0, 101.5],
  [1.2, 100.6],
  [2.3, 99.3],
  [DAUGHTER_STAND_X, DAUGHTER_STAND_Z],
]);
const DAUGHTER_MAT_PATH = buildCubicSplinePath([
  [DAUGHTER_STAND_X, DAUGHTER_STAND_Z],
  [3.5, 98.05],
  [DAUGHTER_MAT_X, DAUGHTER_MAT_Z],
]);
const DAUGHTER_PACK_PATH = buildCubicSplinePath([
  [DAUGHTER_MAT_X, DAUGHTER_MAT_Z],
  [3.5, 98.05],
  [DAUGHTER_STAND_X, DAUGHTER_STAND_Z],
]);
const DAUGHTER_DEPART_PATH = buildCubicSplinePath([
  [DAUGHTER_STAND_X, DAUGHTER_STAND_Z],
  [2.3, 99.5],
  [1.2, 100.6],
  [-2.0, 101.7],
  [DAUGHTER_DOOR_X - 0.35, DAUGHTER_DOOR_Z],
]);

// Cache Mother's seat paths keyed by chair0 XZ in case caller overrides chair0
let cachedChairKey = '';
let cachedMotherSeatPath: ArcSplinePath | null = null;
let cachedMotherCleanPath: ArcSplinePath | null = null;

function getMotherSeatPaths(c0x: number, c0z: number): {
  seatPath: ArcSplinePath;
  cleanPath: ArcSplinePath;
} {
  const key = `${c0x.toFixed(3)},${c0z.toFixed(3)}`;
  if (key !== cachedChairKey || !cachedMotherSeatPath || !cachedMotherCleanPath) {
    cachedChairKey = key;
    cachedMotherSeatPath = buildCubicSplinePath([
      [MOTHER_BASKET_STAND_X, MOTHER_BASKET_STAND_Z],
      [2.9, 98.7],
      [1.6, 97.9],
      [0.65, 96.8],
      [c0x, c0z],
    ]);
    cachedMotherCleanPath = buildCubicSplinePath([
      [c0x, c0z],
      [1.12, 97.15],
      [0.85, 97.48],
      [1.55, 98.25],
      [2.9, 99.1],
      [MOTHER_CLEAN_STAND_X, MOTHER_CLEAN_STAND_Z],
    ]);
  }
  return { seatPath: cachedMotherSeatPath, cleanPath: cachedMotherCleanPath };
}

const MOTHER_DEPART_PATH = buildCubicSplinePath([
  [MOTHER_CLEAN_STAND_X, MOTHER_CLEAN_STAND_Z],
  [3.0, 99.8],
  [0.2, 100.9],
  [-3.0, 101.4],
  [MOTHER_DOOR_X - 0.35, MOTHER_DOOR_Z],
]);

interface GaitResult {
  x: number;
  z: number;
  lookX: number;
  lookZ: number;
  pose: HumanPoseMode;
  reach: number;
  stridePhase: number;
  carryProp: boolean;
}

function yawToLookPoint(x: number, z: number, yaw: number): [number, number] {
  return [x + Math.sin(yaw) * 2.5, z + Math.cos(yaw) * 2.5];
}

function blendLookDuringLeg(
  u: number,
  tangentYaw: number,
  startYaw: number,
  endYaw: number
): number {
  let yaw = tangentYaw;
  if (u < 0.28) {
    yaw = lerpAngle(startYaw, tangentYaw, smooth(u / 0.28));
  }
  if (u > 0.7) {
    yaw = lerpAngle(yaw, endYaw, smooth((u - 0.7) / 0.3));
  }
  return yaw;
}

function evaluateFather(t: number, story: CinematicStoryState): GaitResult {
  const STRIDE_PER_M = 2.1;
  const coolerYaw = yawTo(FATHER_COOLER_STAND_X, FATHER_COOLER_STAND_Z, COOLER_X, COOLER_Z);
  const grillYaw = yawTo(
    FATHER_BBQ_STAND_X,
    FATHER_BBQ_STAND_Z,
    CAMP_OBSTACLES.grill.x,
    CAMP_OBSTACLES.grill.z
  );
  const gateExitYaw = FATHER_ARRIVE_PATH.startYaw;
  const gateBoardYaw = yawTo(FATHER_GATE_X, FATHER_GATE_Z, -8.8, FATHER_GATE_Z);

  let phase = 0;
  let x = FATHER_GATE_X;
  let z = FATHER_GATE_Z;
  let yaw = gateExitYaw;
  let pose: HumanPoseMode = 'carry_walk';
  let reach = 0;
  let dockBlend = 0;

  if (t < 35.0 || story.setupStageT <= 0) {
    phase += Math.max(0, t - 34.4) * 0.2;
    pose = 'idle_watch';
  } else if (t < 43.2) {
    const rawU = (t - 35.0) / 8.2;
    const s = FATHER_ARRIVE_PATH.evalAt(easeTrapezoid(rawU, 0.14));
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, gateExitYaw, coolerYaw);
    phase += 0.12 + s.arcMeters * STRIDE_PER_M;
    pose = 'carry_walk';
  } else if (t < 44.8) {
    const legA = FATHER_ARRIVE_PATH.totalArc * STRIDE_PER_M;
    const localT = t - 43.2;
    x = FATHER_COOLER_STAND_X;
    z = FATHER_COOLER_STAND_Z;
    yaw = coolerYaw;
    pose = 'cleanup_reach';
    reach = 0.25 + 0.55 * Math.sin(clamp01(localT / 1.4) * Math.PI);
    phase += 0.12 + legA + localT;
  } else if (t < 47.0) {
    const legA = FATHER_ARRIVE_PATH.totalArc * STRIDE_PER_M + 1.6;
    const rawU = (t - 44.8) / 2.2;
    const u = easeTrapezoid(rawU, 0.2);
    const s = FATHER_BBQ_PATH.evalAt(u);
    x = s.x;
    z = s.z;
    dockBlend = u;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, coolerYaw, grillYaw);
    phase += 0.12 + legA + s.arcMeters * STRIDE_PER_M;
    pose = rawU < 0.94 ? 'walk' : 'tend_bbq';
  } else if (t < 60.5) {
    const legB =
      (FATHER_ARRIVE_PATH.totalArc + FATHER_BBQ_PATH.totalArc) * STRIDE_PER_M + 1.6;
    x = FATHER_BBQ_STAND_X;
    z = FATHER_BBQ_STAND_Z;
    dockBlend = 1;
    yaw = grillYaw;
    pose = 'tend_bbq';
    phase += 0.12 + legB + (t - 47.0);
  } else if (t < 62.0) {
    const legB =
      (FATHER_ARRIVE_PATH.totalArc + FATHER_BBQ_PATH.totalArc) * STRIDE_PER_M + 1.6 + 13.5;
    const rawU = (t - 60.5) / 1.5;
    const u = easeTrapezoid(rawU, 0.2);
    const s = FATHER_CLEAN_PATH.evalAt(u);
    x = s.x;
    z = s.z;
    dockBlend = 1 - u;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, grillYaw, coolerYaw);
    phase += 0.12 + legB + s.arcMeters * STRIDE_PER_M;
    pose = 'walk';
  } else if (t < 69.1) {
    const legC =
      (FATHER_ARRIVE_PATH.totalArc +
        FATHER_BBQ_PATH.totalArc +
        FATHER_CLEAN_PATH.totalArc) *
        STRIDE_PER_M +
      15.1;
    const localT = t - 62.0;
    x = FATHER_COOLER_STAND_X;
    z = FATHER_COOLER_STAND_Z;
    yaw = coolerYaw;
    pose = 'cleanup_reach';
    reach = 0.35 + 0.45 * Math.sin(clamp01(localT / 7.1) * Math.PI);
    phase += 0.12 + legC + localT;
  } else {
    const legC =
      (FATHER_ARRIVE_PATH.totalArc +
        FATHER_BBQ_PATH.totalArc +
        FATHER_CLEAN_PATH.totalArc) *
        STRIDE_PER_M +
      22.2;
    const rawU = (t - 69.1) / 5.2;
    const u = easeTrapezoid(rawU, 0.12);
    const s = FATHER_DEPART_PATH.evalAt(u);
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, coolerYaw, gateBoardYaw);
    phase += 0.12 + legC + s.arcMeters * STRIDE_PER_M;
    pose = 'carry_walk';
  }

  const [cx, cz] = resolveCampCollisions(x, z, 0.28 * (1 - dockBlend) + 0.02 * dockBlend, false);
  const [lookX, lookZ] = yawToLookPoint(cx, cz, yaw);
  const carryProp = (t >= 34.4 && t < 43.4) || (t >= 69.5 && t < 73.85);
  return { x: cx, z: cz, lookX, lookZ, pose, reach, stridePhase: phase, carryProp };
}

function evaluateMother(
  t: number,
  story: CinematicStoryState,
  chair0: [number, number, number]
): GaitResult {
  const STRIDE_PER_M = 2.1;
  const c0x = chair0[0];
  const c0z = chair0[2];
  const { seatPath, cleanPath } = getMotherSeatPaths(c0x, c0z);

  const doorExitYaw = MOTHER_ARRIVE_PATH.startYaw;
  const basketYaw = yawTo(MOTHER_BASKET_STAND_X, MOTHER_BASKET_STAND_Z, BASKET_X, BASKET_Z);
  const tableYaw = yawTo(c0x, c0z, TABLE_X, TABLE_Z);
  const cleanBasketYaw = yawTo(MOTHER_CLEAN_STAND_X, MOTHER_CLEAN_STAND_Z, BASKET_X, BASKET_Z);
  const doorBoardYaw = yawTo(MOTHER_DOOR_X, MOTHER_DOOR_Z, -8.8, 103.5);

  let phase = 0.15;
  let x = MOTHER_DOOR_X;
  let z = MOTHER_DOOR_Z;
  let yaw = doorExitYaw;
  let pose: HumanPoseMode = 'idle_watch';
  let reach = 0;
  let dockBlend = 0;

  if (t < 35.8 || story.setupStageT <= 0) {
    phase += Math.max(0, t - 34.4) * 0.2;
    pose = 'idle_watch';
  } else if (t < 41.0) {
    const rawU = (t - 35.8) / 5.2;
    const s = MOTHER_ARRIVE_PATH.evalAt(easeTrapezoid(rawU, 0.14));
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, doorExitYaw, basketYaw);
    phase += 0.28 + s.arcMeters * STRIDE_PER_M;
    pose = 'carry_walk';
  } else if (t < 41.6) {
    const legA = MOTHER_ARRIVE_PATH.totalArc * STRIDE_PER_M;
    const localT = t - 41.0;
    x = MOTHER_BASKET_STAND_X;
    z = MOTHER_BASKET_STAND_Z;
    yaw = basketYaw;
    pose = 'cleanup_reach';
    reach = 0.7;
    phase += 0.28 + legA + localT;
  } else if (t < 44.0) {
    const legA = MOTHER_ARRIVE_PATH.totalArc * STRIDE_PER_M + 0.6;
    const rawU = (t - 41.6) / 2.4;
    const u = easeTrapezoid(rawU, 0.18);
    const s = seatPath.evalAt(u);
    x = s.x;
    z = s.z;
    dockBlend = smooth(clamp01((u - 0.65) / 0.35));
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, basketYaw, tableYaw);
    phase += 0.28 + legA + s.arcMeters * STRIDE_PER_M;
    pose = rawU < 0.96 ? 'walk' : 'eat_sit';
  } else if (t < 64.8) {
    const legB = (MOTHER_ARRIVE_PATH.totalArc + seatPath.totalArc) * STRIDE_PER_M + 0.6;
    x = c0x;
    z = c0z;
    dockBlend = 1;
    yaw = tableYaw;
    pose = 'eat_sit';
    phase += 0.28 + legB + (t - 44.0);
  } else if (t < 68.0) {
    const legB = (MOTHER_ARRIVE_PATH.totalArc + seatPath.totalArc) * STRIDE_PER_M + 21.4;
    const rawU = (t - 64.8) / 3.2;
    const u = easeTrapezoid(rawU, 0.18);
    const s = cleanPath.evalAt(u);
    x = s.x;
    z = s.z;
    dockBlend = smooth(clamp01(1 - u / 0.35));
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, tableYaw, cleanBasketYaw);
    phase += 0.28 + legB + s.arcMeters * STRIDE_PER_M;
    pose = 'walk';
  } else if (t < 69.5) {
    const legC =
      (MOTHER_ARRIVE_PATH.totalArc + seatPath.totalArc + cleanPath.totalArc) * STRIDE_PER_M +
      21.4;
    x = MOTHER_CLEAN_STAND_X;
    z = MOTHER_CLEAN_STAND_Z;
    yaw = cleanBasketYaw;
    pose = 'cleanup_reach';
    reach = 0.72;
    phase += 0.28 + legC + (t - 68.0);
  } else {
    const legC =
      (MOTHER_ARRIVE_PATH.totalArc + seatPath.totalArc + cleanPath.totalArc) * STRIDE_PER_M +
      22.9;
    const rawU = (t - 69.5) / 4.7;
    const u = easeTrapezoid(rawU, 0.12);
    const s = MOTHER_DEPART_PATH.evalAt(u);
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, cleanBasketYaw, doorBoardYaw);
    phase += 0.28 + legC + s.arcMeters * STRIDE_PER_M;
    pose = 'carry_walk';
  }

  const [cx, cz] = resolveCampCollisions(x, z, 0.28 * (1 - dockBlend), dockBlend > 0.15);
  const [lookX, lookZ] = yawToLookPoint(cx, cz, yaw);
  const carryProp = (t >= 34.4 && t < 41.3) || (t >= 69.6 && t < 73.85);
  return { x: cx, z: cz, lookX, lookZ, pose, reach, stridePhase: phase, carryProp };
}

function evaluateSon(t: number, story: CinematicStoryState): GaitResult {
  const STRIDE_PER_M = 2.1;
  const doorExitYaw = SON_ARRIVE_PATH.startYaw;
  const packYaw = yawTo(SON_DROP_X, SON_DROP_Z, SON_PACK_X, SON_PACK_Z);
  const pondYaw = yawTo(SON_SHORE_X, SON_SHORE_Z, POND_EXCLUSION.x, POND_EXCLUSION.z);
  const campfireYaw = yawTo(
    SON_WATCH_X,
    SON_WATCH_Z,
    CAMP_OBSTACLES.campfire.x,
    CAMP_OBSTACLES.campfire.z
  );
  const matYaw = yawTo(SON_EAT_X, SON_EAT_Z, MAT_X, MAT_Z - 0.15);
  const doorBoardYaw = yawTo(SON_DOOR_X, SON_DOOR_Z, -8.8, 103.5);

  let phase = 0.25;
  let x = SON_DOOR_X;
  let z = SON_DOOR_Z;
  let yaw = doorExitYaw;
  let pose: HumanPoseMode = 'idle_watch';
  let reach = 0;
  let dockBlend = 0;

  if (t < 37.6 || story.setupStageT <= 0) {
    phase += Math.max(0, t - 34.4) * 0.2;
    pose = 'idle_watch';
  } else if (t < 43.8) {
    const rawU = (t - 37.6) / 6.2;
    const s = SON_ARRIVE_PATH.evalAt(easeTrapezoid(rawU, 0.14));
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, doorExitYaw, packYaw);
    phase += 0.64 + s.arcMeters * STRIDE_PER_M;
    pose = 'walk';
  } else if (t < 45.2) {
    const legA = SON_ARRIVE_PATH.totalArc * STRIDE_PER_M;
    x = SON_DROP_X;
    z = SON_DROP_Z;
    yaw = packYaw;
    pose = 'cleanup_reach';
    reach = 0.58;
    phase += 0.64 + legA + (t - 43.8);
  } else if (t < 47.4) {
    const legA = SON_ARRIVE_PATH.totalArc * STRIDE_PER_M + 1.4;
    const rawU = (t - 45.2) / 2.2;
    const s = SON_SHORE_PATH.evalAt(easeTrapezoid(rawU, 0.18));
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, packYaw, pondYaw);
    phase += 0.64 + legA + s.arcMeters * STRIDE_PER_M;
    pose = 'walk';
  } else if (t < 50.2) {
    const legB = (SON_ARRIVE_PATH.totalArc + SON_SHORE_PATH.totalArc) * STRIDE_PER_M + 1.4;
    x = SON_SHORE_X;
    z = SON_SHORE_Z;
    yaw = pondYaw;
    pose = 'inspect';
    phase += 0.64 + legB + (t - 47.4);
  } else if (t < 53.2) {
    const legB = (SON_ARRIVE_PATH.totalArc + SON_SHORE_PATH.totalArc) * STRIDE_PER_M + 4.2;
    const rawU = (t - 50.2) / 3.0;
    const s = SON_WATCH_PATH.evalAt(easeTrapezoid(rawU, 0.16));
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, pondYaw, campfireYaw);
    phase += 0.64 + legB + s.arcMeters * STRIDE_PER_M;
    pose = 'walk';
  } else if (t < 55.8) {
    const legC =
      (SON_ARRIVE_PATH.totalArc + SON_SHORE_PATH.totalArc + SON_WATCH_PATH.totalArc) *
        STRIDE_PER_M +
      4.2;
    x = SON_WATCH_X;
    z = SON_WATCH_Z;
    yaw = campfireYaw;
    pose = 'idle_watch';
    phase += 0.64 + legC + (t - 53.2);
  } else if (t < 57.8) {
    const legC =
      (SON_ARRIVE_PATH.totalArc + SON_SHORE_PATH.totalArc + SON_WATCH_PATH.totalArc) *
        STRIDE_PER_M +
      6.8;
    const rawU = (t - 55.8) / 2.0;
    const u = easeTrapezoid(rawU, 0.2);
    const s = SON_EAT_PATH.evalAt(u);
    x = s.x;
    z = s.z;
    dockBlend = smooth(clamp01((u - 0.5) / 0.5));
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, campfireYaw, matYaw);
    phase += 0.64 + legC + s.arcMeters * STRIDE_PER_M;
    pose = rawU < 0.96 ? 'walk' : 'eat_sit_mat';
  } else if (t < 60.8) {
    const legD =
      (SON_ARRIVE_PATH.totalArc +
        SON_SHORE_PATH.totalArc +
        SON_WATCH_PATH.totalArc +
        SON_EAT_PATH.totalArc) *
        STRIDE_PER_M +
      6.8;
    x = SON_EAT_X;
    z = SON_EAT_Z;
    dockBlend = 1;
    yaw = matYaw;
    pose = 'eat_sit_mat';
    phase += 0.64 + legD + (t - 57.8);
  } else if (t < 62.8) {
    const legD =
      (SON_ARRIVE_PATH.totalArc +
        SON_SHORE_PATH.totalArc +
        SON_WATCH_PATH.totalArc +
        SON_EAT_PATH.totalArc) *
        STRIDE_PER_M +
      9.8;
    const rawU = (t - 60.8) / 2.0;
    const u = easeTrapezoid(rawU, 0.2);
    const s = SON_PACK_PATH.evalAt(u);
    x = s.x;
    z = s.z;
    dockBlend = smooth(clamp01(1 - u / 0.5));
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, matYaw, packYaw);
    phase += 0.64 + legD + s.arcMeters * STRIDE_PER_M;
    pose = 'walk';
  } else if (t < 69.5) {
    const legE =
      (SON_ARRIVE_PATH.totalArc +
        SON_SHORE_PATH.totalArc +
        SON_WATCH_PATH.totalArc +
        SON_EAT_PATH.totalArc +
        SON_PACK_PATH.totalArc) *
        STRIDE_PER_M +
      9.8;
    x = SON_DROP_X;
    z = SON_DROP_Z;
    yaw = packYaw;
    pose = 'cleanup_reach';
    reach = 0.78;
    phase += 0.64 + legE + (t - 62.8);
  } else {
    const legE =
      (SON_ARRIVE_PATH.totalArc +
        SON_SHORE_PATH.totalArc +
        SON_WATCH_PATH.totalArc +
        SON_EAT_PATH.totalArc +
        SON_PACK_PATH.totalArc) *
        STRIDE_PER_M +
      16.5;
    const rawU = (t - 69.5) / 4.7;
    const u = easeTrapezoid(rawU, 0.12);
    const s = SON_DEPART_PATH.evalAt(u);
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, packYaw, doorBoardYaw);
    phase += 0.64 + legE + s.arcMeters * STRIDE_PER_M;
    pose = 'walk';
  }

  const [cx, cz] = resolveCampCollisions(x, z, 0.28 * (1 - dockBlend) + 0.05 * dockBlend, false);
  const [lookX, lookZ] = yawToLookPoint(cx, cz, yaw);
  const carryProp = (t >= 34.4 && t < 44.3) || (t >= 69.6 && t < 73.85);
  return { x: cx, z: cz, lookX, lookZ, pose, reach, stridePhase: phase, carryProp };
}

function evaluateDaughter(t: number, story: CinematicStoryState): GaitResult {
  const STRIDE_PER_M = 2.1;
  const doorExitYaw = DAUGHTER_ARRIVE_PATH.startYaw;
  const packYaw = yawTo(DAUGHTER_STAND_X, DAUGHTER_STAND_Z, DAUGHTER_PACK_X, DAUGHTER_PACK_Z);
  const matYaw = yawTo(DAUGHTER_MAT_X, DAUGHTER_MAT_Z, MAT_X, MAT_Z - 0.2);
  const doorBoardYaw = yawTo(DAUGHTER_DOOR_X, DAUGHTER_DOOR_Z, -8.8, 103.5);

  let phase = 0.35;
  let x = DAUGHTER_DOOR_X;
  let z = DAUGHTER_DOOR_Z;
  let yaw = doorExitYaw;
  let pose: HumanPoseMode = 'idle_watch';
  let reach = 0;

  if (t < 39.2 || story.setupStageT <= 0) {
    phase += Math.max(0, t - 34.4) * 0.2;
    pose = 'idle_watch';
  } else if (t < 43.8) {
    const rawU = (t - 39.2) / 4.6;
    const s = DAUGHTER_ARRIVE_PATH.evalAt(easeTrapezoid(rawU, 0.14));
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, doorExitYaw, packYaw);
    phase += 0.96 + s.arcMeters * STRIDE_PER_M;
    pose = 'walk';
  } else if (t < 44.2) {
    const legA = DAUGHTER_ARRIVE_PATH.totalArc * STRIDE_PER_M;
    x = DAUGHTER_STAND_X;
    z = DAUGHTER_STAND_Z;
    yaw = packYaw;
    pose = 'cleanup_reach';
    reach = 0.62;
    phase += 0.96 + legA + (t - 43.8);
  } else if (t < 45.8) {
    const legA = DAUGHTER_ARRIVE_PATH.totalArc * STRIDE_PER_M + 0.4;
    const rawU = (t - 44.2) / 1.6;
    const s = DAUGHTER_MAT_PATH.evalAt(easeTrapezoid(rawU, 0.18));
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, packYaw, matYaw);
    phase += 0.96 + legA + s.arcMeters * STRIDE_PER_M;
    pose = rawU < 0.96 ? 'walk' : 'eat_sit_mat';
  } else if (t < 61.6) {
    const legB =
      (DAUGHTER_ARRIVE_PATH.totalArc + DAUGHTER_MAT_PATH.totalArc) * STRIDE_PER_M + 0.4;
    x = DAUGHTER_MAT_X;
    z = DAUGHTER_MAT_Z;
    yaw = matYaw;
    pose = 'eat_sit_mat';
    phase += 0.96 + legB + (t - 45.8);
  } else if (t < 64.0) {
    const legB =
      (DAUGHTER_ARRIVE_PATH.totalArc + DAUGHTER_MAT_PATH.totalArc) * STRIDE_PER_M + 16.2;
    const rawU = (t - 61.6) / 2.4;
    const s = DAUGHTER_PACK_PATH.evalAt(easeTrapezoid(rawU, 0.18));
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, matYaw, packYaw);
    phase += 0.96 + legB + s.arcMeters * STRIDE_PER_M;
    pose = 'walk';
  } else if (t < 69.0) {
    const legC =
      (DAUGHTER_ARRIVE_PATH.totalArc +
        DAUGHTER_MAT_PATH.totalArc +
        DAUGHTER_PACK_PATH.totalArc) *
        STRIDE_PER_M +
      16.2;
    x = DAUGHTER_STAND_X;
    z = DAUGHTER_STAND_Z;
    yaw = packYaw;
    pose = 'cleanup_reach';
    reach = 0.74;
    phase += 0.96 + legC + (t - 64.0);
  } else {
    const legC =
      (DAUGHTER_ARRIVE_PATH.totalArc +
        DAUGHTER_MAT_PATH.totalArc +
        DAUGHTER_PACK_PATH.totalArc) *
        STRIDE_PER_M +
      21.2;
    const rawU = (t - 69.0) / 5.2;
    const u = easeTrapezoid(rawU, 0.12);
    const s = DAUGHTER_DEPART_PATH.evalAt(u);
    x = s.x;
    z = s.z;
    yaw = blendLookDuringLeg(rawU, s.tangentYaw, packYaw, doorBoardYaw);
    phase += 0.96 + legC + s.arcMeters * STRIDE_PER_M;
    pose = 'walk';
  }

  const [cx, cz] = resolveCampCollisions(x, z, 0.28, false);
  const [lookX, lookZ] = yawToLookPoint(cx, cz, yaw);
  const carryProp = (t >= 34.4 && t < 43.9) || (t >= 69.6 && t < 73.85);
  return { x: cx, z: cz, lookX, lookZ, pose, reach, stridePhase: phase, carryProp };
}

export function evaluateFamilyNavigation(
  tSec: number,
  story: CinematicStoryState,
  chair0: [number, number, number]
): Record<FamilyRole, CharacterNavState> {
  const t = Math.max(34.4, Math.min(74.5, tSec));
  return {
    father: evaluateFather(t, story),
    mother: evaluateMother(t, story, chair0),
    son: evaluateSon(t, story),
    daughter: evaluateDaughter(t, story),
  };
}
