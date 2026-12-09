// ============================================================
// Family choreography for "The Last Ember" (Acts 2–3).
//
// Every family member follows a timed track of segments: riding in the
// SUV, climbing out through their own door, walking along obstacle-free
// paths (never through the fire pit, grill, table or car), bending to pick
// things up / set them down, sitting down and standing up (pose
// cross-fades, no snapping) and finally climbing back in.
//
// Props never fly on their own: each one has a "holder" timeline (car
// boot, a hand, both hands, a back, the table, the ground ...) and only
// changes holder at the moment a character's hand reaches it.
// ============================================================

import { Box3, Mesh, Object3D, Quaternion, Vector3 } from 'three';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import type { CampSiteAssembly, CollectibleId } from './assets/campProps';
import {
  animateHumanRigBlend,
  type HumanPoseMode,
  type HumanRig,
  type LoadedHumanRoster,
  type PoseSpec,
} from './assets/humanModels';
import { CAMPFIRE_POS, SUV_PARK_YAW, SUV_PARKED_POS } from './timeline';

type Vec2 = [number, number];
export type FamilyRole = 'father' | 'mother' | 'son' | 'daughter';
type SeatId = 'FL' | 'FR' | 'RL' | 'RR';

// ── SUV-local geometry (model faces +Z, "R" doors are on +X) ──────────
const SEATS: Record<SeatId, { x: number; z: number; exitZ: number; side: 1 | -1 }> = {
  FL: { x: -0.42, z: 0.45, exitZ: 0.25, side: -1 },
  FR: { x: 0.42, z: 0.45, exitZ: 0.25, side: 1 },
  RL: { x: -0.42, z: -0.55, exitZ: -0.72, side: -1 },
  RR: { x: 0.42, z: -0.55, exitZ: -0.72, side: 1 },
};
const SEAT_HIP_Y = 0.72;
const EXIT_X = 1.32;
const TRUNK_Y = 0.93;
const DOOR_OPEN_ANGLE = 0.88;

const ROLE_SEAT: Record<FamilyRole, SeatId> = {
  father: 'FL',
  mother: 'FR',
  son: 'RL',
  daughter: 'RR',
};

// ── Helpers ───────────────────────────────────────────────────────────
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const wrapAngle = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
const yawTo = (from: Vec2, to: Vec2) => Math.atan2(to[0] - from[0], to[1] - from[1]);

/** Car-local (x, z) -> world (x, z) for the parked SUV. */
function parkedToWorld(lx: number, lz: number): Vec2 {
  const c = Math.cos(SUV_PARK_YAW);
  const s = Math.sin(SUV_PARK_YAW);
  return [SUV_PARKED_POS[0] + c * lx + s * lz, SUV_PARKED_POS[2] - s * lx + c * lz];
}

// ── Obstacle-aware path planning (circles) ────────────────────────────
interface Circle {
  x: number;
  z: number;
  r: number;
}

function segHit(a: Vec2, b: Vec2, c: Circle): { t: number; px: number; pz: number } | null {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-6) return null;
  const t = clamp01(((c.x - a[0]) * dx + (c.z - a[1]) * dz) / len2);
  const px = a[0] + dx * t;
  const pz = a[1] + dz * t;
  if (Math.hypot(px - c.x, pz - c.z) >= c.r) return null;
  return { t, px, pz };
}

function segmentClear(a: Vec2, b: Vec2, obs: Circle[], margin: number): boolean {
  for (const c of obs) {
    if (segHit(a, b, { x: c.x, z: c.z, r: c.r + margin })) return false;
  }
  return true;
}

/**
 * Shortest walkable route from a to b around circular obstacles: A* on a
 * 0.2 m grid, then line-of-sight "string pulling" so the result is a few
 * straight legs. Obstacles the start or goal stand inside (e.g. the grill
 * stand right next to the grill) are ignored for that walk.
 */
function planPath(a: Vec2, b: Vec2, obstacles: Circle[]): Vec2[] {
  const obs = obstacles.filter(
    (c) => Math.hypot(a[0] - c.x, a[1] - c.z) >= c.r && Math.hypot(b[0] - c.x, b[1] - c.z) >= c.r
  );
  if (segmentClear(a, b, obs, 0.05)) return [a, b];

  const CELL = 0.2;
  const PAD = 0.14;
  const minX = Math.min(a[0], b[0]) - 6;
  const minZ = Math.min(a[1], b[1]) - 6;
  const nx = Math.ceil((Math.max(a[0], b[0]) + 6 - minX) / CELL);
  const nz = Math.ceil((Math.max(a[1], b[1]) + 6 - minZ) / CELL);
  const blocked = new Uint8Array(nx * nz);
  for (let iz = 0; iz < nz; iz++) {
    const z = minZ + (iz + 0.5) * CELL;
    for (let ix = 0; ix < nx; ix++) {
      const x = minX + (ix + 0.5) * CELL;
      for (const c of obs) {
        if (Math.hypot(x - c.x, z - c.z) < c.r + PAD) {
          blocked[iz * nx + ix] = 1;
          break;
        }
      }
    }
  }
  const cellOf = (p: Vec2) => {
    const ix = Math.max(0, Math.min(nx - 1, Math.floor((p[0] - minX) / CELL)));
    const iz = Math.max(0, Math.min(nz - 1, Math.floor((p[1] - minZ) / CELL)));
    return iz * nx + ix;
  };
  const start = cellOf(a);
  const goal = cellOf(b);
  // keep a small free bubble around start & goal (they may sit right beside
  // an obstacle, e.g. the grill stand)
  for (const p of [a, b]) {
    const cx0 = Math.floor((p[0] - minX) / CELL);
    const cz0 = Math.floor((p[1] - minZ) / CELL);
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = cx0 + dx;
        const z = cz0 + dz;
        if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
        const wx = minX + (x + 0.5) * CELL;
        const wz = minZ + (z + 0.5) * CELL;
        if (Math.hypot(wx - p[0], wz - p[1]) > 0.36) continue;
        // only clear cells that are not deeper inside an obstacle than p itself
        const deeper = obs.some((c) => Math.hypot(wx - c.x, wz - c.z) < Math.hypot(p[0] - c.x, p[1] - c.z) - 0.02 && Math.hypot(wx - c.x, wz - c.z) < c.r);
        if (!deeper) blocked[z * nx + x] = 0;
      }
    }
  }
  blocked[start] = 0;
  blocked[goal] = 0;
  const gx = goal % nx;
  const gz = Math.floor(goal / nx);
  const h = (i: number) => {
    const dx = Math.abs((i % nx) - gx);
    const dz = Math.abs(Math.floor(i / nx) - gz);
    return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
  };
  const gScore = new Float32Array(nx * nz).fill(Infinity);
  const came = new Int32Array(nx * nz).fill(-1);
  const closed = new Uint8Array(nx * nz);
  // small binary heap keyed by f
  const heap: Array<[number, number]> = [];
  const push = (f: number, i: number) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = (): number => {
    const top = heap[0][1];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = k * 2 + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  gScore[start] = 0;
  push(h(start), start);
  let found = false;
  while (heap.length) {
    const cur = pop();
    if (cur === goal) {
      found = true;
      break;
    }
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % nx;
    const cz = Math.floor(cur / nx);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const x = cx + dx;
        const z = cz + dz;
        if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
        const ni = z * nx + x;
        if (blocked[ni] || closed[ni]) continue;
        // no corner cutting past blocked cells
        if (dx && dz && (blocked[cz * nx + x] || blocked[z * nx + cx])) continue;
        const g = gScore[cur] + (dx && dz ? 1.4142 : 1);
        if (g < gScore[ni]) {
          gScore[ni] = g;
          came[ni] = cur;
          push(g + h(ni), ni);
        }
      }
    }
  }
  if (!found) return [a, b];

  const cells: Vec2[] = [];
  for (let i = came[goal]; i !== -1 && i !== start; i = came[i]) {
    cells.push([minX + ((i % nx) + 0.5) * CELL, minZ + (Math.floor(i / nx) + 0.5) * CELL]);
  }
  cells.reverse();
  const raw: Vec2[] = [a, ...cells, b];
  // String pulling: jump to the farthest point still in clear sight
  // (end legs may hug the obstacle the goal stands next to)
  const out: Vec2[] = [a];
  let i = 0;
  while (i < raw.length - 1) {
    let j = raw.length - 1;
    while (j > i + 1 && !segmentClear(raw[i], raw[j], obs, j === raw.length - 1 || i === 0 ? 0 : 0.08)) j--;
    out.push(raw[j]);
    i = j;
  }
  return out;
}

/** One pass of Chaikin corner cutting (keeps the end points). */
function softenCorners(p: Vec2[]): Vec2[] {
  if (p.length < 3) return p;
  const out: Vec2[] = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const [ax, az] = p[i];
    const [bx, bz] = p[i + 1];
    if (i > 0) out.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25]);
    if (i < p.length - 2) out.push([ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
  }
  out.push(p[p.length - 1]);
  return out;
}

// ── Track segments ────────────────────────────────────────────────────
type Seg =
  | { k: 'seat'; t0: number; t1: number }
  | { k: 'exit' | 'enter'; t0: number; t1: number }
  | {
      k: 'move';
      t0: number;
      t1: number;
      path: Vec2[];
      cum: number[];
      len: number;
      pose: HumanPoseMode;
    }
  | { k: 'stay'; t0: number; t1: number; at: Vec2; yaw: number; pose: HumanPoseMode }
  | {
      k: 'reach';
      t0: number;
      t1: number;
      at: Vec2;
      yaw: number;
      base: HumanPoseMode;
      reachPose: 'cleanup_reach' | 'reach_table';
    }
  | {
      k: 'sit' | 'stand';
      t0: number;
      t1: number;
      from: Vec2;
      to: Vec2;
      yaw: number;
      sitPose: HumanPoseMode;
    }
  | { k: 'play'; t0: number; t1: number };

interface Ctx {
  obstacles: Circle[];
}

class TrackBuilder {
  segs: Seg[] = [];
  t: number;
  pos: Vec2;
  yaw = 0;

  constructor(
    private ctx: Ctx,
    public readonly seat: SeatId,
    tStart: number
  ) {
    this.t = tStart;
    const s = SEATS[seat];
    this.pos = parkedToWorld(s.x, s.z);
  }

  private push(seg: Seg): void {
    this.segs.push(seg);
    this.t = seg.t1;
  }

  ride(until: number): this {
    this.push({ k: 'seat', t0: this.t, t1: until });
    return this;
  }

  /** Climb out of the car; returns the moment the body clears the door. */
  exit(dur = 1.7): number {
    const s = SEATS[this.seat];
    const t0 = this.t;
    this.push({ k: 'exit', t0, t1: t0 + dur });
    this.pos = parkedToWorld(s.side * EXIT_X, s.exitZ);
    this.yaw = SUV_PARK_YAW + s.side * (Math.PI / 2);
    return t0 + dur * 0.55;
  }

  /** Get in; returns the moment the body is inside. */
  enter(at: number, dur = 1.6): number {
    if (at > this.t) this.wait(at);
    const t0 = this.t;
    this.push({ k: 'enter', t0, t1: t0 + dur });
    const s = SEATS[this.seat];
    this.pos = parkedToWorld(s.x, s.z);
    return t0 + dur * 0.45;
  }

  move(to: Vec2, pose: HumanPoseMode = 'walk', speed = 1.3): this {
    let path = planPath(this.pos, to, this.ctx.obstacles);
    const soft = softenCorners(path);
    const obs = this.ctx.obstacles.filter(
      (c) => Math.hypot(this.pos[0] - c.x, this.pos[1] - c.z) >= c.r && Math.hypot(to[0] - c.x, to[1] - c.z) >= c.r
    );
    if (soft.every((p, i) => i === 0 || segmentClear(soft[i - 1], p, obs, 0))) path = soft;
    const cum = [0];
    for (let i = 1; i < path.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    }
    const len = cum[cum.length - 1];
    if (len < 0.05) return this;
    const dur = len / speed + 0.45;
    this.push({ k: 'move', t0: this.t, t1: this.t + dur, path, cum, len, pose });
    const n = path.length;
    this.yaw = yawTo(path[n - 2], path[n - 1]);
    this.pos = to;
    return this;
  }

  stay(dur: number, pose: HumanPoseMode = 'walk', face?: Vec2): this {
    if (face) this.yaw = yawTo(this.pos, face);
    this.push({ k: 'stay', t0: this.t, t1: this.t + dur, at: this.pos, yaw: this.yaw, pose });
    return this;
  }

  wait(until: number, pose: HumanPoseMode = 'walk', face?: Vec2): this {
    if (until > this.t) this.stay(until - this.t, pose, face);
    return this;
  }

  /** Bend down (ground) or lean over (table / car boot). Returns the moment the hands are lowest. */
  reach(
    face: Vec2 | number,
    kind: 'ground' | 'table',
    base: HumanPoseMode = 'walk',
    dur = 0.95
  ): number {
    this.yaw = typeof face === 'number' ? face : yawTo(this.pos, face);
    const t0 = this.t;
    this.push({
      k: 'reach',
      t0,
      t1: t0 + dur,
      at: this.pos,
      yaw: this.yaw,
      base,
      reachPose: kind === 'ground' ? 'cleanup_reach' : 'reach_table',
    });
    return t0 + dur * 0.5;
  }

  sitDown(seatAt: Vec2, face: Vec2, sitPose: HumanPoseMode, dur = 1.3): this {
    this.yaw = yawTo(seatAt, face);
    this.push({ k: 'sit', t0: this.t, t1: this.t + dur, from: this.pos, to: seatAt, yaw: this.yaw, sitPose });
    this.pos = seatAt;
    return this;
  }

  standUp(standAt: Vec2, sitPose: HumanPoseMode, dur = 1.2): this {
    this.push({ k: 'stand', t0: this.t, t1: this.t + dur, from: this.pos, to: standAt, yaw: this.yaw, sitPose });
    this.pos = standAt;
    return this;
  }

  play(until: number, posAt: (t: number) => Vec2): this {
    this.push({ k: 'play', t0: this.t, t1: until });
    this.pos = posAt(until);
    return this;
  }
}

// ── Prop holders ──────────────────────────────────────────────────────
type Holder =
  | { k: 'hidden' }
  | { k: 'ground'; x: number; z: number; yaw: number; lift?: number }
  | { k: 'table'; x: number; z: number; yaw: number }
  | { k: 'trunk'; lx: number; lz: number; yaw: number }
  | { k: 'handR' | 'handL' | 'hands' | 'hug' | 'back'; who: FamilyRole }
  | { k: 'into'; container: 'basket' | 'cooler' | 'backpackSmall' };

interface HolderEvent {
  t: number;
  h: Holder;
  dur: number;
}

interface PropTrack {
  obj: Object3D;
  height: number;
  /** extra yaw so the long side of the prop faces the right way when hand-carried */
  carryYaw: number;
  events: HolderEvent[];
}

export interface DoorState {
  FL: number;
  FR: number;
  RL: number;
  RR: number;
  tailgate: number;
}

interface PlayCircle {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  rate: number;
}

// ============================================================
export class FamilyChoreography {
  private tracks: Record<FamilyRole, Seg[]>;
  private props: PropTrack[] = [];
  private yawState: Record<FamilyRole, number | null> = {
    father: null,
    mother: null,
    son: null,
    daughter: null,
  };
  private doorWindows: Record<keyof DoorState, Array<[number, number]>> = {
    FL: [],
    FR: [],
    RL: [],
    RR: [],
    tailgate: [],
  };
  private blanketSpread: { t0: number; t1: number; fold0: number; fold1: number };
  private play: PlayCircle;
  readonly fireLightT: number;
  readonly grillStartT: number;

  // scratch
  private v1 = new Vector3();
  private v2 = new Vector3();
  private q1 = new Quaternion();
  private q2 = new Quaternion();
  private yAxis = new Vector3(0, 1, 0);

  constructor(
    private camp: CampSiteAssembly,
    private roster: LoadedHumanRoster
  ) {
    const [tx, , tz] = camp.tablePos;
    const tYaw = camp.tableYaw;
    const tAxis: Vec2 = [Math.cos(tYaw), -Math.sin(tYaw)];
    const tPerp: Vec2 = [Math.sin(tYaw), Math.cos(tYaw)];
    const onTable = (along: number, across: number): Vec2 => [
      tx + tAxis[0] * along + tPerp[0] * across,
      tz + tAxis[1] * along + tPerp[1] * across,
    ];
    const [fireX, , fireZ] = CAMPFIRE_POS;
    const grill: Vec2 = [fireX - 1.38, fireZ + 0.55];
    const [matX, matZ] = camp.matPos;
    const chair0 = camp.chairSeatPositions[0];
    const chair1 = camp.chairSeatPositions[1];

    // Static obstacles every path must go around
    const obstacles: Circle[] = [
      { x: fireX, z: fireZ, r: 1.15 },
      { x: grill[0], z: grill[1], r: 0.6 },
      { x: tx, z: tz, r: 0.75 },
      { ...xz(onTable(0.6, 0)), r: 0.7 },
      { ...xz(onTable(-0.6, 0)), r: 0.7 },
      { x: chair0[0], z: chair0[2], r: 0.42 },
      { x: chair1[0], z: chair1[2], r: 0.42 },
      { x: matX - 0.62, z: matZ, r: 0.95 },
      { x: matX + 0.62, z: matZ, r: 0.95 },
      { x: 8.3, z: 94.6, r: 0.55 }, // tree stump
    ];
    for (const lz of [-1.75, -0.6, 0.6, 1.75]) {
      const [cx, cz] = parkedToWorld(0, lz);
      obstacles.push({ x: cx, z: cz, r: 1.18 });
    }
    const ctx: Ctx = { obstacles };

    // ── Key spots ─────────────────────────────────────────────
    const trunkL = parkedToWorld(-0.42, -2.98);
    const trunkR = parkedToWorld(0.42, -2.98);
    const carYaw = SUV_PARK_YAW;
    const faceCar = carYaw; // standing behind the boot, looking into it
    const coolerTrunk = { lx: -0.34, lz: -1.62 };
    const basketTrunk = { lx: 0.34, lz: -1.62 };
    const trashTrunk = { lx: 0.3, lz: -1.95 };

    // Cooler lives on the open (car) side of the table, next to the grill
    const fatherTable: Vec2 = [tx + 0.3, tz + 1.1];
    const coolerHome: Vec2 = [fatherTable[0] + 0.36, fatherTable[1] + 0.33];
    const grillStand: Vec2 = [fireX - 1.92, fireZ + 0.85];
    const fireLightSpot: Vec2 = [fireX - 0.05, fireZ + 1.27];

    const chairDir = norm([tx - chair0[0], tz - chair0[2]]);
    const motherSeat: Vec2 = [chair0[0] + 0.08, chair0[2]];
    const motherStand: Vec2 = [chair0[0] + chairDir[0] * 0.32, chair0[2] + chairDir[1] * 0.32];
    const basketOnTable: Vec2 = onTable(-0.5, 0.12);
    const trashSpot: Vec2 = [chair0[0] - 0.35, chair0[2] + 0.85];

    const daughterSit: Vec2 = [matX - 0.08, matZ + 0.36];
    const daughterFace: Vec2 = [matX, matZ - 0.2];
    const daughterPack: Vec2 = [matX - 0.6, matZ + 0.62];
    const blanketEdge: Vec2 = [matX - 1.55, matZ];
    const sonPack: Vec2 = [matX - 1.7, matZ - 0.75];

    this.play = { cx: 5.0, cz: 92.6, rx: 1.5, rz: 1.1, rate: 0.85 };
    const playAt = (t: number): Vec2 => {
      const ph = t * this.play.rate;
      return [this.play.cx + Math.cos(ph) * this.play.rx, this.play.cz + Math.sin(ph) * this.play.rz];
    };

    const CLEANUP = 57.5;
    const tables: Record<CollectibleId, Vec2> = {} as Record<CollectibleId, Vec2>;
    for (const it of camp.collectibles) tables[it.id] = [it.restPos.x, it.restPos.z];

    // ── FATHER ───────────────────────────────────────────────
    const fa = new TrackBuilder(ctx, ROLE_SEAT.father, 23.5);
    fa.ride(34.3);
    const faOut = fa.exit();
    fa.move(trunkL);
    const faCoolerUp = fa.reach(faceCar, 'table');
    fa.move(fatherTable, 'carry_box', 1.05);
    const faCoolerDown = fa.reach(coolerHome, 'ground', 'carry_box');
    fa.move(fireLightSpot);
    this.fireLightT = fa.reach([fireX, fireZ], 'ground', 'walk', 1.7);
    fa.move(grillStand);
    this.grillStartT = fa.t;
    // Father keeps grilling a little longer than the others sit
    fa.stay(Math.max(0.1, CLEANUP + 2.5 - fa.t), 'tend_bbq', grill);
    // cleanup: carry the cooler back to the boot
    fa.move(fatherTable);
    const faCoolerUp2 = fa.reach(coolerHome, 'ground');
    fa.move(trunkL, 'carry_box', 1.05);
    const faCoolerIn = fa.reach(faceCar, 'table', 'carry_box');
    const faTrunkLeave = fa.t;
    fa.move(parkedToWorld(-EXIT_X, SEATS.FL.exitZ - 0.05));
    fa.wait(72.9, 'walk', [tx, tz]);
    const faIn = fa.enter(72.9);
    fa.ride(90);

    // ── MOTHER ───────────────────────────────────────────────
    const mo = new TrackBuilder(ctx, ROLE_SEAT.mother, 23.5);
    mo.ride(34.6);
    mo.exit();
    mo.move(trunkR);
    mo.wait(faCoolerUp + 0.5);
    const moBasketUp = mo.reach(faceCar, 'table');
    const moTrunkLeave = mo.t;
    mo.move(motherStand, 'carry_side', 1.15);
    const moBasketDown = mo.reach(basketOnTable, 'table', 'carry_side');
    // unpack the basket onto the table
    const unpackOrder: CollectibleId[] = [
      'plate0',
      'plate1',
      'plate2',
      'bottleTable',
      'thermos',
      'pan',
      'pot',
      'lantern',
      'firstAid',
    ];
    const unpackT: Partial<Record<CollectibleId, number>> = {};
    for (const id of unpackOrder) {
      if (!tables[id]) continue;
      unpackT[id] = mo.reach(tables[id], 'table', 'walk', 0.62);
    }
    const trashOutT = mo.reach(trashSpot, 'ground', 'walk', 0.85);
    mo.sitDown(motherSeat, [tx, tz], 'eat_sit');
    mo.wait(CLEANUP, 'eat_sit', [tx, tz]);
    // cleanup: pack everything back into the basket
    mo.standUp(motherStand, 'eat_sit');
    const packT: Partial<Record<CollectibleId, number>> = {};
    for (const id of unpackOrder) {
      if (!tables[id]) continue;
      packT[id] = mo.reach(tables[id], 'table', 'walk', 0.66);
    }
    const moBasketUp2 = mo.reach(basketOnTable, 'table');
    mo.move(parkedToWorld(EXIT_X, SEATS.FR.exitZ - 0.05), 'carry_side', 1.2);
    mo.wait(72.4, 'carry_side', [tx, tz]);
    const moIn = mo.enter(72.4);
    mo.ride(90);

    // ── SON ──────────────────────────────────────────────────
    const so = new TrackBuilder(ctx, ROLE_SEAT.son, 23.5);
    so.ride(35.9);
    const soOut = so.exit();
    so.move(sonPack, 'walk', 1.35);
    const soPackDown = so.reach([sonPack[0] + 0.4, sonPack[1] - 0.25], 'ground');
    const soPackSpot: Vec2 = [sonPack[0] + 0.36, sonPack[1] - 0.22];
    // jog to where the play loop is at that moment (aim slightly ahead)
    const playStart = so.t + 3.2;
    so.move(playAt(playStart), 'walk', 1.45);
    so.wait(playStart);
    so.play(CLEANUP - 2.2, playAt);
    so.move(sonPack, 'play_tag', 2.0);
    const soPackUp = so.reach(soPackSpot, 'ground');
    so.move([trashSpot[0] + 0.45, trashSpot[1] + 0.1]);
    const soTrashUp = so.reach(trashSpot, 'ground');
    so.move(parkedToWorld(0.55, -3.0), 'carry_side', 1.25);
    const soTrashIn = so.reach(faceCar, 'table', 'carry_side');
    const soTrunkLeave = so.t;
    so.move(parkedToWorld(-EXIT_X, SEATS.RL.exitZ - 0.05));
    so.wait(72.0, 'walk', [tx, tz]);
    const soIn = so.enter(72.0);
    so.ride(90);

    // ── DAUGHTER ─────────────────────────────────────────────
    const da = new TrackBuilder(ctx, ROLE_SEAT.daughter, 23.5);
    da.ride(36.3);
    const daOut = da.exit();
    da.move(blanketEdge, 'carry_walk', 1.2);
    const daSpread0 = da.t;
    const daSpreadMid = da.reach([matX, matZ], 'ground', 'carry_walk', 1.5);
    const daSpread1 = da.t;
    da.move([daughterSit[0] - 0.05, daughterSit[1] + 0.05]);
    const daPackDown = da.reach(daughterPack, 'ground');
    const daPlateOut = da.reach(tables.plateMat ?? daughterFace, 'ground', 'walk', 0.8);
    const daBottleOut = da.reach(tables.bottleMat ?? daughterFace, 'ground', 'walk', 0.8);
    da.sitDown(daughterSit, daughterFace, 'eat_sit_mat');
    da.wait(CLEANUP, 'eat_sit_mat', daughterFace);
    da.standUp([daughterSit[0] - 0.05, daughterSit[1] + 0.05], 'eat_sit_mat');
    const daPlateIn = da.reach(tables.plateMat ?? daughterFace, 'ground', 'walk', 0.8);
    const daBottleIn = da.reach(tables.bottleMat ?? daughterFace, 'ground', 'walk', 0.8);
    const daPackUp = da.reach(daughterPack, 'ground');
    da.move(blanketEdge);
    const daFold0 = da.t;
    const daFoldMid = da.reach([matX, matZ], 'ground', 'walk', 1.5);
    const daFold1 = da.t;
    da.move(parkedToWorld(EXIT_X, SEATS.RR.exitZ - 0.05), 'carry_walk', 1.25);
    da.wait(71.4, 'carry_walk', [tx, tz]);
    const daIn = da.enter(71.4);
    da.ride(90);

    this.tracks = { father: fa.segs, mother: mo.segs, son: so.segs, daughter: da.segs };

    // Doors: open just before each person gets out / in, shut right after
    const doorFor = (seat: SeatId, segs: Seg[]) => {
      for (const s of segs) {
        if (s.k === 'exit') this.doorWindows[seat].push([s.t0 - 0.9, s.t1 + 0.35]);
        if (s.k === 'enter') this.doorWindows[seat].push([s.t0 - 0.9, s.t1 + 0.15]);
      }
    };
    doorFor(ROLE_SEAT.father, fa.segs);
    doorFor(ROLE_SEAT.mother, mo.segs);
    doorFor(ROLE_SEAT.son, so.segs);
    doorFor(ROLE_SEAT.daughter, da.segs);
    this.doorWindows.tailgate.push([faCoolerUp - 1.6, moTrunkLeave + 0.2]);
    this.doorWindows.tailgate.push([
      Math.min(soTrashIn, faCoolerIn) - 1.4,
      Math.max(soTrunkLeave, faTrunkLeave) + 0.2,
    ]);

    this.blanketSpread = {
      t0: daSpreadMid,
      t1: daSpread1 - 0.1,
      fold0: daFold0 + 0.15,
      fold1: daFoldMid + 0.3,
    };
    void daSpread0;
    void daFold1;

    // ── Prop holder timelines ─────────────────────────────────
    const addProp = (obj: Object3D, carryYaw: number, events: HolderEvent[]) => {
      obj.updateMatrixWorld(true);
      const pos = obj.position.clone();
      const quat = obj.quaternion.clone();
      obj.position.set(0, 0, 0);
      obj.quaternion.identity();
      obj.updateMatrixWorld(true);
      const box = new Box3().setFromObject(obj);
      obj.position.copy(pos);
      obj.quaternion.copy(quat);
      this.props.push({ obj, height: Math.max(0.05, box.max.y - box.min.y), carryYaw, events });
    };
    const ev = (t: number, h: Holder, dur = 0.3): HolderEvent => ({ t, h, dur });

    addProp(camp.coolerGroup, 0, [
      ev(-1, { k: 'trunk', ...coolerTrunk, yaw: 0 }, 0),
      ev(faCoolerUp, { k: 'hands', who: 'father' }),
      ev(faCoolerDown, { k: 'ground', x: coolerHome[0], z: coolerHome[1], yaw: yawTo(fatherTable, coolerHome) }),
      ev(faCoolerUp2, { k: 'hands', who: 'father' }),
      ev(faCoolerIn, { k: 'trunk', ...coolerTrunk, yaw: 0 }),
    ]);
    addProp(camp.basketGroup, Math.PI / 2, [
      ev(-1, { k: 'trunk', ...basketTrunk, yaw: Math.PI / 2 }, 0),
      ev(moBasketUp, { k: 'handR', who: 'mother' }),
      ev(moBasketDown, { k: 'table', x: basketOnTable[0], z: basketOnTable[1], yaw: tYaw }),
      ev(moBasketUp2, { k: 'handR', who: 'mother' }),
      ev(moIn, { k: 'hidden' }, 0),
    ]);
    addProp(camp.backpackGroup, 0, [
      ev(-1, { k: 'hidden' }, 0),
      ev(soOut, { k: 'back', who: 'son' }, 0),
      ev(soPackDown, { k: 'ground', x: soPackSpot[0], z: soPackSpot[1], yaw: 0.6 }),
      ev(soPackUp, { k: 'back', who: 'son' }, 0.2),
      ev(soIn, { k: 'hidden' }, 0),
    ]);
    addProp(camp.backpackSmallGroup, 0, [
      ev(-1, { k: 'hidden' }, 0),
      ev(daOut, { k: 'back', who: 'daughter' }, 0),
      ev(daPackDown, { k: 'ground', x: daughterPack[0], z: daughterPack[1], yaw: -0.4 }),
      ev(daPackUp, { k: 'back', who: 'daughter' }, 0.2),
      ev(daIn, { k: 'hidden' }, 0),
    ]);
    addProp(camp.foldedBlanket, 0, [
      ev(-1, { k: 'hidden' }, 0),
      ev(daOut, { k: 'hug', who: 'daughter' }, 0),
      ev(daSpreadMid, { k: 'hidden' }, 0),
      ev(this.blanketSpread.fold1, { k: 'hug', who: 'daughter' }, 0),
      ev(daIn, { k: 'hidden' }, 0),
    ]);

    for (const it of camp.collectibles) {
      const home = tables[it.id];
      const onGround = it.id === 'plateMat' || it.id === 'bottleMat' || it.id === 'trash';
      const restH: Holder = onGround
        ? { k: 'ground', x: home[0], z: home[1], yaw: 0, lift: it.id === 'trash' ? 0 : 0.05 }
        : { k: 'table', x: home[0], z: home[1], yaw: 0 };
      if (it.id === 'plateMat' || it.id === 'bottleMat') {
        const tOut = it.id === 'plateMat' ? daPlateOut : daBottleOut;
        const tIn = it.id === 'plateMat' ? daPlateIn : daBottleIn;
        addProp(it.group, 0, [
          ev(-1, { k: 'hidden' }, 0),
          ev(tOut - 0.3, { k: 'into', container: 'backpackSmall' }, 0),
          ev(tOut, restH, 0.35),
          ev(tIn, { k: 'handR', who: 'daughter' }, 0.25),
          ev(tIn + 0.35, { k: 'into', container: 'backpackSmall' }, 0.3),
        ]);
        it.restPos.set(home[0], 0, home[1]);
        continue;
      }
      if (it.id === 'trash') {
        addProp(it.group, 0, [
          ev(-1, { k: 'hidden' }, 0),
          ev(trashOutT - 0.35, { k: 'handR', who: 'mother' }, 0.15),
          ev(trashOutT, restH, 0.25),
          ev(soTrashUp, { k: 'handR', who: 'son' }),
          ev(soTrashIn, { k: 'trunk', ...trashTrunk, yaw: 0 }),
          ev(87, { k: 'hidden' }, 0),
        ]);
        continue;
      }
      const tU = unpackT[it.id];
      const tP = packT[it.id];
      if (tU === undefined || tP === undefined) continue;
      addProp(it.group, 0, [
        ev(-1, { k: 'hidden' }, 0),
        ev(tU - 0.25, { k: 'handR', who: 'mother' }, 0.2),
        ev(tU, restH, 0.28),
        ev(tP, { k: 'handR', who: 'mother' }, 0.25),
        ev(tP + 0.3, { k: 'into', container: 'basket' }, 0.25),
      ]);
    }

    if (process.env.NODE_ENV === 'development') {
      // Handy when re-timing the choreography
      console.debug('[family] schedule', {
        fatherOut: faOut,
        fatherTrunkLeave: faTrunkLeave,
        fatherIn: faIn,
        motherIn: moIn,
        sonTrunk: soTrashIn,
        sonIn: soIn,
        daughterSpread: daSpread0,
        daughterIn: daIn,
        fireLight: this.fireLightT,
        grill: this.grillStartT,
      });
    }
  }

  // ── Public per-frame API ───────────────────────────────────
  doors(t: number): DoorState {
    const f = (k: keyof DoorState) => {
      let v = 0;
      for (const [a, b] of this.doorWindows[k]) {
        v = Math.max(v, smooth((t - a) / 0.8) * (1 - smooth((t - b) / 0.8)));
      }
      return v;
    };
    return { FL: f('FL'), FR: f('FR'), RL: f('RL'), RR: f('RR'), tailgate: f('tailgate') };
  }

  static doorAngle(open: number): number {
    return DOOR_OPEN_ANGLE * open;
  }

  /** 0 = folded / not yet laid out, 1 = fully spread. */
  blanketOpen(t: number): number {
    const b = this.blanketSpread;
    return smooth((t - b.t0) / (b.t1 - b.t0)) * (1 - smooth((t - b.fold0) / (b.fold1 - b.fold0)));
  }

  /** Position every family member and every prop for time t. */
  update(t: number, dt: number, snap: boolean, car: Object3D, carVisible: boolean): void {
    car.updateMatrixWorld(true);
    const roles: FamilyRole[] = ['father', 'mother', 'son', 'daughter'];
    for (const role of roles) {
      const rig = this.roster[role];
      const segs = this.tracks[role];
      let seg = segs[segs.length - 1];
      for (const s of segs) {
        if (t < s.t1) {
          seg = s;
          break;
        }
      }
      rig.root.visible = seg.k === 'seat' ? carVisible : true;
      this.applySeg(role, rig, seg, t, dt, snap, car);
      // 0 = not on foot, 1 = standing still / busy (doesn't yield), 2 = walking (yields)
      this.onFoot[role] = seg.k === 'move' || seg.k === 'play' ? 2 : seg.k === 'seat' || seg.k === 'exit' || seg.k === 'enter' ? 0 : 1;
    }
    // Personal space: people walking past each other step aside instead of
    // passing through one another.
    for (let i = 0; i < roles.length; i++) {
      for (let j = i + 1; j < roles.length; j++) {
        const mi = this.onFoot[roles[i]];
        const mj = this.onFoot[roles[j]];
        if (!mi || !mj || (mi === 1 && mj === 1)) continue;
        const wa = mi === 2 ? (mj === 2 ? 0.5 : 1) : 0;
        const wb = 1 - wa;
        const a = this.roster[roles[i]].root.position;
        const b = this.roster[roles[j]].root.position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const minD = 0.62;
        if (d < minD && d > 1e-4) {
          const push = minD - d;
          a.x -= (dx / d) * push * wa;
          a.z -= (dz / d) * push * wa;
          b.x += (dx / d) * push * wb;
          b.z += (dz / d) * push * wb;
          a.y = sampleTerrainHeight(a.x, a.z);
          b.y = sampleTerrainHeight(b.x, b.z);
        }
      }
    }
    this.carVisible = carVisible;
    for (const p of this.props) this.applyProp(p, t, car);
  }

  // ── Characters ─────────────────────────────────────────────
  private applySeg(
    role: FamilyRole,
    rig: HumanRig,
    seg: Seg,
    t: number,
    dt: number,
    snap: boolean,
    car: Object3D
  ): void {
    const u = clamp01((t - seg.t0) / Math.max(0.001, seg.t1 - seg.t0));
    const phase = t + (role === 'mother' ? 0.15 : role === 'son' ? 0.25 : role === 'daughter' ? 0.4 : 0);

    if (seg.k === 'seat' || seg.k === 'exit' || seg.k === 'enter') {
      const s = SEATS[ROLE_SEAT[role]];
      const hScale = rig.heightMeters / 1.75;
      const rootY = SEAT_HIP_Y - (rig.dims.shinLength + 0.07 * hScale);
      let lx = s.x;
      let ly = rootY;
      let lz = s.z;
      let lyaw = 0;
      let w = 0;
      if (seg.k !== 'seat') {
        const e = seg.k === 'exit' ? u : 1 - u;
        const a = smooth(e / 0.3);
        const b = smooth((e - 0.3) / 0.35);
        const c = smooth((e - 0.65) / 0.35);
        const x1 = s.side * 0.62;
        const x2 = s.side * 1.02;
        const x3 = s.side * EXIT_X;
        lx = s.x + (x1 - s.x) * a + (x2 - x1) * b + (x3 - x2) * c;
        lz = s.z + (s.exitZ - s.z) * b;
        ly = rootY * (1 - b);
        lyaw = s.side * (Math.PI / 2) * a;
        w = c;
      }
      this.v1.set(lx, ly, lz);
      car.localToWorld(this.v1);
      if (w > 0) {
        // settle onto the real ground as the feet take the weight
        this.v1.y = lerp(this.v1.y, sampleTerrainHeight(this.v1.x, this.v1.z), w);
      }
      rig.root.position.copy(this.v1);
      car.getWorldQuaternion(this.q1);
      this.q2.setFromAxisAngle(this.yAxis, lyaw);
      rig.root.quaternion.copy(this.q1).multiply(this.q2);
      // keep the yaw tracker in sync so the first step out doesn't spin
      this.v2.set(0, 0, 1).applyQuaternion(rig.root.quaternion);
      this.yawState[role] = Math.atan2(this.v2.x, this.v2.z);
      rig.gait.initialized = false;
      animateHumanRigBlend(rig, { pose: 'sit_car' }, { pose: 'walk' }, w, phase);
      return;
    }

    let x = 0;
    let z = 0;
    let yaw = 0;
    let a: PoseSpec = { pose: 'walk' };
    let b: PoseSpec | null = null;
    let w = 0;

    if (seg.k === 'move') {
      const dur = seg.t1 - seg.t0;
      const acc = Math.min(0.45, dur / 3);
      const v = seg.len / (dur - acc);
      const tau = clamp01(u) * dur;
      let sDist: number;
      if (tau < acc) sDist = (0.5 * v * tau * tau) / acc;
      else if (tau > dur - acc) sDist = seg.len - (0.5 * v * (dur - tau) * (dur - tau)) / acc;
      else sDist = v * (tau - acc / 2);
      const p = samplePath(seg, sDist);
      const ahead = samplePath(seg, Math.min(seg.len, sDist + 0.5));
      x = p[0];
      z = p[1];
      yaw =
        Math.hypot(ahead[0] - x, ahead[1] - z) > 0.05
          ? Math.atan2(ahead[0] - x, ahead[1] - z)
          : yawTo(seg.path[seg.path.length - 2], seg.path[seg.path.length - 1]);
      a = { pose: seg.pose };
    } else if (seg.k === 'stay') {
      [x, z] = seg.at;
      yaw = seg.yaw;
      a = { pose: seg.pose };
    } else if (seg.k === 'reach') {
      [x, z] = seg.at;
      yaw = seg.yaw;
      a = { pose: seg.base };
      b = { pose: seg.reachPose, reach: 1 };
      w = Math.sin(u * Math.PI);
      w = w * w * (3 - 2 * w);
    } else if (seg.k === 'sit' || seg.k === 'stand') {
      const e = seg.k === 'sit' ? smooth(u) : 1 - smooth(u);
      const from = seg.k === 'sit' ? seg.from : seg.to;
      const to = seg.k === 'sit' ? seg.to : seg.from;
      x = lerp(from[0], to[0], e);
      z = lerp(from[1], to[1], e);
      yaw = seg.yaw;
      a = { pose: 'walk' };
      b = { pose: seg.sitPose };
      w = e;
    } else if (seg.k === 'play') {
      const ph = t * this.play.rate;
      x = this.play.cx + Math.cos(ph) * this.play.rx;
      z = this.play.cz + Math.sin(ph) * this.play.rz;
      yaw = Math.atan2(-Math.sin(ph) * this.play.rx, Math.cos(ph) * this.play.rz);
      a = { pose: 'play_tag' };
    }

    rig.root.position.set(x, sampleTerrainHeight(x, z), z);
    const prev = this.yawState[role];
    let cur = yaw;
    if (prev !== null && !snap) {
      const k = 1 - Math.exp(-dt * 7.5);
      cur = prev + wrapAngle(yaw - prev) * k;
    }
    this.yawState[role] = cur;
    rig.root.rotation.set(0, cur, 0);
    if (b) animateHumanRigBlend(rig, a, b, w, phase);
    else animateHumanRigBlend(rig, a, a, 0, phase);
  }

  // ── Props ──────────────────────────────────────────────────
  private holderPose(
    p: PropTrack,
    h: Holder,
    car: Object3D,
    outPos: Vector3,
    outQuat: Quaternion
  ): boolean {
    switch (h.k) {
      case 'hidden':
        return false;
      case 'ground': {
        outPos.set(h.x, sampleTerrainHeight(h.x, h.z) + (h.lift ?? 0), h.z);
        outQuat.setFromAxisAngle(this.yAxis, h.yaw);
        return true;
      }
      case 'table': {
        outPos.set(h.x, this.camp.tableTopY + 0.005, h.z);
        outQuat.setFromAxisAngle(this.yAxis, h.yaw);
        return true;
      }
      case 'trunk': {
        if (!this.carVisible) return false;
        outPos.set(h.lx, TRUNK_Y, h.lz);
        car.localToWorld(outPos);
        car.getWorldQuaternion(outQuat);
        this.q2.setFromAxisAngle(this.yAxis, h.yaw);
        outQuat.multiply(this.q2);
        return true;
      }
      case 'into': {
        const c =
          h.container === 'basket'
            ? this.camp.basketGroup
            : h.container === 'cooler'
              ? this.camp.coolerGroup
              : this.camp.backpackSmallGroup;
        outPos.copy(c.position);
        outPos.y += 0.12;
        outQuat.copy(c.quaternion);
        return true;
      }
      default: {
        const rig = this.roster[h.who];
        rig.root.updateMatrixWorld(true);
        const yawQ = rig.root.quaternion;
        if (h.k === 'back') {
          rig.backMount.getWorldPosition(outPos);
          this.v2.set(0, 0, 1).applyQuaternion(yawQ);
          outPos.addScaledVector(this.v2, -0.16 * (rig.heightMeters / 1.75));
          outPos.y -= p.height * 0.62;
          outQuat.copy(yawQ);
          this.q2.setFromAxisAngle(this.yAxis, Math.PI);
          outQuat.multiply(this.q2);
          return true;
        }
        if (h.k === 'hands' || h.k === 'hug') {
          rig.handMountL.getWorldPosition(outPos);
          rig.handMountR.getWorldPosition(this.v2);
          outPos.add(this.v2).multiplyScalar(0.5);
          if (h.k === 'hands') {
            outPos.y -= p.height * 0.55;
          } else {
            this.v2.set(0, 0, 1).applyQuaternion(yawQ);
            outPos.addScaledVector(this.v2, -0.04);
            outPos.y -= 0.02;
          }
          outQuat.copy(yawQ);
          return true;
        }
        // single hand: big items hang from their handle, small ones sit in the palm
        const mount = h.k === 'handR' ? rig.handMountR : rig.handMountL;
        mount.getWorldPosition(outPos);
        if (p.height > 0.22) outPos.y -= 0.07 + p.height;
        else outPos.y -= 0.06 + p.height * 0.5;
        outQuat.copy(yawQ);
        this.q2.setFromAxisAngle(this.yAxis, p.carryYaw);
        outQuat.multiply(this.q2);
        return true;
      }
    }
  }

  private carVisible = false;
  private onFoot: Record<FamilyRole, number> = { father: 0, mother: 0, son: 0, daughter: 0 };
  private posA = new Vector3();
  private posB = new Vector3();
  private quatA = new Quaternion();
  private quatB = new Quaternion();

  private applyProp(p: PropTrack, t: number, car: Object3D): void {
    const evs = p.events;
    let i = 0;
    while (i + 1 < evs.length && evs[i + 1].t <= t) i++;
    const cur = evs[i];
    const visB = this.holderPose(p, cur.h, car, this.posB, this.quatB);
    const blendU = cur.dur > 0 ? (t - cur.t) / cur.dur : 1;
    if (blendU < 1 && i > 0) {
      const visA = this.holderPose(p, evs[i - 1].h, car, this.posA, this.quatA);
      if (visA && visB) {
        const e = smooth(blendU);
        p.obj.visible = true;
        p.obj.position.lerpVectors(this.posA, this.posB, e);
        p.obj.position.y += Math.sin(e * Math.PI) * 0.08;
        p.obj.quaternion.copy(this.quatA).slerp(this.quatB, e);
        return;
      }
    }
    // an item travelling "into" a container disappears once it gets there
    if (cur.h.k === 'into' && blendU >= 1) {
      p.obj.visible = false;
      return;
    }
    p.obj.visible = visB;
    if (visB) {
      p.obj.position.copy(this.posB);
      p.obj.quaternion.copy(this.quatB);
    }
  }
}

function xz(p: Vec2): { x: number; z: number } {
  return { x: p[0], z: p[1] };
}

function norm(p: Vec2): Vec2 {
  const l = Math.hypot(p[0], p[1]) || 1;
  return [p[0] / l, p[1] / l];
}

function samplePath(seg: { path: Vec2[]; cum: number[] }, s: number): Vec2 {
  const { path, cum } = seg;
  if (s <= 0) return path[0];
  for (let i = 1; i < path.length; i++) {
    if (s <= cum[i]) {
      const f = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
      return [lerp(path[i - 1][0], path[i][0], f), lerp(path[i - 1][1], path[i][1], f)];
    }
  }
  return path[path.length - 1];
}

/** Hides the blanket while folded and scales it open from the centre. */
export function applyBlanket(camp: CampSiteAssembly, open: number): void {
  const m: Mesh = camp.blanketMesh;
  if (open < 0.02) {
    m.visible = false;
    return;
  }
  m.visible = true;
  const s = 0.14 + 0.86 * open;
  m.scale.set(s, 1, 0.16 + 0.84 * open);
  m.position.set(camp.matPos[0], sampleTerrainHeight(camp.matPos[0], camp.matPos[1]), camp.matPos[1]);
}

