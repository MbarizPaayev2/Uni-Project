// ============================================================
// The tanker's attack run (film seconds, see filmClock). It comes in low over
// the forest from the south while the helicopter leaves, lets six tonnes of
// water go along the fire and climbs away.
// ============================================================

import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { PLANE_CUT, PLANE_END, filmToHeli } from './filmClock';
import { evaluateHelicopterPose } from './timeline';

const step = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

const SPEED = 41;
/** Middle of the drop, and when the aircraft is there. */
const MID_S = 5.5;
export const DROP_X = -8;
export const DROP_Z = 42;
const HEADING = Math.atan2(0.4, -0.917);
export const DROP_Y = sampleTerrainHeight(DROP_X, DROP_Z) + 49;
/** Seconds after the cut at which the doors open / the tanks are empty. */
export const DROP_FROM = 4.6;
export const DROP_TO = 6.3;
export const CUT_SIDE = 3.7;

const heading = (s: number) => HEADING + 0.5 * (1 - step(0.6, 4.4, s)) - 0.75 * step(7.2, 11, s);
const climb = (s: number) => -0.11 * (1 - step(2.2, 4.4, s)) + 0.2 * step(6.0, 8.2, s);

const DT = 0.05;
const S0 = -0.5;
const COUNT = Math.round((PLANE_END - PLANE_CUT + 1.5) / DT) + 1;
const TRACK: Array<[number, number, number]> = (() => {
  const out: Array<[number, number, number]> = [];
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < COUNT; i++) {
    out.push([x, y, z]);
    const s = S0 + (i + 0.5) * DT;
    const c = climb(s);
    x += Math.sin(heading(s)) * Math.cos(c) * SPEED * DT;
    z += Math.cos(heading(s)) * Math.cos(c) * SPEED * DT;
    y += Math.sin(c) * SPEED * DT;
  }
  const m = out[Math.round((MID_S - S0) / DT)].slice() as [number, number, number];
  return out.map(([a, b, c]) => [a - m[0] + DROP_X, b - m[1] + DROP_Y, c - m[2] + DROP_Z]);
})();

export function tankerPosition(s: number): [number, number, number] {
  const f = Math.max(0, Math.min(COUNT - 1.001, (s - S0) / DT));
  const i = Math.floor(f);
  const k = f - i;
  const a = TRACK[i];
  const b = TRACK[i + 1];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export interface TankerPose {
  pos: [number, number, number];
  pitch: number;
  yaw: number;
  roll: number;
}

export function tankerVisible(film: number): boolean {
  return film >= PLANE_CUT && film < PLANE_END;
}

export function evaluateTankerPose(film: number): TankerPose {
  const s = film - PLANE_CUT;
  const rate = (heading(s + 0.25) - heading(s - 0.25)) / 0.5;
  return {
    pos: tankerPosition(s),
    pitch: -climb(s) - 0.035 - 0.05 * step(DROP_FROM, DROP_FROM + 0.8, s) * (1 - step(6.2, 7.6, s)),
    yaw: heading(s),
    roll: -rate * 1.75 + Math.sin(s * 2.3) * 0.015,
  };
}

/** Camera for the whole sequence. */
export function evaluateTankerCamera(film: number): { pos: [number, number, number]; target: [number, number, number] } {
  const s = film - PLANE_CUT;
  const p = tankerPosition(s);
  if (s < CUT_SIDE) {
    // The helicopter clears the frame, the tanker grows out of the haze behind it
    const h = evaluateHelicopterPose(filmToHeli(film)).pos;
    const k = step(0.2, 1.5, s);
    const x = 36;
    const z = 40;
    return {
      pos: [x, sampleTerrainHeight(x, z) + 46 + s * 0.5, z],
      target: [
        h[0] * 0.45 + p[0] * 0.55 + (p[0] - (h[0] * 0.45 + p[0] * 0.55)) * k,
        h[1] * 0.45 + p[1] * 0.55 + (p[1] - 3 - (h[1] * 0.45 + p[1] * 0.55)) * k,
        h[2] * 0.45 + p[2] * 0.55 + (p[2] - (h[2] * 0.45 + p[2] * 0.55)) * k,
      ],
    };
  }
  // Side on and a little below, smoke behind: aircraft and falling water in one frame
  const cx = DROP_X + 0.917 * 58 + 3;
  const cz = DROP_Z + 0.4 * 58 - 6;
  const hold = step(4.6, 5.7, s) * (1 - step(7.6, 9.4, s));
  const lead = tankerPosition(s - 0.25);
  const w: [number, number, number] = [DROP_X + 2, DROP_Y - 9, DROP_Z - 5];
  const mix = (a: number, b: number) => a + (b - a) * hold;
  return {
    pos: [cx - (s - CUT_SIDE) * 0.6, DROP_Y - 5 + (s - CUT_SIDE) * 0.25, cz],
    target: [mix(lead[0], w[0]), mix(lead[1] - 4, w[1]), mix(lead[2], w[2])],
  };
}

/** Where a parcel of water released at `rel` is `age` seconds later (before it spreads). */
export function waterParcel(rel: number, age: number): [number, number, number] {
  const p = tankerPosition(rel);
  const h = heading(rel);
  // thrown forward with the aircraft, stopped by the air within a second
  const fwd = (SPEED / 2.1) * (1 - Math.exp(-2.1 * age));
  const vt = 15;
  const k = 9.81 / vt;
  const fall = vt * (age - (1 - Math.exp(-k * age)) / k) + 1.5 * age;
  return [p[0] + Math.sin(h) * fwd, p[1] - 2.0 - fall, p[2] + Math.cos(h) * fwd];
}
