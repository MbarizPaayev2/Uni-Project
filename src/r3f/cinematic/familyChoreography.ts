// ============================================================
// Family Choreography (Acts 2–3)
// Stateless: everything is a pure function of film time, so seeking works.
//
//   23.6–32.0  family rides in the SUV
//   32.3–43.6  doors open, everybody climbs out, parents unload the trunk
//   43.6–50.4  parents raise the tent, children lay out the picnic cloth
//   50.4–60.0  picnic beside the river
//   60.0–64.2  plates & bottles go into the basket, by hand
//   64.2–68.6  tent comes down, cloth is folded between two people
//   68.6–76.2  gear goes back into the trunk, everybody gets in
//
// Every carried object is either resting somewhere or held in a real hand.
// ============================================================

import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import type { HumanPoseMode } from './assets/humanModels';
import {
  CAMPFIRE_POS,
  CUT_CAMP,
  CUT_FOLD,
  CUT_LOAD,
  CUT_PACK,
  CUT_PICNIC,
  PICNIC_CENTER_X,
  PICNIC_CENTER_Z,
  SUV_PARKED_POS,
} from './timeline';

export type FamilyRole = 'father' | 'mother' | 'son' | 'daughter';
export type Vec3 = [number, number, number];
export interface HandTargets {
  r?: Vec3 | null;
  l?: Vec3 | null;
}

/** One fully resolved body state; `seated` frames are expressed in SUV-local space. */
export interface ActorFrame {
  x: number;
  y: number;
  z: number;
  yaw: number;
  seated: boolean;
  pose: HumanPoseMode;
  phase: number;
  rawPhase: boolean;
  reach: number;
  gait: number;
  speedMps: number;
  hands: HandTargets | null;
}

export interface ActorState {
  frame: ActorFrame;
  /** Pose being blended out of (null once the transition has finished). */
  from: ActorFrame | null;
  blend: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};
export const ramp = (a: number, b: number, t: number) => smooth((t - a) / (b - a));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
const lerpAngle = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const yawTo = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(tx - fx, tz - fz);

// ── Parked SUV frame (+Z forward, +X = driver side) ───────────────────────────
/** Heading of the reverse-curve tangent at the parking spot. */
export const PARKED_YAW = 2.84282;
const PC = Math.cos(PARKED_YAW);
const PS = Math.sin(PARKED_YAW);
const CAR_Y = SUV_PARKED_POS[1];

export function carToWorld(lx: number, ly: number, lz: number): Vec3 {
  return [
    SUV_PARKED_POS[0] + lx * PC + lz * PS,
    CAR_Y + ly,
    SUV_PARKED_POS[2] - lx * PS + lz * PC,
  ];
}

interface SeatSpec {
  side: 1 | -1;
  x: number;
  z: number;
  /** Root height that puts the hips on the cushion. */
  lift: number;
  /** Standing spot just outside the opened door. */
  outZ: number;
}

const SEATS: Record<FamilyRole, SeatSpec> = {
  father: { side: 1, x: 0.4, z: 0.02, lift: 0.17, outZ: 0.02 },
  mother: { side: -1, x: -0.4, z: 0.02, lift: 0.3, outZ: 0.02 },
  daughter: { side: 1, x: 0.4, z: -0.7, lift: 0.37, outZ: -0.98 },
  son: { side: -1, x: -0.4, z: -0.7, lift: 0.33, outZ: -0.98 },
};
const OUT_X = 1.52;

// ── Doors & tailgate ──────────────────────────────────────────────────────────
const DOOR_TIMES: Record<FamilyRole, { open1: number; close1: number; open2: number; close2: number }> = {
  father: { open1: 32.3, close1: 35.2, open2: 73.3, close2: 75.3 },
  mother: { open1: 32.5, close1: 35.4, open2: 72.7, close2: 74.7 },
  son: { open1: 32.8, close1: 35.7, open2: 70.1, close2: 72.2 },
  daughter: { open1: 32.9, close1: 35.8, open2: 70.5, close2: 72.6 },
};

export const DOOR_MAX_RAD = 1.15;
export const TAILGATE_MAX_RAD = 1.5;

export function doorOpenT(role: FamilyRole, t: number): number {
  const d = DOOR_TIMES[role];
  return (
    ramp(d.open1, d.open1 + 0.8, t) * (1 - ramp(d.close1, d.close1 + 0.6, t)) +
    ramp(d.open2, d.open2 + 0.6, t) * (1 - ramp(d.close2, d.close2 + 0.6, t))
  );
}

export function tailgateOpenT(t: number): number {
  return (
    ramp(37.9, 38.8, t) * (1 - ramp(41.2, 42.5, t)) +
    ramp(68.7, 69.8, t) * (1 - ramp(72.3, 73.6, t))
  );
}

/** World position of the free edge of a door, where a hand pushes it. */
function doorEdge(role: FamilyRole, t: number, y = 0.98): Vec3 {
  const s = SEATS[role];
  const pivotZ = s.z > -0.3 ? 0.86 : -0.05;
  const a = doorOpenT(role, t) * DOOR_MAX_RAD;
  return carToWorld(s.side * (0.93 + Math.sin(a) * 0.82), y, pivotZ - Math.cos(a) * 0.82);
}

/** Lower lip of the tailgate (hinge at y 1.57, z -1.84). */
function tailgateEdge(t: number, lx: number): Vec3 {
  const a = tailgateOpenT(t) * TAILGATE_MAX_RAD;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return carToWorld(lx, 1.57 - 0.93 * c + 0.36 * s, -1.84 - 0.36 * c - 0.93 * s);
}

// ── Cargo resting places ──────────────────────────────────────────────────────
export type CargoId =
  | 'cooler'
  | 'basket'
  | 'tentBag'
  | 'blanketRoll'
  | 'packSon'
  | 'packDaughter'
  | 'trash';

interface CargoSpec {
  /** Wrist height above the object's origin while it is held. */
  grip: number;
  trunk?: Vec3;
  trunkYaw?: number;
}

export const CARGO: Record<CargoId, CargoSpec> = {
  cooler: { grip: 0.45, trunk: [0.34, 0.57, -1.93], trunkYaw: Math.PI / 2 },
  tentBag: { grip: 0.26, trunk: [0.34, 0.97, -1.8], trunkYaw: Math.PI / 2 },
  basket: { grip: 0.48, trunk: [-0.36, 0.57, -1.96], trunkYaw: 0 },
  blanketRoll: { grip: 0.28, trunk: [0.0, 0.57, -1.87], trunkYaw: Math.PI / 2 },
  packSon: { grip: 0.52 },
  packDaughter: { grip: 0.44 },
  trash: { grip: 0.44, trunk: [0.0, 0.57, -1.4], trunkYaw: 0.4 },
};

const trunkGrip = (id: CargoId): Vec3 => {
  const c = CARGO[id];
  const p = c.trunk as Vec3;
  return carToWorld(p[0], p[1] + c.grip, p[2]);
};

const COOLER_HOME: [number, number] = [2.95, 97.74];
const BASKET_SIDE: [number, number] = [3.35, 98.72];
const BASKET_MAT: [number, number] = [PICNIC_CENTER_X + 0.17, PICNIC_CENTER_Z + 0.7];
const PACK_SON_HOME: [number, number] = [2.7, 99.2];
const PACK_DAUGHTER_HOME: [number, number] = [3.12, 99.5];

export type CargoPlacement =
  | { kind: 'hidden' }
  | { kind: 'car'; pos: Vec3; yaw: number }
  | { kind: 'ground'; x: number; z: number; yaw: number }
  | { kind: 'hand'; role: FamilyRole; hand: 'r' | 'l'; from?: Vec3; fromYaw?: number; blend: number; settle?: Vec3; settleYaw?: number; settleT?: number };

const GRAB = {
  tentBag: 39.35,
  basket: 39.45,
  cooler: 40.0,
  blanketRoll: 40.0,
} as const;
const STOW = {
  cooler: 71.0,
  basket: 70.9,
  tentBag: 71.7,
  blanketRoll: 71.4,
} as const;
const CARRY: Record<keyof typeof GRAB, { role: FamilyRole; hand: 'r' | 'l' }> = {
  cooler: { role: 'father', hand: 'r' },
  tentBag: { role: 'father', hand: 'l' },
  basket: { role: 'mother', hand: 'r' },
  blanketRoll: { role: 'mother', hand: 'l' },
};

export function evaluateCargo(id: CargoId, t: number): CargoPlacement {
  if (id === 'trash') {
    if (t >= CUT_PICNIC && t < CUT_PACK) return { kind: 'hidden' };
    if (t >= CUT_PACK && t < CUT_LOAD) return { kind: 'ground', x: 6.75, z: 98.35, yaw: 0.3 };
    if (t >= CUT_LOAD) return { kind: 'car', pos: CARGO.trash.trunk as Vec3, yaw: 0.4 };
    return { kind: 'hidden' };
  }

  if (id === 'packSon' || id === 'packDaughter') {
    const role: FamilyRole = id === 'packSon' ? 'son' : 'daughter';
    const s = SEATS[role];
    const lap: CargoPlacement = { kind: 'car', pos: [s.x, 0.76, -0.41], yaw: 0 };
    const tOut = DOOR_TIMES[role].open1 + 0.9;
    const tIn = DOOR_TIMES[role].close2 - 0.15;
    const home = id === 'packSon' ? PACK_SON_HOME : PACK_DAUGHTER_HOME;
    if (t < tOut) return lap;
    if (t < CUT_CAMP)
      return { kind: 'hand', role, hand: 'r', from: lap.pos, fromYaw: 0, blend: ramp(tOut, tOut + 0.5, t) };
    if (t < CUT_LOAD) return { kind: 'ground', x: home[0], z: home[1], yaw: id === 'packSon' ? -0.65 : 0.45 };
    if (t < tIn)
      return { kind: 'hand', role, hand: 'r', from: lap.pos, fromYaw: 0, blend: 1 - ramp(tIn - 0.5, tIn, t) };
    return lap;
  }

  const spec = CARGO[id];
  const trunk = spec.trunk as Vec3;
  const trunkYaw = spec.trunkYaw ?? 0;
  const inTrunk: CargoPlacement = { kind: 'car', pos: trunk, yaw: trunkYaw };
  const key = id as keyof typeof GRAB;
  const who = CARRY[key];
  if (t < GRAB[key]) return inTrunk;
  if (t < CUT_CAMP)
    return {
      kind: 'hand', ...who, from: trunk, fromYaw: trunkYaw,
      blend: ramp(GRAB[key], GRAB[key] + 0.35, t),
    };
  if (t < CUT_LOAD) {
    if (id === 'cooler') return { kind: 'ground', x: COOLER_HOME[0], z: COOLER_HOME[1], yaw: 0.3 };
    if (id === 'basket') {
      const onMat = t >= CUT_PICNIC && t < CUT_FOLD;
      const p = onMat ? BASKET_MAT : BASKET_SIDE;
      return { kind: 'ground', x: p[0], z: p[1], yaw: onMat ? 0.1 : 0.5 };
    }
    return { kind: 'hidden' };
  }
  if (t < STOW[key])
    return {
      kind: 'hand', ...who, from: trunk, fromYaw: trunkYaw,
      blend: 1 - ramp(STOW[key] - 0.35, STOW[key], t),
    };
  return inTrunk;
}

// ── Tent ──────────────────────────────────────────────────────────────────────
export const TENT_X = PICNIC_CENTER_X - 3.6;
export const TENT_Z = PICNIC_CENTER_Z + 2.4;
export const TENT_YAW = 0.65;

export interface TentState {
  visible: boolean;
  /** 0 = poles flat on the ground, 1 = fully arched. */
  poles: number;
  fabric: number;
}

export function evaluateTent(t: number): TentState {
  const up = (shift: number) =>
    ramp(44.4 + shift, 48.3 + shift, t) * (1 - ramp(64.9 - shift, 67.7 - shift, t));
  return {
    visible: t >= CUT_CAMP && t < CUT_LOAD,
    poles: up(0),
    fabric: up(0.28),
  };
}

const tentPoint = (lx: number, ly: number, lz: number): Vec3 => {
  const c = Math.cos(TENT_YAW);
  const s = Math.sin(TENT_YAW);
  return [
    TENT_X + lx * c + lz * s,
    sampleTerrainHeight(TENT_X, TENT_Z) + ly,
    TENT_Z - lx * s + lz * c,
  ];
};

const tentHands = (side: 1 | -1) => (t: number): HandTargets => {
  const p = evaluateTent(t).poles;
  const x = side * mix(1.16, 0.92, p);
  const y = mix(0.07, 0.8, p);
  return { r: tentPoint(x, y, side * 0.24), l: tentPoint(x, y, side * -0.24) };
};

/** Kneeling & pushing the tent pegs into the ground at the corner. */
const pegHands = (side: 1 | -1) => (t: number): HandTargets => {
  const tap = Math.max(0, Math.sin(t * 7.5)) * 0.12;
  return { r: tentPoint(side * 1.64, 0.16 + tap, side * 0.14), l: tentPoint(side * 1.64, 0.12, side * -0.06) };
};

// ── Picnic cloth ──────────────────────────────────────────────────────────────
export const CLOTH_X = PICNIC_CENTER_X + 0.72;
export const CLOTH_Z = PICNIC_CENTER_Z + 0.95;
export const CLOTH_HALF = 0.925;
const CLOTH_LEN = CLOTH_HALF * 2;

export interface ClothState {
  visible: boolean;
  /** true while the cloth simply lies on the grass. */
  flat: boolean;
  zA: number; // −z end (daughter)
  zB: number; // +z end (son / mother)
  hA: number;
  hB: number;
  sag: number;
  gather: number;
}

export function evaluateCloth(t: number): ClothState {
  const base: ClothState = {
    visible: t >= CUT_CAMP && t < CUT_LOAD,
    flat: true,
    zA: CLOTH_Z - CLOTH_HALF,
    zB: CLOTH_Z + CLOTH_HALF,
    hA: 0.05,
    hB: 0.05,
    sag: 0,
    gather: 0,
  };
  if (!base.visible) return base;

  let a = CLOTH_HALF;
  if (t < 47.4) {
    const down = ramp(44.9, 47.0, t);
    base.hA = mix(0.66, 0.05, down);
    base.hB = mix(0.72, 0.05, down);
    a = mix(0.86, CLOTH_HALF, down);
    base.zA = CLOTH_Z - a;
    base.zB = CLOTH_Z + a;
    base.flat = down >= 1;
  } else if (t >= 64.6) {
    const lift = ramp(64.6, 65.9, t);
    const meet = ramp(65.9, 67.8, t);
    base.hB = mix(0.05, 0.98, lift);
    base.hA = mix(mix(0.05, 0.76, lift), 0.9, meet);
    base.zB = CLOTH_Z + mix(CLOTH_HALF, 0.86, lift);
    base.zA = mix(CLOTH_Z - mix(CLOTH_HALF, 0.86, lift), base.zB - 0.1, meet);
    base.gather = meet * 0.35;
    base.flat = false;
  }
  if (!base.flat) {
    const span = Math.max(0.05, base.zB - base.zA);
    // Parabola of constant arc length
    const half = span / 2;
    const ratio = CLOTH_LEN / span;
    base.sag =
      ratio < 1.25
        ? half * Math.sqrt(Math.max(0, 1.5 * (ratio - 1)))
        : Math.min(CLOTH_LEN / 2, half * Math.sqrt(1.5 * Math.min(6, ratio - 1)) + 0.02);
    if (ratio > 4) base.sag = CLOTH_LEN / 2;
  }
  return base;
}

const clothHands = (end: 'A' | 'B') => (t: number): HandTargets => {
  const c = evaluateCloth(t);
  const z = end === 'A' ? c.zA : c.zB;
  const h = end === 'A' ? c.hA : c.hB;
  const y = sampleTerrainHeight(CLOTH_X, z) + h;
  // A faces +Z (right hand = −X), B faces −Z (right hand = +X)
  const s = end === 'A' ? -1 : 1;
  return { r: [CLOTH_X + s * 0.34, y, z], l: [CLOTH_X - s * 0.34, y, z] };
};

// ── Hand-packed picnic items ──────────────────────────────────────────────────
export interface PackItem {
  x: number;
  z: number;
  role: FamilyRole;
  hand: 'r' | 'l';
  pick: number;
  drop: number;
  grip: number;
}

/** Items lying on the cloth; each one is lifted by a hand and lowered into the basket. */
export const PACK_ITEMS = {
  plateA: { x: 4.22, z: 97.6, role: 'mother', hand: 'r', pick: 60.8, drop: 61.6, grip: 0.05 },
  bottle: { x: 3.9, z: 97.14, role: 'mother', hand: 'l', pick: 61.7, drop: 62.5, grip: 0.26 },
  plateB: { x: 4.3, z: 97.87, role: 'mother', hand: 'r', pick: 62.6, drop: 63.4, grip: 0.05 },
  plateC: { x: 4.92, z: 97.1, role: 'daughter', hand: 'l', pick: 61.2, drop: 62.1, grip: 0.05 },
  thermos: { x: 4.7, z: 97.22, role: 'daughter', hand: 'l', pick: 63.0, drop: 63.8, grip: 0.3 },
} as const satisfies Record<string, PackItem>;
export type PackItemId = keyof typeof PACK_ITEMS;

const basketMouth = (): Vec3 => [
  BASKET_MAT[0],
  sampleTerrainHeight(BASKET_MAT[0], BASKET_MAT[1]) + 0.4,
  BASKET_MAT[1],
];

/** Kneeling spots on opposite corners of the basket, so the two never bump heads. */
const PACK_SPOT = {
  mother: { x: 3.7, z: 97.74, yaw: Math.PI - 0.35 },
  daughter: { x: 4.64, z: 96.7, yaw: -0.35 },
} as const;

/** Where the packing hand should be: rest → item → arc → basket mouth. */
const packHands = (role: FamilyRole) => (t: number): HandTargets => {
  const out: HandTargets = {};
  const mouth = basketMouth();
  for (const hand of ['r', 'l'] as const) {
    // Between items the hands wait low in front of the body
    const spot = role === 'mother' ? PACK_SPOT.mother : PACK_SPOT.daughter;
    const side = hand === 'r' ? -0.17 : 0.17;
    const sn = Math.sin(spot.yaw);
    const cs = Math.cos(spot.yaw);
    let best: Vec3 = [spot.x + sn * 0.4 + cs * side, mouth[1] - 0.04, spot.z + cs * 0.4 - sn * side];
    const idle = best;
    for (const it of Object.values(PACK_ITEMS) as PackItem[]) {
      if (it.role !== role || it.hand !== hand) continue;
      const item: Vec3 = [it.x, sampleTerrainHeight(it.x, it.z) + 0.06 + it.grip, it.z];
      const over: Vec3 = [mouth[0], mouth[1] + it.grip + 0.04, mouth[2]];
      if (t < it.pick - 0.5 || t > it.drop + 0.4) continue;
      if (t < it.pick) best = mix3(idle, item, ramp(it.pick - 0.5, it.pick, t));
      else if (t < it.drop) {
        const u = ramp(it.pick, it.drop, t);
        best = mix3(item, over, u);
        best[1] += Math.sin(u * Math.PI) * 0.14;
      } else best = mix3(over, idle, ramp(it.drop, it.drop + 0.4, t));
    }
    out[hand] = best;
  }
  return out;
};

// ── Walk splines ──────────────────────────────────────────────────────────────
interface WalkPath {
  length: number;
  at: (s: number) => { x: number; z: number; yaw: number; arc: number };
}

function walkPath(pts: ReadonlyArray<readonly [number, number]>): WalkPath {
  const STEPS = 72;
  const n = pts.length;
  const raw = (u: number): [number, number] => {
    const f = clamp01(u) * (n - 1);
    const i = Math.min(n - 2, Math.floor(f));
    const s = f - i;
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    const c = (a: number, b: number, d: number, e: number) =>
      0.5 * (2 * b + (d - a) * s + (2 * a - 5 * b + 4 * d - e) * s * s + (3 * b - a - 3 * d + e) * s * s * s);
    return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])];
  };
  const xs: number[] = [];
  const zs: number[] = [];
  const arcs: number[] = [0];
  for (let i = 0; i <= STEPS; i++) {
    const p = raw(i / STEPS);
    xs.push(p[0]);
    zs.push(p[1]);
    if (i > 0) arcs.push(arcs[i - 1] + Math.hypot(p[0] - xs[i - 1], p[1] - zs[i - 1]));
  }
  const length = arcs[STEPS];
  const sample = (arc: number): [number, number] => {
    const a = Math.max(0, Math.min(length, arc));
    let i = 0;
    while (i < STEPS - 1 && arcs[i + 1] < a) i++;
    const f = (a - arcs[i]) / Math.max(1e-6, arcs[i + 1] - arcs[i]);
    return [mix(xs[i], xs[i + 1], f), mix(zs[i], zs[i + 1], f)];
  };
  return {
    length,
    at: (s) => {
      const arc = clamp01(s) * length;
      const [x, z] = sample(arc);
      const back = sample(arc - 0.18);
      const ahead = sample(arc + 0.42);
      return { x, z, yaw: yawTo(back[0], back[1], ahead[0], ahead[1]), arc };
    },
  };
}

/** Trapezoid speed profile: accelerate, cruise, slow down. */
function trapezoid(u: number, e = 0.16): { s: number; v: number } {
  const c = clamp01(u);
  const peak = 1 / (1 - e);
  const acc = (q: number) => q * q * q - 0.5 * q * q * q * q;
  const vel = (q: number) => 3 * q * q - 2 * q * q * q;
  if (c <= e) return { s: peak * e * acc(c / e), v: peak * vel(c / e) };
  if (c >= 1 - e) return { s: 1 - peak * e * acc((1 - c) / e), v: peak * vel((1 - c) / e) };
  return { s: peak * (c - 0.5 * e), v: peak };
}

// ── Segments ──────────────────────────────────────────────────────────────────
interface Spot {
  x: number;
  z: number;
  yaw: number;
  y?: number;
}

interface Segment {
  t0: number;
  pose: HumanPoseMode;
  /** New shot: no blending from the previous segment. */
  cut?: boolean;
  seated?: boolean;
  from?: Spot;
  to?: Spot;
  path?: WalkPath;
  yawEnd?: number;
  reach?: number;
  blend?: number;
  hands?: (t: number) => HandTargets;
}

const local = (lx: number, lz: number, lyaw: number, lift?: number): Spot => {
  const p = carToWorld(lx, 0, lz);
  return { x: p[0], z: p[2], yaw: PARKED_YAW + lyaw, y: lift === undefined ? undefined : CAR_Y + lift };
};
const carPath = (pts: ReadonlyArray<readonly [number, number]>, world: ReadonlyArray<readonly [number, number]> = []) =>
  walkPath([
    ...pts.map(([x, z]) => {
      const p = carToWorld(x, 0, z);
      return [p[0], p[2]] as const;
    }),
    ...world,
  ]);

/** Turn in the seat, put the feet out, stand up beside the car. */
function exitSegments(role: FamilyRole, t0: number): Segment[] {
  const s = SEATS[role];
  const out = (s.side * Math.PI) / 2;
  return [
    {
      t0, pose: 'car_sit', blend: 0.01,
      from: local(s.x, s.z, 0, s.lift), to: local(s.side * 0.62, mix(s.z, s.outZ, 0.35), out, s.lift),
    },
    {
      t0: t0 + 0.75, pose: 'duck', blend: 0.65,
      from: local(s.side * 0.62, mix(s.z, s.outZ, 0.35), out, s.lift), to: local(s.side * 1.18, s.outZ, out),
    },
    {
      t0: t0 + 1.45, pose: 'idle_watch', blend: 0.55,
      from: local(s.side * 1.18, s.outZ, out), to: local(s.side * OUT_X, s.outZ, out),
    },
  ];
}

/** Mirror of the exit: back towards the seat, sit down, swing the legs in. */
function boardSegments(role: FamilyRole, t0: number): Segment[] {
  const s = SEATS[role];
  const out = (s.side * Math.PI) / 2;
  return [
    {
      t0, pose: 'duck', blend: 0.5,
      from: local(s.side * OUT_X, s.outZ, out), to: local(s.side * 0.72, mix(s.z, s.outZ, 0.35), out, s.lift * 0.55),
    },
    {
      t0: t0 + 0.7, pose: 'car_sit', blend: 0.45,
      from: local(s.side * 0.72, mix(s.z, s.outZ, 0.35), out, s.lift * 0.55), to: local(s.x, s.z, 0, s.lift),
    },
    { t0: t0 + 1.4, pose: 'car_sit', seated: true, blend: 0.01 },
  ];
}

const PARK = 32.9;

// Trunk hand paths -----------------------------------------------------------
const grabHands = (
  r: keyof typeof GRAB,
  l: keyof typeof GRAB,
  bodyX: number
) => (t: number): HandTargets => {
  const one = (id: keyof typeof GRAB, side: number): Vec3 => {
    const rest = trunkGrip(id);
    const up = carToWorld((CARGO[id].trunk as Vec3)[0] * 0.8 + bodyX * 0.2, (CARGO[id].trunk as Vec3)[1] + CARGO[id].grip + 0.16, -2.12);
    const held = carToWorld(bodyX + side * 0.27, 0.92, -2.62);
    const t0 = GRAB[id];
    if (t < t0) return rest;
    return t < t0 + 0.4 ? mix3(rest, up, ramp(t0, t0 + 0.4, t)) : mix3(up, held, ramp(t0 + 0.4, t0 + 0.85, t));
  };
  // Facing +Z the right hand is on −X
  return { r: one(r, -1), l: one(l, 1) };
};

const stowHands = (
  r: keyof typeof STOW,
  l: keyof typeof STOW,
  bodyX: number
) => (t: number): HandTargets => {
  const one = (id: keyof typeof STOW, side: number): Vec3 => {
    const rest = trunkGrip(id);
    const up = carToWorld((CARGO[id].trunk as Vec3)[0] * 0.8 + bodyX * 0.2, (CARGO[id].trunk as Vec3)[1] + CARGO[id].grip + 0.16, -2.12);
    const held = carToWorld(bodyX + side * 0.27, 0.92, -2.62);
    const t1 = STOW[id];
    if (t > t1) return mix3(rest, held, ramp(t1 + 0.05, t1 + 0.5, t));
    return t > t1 - 0.4 ? mix3(up, rest, ramp(t1 - 0.4, t1, t)) : mix3(held, up, ramp(t1 - 0.85, t1 - 0.4, t));
  };
  return { r: one(r, -1), l: one(l, 1) };
};

const wheelHands = (): HandTargets => ({ r: [0.26, 1.06, 0.42], l: [0.56, 1.06, 0.42] });

const tentSpot = (side: 1 | -1, dist = 1.52): Spot => {
  const p = tentPoint(side * dist, 0, 0);
  const c = tentPoint(0, 0, 0);
  return { x: p[0], z: p[2], yaw: yawTo(p[0], p[2], c[0], c[2]) };
};

const BBQ_STAND: [number, number] = [5.47, 95.6];
const GRILL: [number, number] = [CAMPFIRE_POS[0] - 1.38, CAMPFIRE_POS[2] + 0.55];
const TABLE: [number, number] = [PICNIC_CENTER_X - 1.35, PICNIC_CENTER_Z - 0.15];
const CHAIR: [number, number] = [TABLE[0] - 1.18, TABLE[1] + 0.35];
const SHORE: [number, number] = [13.3, 100.2];
const CLOTH_A: Spot = { x: CLOTH_X, z: CLOTH_Z - CLOTH_HALF - 0.36, yaw: 0 };
const CLOTH_B: Spot = { x: CLOTH_X, z: CLOTH_Z + CLOTH_HALF + 0.36, yaw: Math.PI };

const TRACKS: Record<FamilyRole, Segment[]> = {
  father: [
    { t0: 0, pose: 'car_drive', seated: true, hands: wheelHands },
    { t0: 32.2, pose: 'car_sit', seated: true, blend: 0.5 },
    ...exitSegments('father', PARK),
    {
      t0: 35.0, pose: 'idle_watch', from: local(OUT_X, 0.02, Math.PI * 0.35), blend: 0.4,
      hands: (t) => ({ l: doorEdge('father', t) }),
    },
    {
      t0: 35.75, pose: 'walk', yawEnd: PARKED_YAW,
      path: carPath([[OUT_X, 0.02], [2.15, -0.75], [1.95, -2.2], [1.0, -3.0], [0.34, -2.95]]),
    },
    {
      t0: 37.75, pose: 'idle_watch', from: local(0.34, -2.95, 0), blend: 0.3,
      hands: (t) => ({ r: tailgateEdge(t, 0.14), l: tailgateEdge(t, 0.5) }),
    },
    {
      t0: 38.85, pose: 'idle_watch', from: local(0.34, -2.95, 0), to: local(0.34, -2.46, 0), blend: 0.45,
      hands: grabHands('cooler', 'tentBag', 0.34),
    },
    {
      t0: 41.0, pose: 'carry_both', blend: 0.45,
      path: carPath([[0.34, -2.46], [0.1, -3.2], [-1.3, -3.7], [-2.9, -3.0]], [[-5.2, 103.6]]),
    },

    { t0: CUT_CAMP, cut: true, pose: 'kneel', from: tentSpot(-1), hands: tentHands(-1) },
    { t0: 45.9, pose: 'idle_watch', from: tentSpot(-1), hands: tentHands(-1), blend: 1.0 },
    { t0: 48.5, pose: 'kneel_low', from: tentSpot(-1, 2.1), to: tentSpot(-1, 2.1), hands: pegHands(-1), blend: 0.7 },

    {
      t0: CUT_PICNIC, cut: true, pose: 'tend_bbq',
      from: { x: BBQ_STAND[0], z: BBQ_STAND[1], yaw: yawTo(BBQ_STAND[0], BBQ_STAND[1], GRILL[0], GRILL[1]) },
    },

    {
      t0: CUT_PACK, cut: true, pose: 'walk',
      path: walkPath([[5.0, 94.7], [3.4, 94.2], [1.4, 94.7], [0.2, 96.2], [-0.5, 97.4]]),
    },

    { t0: CUT_FOLD, cut: true, pose: 'idle_watch', from: tentSpot(-1), hands: tentHands(-1) },
    { t0: 66.5, pose: 'kneel', from: tentSpot(-1), hands: tentHands(-1), blend: 0.9 },

    {
      t0: CUT_LOAD, cut: true, pose: 'carry_both', yawEnd: PARKED_YAW,
      path: carPath([[-1.9, -3.9], [-0.7, -3.5], [0.1, -3.0], [0.34, -2.46]]),
    },
    { t0: 70.1, pose: 'idle_watch', from: local(0.34, -2.46, 0), blend: 0.4, hands: stowHands('cooler', 'tentBag', 0.34) },
    {
      t0: 72.1, pose: 'walk', yawEnd: PARKED_YAW - Math.PI * 0.35,
      path: carPath([[0.34, -2.46], [0.95, -2.95], [1.95, -2.3], [2.15, -0.9], [OUT_X, 0.02]]),
    },
    ...boardSegments('father', 74.0),
    { t0: 75.6, pose: 'car_drive', seated: true, blend: 0.4, hands: wheelHands },
  ],

  mother: [
    { t0: 0, pose: 'car_sit', seated: true },
    ...exitSegments('mother', PARK + 0.2),
    {
      t0: 35.2, pose: 'idle_watch', from: local(-OUT_X, 0.02, -Math.PI * 0.35), blend: 0.4,
      hands: (t) => ({ r: doorEdge('mother', t) }),
    },
    {
      t0: 36.0, pose: 'walk', yawEnd: PARKED_YAW,
      path: carPath([[-OUT_X, 0.02], [-2.15, -0.75], [-1.95, -2.2], [-1.1, -3.1], [-0.42, -3.05]]),
    },
    { t0: 38.1, pose: 'idle_watch', from: local(-0.42, -3.05, 0.15) },
    {
      t0: 38.85, pose: 'idle_watch', from: local(-0.42, -3.05, 0.05), to: local(-0.3, -2.46, 0), blend: 0.45,
      hands: grabHands('basket', 'blanketRoll', -0.3),
    },
    {
      t0: 40.95, pose: 'carry_both', blend: 0.45,
      path: carPath([[-0.3, -2.46], [-0.75, -3.1], [-2.0, -2.9], [-3.6, -2.0]], [[-4.6, 102.3]]),
    },

    { t0: CUT_CAMP, cut: true, pose: 'kneel', from: tentSpot(1), hands: tentHands(1) },
    { t0: 46.1, pose: 'idle_watch', from: tentSpot(1), hands: tentHands(1), blend: 1.0 },
    { t0: 48.8, pose: 'kneel_low', from: tentSpot(1, 2.1), to: tentSpot(1, 2.1), hands: pegHands(1), blend: 0.7 },

    {
      t0: CUT_PICNIC, cut: true, pose: 'eat_sit',
      from: { x: CHAIR[0], z: CHAIR[1], yaw: yawTo(CHAIR[0], CHAIR[1], TABLE[0], TABLE[1]) },
    },

    { t0: CUT_PACK, cut: true, pose: 'kneel_low', from: { ...PACK_SPOT.mother }, hands: packHands('mother') },

    { t0: CUT_FOLD, cut: true, pose: 'kneel', from: CLOTH_B, hands: clothHands('B') },
    { t0: 64.7, pose: 'idle_watch', from: CLOTH_B, hands: clothHands('B'), blend: 1.1 },

    {
      t0: CUT_LOAD, cut: true, pose: 'carry_both', yawEnd: PARKED_YAW,
      path: carPath([[-3.1, -3.3], [-1.9, -3.25], [-0.8, -2.95], [-0.3, -2.46]]),
    },
    { t0: 70.2, pose: 'idle_watch', from: local(-0.3, -2.46, 0), blend: 0.4, hands: stowHands('basket', 'blanketRoll', -0.3) },
    {
      t0: 71.8, pose: 'walk', yawEnd: PARKED_YAW + Math.PI * 0.35,
      path: carPath([[-0.3, -2.46], [-0.95, -2.95], [-2.0, -2.3], [-2.2, -0.9], [-OUT_X, 0.02]]),
    },
    ...boardSegments('mother', 73.3),
  ],

  son: [
    { t0: 0, pose: 'car_sit', seated: true },
    ...exitSegments('son', PARK + 0.5),
    {
      t0: 35.5, pose: 'idle_watch', from: local(-OUT_X, -0.98, -Math.PI * 0.35), blend: 0.4,
      hands: (t) => ({ l: doorEdge('son', t) }),
    },
    { t0: 36.4, pose: 'carry_walk', path: carPath([[-OUT_X, -0.98], [-2.3, -1.1], [-3.2, -1.5]]), yawEnd: PARKED_YAW + 2.4 },
    { t0: 38.0, pose: 'idle_watch', from: { ...local(-3.2, -1.5, 2.4) } },
    { t0: 40.3, pose: 'carry_walk', path: carPath([[-3.2, -1.5], [-4.1, -1.2]], [[-3.4, 102.4], [-1.2, 100.6]]) },

    { t0: CUT_CAMP, cut: true, pose: 'idle_watch', from: CLOTH_B, hands: clothHands('B') },
    { t0: 45.2, pose: 'kneel', from: CLOTH_B, hands: clothHands('B'), blend: 1.4 },
    { t0: 48.4, pose: 'idle_watch', from: CLOTH_B, blend: 0.9 },

    { t0: CUT_PICNIC, cut: true, pose: 'idle_watch', from: { x: SHORE[0], z: SHORE[1], yaw: 1.9 } },
    {
      t0: 53.4, pose: 'walk', yawEnd: -Math.PI * 0.75,
      path: walkPath([[SHORE[0], SHORE[1]], [11.2, 100.9], [8.6, 100.3], [6.5, 98.9], [5.72, 98.05]]),
    },
    { t0: 59.0, pose: 'eat_sit_mat', from: { x: 5.72, z: 98.05, yaw: -Math.PI * 0.75 }, to: { x: 5.35, z: 97.75, yaw: -Math.PI * 0.75 }, blend: 0.8 },

    { t0: CUT_PACK, cut: true, pose: 'idle_watch', from: { x: 2.2, z: 98.75, yaw: yawTo(2.2, 98.75, 4.3, 97.4) } },

    { t0: CUT_FOLD, cut: true, pose: 'idle_watch', from: tentSpot(1), hands: tentHands(1) },
    { t0: 66.5, pose: 'kneel', from: tentSpot(1), hands: tentHands(1), blend: 0.9 },

    {
      t0: CUT_LOAD, cut: true, pose: 'carry_walk', yawEnd: PARKED_YAW + Math.PI * 0.4,
      path: carPath([[-4.0, -1.9], [-2.9, -1.5], [-OUT_X, -0.98]]),
    },
    { t0: 70.3, pose: 'idle_watch', from: local(-OUT_X, -0.98, Math.PI * 0.4), to: local(-OUT_X, -0.98, -Math.PI / 2), blend: 0.3 },
    ...boardSegments('son', 70.8),
  ],

  daughter: [
    { t0: 0, pose: 'car_sit', seated: true },
    ...exitSegments('daughter', PARK + 0.6),
    {
      t0: 35.6, pose: 'idle_watch', from: local(OUT_X, -0.98, Math.PI * 0.35), blend: 0.4,
      hands: (t) => ({ l: doorEdge('daughter', t) }),
    },
    {
      t0: 37.6, pose: 'carry_walk', yawEnd: PARKED_YAW + 2.0,
      path: carPath([[OUT_X, -0.98], [2.1, -2.4], [1.6, -4.0], [-0.6, -4.7], [-2.6, -4.2]]),
    },
    { t0: 41.4, pose: 'carry_walk', path: carPath([[-2.6, -4.2], [-3.8, -3.2]], [[-4.9, 104.2], [-3.6, 102.4]]) },

    { t0: CUT_CAMP, cut: true, pose: 'idle_watch', from: CLOTH_A, hands: clothHands('A') },
    { t0: 45.2, pose: 'kneel', from: CLOTH_A, hands: clothHands('A'), blend: 1.4 },
    { t0: 48.2, pose: 'idle_watch', from: CLOTH_A, blend: 0.9 },

    { t0: CUT_PICNIC, cut: true, pose: 'eat_sit_mat', from: { x: 4.64, z: 97.95, yaw: yawTo(4.64, 97.95, 5.6, 96.6) } },

    { t0: CUT_PACK, cut: true, pose: 'kneel_low', from: { ...PACK_SPOT.daughter }, hands: packHands('daughter') },

    { t0: CUT_FOLD, cut: true, pose: 'kneel', from: CLOTH_A, hands: clothHands('A') },
    { t0: 64.7, pose: 'idle_watch', from: CLOTH_A, hands: clothHands('A'), blend: 1.1 },
    {
      t0: 65.9, pose: 'walk', blend: 0.3, yawEnd: 0, hands: clothHands('A'),
      path: walkPath([[CLOTH_A.x, CLOTH_A.z], [CLOTH_A.x, CLOTH_A.z + 0.8], [CLOTH_A.x, CLOTH_Z + 0.4]]),
    },
    { t0: 67.8, pose: 'idle_watch', from: { x: CLOTH_A.x, z: CLOTH_Z + 0.4, yaw: 0 }, hands: clothHands('A') },

    {
      t0: CUT_LOAD, cut: true, pose: 'carry_walk', yawEnd: PARKED_YAW - Math.PI * 0.4,
      path: carPath([[1.2, -4.3], [2.0, -3.3], [2.15, -1.9], [OUT_X, -0.98]]),
    },
    { t0: 70.9, pose: 'idle_watch', from: local(OUT_X, -0.98, -Math.PI * 0.4), to: local(OUT_X, -0.98, Math.PI / 2), blend: 0.3 },
    ...boardSegments('daughter', 71.2),
  ],
};

const RAD_PER_M: Record<FamilyRole, number> = {
  father: (Math.PI * 2) / 1.52,
  mother: (Math.PI * 2) / 1.42,
  son: (Math.PI * 2) / 1.24,
  daughter: (Math.PI * 2) / 1.12,
};
const FOLD_END = 1e6;

function frameOf(role: FamilyRole, i: number, t: number): ActorFrame {
  const track = TRACKS[role];
  const seg = track[i];
  const t1 = i + 1 < track.length ? track[i + 1].t0 : FOLD_END;
  const hands = seg.hands ? seg.hands(t) : null;

  if (seg.seated) {
    const s = SEATS[role];
    return {
      x: s.x, y: s.lift, z: s.z, yaw: 0, seated: true, pose: seg.pose,
      phase: t, rawPhase: false, reach: seg.reach ?? 0, gait: 0, speedMps: 0, hands,
    };
  }

  if (seg.path) {
    const dur = t1 - seg.t0;
    const u = (t - seg.t0) / dur;
    const { s, v } = trapezoid(u);
    const p = seg.path.at(s);
    const speed = (seg.path.length / dur) * v;
    const yaw = seg.yawEnd === undefined ? p.yaw : lerpAngle(p.yaw, seg.yawEnd, ramp(0.82, 1, u));
    return {
      x: p.x, y: sampleTerrainHeight(p.x, p.z), z: p.z, yaw, seated: false, pose: seg.pose,
      phase: p.arc * RAD_PER_M[role], rawPhase: true, reach: seg.reach ?? 0,
      gait: smooth(speed / 0.7), speedMps: speed, hands,
    };
  }

  const a = seg.from as Spot;
  const b = seg.to ?? a;
  const u = seg.to ? ramp(seg.t0, t1, t) : 0;
  const x = mix(a.x, b.x, u);
  const z = mix(a.z, b.z, u);
  const ya = a.y ?? sampleTerrainHeight(a.x, a.z);
  const yb = b.y ?? sampleTerrainHeight(b.x, b.z);
  return {
    x, y: a.y === undefined && b.y === undefined ? sampleTerrainHeight(x, z) : mix(ya, yb, u), z,
    yaw: lerpAngle(a.yaw, b.yaw, u), seated: false, pose: seg.pose,
    phase: t, rawPhase: false, reach: seg.reach ?? 0, gait: 0, speedMps: 0, hands,
  };
}

export function evaluateActor(role: FamilyRole, t: number): ActorState {
  const track = TRACKS[role];
  let i = 0;
  while (i + 1 < track.length && t >= track[i + 1].t0) i++;
  const seg = track[i];
  const frame = frameOf(role, i, t);
  const dur = seg.blend ?? 0.35;
  if (i === 0 || seg.cut || t >= seg.t0 + dur) return { frame, from: null, blend: 1 };
  const prev = frameOf(role, i - 1, seg.t0 - 1e-4);
  const blend = smooth((t - seg.t0) / dur);
  if (!frame.seated && !prev.seated) frame.yaw = lerpAngle(prev.yaw, frame.yaw, blend);
  // Keep a moving hand target live while its pose is blending out
  const prevSeg = track[i - 1];
  if (prevSeg.hands) prev.hands = prevSeg.hands(t);
  return { frame, from: prev, blend };
}
