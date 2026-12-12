// ============================================================
// Timber fire lookout: four tall weathered legs with cross-braced storeys,
// zigzag stairs, a white cabin with windows all the way round under a flat
// overhanging roof, and a gallery with a wooden railing.
// ============================================================

import { BoxGeometry, BufferGeometry, CylinderGeometry, Quaternion, Vector3, Matrix4 } from 'three';

export type BaseMat =
  | 'concrete' | 'stone' | 'steel' | 'dark' | 'timber' | 'roof' | 'wall' | 'yellow' | 'white' | 'glass' | 'lamp'
  | 'padBeacon' | 'towerBeacon' | 'wood' | 'redwood' | 'planks' | 'window' | 'flatRoof' | 'solar' | 'orange' | 'screen';
type P3 = [number, number, number];

export interface PartBag {
  add(mat: BaseMat, geo: BufferGeometry, x?: number, y?: number, z?: number, ry?: number): void;
  box(mat: BaseMat, w: number, h: number, d: number, x: number, y: number, z: number, ry?: number): void;
  beam(mat: BaseMat, a: P3, b: P3, r: number): void;
}

export const TOWER = { x: -21, z: 10, floor: 31, base: 4.7, top: 3.2 };

/** Square timber from a to b with the grain along it. */
function timber(bag: PartBag, mat: BaseMat, a: P3, b: P3, w: number, h = w): void {
  const va = new Vector3(...a);
  const dir = new Vector3(...b).sub(va);
  const len = dir.length();
  const g = new BoxGeometry(w, len, h);
  const uv = g.getAttribute('uv');
  const shift = Math.abs(Math.sin(a[0] * 12.9 + a[1] * 3.1 + b[2] * 7.7));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.24 + shift, (uv.getY(i) * len) / 3 + shift * 5);
  const y = dir.clone().divideScalar(len);
  const x = Math.abs(y.y) > 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0).cross(y).normalize();
  const z = x.clone().cross(y).normalize();
  x.copy(y).cross(z);
  g.applyQuaternion(new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)));
  va.addScaledVector(dir, 0.5);
  bag.add(mat, g, va.x, va.y, va.z);
}

export function addWatchTower(bag: PartBag): void {
  const { x, z, floor, base, top } = TOWER;
  const { box } = bag;
  const t = (a: P3, b: P3, w: number, h?: number, mat: BaseMat = 'wood') => timber(bag, mat, a, b, w, h);
  const half = (y: number) => base + ((top - base) * y) / floor;
  const corner = (i: number, y: number): P3 => {
    const s = half(y);
    return [x + (i === 0 || i === 3 ? -s : s), y, z + (i < 2 ? -s : s)];
  };

  // Legs, girts and double cross braces
  const LEVELS = 6;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const foot = corner(i, 0);
    box('concrete', 1.3, 0.7, 1.3, foot[0], 0.35, foot[2]);
    t(corner(i, 0.5), corner(i, floor), 0.42);
    for (let l = 0; l < LEVELS; l++) {
      const y0 = 0.9 + (l / LEVELS) * (floor - 0.9);
      const y1 = 0.9 + ((l + 1) / LEVELS) * (floor - 0.9);
      t(corner(i, y0), corner(j, y1), 0.12, 0.26);
      t(corner(j, y0), corner(i, y1), 0.12, 0.26);
      t(corner(i, y1), corner(j, y1), 0.16, 0.32);
      if (l === 0) t(corner(i, y0), corner(j, y0), 0.16, 0.32);
      // steel plates over the joints
      const m = corner(i, y1);
      box('dark', 0.5, 0.5, 0.5, m[0], y1, m[2]);
    }
  }

  // Zigzag stairs inside the legs
  const FLIGHTS = 12;
  const STEPS = 12;
  for (let f = 0; f < FLIGHTS; f++) {
    const y0 = (f / FLIGHTS) * floor;
    const y1 = ((f + 1) / FLIGHTS) * floor;
    const dir = f % 2 === 0 ? 1 : -1;
    const sz = z + dir * 0.7;
    const run = 1.75;
    for (let k = 0; k < STEPS; k++) {
      const u = (k + 0.5) / STEPS;
      box('timber', 0.32, 0.06, 1.1, x + dir * (-run + 2 * run * u), y0 + (y1 - y0) * u, sz);
    }
    for (const off of [-0.6, 0.6]) {
      t([x - dir * run, y0, sz + off], [x + dir * run, y1, sz + off], 0.07, 0.28);
      t([x - dir * run, y0 + 1, sz + off], [x + dir * run, y1 + 1, sz + off], 0.07, 0.1);
      for (const u of [0.08, 0.5, 0.92]) {
        const px = x + dir * (-run + 2 * run * u);
        const py = y0 + (y1 - y0) * u;
        t([px, py, sz + off], [px, py + 1, sz + off], 0.07);
      }
    }
    if (f < FLIGHTS - 1) {
      box('timber', 0.9, 0.09, 2.7, x + dir * (run + 0.4), y1, z);
      t([x + dir * (run + 0.8), y1 + 1, z - 1.3], [x + dir * (run + 0.8), y1 + 1, z + 1.3], 0.07, 0.1);
    }
  }

  // Gallery: joists, red deck, railing with a diagonal in every bay
  const g = 5.1;
  for (let k = -5; k <= 5; k++) t([x + k * 0.98, floor - 0.12, z - g], [x + k * 0.98, floor - 0.12, z + g], 0.12, 0.26);
  for (const s of [-1, 1]) {
    t([x - g, floor - 0.4, z + s * top], [x + g, floor - 0.4, z + s * top], 0.24, 0.36);
    for (const q of [-1, 1]) t([x + q * top, floor - 3, z + s * top], [x + q * (g - 0.2), floor - 0.4, z + s * (g - 0.2)], 0.16);
  }
  box('redwood', g * 2, 0.16, g * 2, x, floor + 0.09, z);
  for (const s of [-1, 1]) {
    box('redwood', g * 2 + 0.1, 0.36, 0.1, x, floor - 0.06, z + s * g);
    box('redwood', 0.1, 0.36, g * 2 + 0.1, x + s * g, floor - 0.06, z);
  }
  const e = g - 0.12;
  const y = floor + 0.17;
  const ring: Array<[number, number]> = [[-e, -e], [e, -e], [e, e], [-e, e]];
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % 4];
    const at = (u: number, h: number): P3 => [x + ax + (bx - ax) * u, y + h, z + az + (bz - az) * u];
    const N = 6;
    for (let k = 0; k < N; k++) {
      t(at(k / N, 0), at(k / N, 1.15), 0.13);
      t(at(k / N, k % 2 ? 1.05 : 0.12), at((k + 1) / N, k % 2 ? 0.12 : 1.05), 0.05, 0.11);
    }
    t(at(0, 1.18), at(1, 1.18), 0.08, 0.17);
    t(at(0, 0.6), at(1, 0.6), 0.05, 0.11);
    t(at(0, 0.12), at(1, 0.12), 0.05, 0.11);
  });

  // Cabin: white planks below, a band of windows on all sides
  const c = 3.45;
  const sill = 1.0;
  const head = 2.45;
  for (const s of [-1, 1]) {
    for (const alongX of [true, false]) {
      const put = (mat: BaseMat, w: number, h: number, d: number, u: number, cy: number, out: number) =>
        alongX
          ? box(mat, w, h, d, x + u, y + cy, z + s * (c + out))
          : box(mat, d, h, w, x + s * (c + out), y + cy, z + u);
      put('planks', c * 2, sill, 0.12, 0, sill / 2, 0);
      put('planks', c * 2 + 0.12, 0.42, 0.12, 0, head + 0.21, 0);
      put('window', c * 2 - 0.1, head - sill, 0.05, 0, (head + sill) / 2, -0.02);
      put('white', c * 2 + 0.2, 0.09, 0.22, 0, sill, 0.05);
      put('white', c * 2 + 0.2, 0.09, 0.2, 0, head, 0.04);
      const BAYS = 7;
      for (let k = 0; k <= BAYS; k++) {
        const u = -c + (2 * c * k) / BAYS;
        put('white', 0.1, head - sill, 0.12, u, (head + sill) / 2, 0.03);
      }
      put('white', c * 2, 0.05, 0.09, 0, sill + (head - sill) * 0.52, 0.02);
      for (const q of [-1, 1]) put('white', 0.16, head + 0.42, 0.16, q * c, (head + 0.42) / 2, 0);
    }
  }
  // door to the gallery, on the side that looks at the helipad
  box('timber', 0.1, 2.1, 0.95, x + c + 0.08, y + 1.05, z - 1.5);
  for (const s of [-1, 1]) box('white', 0.14, 2.2, 0.1, x + c + 0.08, y + 1.1, z - 1.5 + s * 0.53);
  box('white', 0.14, 0.1, 1.16, x + c + 0.08, y + 2.18, z - 1.5);
  box('window', 0.04, 0.62, 0.6, x + c + 0.14, y + 1.55, z - 1.5);
  box('lamp', 0.16, 0.16, 0.22, x + c + 0.16, y + 2.42, z - 1.5);
  box('lamp', 2.2, 0.05, 0.3, x, y + 2.7, z);

  // Flat roof with a wide overhang
  const r = 4.75;
  box('planks', r * 2 - 0.2, 0.1, r * 2 - 0.2, x, y + 2.9, z);
  box('white', r * 2, 0.26, r * 2, x, y + 3.05, z);
  const cap = new CylinderGeometry(1.6, r * Math.SQRT2 + 0.06, 0.7, 4, 1);
  bag.add('flatRoof', cap, x, y + 3.53, z, Math.PI / 4);

  // Aerials, lightning rod, beacon, searchlight
  const ry = y + 3.75;
  bag.beam('steel', [x + 0.4, ry, z], [x + 0.4, ry + 3.6, z], 0.05);
  bag.add('towerBeacon', new CylinderGeometry(0.15, 0.15, 0.32, 10), x + 0.4, ry + 3.75, z);
  for (const [ax, az, h] of [[-2.6, 2.2, 2.6], [-2.9, -2.4, 2.1], [2.6, -2.5, 1.7]] as const) {
    bag.beam('white', [x + ax, ry - 0.45, z + az], [x + ax, ry - 0.45 + h, z + az], 0.028);
  }
  for (let k = 0; k < 5; k++) bag.beam('steel', [x - 0.3 - k * 0.05, ry + 1.6 + k * 0.34, z], [x + 1.1 + k * 0.05, ry + 1.6 + k * 0.34, z], 0.018);
  bag.beam('dark', [x + e, y + 1.2, z + e], [x + e, y + 1.75, z + e], 0.06);
  const lamp = new CylinderGeometry(0.36, 0.27, 0.55, 14);
  lamp.rotateX(Math.PI / 2 - 0.3);
  bag.add('dark', lamp, x + e, y + 1.95, z + e, Math.PI / 4);

  // Picnic table at its foot
  const tx = x + 8.6;
  const tz = z + 7.6;
  for (let k = -2; k <= 2; k++) box('timber', 2.3, 0.05, 0.15, tx, 0.78, tz + k * 0.165);
  for (const s of [-1, 1]) {
    box('timber', 2.3, 0.05, 0.28, tx, 0.46, tz + s * 0.78);
    for (const q of [-1, 1]) t([tx + q * 0.8, 0, tz + s * 0.72], [tx + q * 0.8, 0.76, tz + s * 0.2], 0.09, 0.09, 'timber');
    t([tx + s * 0.8, 0.42, tz - 0.85], [tx + s * 0.8, 0.42, tz + 0.85], 0.07, 0.09, 'timber');
  }
}
