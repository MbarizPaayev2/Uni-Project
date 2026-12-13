// ============================================================
// Puts a vehicle on the ground the viewer actually sees.
// The terrain is drawn with 11–24 m triangles and the dirt road is a strip
// lying on them, so both can be up to a metre away from the exact height
// function. The car rests on its four wheels on that drawn surface.
// ============================================================

import { Box3, CatmullRomCurve3, Matrix4, Object3D, Vector3, type Mesh } from 'three';
import { RIVER_CUTOUT_MARGIN } from '@/r3f/environment/riverBedGeometry';
import { carveRiverChannel, distanceToRiverBank } from '@/r3f/environment/riverMath';
import { sampleCoarseTerrainHeight } from '@/r3f/environment/terrainMath';

export const ROAD_HALF_WIDTH = 3.1;
/** Height above the terrain triangles: [metres from the centre line, height]. */
const ROAD_PROFILE: ReadonlyArray<[number, number]> = [
  [0, 0.12],
  [0.35, 0.1],
  [0.7, 0.055],
  [1.2, 0.055],
  [1.45, 0.07],
  [2.2, 0.075],
  [2.55, 0.085],
  [3.1, -0.03],
];

export const createRoadCurve = () =>
  new CatmullRomCurve3([
    new Vector3(-34, 0, 178),
    new Vector3(-24, 0, 146),
    new Vector3(-16, 0, 122),
    new Vector3(-13.5, 0, 106),
    new Vector3(-14.5, 0, 92),
  ]);

/** u = -1..1 across the road. */
export function roadCrown(u: number): number {
  const d = Math.min(1, Math.abs(u)) * ROAD_HALF_WIDTH;
  let k = 1;
  while (k < ROAD_PROFILE.length - 1 && d > ROAD_PROFILE[k][0]) k++;
  const [d0, h0] = ROAD_PROFILE[k - 1];
  const [d1, h1] = ROAD_PROFILE[k];
  return h0 + ((h1 - h0) * (d - d0)) / (d1 - d0);
}

const ROAD_STEPS = 92;
let spine: Vector3[] | null = null;

function distanceToRoadCentre(x: number, z: number): number {
  if (!spine) {
    const curve = createRoadCurve();
    spine = Array.from({ length: ROAD_STEPS + 1 }, (_, i) => curve.getPoint(i / ROAD_STEPS));
  }
  let best = Infinity;
  for (let i = 0; i < ROAD_STEPS; i++) {
    const a = spine[i];
    const b = spine[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const k = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz);
    // Past either end there is no road
    if ((i === 0 && k < 0) || (i === ROAD_STEPS - 1 && k > 1)) continue;
    const c = Math.max(0, Math.min(1, k));
    best = Math.min(best, Math.hypot(x - a.x - dx * c, z - a.z - dz * c));
  }
  return best;
}

/** Height of the drawn surface: terrain triangles, the river bank cut into them, or the dirt road on top. */
export function visibleGroundHeight(x: number, z: number, terrainSegs: number): number {
  const coarse = sampleCoarseTerrainHeight(x, z, terrainSegs);
  const ground = distanceToRiverBank(x, z) < RIVER_CUTOUT_MARGIN ? carveRiverChannel(coarse, x, z) : coarse;
  const d = distanceToRoadCentre(x, z);
  return d >= ROAD_HALF_WIDTH ? ground : ground + Math.max(0, roadCrown(d / ROAD_HALF_WIDTH));
}

interface WheelBase {
  front: number;
  rear: number;
  halfTrack: number;
  bottom: number;
}

const wheelBases = new WeakMap<Object3D, WheelBase>();

function measureWheels(root: Object3D, wheels: Object3D[]): WheelBase {
  const cached = wheelBases.get(root);
  if (cached) return cached;
  root.updateWorldMatrix(true, true);
  const toLocal = new Matrix4().copy(root.matrixWorld).invert();
  const centre = new Vector3();
  const point = new Vector3();
  const box = new Box3();
  const meshToRoot = new Matrix4();
  let front = -Infinity;
  let rear = Infinity;
  let halfTrack = 0;
  let bottom = Infinity;
  const eachPoint = (wheel: Object3D, visit: (p: Vector3) => void) =>
    wheel.traverse((o) => {
      const pos = (o as Mesh).isMesh ? (o as Mesh).geometry.getAttribute('position') : null;
      if (!pos) return;
      meshToRoot.multiplyMatrices(toLocal, o.matrixWorld);
      for (let i = 0; i < pos.count; i++) visit(point.fromBufferAttribute(pos, i).applyMatrix4(meshToRoot));
    });
  for (const wheel of wheels) {
    box.makeEmpty();
    eachPoint(wheel, (p) => box.expandByPoint(p));
    if (box.isEmpty()) continue;
    box.getCenter(centre);
    // True tyre radius, whatever angle the wheel has been turned to
    let radius = 0;
    eachPoint(wheel, (p) => {
      radius = Math.max(radius, Math.hypot(p.y - centre.y, p.z - centre.z));
    });
    front = Math.max(front, centre.z);
    rear = Math.min(rear, centre.z);
    halfTrack = Math.max(halfTrack, Math.abs(centre.x));
    bottom = Math.min(bottom, centre.y - radius);
  }
  const base: WheelBase =
    front > rear ? { front, rear, halfTrack, bottom } : { front: 1.4, rear: -1.4, halfTrack: 0.8, bottom: 0 };
  wheelBases.set(root, base);
  return base;
}

const fwd = new Vector3();
const left = new Vector3();
const up = new Vector3();
const basis = new Matrix4();

/** Place `root` at (x, z) heading (dirX, dirZ) with all four tyres on the drawn ground. */
export function placeVehicleOnGround(
  root: Object3D,
  wheels: Object3D[],
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  terrainSegs: number
): void {
  const w = measureWheels(root, wheels);
  const len = Math.hypot(dirX, dirZ) || 1;
  const dx = dirX / len;
  const dz = dirZ / len;
  const at = (lx: number, lz: number) =>
    visibleGroundHeight(x + dx * lz + dz * lx, z + dz * lz - dx * lx, terrainSegs);
  const fl = at(w.halfTrack, w.front);
  const fr = at(-w.halfTrack, w.front);
  const rl = at(w.halfTrack, w.rear);
  const rr = at(-w.halfTrack, w.rear);

  const pitch = (fl + fr - rl - rr) / (2 * (w.front - w.rear));
  const roll = (fl + rl - fr - rr) / (4 * w.halfTrack);
  const mid = (fl + fr + rl + rr) / 4 - (pitch * (w.front + w.rear)) / 2;
  // Four points rarely share a plane: lift until no tyre is below the ground
  const twist = Math.abs(fl - fr - rl + rr) / 4;

  fwd.set(dx, pitch, dz).normalize();
  left.set(dz, roll, -dx);
  up.crossVectors(fwd, left).normalize();
  left.crossVectors(up, fwd).normalize();
  basis.makeBasis(left, up, fwd);
  root.quaternion.setFromRotationMatrix(basis);
  root.position.set(x, mid + twist - w.bottom, z);
}
