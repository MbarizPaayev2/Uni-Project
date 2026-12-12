// ============================================================
// How the family car drives: in along the forest road, parked beside the
// glade, then a three-point turn (back out, stop, forward round the bend).
// Every leg is laid out by distance, and the body heading is stored along
// with it, so speed and heading never jump, not even where the car stops
// to change direction.
// ============================================================

import { CatmullRomCurve3, Vector3 } from 'three';
import { SUV_PARKED_POS } from './timeline';

const DEG = Math.PI / 180;
/** Nose direction while parked (0 = +Z, towards +X). */
const PARKED_YAW = 163 * DEG;
const WHEELBASE = 2.7;

/** Seconds of each manoeuvre. */
const ARRIVE: [number, number] = [22.4, 32.0];
const REVERSE: [number, number] = [76.2, 79.4];
const EXIT_FROM = 79.7;

interface Leg {
  length: number;
  x: number[];
  z: number[];
  /** Direction of travel. */
  yaw: number[];
}

const STEP = 0.2;

/** Points left behind by straight runs and bends: [metres, degrees turned]. */
function turtle(x: number, z: number, yaw: number, moves: Array<[number, number]>): Vector3[] {
  const out = [new Vector3(x, 0, z)];
  for (const [metres, turn] of moves) {
    const n = Math.max(1, Math.round(metres / 0.8));
    for (let i = 0; i < n; i++) {
      const mid = yaw + (turn * DEG) / n / 2;
      x += (Math.sin(mid) * metres) / n;
      z += (Math.cos(mid) * metres) / n;
      yaw += (turn * DEG) / n;
      out.push(new Vector3(x, 0, z));
    }
  }
  return out;
}

function layOut(points: Vector3[]): Leg {
  const curve = new CatmullRomCurve3(points, false, 'centripetal');
  curve.arcLengthDivisions = 1200;
  const length = curve.getLength();
  const n = Math.round(length / STEP);
  const raw: number[] = [];
  const leg: Leg = { length, x: [], z: [], yaw: [] };
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n);
    const d = curve.getTangentAt(i / n);
    leg.x.push(p.x);
    leg.z.push(p.z);
    let yaw = Math.atan2(d.x, d.z);
    if (i > 0) yaw += Math.round((raw[i - 1] - yaw) / (2 * Math.PI)) * 2 * Math.PI;
    raw.push(yaw);
  }
  // A driver turns the wheel gradually: average the heading over about 2 m
  for (let i = 0; i <= n; i++) {
    const w = Math.min(6, i, n - i);
    let sum = 0;
    for (let k = -w; k <= w; k++) sum += raw[i + k];
    leg.yaw.push(sum / (2 * w + 1));
  }
  return leg;
}

const [PX, , PZ] = SUV_PARKED_POS;

const arriveLeg = layOut([
  new Vector3(-36, 0, 185),
  new Vector3(-25, 0, 149),
  new Vector3(-16.5, 0, 124),
  new Vector3(PX - Math.sin(PARKED_YAW) * 4, 0, PZ - Math.cos(PARKED_YAW) * 4),
  new Vector3(PX - Math.sin(PARKED_YAW) * 1.5, 0, PZ - Math.cos(PARKED_YAW) * 1.5),
  new Vector3(PX, 0, PZ),
]);

/** Backwards: straight out, then the tail swings towards the glade. */
const reversePoints = turtle(PX, PZ, PARKED_YAW - Math.PI, [[2, 0], [7.6, 79], [1, 0]]);
const reverseLeg = layOut(reversePoints);
const cusp = reversePoints[reversePoints.length - 1];

const exitLeg = layOut([
  ...turtle(cusp.x, cusp.z, PARKED_YAW + 79 * DEG - 2 * Math.PI, [[1, 0], [10.3, 101]]),
  new Vector3(-19.6, 0, 131),
  new Vector3(-24.6, 0, 147.5),
  new Vector3(-34.5, 0, 179),
  new Vector3(-44, 0, 209),
]);

export interface CarPose {
  x: number;
  z: number;
  /** Nose direction. */
  yaw: number;
  /** Front wheel angle. */
  steer: number;
  moving: boolean;
  reversing: boolean;
}

function at(leg: Leg, metres: number, reversing: boolean, moving: boolean): CarPose {
  const n = leg.x.length - 1;
  const read = (a: number[], s: number): number => {
    const f = Math.max(0, Math.min(n, (s / leg.length) * n));
    const i = Math.min(n - 1, Math.floor(f));
    return a[i] + (a[i + 1] - a[i]) * (f - i);
  };
  const bend = (read(leg.yaw, metres + 0.8) - read(leg.yaw, metres - 0.8)) / 1.6;
  const steer = Math.max(-0.55, Math.min(0.55, Math.atan(WHEELBASE * bend)));
  return {
    x: read(leg.x, metres),
    z: read(leg.z, metres),
    yaw: read(leg.yaw, metres) + (reversing ? Math.PI : 0),
    steer: reversing ? -steer : steer,
    moving,
    reversing,
  };
}

const smooth = (x: number): number => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

const TOP_SPEED = 10;
const PULL = 1.6;

export function evaluateCarPose(t: number): CarPose {
  if (t < ARRIVE[1]) {
    // rolls in at road speed and brakes to a stop; the first metres are off screen
    const left = 1 - Math.max(0, (t - ARRIVE[0]) / (ARRIVE[1] - ARRIVE[0]));
    return at(arriveLeg, arriveLeg.length - 62 * Math.pow(left, 1.6), false, left > 0.01);
  }
  if (t <= REVERSE[0]) return at(reverseLeg, 0, true, false);
  if (t < EXIT_FROM) {
    const k = (t - REVERSE[0]) / (REVERSE[1] - REVERSE[0]);
    return at(reverseLeg, reverseLeg.length * smooth(k), true, k < 1);
  }
  const s = t - EXIT_FROM;
  const metres = ((TOP_SPEED * TOP_SPEED) / PULL) * Math.log(Math.cosh((PULL * s) / TOP_SPEED));
  return at(exitLeg, metres, false, true);
}
