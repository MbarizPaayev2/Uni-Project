// ============================================================
// Yellow-red amphibious water bomber (CL-415 type): boat hull, high straight
// wing, two turboprops, wing-tip floats and a tall tail with the tailplane
// half way up. Nose points to +Z, 19.9 m long, 28.6 m span.
// ============================================================

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createEmblemMaterial } from './fhnEmblem';

const YELLOW = '#f0b400';
const RED = '#b3141a';

/** z, centre height, half width, half height */
type Station = [number, number, number, number];
const HULL: Station[] = [
  [9.62, -0.12, 0.03, 0.03],
  [9.5, -0.1, 0.34, 0.36],
  [9.15, -0.06, 0.66, 0.68],
  [8.5, 0.02, 0.95, 0.98],
  [7.6, 0.16, 1.16, 1.28],
  [6.7, 0.32, 1.26, 1.56],
  [5.4, 0.36, 1.3, 1.68],
  [3, 0.36, 1.3, 1.7],
  [0.2, 0.36, 1.3, 1.7],
  [-0.2, 0.42, 1.29, 1.62],
  [-2.4, 0.58, 1.2, 1.42],
  [-5, 0.86, 0.94, 1.1],
  [-7.6, 1.16, 0.6, 0.78],
  [-9.6, 1.4, 0.3, 0.48],
  [-10.25, 1.5, 0.05, 0.12],
];

function station(z: number): Station {
  let i = 0;
  while (i < HULL.length - 2 && z < HULL[i + 1][0]) i++;
  const a = HULL[i];
  const b = HULL[i + 1];
  const k = Math.max(0, Math.min(1, (a[0] - z) / (a[0] - b[0])));
  return [z, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
}

/** Boxy upper body, V-shaped planing bottom. ang 0 = top, +x side first. */
function hullPoint(z: number, ang: number, grow: number): [number, number] {
  const [, cy, hw, hh] = station(z);
  const s = Math.sin(ang);
  const c = Math.cos(ang);
  const p = c > 0 ? 2 / 3.2 : 2 / 1.75;
  const pw = 2 / 2.6;
  return [
    Math.sign(s) * Math.pow(Math.abs(s), pw) * (hw + grow),
    cy + Math.sign(c) * Math.pow(Math.abs(c), p) * (hh + grow),
  ];
}

const TEX_W = 2048;
const TEX_H = 1024;
const Z0 = 9.7;
const Z1 = -10.4;
const Y0 = -1.5;
const Y1 = 2.3;

/** Skin of the part between two stations and two angles; u runs along the hull. */
function hullSkin(zA: number, zB: number, angA: number, angB: number, rows: number, cols: number, grow: number): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const z = zA + ((zB - zA) * i) / rows;
    for (let j = 0; j <= cols; j++) {
      const ang = angA + ((angB - angA) * j) / cols;
      const [x, y] = hullPoint(z, ang, grow);
      pos.push(x, y, z);
      const along = (Z0 - z) / (Z0 - Z1);
      const high = Math.max(0, Math.min(1, (y - Y0) / (Y1 - Y0)));
      // each flank has its own strip, so lettering reads correctly on both
      const right = ang <= Math.PI;
      uv.push(right ? along : 1 - along, (high * 0.98 + 0.01) * 0.5 + (right ? 0.5 : 0));
    }
  }
  const n = cols + 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * n + j;
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function paintHull(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = TEX_W;
  c.height = TEX_H;
  const ctx = c.getContext('2d')!;
  const H = TEX_H / 2;
  const px = (z: number) => ((Z0 - z) / (Z0 - Z1)) * TEX_W;
  const py = (y: number) => H - ((y - Y0) / (Y1 - Y0)) * H;
  for (const side of [0, 1]) {
    ctx.save();
    // canvas y runs down: the +x flank (v 0.5..1) is the upper half
    ctx.translate(0, side === 0 ? 0 : H);
    ctx.beginPath();
    ctx.rect(0, 0, TEX_W, H);
    ctx.clip();
    const X = (z: number) => (side === 0 ? px(z) : TEX_W - px(z));
    ctx.fillStyle = YELLOW;
    ctx.fillRect(0, 0, TEX_W, H);
    // red planing bottom and sweep up to the tail
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.moveTo(X(9.8), py(-0.25));
    ctx.lineTo(X(4), py(-0.42));
    ctx.lineTo(X(-3), py(0.1));
    ctx.lineTo(X(-7.5), py(1.25));
    ctx.lineTo(X(-10.5), py(2.4));
    ctx.lineTo(X(-10.5), py(-2));
    ctx.lineTo(X(9.8), py(-2));
    ctx.fill();
    ctx.strokeStyle = '#f4f1e6';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(X(9.8), py(-0.2));
    ctx.lineTo(X(4), py(-0.37));
    ctx.lineTo(X(-3), py(0.15));
    ctx.lineTo(X(-7.5), py(1.3));
    ctx.stroke();
    // cabin windows, door, panel lines, grime
    ctx.fillStyle = '#12181d';
    for (const z of [4.6, 2.6, 0.6, -2.4]) {
      ctx.beginPath();
      ctx.ellipse(X(z), py(1.0), 18, 24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,28,0,0.4)';
    ctx.lineWidth = 2;
    for (let z = 8; z > -9; z -= 1.55) {
      ctx.beginPath();
      ctx.moveTo(X(z), 0);
      ctx.lineTo(X(z), H);
      ctx.stroke();
    }
    ctx.strokeRect(X(-1.2) - 55, py(1.7), 110, 210);
    ctx.fillStyle = '#161616';
    ctx.font = 'bold 92px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FHN 112', X(-4.4), py(1.2));
    for (let i = 0; i < 260; i++) {
      const gx = ((i * 7919) % TEX_W);
      const gy = ((i * 104729) % H);
      ctx.fillStyle = `rgba(30,20,5,${0.03 + ((i * 31) % 7) * 0.008})`;
      ctx.fillRect(gx, gy, 30 + ((i * 53) % 140), 2 + (i % 4));
    }
    ctx.restore();
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Aerofoil slab between two spanwise ribs: [span, leading edge, trailing edge, height, thickness] */
type Rib = [number, number, number, number, number];
function wing(ribs: Rib[], vertical = false): BufferGeometry {
  const N = 14;
  const pos: number[] = [];
  const idx: number[] = [];
  const foil: Array<[number, number]> = [];
  for (let k = 0; k <= N; k++) {
    const x = 1 - Math.cos((k / N) * Math.PI * 0.5);
    foil.push([x, 1.48 * Math.sqrt(x) - 0.63 * x - 1.76 * x * x + 1.42 * x ** 3 - 0.51 * x ** 4]);
  }
  const loop = [...foil.map(([x, y]) => [x, y]), ...foil.slice(1, -1).reverse().map(([x, y]) => [x, -y * 0.55])];
  const m = loop.length;
  for (const [span, le, te, h, th] of ribs) {
    for (const [x, y] of loop) {
      const z = le + (te - le) * x;
      const t = y * th * 1.5;
      if (vertical) pos.push(t, span, z);
      else pos.push(span, h + t, z);
    }
  }
  const rows = ribs.length;
  for (let r = 0; r < rows - 1; r++) {
    for (let i = 0; i < m; i++) {
      const a = r * m + i;
      const b = r * m + ((i + 1) % m);
      idx.push(a, b, a + m, b, b + m, a + m);
    }
  }
  for (const r of [0, rows - 1]) {
    for (let i = 1; i < m - 1; i++) idx.push(r * m, r * m + i, r * m + i + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Round body along Z. */
function spindle(profile: Array<[z: number, r: number]>, x: number, y: number, squash = 1): BufferGeometry {
  const seg = 16;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [z, r] of profile) {
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push(x + Math.cos(a) * r * squash, y + Math.sin(a) * r, z);
    }
  }
  for (let i = 0; i < profile.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j;
      const b = i * seg + ((j + 1) % seg);
      idx.push(a, b, a + seg, b, b + seg, a + seg);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface TankerAssembly {
  root: Group;
  props: Group[];
}

/** Belly doors, below the model origin. */
export const TANKER_BELLY_Y = -1.35;

export function buildTanker(): TankerAssembly {
  const root = new Group();
  root.name = 'water-bomber';
  root.rotation.order = 'YXZ';
  const std = (color: string, roughness: number, metalness = 0) =>
    new MeshStandardMaterial({ color, roughness, metalness, side: DoubleSide });
  const mats = {
    yellow: std(YELLOW, 0.42, 0.05),
    red: std(RED, 0.42, 0.05),
    dark: std('#1c1e20', 0.5, 0.35),
    glass: std('#0d1a22', 0.08, 0.6),
    grey: std('#9aa0a3', 0.45, 0.5),
  };
  const parts: Record<keyof typeof mats, BufferGeometry[]> = { yellow: [], red: [], dark: [], glass: [], grey: [] };
  const put = (k: keyof typeof mats, g: BufferGeometry, x = 0, y = 0, z = 0) => {
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    parts[k].push(g.index ? g.toNonIndexed() : g);
  };

  const hull = new Mesh(
    hullSkin(9.62, -10.25, 0, Math.PI * 2, 64, 48, 0),
    new MeshStandardMaterial({ map: paintHull(), roughness: 0.42, metalness: 0.05, side: DoubleSide })
  );
  hull.castShadow = true;
  root.add(hull);

  // Wrap-round cockpit glazing with a red anti-glare nose
  for (const [a, b] of [[-1.32, -0.86], [-0.82, -0.42], [-0.38, -0.02], [0.02, 0.38], [0.42, 0.82], [0.86, 1.32]]) {
    put('glass', hullSkin(7.55, 6.45, a, b, 4, 6, 0.025));
  }
  put('dark', hullSkin(9.1, 7.6, -0.5, 0.5, 5, 6, 0.012));

  // Wing on its centre section
  const W = 2.38;
  put('yellow', wing([[-10.6, 2.0, -1.5, W, 0.5], [0, 2.1, -1.6, W, 0.6], [10.6, 2.0, -1.5, W, 0.5]]));
  for (const s of [-1, 1]) {
    put('red', wing([[s * 10.6, 2.0, -1.5, W, 0.5], [s * 14.0, 1.95, -1.4, W, 0.4], [s * 14.3, 1.5, -1.1, W, 0.2]]));
  }
  put('yellow', new BoxGeometry(1.5, 0.75, 3.3), 0, 2.05, 0.3);

  // Engines, floats
  const props: Group[] = [];
  const blade = (ang: number) => {
    const g = wing([[0.25, 0.16, -0.16, 0, 0.1], [1.1, 0.2, -0.2, 0, 0.07], [1.98, 0.12, -0.14, 0, 0.04]]);
    g.rotateX(0.5);
    g.rotateZ(ang);
    return g;
  };
  const discMat = new MeshBasicMaterial({ color: '#20242a', transparent: true, opacity: 0.16, depthWrite: false, side: DoubleSide });
  for (const s of [-1, 1]) {
    const x = s * 3.35;
    put('yellow', spindle([[4.25, 0.36], [3.9, 0.54], [2.6, 0.62], [0.4, 0.56], [-1.4, 0.34], [-2.3, 0.1]], x, W + 0.16));
    put('dark', spindle([[4.3, 0.2], [4.28, 0.37], [4.1, 0.47]], x, W + 0.16));
    for (const o of [-1, 1]) put('dark', spindle([[2.5, 0.16], [1.5, 0.17], [1.35, 0.1]], x + o * 0.58, W + 0.1));
    const prop = new Group();
    prop.position.set(x, W + 0.16, 4.5);
    const blades = new Mesh(mergeGeometries([0, 1, 2, 3].map((k) => blade((k * Math.PI) / 2)))!, mats.dark);
    const spinner = new Mesh(new SphereGeometry(0.3, 14, 10), mats.red);
    spinner.scale.z = 1.6;
    const disc = new Mesh(new CircleGeometry(2.0, 40), discMat);
    disc.renderOrder = 6;
    prop.add(blades, spinner, disc);
    root.add(prop);
    props.push(prop);

    const fx = s * 11.6;
    put('yellow', spindle([[1.9, 0.04], [1.5, 0.24], [0.5, 0.34], [-0.6, 0.3], [-1.7, 0.06]], fx, 0.95, 0.8));
    put('red', spindle([[1.92, 0.03], [1.52, 0.2], [0.5, 0.3], [-0.6, 0.26], [-1.6, 0.04]], fx, 0.86, 0.8));
    const strut = new CylinderGeometry(0.09, 0.09, 1.3, 6);
    strut.scale(1, 1, 3.4);
    put('grey', strut, fx, 1.7, 0.2);
  }

  // Tail
  put('yellow', wing([[1.3, -5.9, -10.3, 0, 0.42], [4.3, -7.7, -10.6, 0, 0.34]], true));
  put('red', wing([[4.3, -7.7, -10.6, 0, 0.34], [6.5, -8.9, -10.9, 0, 0.22], [6.75, -9.4, -10.9, 0, 0.1]], true));
  put('yellow', wing([[-3.9, -7.9, -10.1, 4.15, 0.24], [0, -7.7, -10.4, 4.15, 0.3], [3.9, -7.9, -10.1, 4.15, 0.24]]));
  for (const s of [-1, 1]) {
    put('red', wing([[s * 3.9, -7.9, -10.1, 4.15, 0.24], [s * 5.4, -8.1, -10.0, 4.15, 0.16]]));
    const fin = wing([[-0.75, -8.2, -9.9, 0, 0.12], [0.75, -8.3, -9.8, 0, 0.1]], true);
    put('yellow', fin, s * 3.6, 4.15, 0);
  }
  // open belly doors
  for (const s of [-1, 1]) {
    const door = new BoxGeometry(0.05, 0.8, 2.6);
    door.rotateZ(s * 0.35);
    put('dark', door, s * 0.62, TANKER_BELLY_Y - 0.2, 0.9);
  }

  for (const key of Object.keys(parts) as Array<keyof typeof mats>) {
    const merged = mergeGeometries(parts[key], false);
    parts[key].forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new Mesh(merged, mats[key]);
    mesh.castShadow = true;
    root.add(mesh);
  }

  const emblem = createEmblemMaterial();
  for (const s of [-1, 1]) {
    const badge = new Mesh(new PlaneGeometry(1.35, 1.35), emblem);
    badge.position.set(s * 1.335, 0.62, 5.7);
    badge.rotation.y = (s * Math.PI) / 2;
    root.add(badge);
  }
  return { root, props };
}
