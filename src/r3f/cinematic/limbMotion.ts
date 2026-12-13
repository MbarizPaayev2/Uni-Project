// ============================================================
// Burning limbs — pure, seekable motion (no state between frames).
//   hold    limb sits on the trunk, the fire weakens it, it sags and shivers
//   crack   fibres tear: it swings down on the last strip of wood
//   fall    free fall with drift and rotation
//   topple  the tip digs in, the heavy end comes down
//   rest    lies in the ash and burns out
// The same timings drive the crack and thud sounds.
// ============================================================

import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { distanceToRiverBank } from '@/r3f/environment/riverMath';

export interface Limb {
  /** Joint on the trunk. */
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
  yaw: number;
  length: number;
  tIgnite: number;
  tCrack: number;
  tDetach: number;
  tHit: number;
  tRest: number;
  /** Values at the moment of release / impact. */
  comX: number;
  comY: number;
  comZ: number;
  tipX: number;
  tipZ: number;
  tipY: number;
  hitPitch: number;
  twist: number;
  seed: number;
}

export interface LimbPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Angle of the limb against the horizon, positive = tip up. */
  pitch: number;
  roll: number;
  /** 0..1 amount of flame on the limb. */
  flame: number;
}

const G = 9.81;
const COM = 0.42; // centre of mass, fraction of length from the thick end
const TIP = 1 - COM;
const SWING = 0.62; // seconds the limb hangs on torn fibres
const REST_PITCH = 0.2;
const SAG_PITCH = -0.16;
const RELEASE_PITCH = -0.95;
const FALL_SPIN = -0.55;
const DRIFT = 1.7;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export interface LimbSpec {
  x: number;
  z: number;
  /** Height of the joint above the ground and trunk radius there. */
  h: number;
  r: number;
  dir: readonly [number, number];
  length: number;
  tCrack: number;
}

export function createLimb(spec: LimbSpec, index: number): Limb {
  const len = Math.hypot(spec.dir[0], spec.dir[1]);
  const dirX = spec.dir[0] / len;
  const dirZ = spec.dir[1] / len;
  const ground = sampleTerrainHeight(spec.x, spec.z);
  const L = spec.length;
  const x = spec.x + dirX * spec.r * 0.7;
  const z = spec.z + dirZ * spec.r * 0.7;
  const y = ground + spec.h;
  const tDetach = spec.tCrack + SWING;

  const c = Math.cos(RELEASE_PITCH);
  const s = Math.sin(RELEASE_PITCH);
  const comX = x + dirX * L * COM * c;
  const comZ = z + dirZ * L * COM * c;
  const comY = y + L * COM * s;

  // First moment the tip touches the ground
  let T = 0;
  let tipX = 0;
  let tipZ = 0;
  let tipY = 0;
  let pitch = RELEASE_PITCH;
  for (T = 0.02; T < 3; T += 0.01) {
    pitch = RELEASE_PITCH + FALL_SPIN * T;
    const d = DRIFT * T;
    tipX = comX + dirX * (d + L * TIP * Math.cos(pitch));
    tipZ = comZ + dirZ * (d + L * TIP * Math.cos(pitch));
    tipY = sampleTerrainHeight(tipX, tipZ);
    if (comY - 1.2 * T - 0.5 * G * T * T + L * TIP * Math.sin(pitch) <= tipY) break;
  }
  const rnd = Math.sin(index * 91.7 + 3.1) * 43758.5453;
  const seed = rnd - Math.floor(rnd);
  return {
    x, y, z, dirX, dirZ, yaw: Math.atan2(-dirZ, dirX), length: L,
    tIgnite: spec.tCrack - 10 - seed * 4,
    tCrack: spec.tCrack, tDetach, tHit: tDetach + T, tRest: tDetach + T + 0.75,
    comX, comY, comZ, tipX, tipY, tipZ, hitPitch: pitch,
    twist: seed > 0.5 ? 0.55 + seed * 0.3 : -0.55 - seed * 0.3,
    seed,
  };
}

export function evaluateLimb(b: Limb, t: number): LimbPose {
  const flame =
    clamp01((t - b.tIgnite) / 5) * (1 - clamp01((t - b.tRest - 5) / 26)) * (t < b.tIgnite ? 0 : 1) *
    (1 - clamp01((t - 176.4) / 2.8)); // the crews put everything out

  if (t < b.tCrack) {
    const k = clamp01((t - b.tIgnite) / (b.tCrack - b.tIgnite));
    const shiver = Math.sin(t * 17 + b.seed * 20) * 0.018 * k * k;
    return {
      x: b.x, y: b.y, z: b.z, yaw: b.yaw, roll: 0, flame,
      pitch: REST_PITCH + (SAG_PITCH - REST_PITCH) * k * k + shiver,
    };
  }
  if (t < b.tDetach) {
    // Jolt, short stop on the torn fibres, then it gives way
    const u = (t - b.tCrack) / SWING;
    const drop = u < 0.22 ? 0.26 * Math.sin((u / 0.22) * Math.PI * 0.5) : 0.26 + 0.74 * ((u - 0.22) / 0.78) ** 2;
    return {
      x: b.x, y: b.y, z: b.z, yaw: b.yaw, roll: u * u * 0.12, flame,
      pitch: SAG_PITCH + (RELEASE_PITCH - SAG_PITCH) * drop,
    };
  }
  if (t < b.tHit) {
    const T = t - b.tDetach;
    const pitch = RELEASE_PITCH + FALL_SPIN * T;
    const d = DRIFT * T - Math.cos(pitch) * b.length * COM;
    return {
      x: b.comX + b.dirX * d, z: b.comZ + b.dirZ * d,
      y: b.comY - 1.2 * T - 0.5 * G * T * T - Math.sin(pitch) * b.length * COM,
      yaw: b.yaw, pitch, roll: 0.12 + T * 0.5, flame,
    };
  }
  // Pivot on the buried tip until the thick end lands, with one small bounce
  const u = clamp01((t - b.tHit) / (b.tRest - b.tHit));
  const after = Math.max(0, t - b.tRest);
  const bounce = after < 0.9 ? Math.abs(Math.sin(after * 7.4)) * 0.075 * Math.exp(-after * 4.2) : 0;
  const pitch = b.hitPitch * (1 - u * u) - bounce;
  const yaw = b.yaw + b.twist * u;
  const run = Math.cos(pitch) * b.length;
  const x = b.tipX - Math.cos(yaw) * run;
  const z = b.tipZ + Math.sin(yaw) * run;
  const lying = u >= 1 ? 1 : u * u;
  // Follow the ground at the thick end once it lies down
  const y = b.tipY + 0.1 - Math.sin(pitch) * b.length + (sampleTerrainHeight(x, z) - b.tipY) * lying;
  return { x, y, z, yaw, pitch: pitch - Math.atan2(sampleTerrainHeight(x, z) - b.tipY, b.length) * lying, roll: 0.5, flame };
}

// ── Cast: limbs of the real trees that stand in the filmed fire ───────────────
const SPECS: LimbSpec[] = [
  // 114–122.6 s: gliding shot along the fire front
  { x: 8.3, z: 69.5, h: 7.2, r: 0.6, dir: [0.75, 0.65], length: 4.4, tCrack: 117.4 },
  { x: 0.5, z: 74.3, h: 4.4, r: 0.35, dir: [0.8, 0.6], length: 3.2, tCrack: 119.6 },
  { x: -6.4, z: 72.1, h: 6.6, r: 0.6, dir: [0.8, 0.6], length: 4.2, tCrack: 121.4 },
  // 122.6–131.4 s: close shot under the burning broadleaf
  { x: -2.4, z: 78.2, h: 6.6, r: 0.62, dir: [0.96, 0.28], length: 4.6, tCrack: 124.6 },
  { x: 0.5, z: 74.3, h: 5.2, r: 0.3, dir: [0.35, 0.94], length: 3.2, tCrack: 126.6 },
  { x: -2.4, z: 78.2, h: 7.4, r: 0.58, dir: [0.62, 0.78], length: 4.4, tCrack: 128.4 },
  { x: -2.4, z: 78.2, h: 5.2, r: 0.66, dir: [-0.62, 0.78], length: 3.6, tCrack: 129.9 },
  // 171–181 s: firefighters on the ground
  { x: -2.4, z: 78.2, h: 8.4, r: 0.54, dir: [-0.1, 0.99], length: 3.8, tCrack: 172.4 },
  { x: 8.3, z: 69.5, h: 6.0, r: 0.64, dir: [-0.7, 0.7], length: 4.0, tCrack: 174.2 },
  { x: 8.3, z: 69.5, h: 8.4, r: 0.55, dir: [0.2, 0.98], length: 3.8, tCrack: 179.4 },
];

export const LIMBS: Limb[] = SPECS.map(createLimb).filter((l) => distanceToRiverBank(l.tipX, l.tipZ) > 0.5);
