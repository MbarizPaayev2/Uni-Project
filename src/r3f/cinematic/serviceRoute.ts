// ============================================================
// Where the other services are, second by second (film time), and the camera
// that follows them. Two sequences are cut into the story (see filmClock):
//   scouts  – the forest guard's UAZ-469 and the UAZ Hunter race to the smoke
//   relief  – the fire is out: Red Crescent Land Cruiser and truck, then the
//             state water service on the burnt bank takes river samples, and
//             the first green shoots stand up out of the ash
// Pure functions: seeking works.
// ============================================================

import { CatmullRomCurve3, Vector3 } from 'three';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { riverCenterX, riverHalfWidth, riverWaterY } from '@/r3f/environment/riverMath';
import { CONVOY_CUT, CONVOY_END, RELIEF_CUT, RELIEF_END } from './filmClock';
import { RENEWAL_SHOT } from './timeline';
import { createRoadCurve } from './vehicleGround';

export type ServiceVehicleId = 'uaz469' | 'hunter' | 'cruiser' | 'truck' | 'l200';

export interface DrivePose {
  visible: boolean;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  /** Metres driven, for the wheels. */
  travelled: number;
  speed: number;
}

export interface ShotPose {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

const step = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mix3 = (a: [number, number, number], b: [number, number, number], k: number): [number, number, number] => [
  mix(a[0], b[0], k),
  mix(a[1], b[1], k),
  mix(a[2], b[2], k),
];
const above = (x: number, y: number, z: number): [number, number, number] => [x, sampleTerrainHeight(x, z) + y, z];

// ── Road, measured in metres from its far (southern) end ────
const curve = createRoadCurve();
curve.arcLengthDivisions = 400;
const ROAD_LENGTH = curve.getLength();
const pt = new Vector3();
const tan = new Vector3();

const bankCurve = new CatmullRomCurve3([
  new Vector3(-8.2, 0, 108.4),
  new Vector3(-1.5, 0, 107.3),
  new Vector3(4.6, 0, 105.6),
  new Vector3(8.4, 0, 103.2),
  new Vector3(9.2, 0, 101.0),
]);
const BANK_LENGTH = bankCurve.getLength();

function roadPose(d: number): { x: number; z: number; dirX: number; dirZ: number } {
  const u = Math.max(0, Math.min(1, d / ROAD_LENGTH));
  curve.getPointAt(u, pt);
  curve.getTangentAt(u, tan);
  const over = d < 0 ? d : Math.max(0, d - ROAD_LENGTH);
  return { x: pt.x + tan.x * over, z: pt.z + tan.z * over, dirX: tan.x, dirZ: tan.z };
}

/** Steady driving that brakes evenly and stands still at `end` at second `stopAt`. */
function rollToStop(s: number, end: number, speed: number, stopAt: number, braking: number): [d: number, v: number] {
  if (s >= stopAt) return [end, 0];
  const left = stopAt - s;
  if (left < braking) return [end - (speed * left * left) / (2 * braking), (speed * left) / braking];
  return [end - (speed * braking) / 2 - speed * (left - braking), speed];
}

export const PARKED: Record<'uaz469' | 'hunter' | 'l200', [x: number, z: number, dirX: number, dirZ: number]> = {
  uaz469: [-5.6, 115.4, 0.12, -1],
  hunter: [-2.2, 116.4, -0.1, -1],
  l200: [9.2, 101.0, 0.05, -1],
};

/** Seconds into the relief sequence at which its shots change. */
export const RELIEF_L200 = 5.6;
export const RELIEF_RIVER = 10.4;
export const RELIEF_BOTTLE = 15.6;
export const RELIEF_RENEWAL = 20.6;
const SCOUT_CHASE = 4.5;
const SCOUT_SECOND = 6.9;
const SCOUT_SPEED = 11.5;

const LEAVE = 400; // film second after which everything is faded out anyway

export function evaluateServiceVehicle(id: ServiceVehicleId, film: number): DrivePose {
  if (id === 'uaz469' || id === 'hunter') {
    const s = film - CONVOY_CUT;
    if (film < CONVOY_END) {
      // The second car keeps about 13 m behind, not quite evenly
      const run = s < SCOUT_CHASE ? -2 + SCOUT_SPEED * s : 14 + SCOUT_SPEED * 0.92 * (s - SCOUT_CHASE);
      const d = run - (id === 'hunter' ? 12.5 + Math.sin(s * 0.8) * 0.7 : 0);
      return { visible: s >= 0, ...roadPose(d), travelled: d, speed: SCOUT_SPEED };
    }
  } else if (id === 'l200') {
    const s = film - RELIEF_CUT;
    if (s < RELIEF_RIVER) {
      // Off the road and over the burnt glade, down to the river
      const [d, v] = rollToStop(s - RELIEF_L200, BANK_LENGTH, 4.9, 4.7, 2.2);
      const u = Math.max(0, Math.min(1, d / BANK_LENGTH));
      bankCurve.getPointAt(u, pt);
      bankCurve.getTangentAt(u, tan);
      return { visible: s >= RELIEF_L200, x: pt.x, z: pt.z, dirX: tan.x, dirZ: tan.z, travelled: d, speed: v };
    }
  } else {
    const s = film - RELIEF_CUT;
    const lead = id === 'cruiser';
    const [d, v] = rollToStop(s, lead ? 59.5 : 47.5, 7.6, lead ? 5.2 : 5.5, 2.6);
    return { visible: s >= 0 && film < LEAVE, ...roadPose(d), travelled: d, speed: v };
  }
  const [x, z, dirX, dirZ] = PARKED[id];
  return { visible: film < LEAVE, x, z, dirX, dirZ, travelled: 0, speed: 0 };
}

// ── Water sampling spot on the river bank ───────────────────
const SAMPLE_Z = 92.4;
const edgeX = riverCenterX(SAMPLE_Z) - riverHalfWidth(SAMPLE_Z);
export const SAMPLE_WATER: [number, number, number] = [edgeX + 0.2, riverWaterY(SAMPLE_Z), SAMPLE_Z];
/** Kneeling inspector, and the colleague who writes the protocol. */
export const SAMPLER_SPOT: [number, number] = [edgeX - 0.5, SAMPLE_Z + 0.12];
export const WRITER_SPOT: [number, number] = [edgeX - 1.75, SAMPLE_Z + 1.75];

export function serviceShotActive(film: number): boolean {
  return (film >= CONVOY_CUT && film < CONVOY_END) || (film >= RELIEF_CUT && film < RELIEF_END);
}

/** Camera for both sequences. */
export function evaluateServiceCamera(film: number): ShotPose {
  if (film < CONVOY_END) {
    const s = film - CONVOY_CUT;
    if (s < SCOUT_CHASE) {
      // Long lens, down at the verge: the cars grow out of the bend and rush past
      const car = evaluateServiceVehicle('uaz469', film);
      const k = step(0, SCOUT_CHASE, s);
      return {
        pos: above(-13.2 - k * 0.3, 0.95, 127.5),
        target: [mix(car.x, -25, 0.15), sampleTerrainHeight(car.x, car.z) + 1.15, car.z + 1.5],
        fov: 26 + k * 12,
      };
    }
    // Rigged ahead of the first car, then ahead of the second one
    const second = s >= SCOUT_SECOND;
    const car = evaluateServiceVehicle(second ? 'hunter' : 'uaz469', film);
    const k = second
      ? (s - SCOUT_SECOND) / (CONVOY_END - CONVOY_CUT - SCOUT_SECOND)
      : (s - SCOUT_CHASE) / (SCOUT_SECOND - SCOUT_CHASE);
    const ahead = second ? 6.6 - k * 1.1 : 8.4 - k * 1.4;
    const side = second ? -2.6 + k * 0.5 : 3.1 - k * 0.6;
    const px = car.x + car.dirX * ahead - car.dirZ * side;
    const pz = car.z + car.dirZ * ahead + car.dirX * side;
    return {
      pos: above(px, second ? 1.15 : 1.45, pz),
      target: [car.x - car.dirX * 2, sampleTerrainHeight(car.x, car.z) + 1.2, car.z - car.dirZ * 2],
      fov: second ? 40 : 42,
    };
  }
  const s = film - RELIEF_CUT;
  if (s < RELIEF_L200) {
    const k = step(0.4, RELIEF_L200, s);
    const car = evaluateServiceVehicle('cruiser', film);
    return {
      pos: mix3(above(-11.4, 1.5, 113.6), above(-9.6, 2.7, 115.6), k),
      target: [mix(car.x, -19.4, 0.45), sampleTerrainHeight(car.x, car.z) + 1.5, mix(car.z, 127, 0.4)],
      fov: mix(30, 46, k),
    };
  }
  if (s < RELIEF_RIVER) {
    // Alongside the pick-up, close enough to read the door; the burnt forest behind it
    const car = evaluateServiceVehicle('l200', film);
    const k = (s - RELIEF_L200) / (RELIEF_RIVER - RELIEF_L200);
    const along = mix(2.1, 0.3, step(0, 1, k));
    const off = mix(4.7, 4.3, k);
    const y = sampleTerrainHeight(car.x, car.z);
    return {
      pos: [car.x + car.dirX * along - car.dirZ * off, y + 1.2, car.z + car.dirZ * along + car.dirX * off],
      target: [car.x + car.dirX * along * 0.4, y + 0.98, car.z + car.dirZ * along * 0.4],
      fov: 50,
    };
  }
  if (s < RELIEF_BOTTLE) {
    const k = step(RELIEF_RIVER, RELIEF_BOTTLE, s);
    const y = riverWaterY(SAMPLE_Z);
    return {
      pos: [edgeX + 3.6 - k * 0.9, y + 0.9 + k * 0.2, SAMPLE_Z + 4.0 - k * 0.9],
      target: [edgeX - 1.35, y + 0.95, SAMPLE_Z - 0.2],
      fov: 46,
    };
  }
  if (s < RELIEF_RENEWAL) {
    const k = step(RELIEF_BOTTLE, RELIEF_RENEWAL, s);
    const y = riverWaterY(SAMPLE_Z);
    // Over the shoulder onto the bottle, then up the river to the mountain
    const up = step(0.45, 1, k);
    return {
      pos: [edgeX - 0.75 - k * 0.5, y + 1.55 + k * 0.45, SAMPLE_Z + 2.7 + k * 0.6],
      target: mix3([SAMPLE_WATER[0] - 0.15, y + 0.8, SAMPLE_Z], [edgeX + 7.5, y + 4.6, SAMPLE_Z - 40], up),
      fov: mix(34, 46, up),
    };
  }
  // Down at the ash: ends exactly where the story's last take begins
  const k = step(RELIEF_RENEWAL, RELIEF_END - RELIEF_CUT, s);
  const { pos, target, fov } = RENEWAL_SHOT;
  return {
    pos: [pos[0] - (1 - k) * 0.42, pos[1] - (1 - k) * 0.1, pos[2] - (1 - k) * 0.12],
    target,
    fov: mix(27, fov ?? 34, k),
  };
}
