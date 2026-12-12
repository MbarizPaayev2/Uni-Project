// ============================================================
// Mountain base of the rescue service: 64 x 46 m terrace with a 25 m helipad,
// hangar, timber fire lookout, operations centre, radar, flags, fuel tank and floodlights. The operations
// cabin and radio mast of mountain_station.glb stand on the same terrace.
// Everything is merged per material, so the whole base costs ~12 draw calls.
// ============================================================

import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  ExtrudeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HELIPAD_LOCAL } from '../timeline';
import { createEmblemMaterial } from './fhnEmblem';
import { OPS, addStationExtras, buildFlags, opsSignTexture } from './stationExtras';
import { addWatchTower } from './watchTower';

const PAD_RADIUS = 12.5;
const TERRACE = { w: 64, d: 46 };
const HANGAR = { x: 15, z: -16, w: 19, d: 12, wall: 4.6, rise: 2.6 };

let concreteTex: CanvasTexture | null = null;
let deckTex: CanvasTexture | null = null;
let signTex: CanvasTexture | null = null;
let woodTex: CanvasTexture | null = null;

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number): void {
  let seed = 91;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const dark = rnd() < 0.55;
    ctx.fillStyle = dark ? `rgba(20,22,24,${alpha * rnd()})` : `rgba(225,225,215,${alpha * rnd()})`;
    const r = 0.6 + rnd() * rnd() * 7;
    ctx.beginPath();
    ctx.ellipse(rnd() * w, rnd() * h, r, r * (0.4 + rnd() * 0.6), rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Cast slabs with joints and weather stains; one tile covers 8 m. */
function getConcreteTexture(): CanvasTexture {
  if (concreteTex) return concreteTex;
  concreteTex = canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#8b8d88';
    ctx.fillRect(0, 0, 512, 512);
    speckle(ctx, 512, 512, 2600, 0.16);
    ctx.strokeStyle = 'rgba(38,40,40,0.75)';
    ctx.lineWidth = 3;
    for (const p of [1, 257]) {
      ctx.strokeRect(p, -4, 256, 520);
      ctx.strokeRect(-4, p, 520, 256);
    }
  });
  concreteTex.wrapS = concreteTex.wrapT = RepeatWrapping;
  return concreteTex;
}

function getDeckTexture(): CanvasTexture {
  if (deckTex) return deckTex;
  deckTex = canvasTexture(1024, 1024, (ctx) => {
    ctx.fillStyle = '#4b5153';
    ctx.fillRect(0, 0, 1024, 1024);
    speckle(ctx, 1024, 1024, 5200, 0.13);
    ctx.translate(512, 512);
    const ring = (r: number, w: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    ring(492, 18, '#e8e8e2');
    ring(322, 24, '#e0b31c');
    ctx.fillStyle = '#ecece6';
    ctx.fillRect(-128, -170, 52, 340);
    ctx.fillRect(76, -170, 52, 340);
    ctx.fillRect(-90, -26, 180, 52);
    ctx.font = 'bold 92px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FHN', 0, -404);
    ctx.fillText('112', 0, 404);
    // worn skid marks
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    speckle(ctx, 1024, 1024, 1500, 0.2);
  });
  return deckTex;
}

/** Grey, sun-bleached timber; grain runs along V. */
function getWeatheredWoodTexture(): CanvasTexture {
  if (woodTex) return woodTex;
  woodTex = canvasTexture(256, 512, (ctx) => {
    ctx.fillStyle = '#8d8375';
    ctx.fillRect(0, 0, 256, 512);
    let seed = 17;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 620; i++) {
      const x = rnd() * 256;
      const y = rnd() * 512;
      const l = 60 + rnd() * 340;
      const v = rnd();
      ctx.fillStyle = v < 0.5 ? `rgba(46,38,30,${0.08 + rnd() * 0.22})` : v < 0.8 ? `rgba(196,188,172,${0.06 + rnd() * 0.18})` : `rgba(122,84,52,${0.1 + rnd() * 0.2})`;
      const w = 0.6 + rnd() * 2.6;
      ctx.fillRect(x, y, w, l);
      ctx.fillRect(x, y - 512, w, l);
    }
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = 'rgba(38,28,20,0.6)';
      ctx.beginPath();
      ctx.ellipse(rnd() * 256, rnd() * 512, 3 + rnd() * 4, 6 + rnd() * 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  woodTex.wrapS = woodTex.wrapT = RepeatWrapping;
  return woodTex;
}

function getSignTexture(): CanvasTexture {
  if (signTex) return signTex;
  signTex = canvasTexture(1024, 128, (ctx) => {
    ctx.fillStyle = '#a3171c';
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = '#f5f5f0';
    ctx.font = 'bold 62px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FÖVQƏLADƏ HALLAR NAZİRLİYİ', 512, 68);
  });
  return signTex;
}

export interface MountainBase {
  group: Group;
  padBeaconMat: MeshStandardMaterial;
  towerBeaconMat: MeshStandardMaterial;
}

export function buildMountainBase(): MountainBase {
  const group = new Group();
  group.name = 'mountain-base';

  const std = (color: string, roughness: number, metalness = 0, extra: object = {}) =>
    new MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const mats = {
    concrete: std('#ffffff', 0.93, 0, { map: getConcreteTexture() }),
    stone: std('#5b564c', 0.96, 0, { map: getConcreteTexture() }),
    steel: std('#8e979c', 0.5, 0.65),
    dark: std('#23282b', 0.62, 0.4),
    timber: std('#6b4527', 0.86),
    wood: std('#ffffff', 0.92, 0, { map: getWeatheredWoodTexture() }),
    redwood: std('#7c2a1e', 0.8),
    planks: std('#e9eae6', 0.72),
    window: std('#22323d', 0.14, 0.2, { emissive: '#ffcf87', emissiveIntensity: 0.03 }),
    screen: std('#24414f', 0.1, 0.55, { emissive: '#ffd79a', emissiveIntensity: 0.32, side: DoubleSide }),
    flatRoof: std('#4c5552', 0.75, 0.2),
    solar: std('#0f2145', 0.18, 0.6),
    orange: std('#e2571a', 0.7, 0, { side: DoubleSide }),
    roof: std('#7d1f1d', 0.55, 0.3),
    wall: std('#c9cdc9', 0.6, 0.25),
    yellow: std('#d9a514', 0.6),
    white: std('#e6e8e8', 0.5, 0.1, { side: DoubleSide }),
    glass: std('#1d3a48', 0.08, 0.5, { transparent: true, opacity: 0.45, depthWrite: false }),
    lamp: std('#fff1d0', 0.4, 0, { emissive: '#ffdf9e', emissiveIntensity: 1.5 }),
    padBeacon: std('#fbbf24', 0.3, 0, { emissive: '#f59e0b', emissiveIntensity: 0.7 }),
    towerBeacon: std('#ef4444', 0.3, 0, { emissive: '#ff1e1e', emissiveIntensity: 1.4 }),
  };
  type MatKey = keyof typeof mats;
  const parts = new Map<MatKey, BufferGeometry[]>();
  const add = (mat: MatKey, geo: BufferGeometry, x = 0, y = 0, z = 0, ry = 0) => {
    if (ry) geo.rotateY(ry);
    geo.translate(x, y, z);
    const list = parts.get(mat);
    if (list) list.push(geo);
    else parts.set(mat, [geo]);
  };
  const box = (mat: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) =>
    add(mat, new BoxGeometry(w, h, d), x, y, z, ry);
  const up = new Vector3(0, 1, 0);
  const beam = (mat: MatKey, a: [number, number, number], b: [number, number, number], r: number) => {
    const va = new Vector3(...a);
    const dir = new Vector3(...b).sub(va);
    const len = dir.length();
    const g = new CylinderGeometry(r, r, len, 6);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(up, dir.clone().divideScalar(len)));
    va.addScaledVector(dir, 0.5);
    add(mat, g, va.x, va.y, va.z);
  };
  /** Box whose concrete texture keeps the same scale on every side. */
  const slab = (mat: MatKey, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new BoxGeometry(w, h, d);
    const uv = g.getAttribute('uv');
    const nor = g.getAttribute('normal');
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(nor.getX(i)) > 0.5;
      const ny = Math.abs(nor.getY(i)) > 0.5;
      uv.setXY(i, (uv.getX(i) * (nx ? d : w)) / 8, (uv.getY(i) * (ny ? d : h)) / 8);
    }
    add(mat, g, x, y, z);
  };
  const railing = (pts: Array<[number, number]>, y: number, h = 1.1, step = 2) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n;
        const z = az + ((bz - az) * k) / n;
        beam('steel', [x, y, z], [x, y + h, z], 0.035);
      }
      beam('steel', [ax, y + h, az], [bx, y + h, bz], 0.04);
      beam('steel', [ax, y + h * 0.5, az], [bx, y + h * 0.5, bz], 0.028);
    }
  };

  // ── Terrace ───────────────────────────────────────────────
  const hw = TERRACE.w / 2;
  const hd = TERRACE.d / 2;
  slab('concrete', TERRACE.w, 0.6, TERRACE.d, 0, -0.3, 0);
  slab('stone', TERRACE.w + 1.4, 7, TERRACE.d + 1.4, 0, -4.0, 0);
  const inset = 0.5;
  railing(
    [
      [-hw + inset, hd - inset],
      [-hw + inset, -hd + inset],
      [hw - inset, -hd + inset],
      [hw - inset, hd - inset],
      [-hw + inset, hd - inset],
    ],
    0,
    1.1,
    3
  );

  // ── Helipad ───────────────────────────────────────────────
  const [px, py, pz] = HELIPAD_LOCAL;
  add('dark', new CylinderGeometry(PAD_RADIUS, PAD_RADIUS + 0.35, py, 64), px, py / 2 - 0.005, pz);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const x = px + Math.cos(a) * (PAD_RADIUS - 0.3);
    const z = pz + Math.sin(a) * (PAD_RADIUS - 0.3);
    add('padBeacon', new CylinderGeometry(0.09, 0.13, 0.16, 8), x, py + 0.08, z);
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const x = px + sx * (PAD_RADIUS - 0.6);
    const z = pz + sz * (PAD_RADIUS - 0.6);
    beam('steel', [x, 0, z], [x, 5.4, z], 0.08);
    box('dark', 0.9, 0.4, 0.3, x, 5.5, z, Math.atan2(-sx, -sz));
    box('lamp', 0.76, 0.28, 0.06, x - sx * 0.13, 5.46, z - sz * 0.13, Math.atan2(-sx, -sz));
  }

  // ── Hangar ────────────────────────────────────────────────
  {
    const { x, z, w, d, wall, rise } = HANGAR;
    const front = z + d / 2;
    const t = 0.25;
    box('wall', t, wall, d, x - w / 2, wall / 2, z);
    box('wall', t, wall, d, x + w / 2, wall / 2, z);
    box('wall', w, wall + rise * 0.5, t, x, (wall + rise * 0.5) / 2, z - d / 2);
    // vaulted roof shell
    const arch = new Shape();
    const steps = 20;
    const curve = (k: number, grow: number): [number, number] => {
      const s = (k / steps) * 2 - 1;
      return [s * (w / 2 + 0.5 + grow), wall + grow + rise * (1 - s * s)];
    };
    arch.moveTo(...curve(0, 0));
    for (let k = 1; k <= steps; k++) arch.lineTo(...curve(k, 0));
    for (let k = steps; k >= 0; k--) arch.lineTo(...curve(k, 0.28));
    const roof = new ExtrudeGeometry(arch, { depth: d + 1, bevelEnabled: false });
    add('roof', roof, x, 0, z - d / 2 - 0.4);
    // gable above the door
    const gable = new Shape();
    gable.moveTo(...curve(0, -0.02));
    for (let k = 1; k <= steps; k++) gable.lineTo(...curve(k, -0.02));
    add('wall', new ExtrudeGeometry(gable, { depth: 0.2, bevelEnabled: false }), x, 0, front - 0.2);
    box('wall', 2.2, wall, t, x - w / 2 + 1.1, wall / 2, front - 0.1);
    box('wall', 2.2, wall, t, x + w / 2 - 1.1, wall / 2, front - 0.1);
    box('yellow', w - 4.2, 0.18, 0.3, x, wall - 0.05, front);
    // sliding doors pushed half open; lamps under the roof show the inside
    for (const s of [-1, 1]) {
      box('white', 4.1, wall - 0.2, 0.14, x + s * (w / 2 - 4.1), (wall - 0.2) / 2, front + 0.12);
      for (const k of [-1, 0, 1]) box('steel', 0.08, wall - 0.3, 0.05, x + s * (w / 2 - 4.1) + k * 1.3, wall / 2, front + 0.21);
    }
    for (const k of [-1, 0, 1]) box('lamp', 2.6, 0.08, 0.24, x + k * 5, wall + 0.2, z);
    box('dark', 3.2, 1.0, 0.8, x - 5, 0.5, z - d / 2 + 0.7); // workbench
    box('yellow', 1.4, 1.3, 1.1, x + 6, 0.65, z - d / 2 + 1);
  }

  addWatchTower({ add, box, beam });
  addStationExtras({ add, box, beam });

  // ── Fuel tank ─────────────────────────────────────────────
  {
    const tx = 28.6;
    const tz = -12;
    const tank = new CylinderGeometry(1.25, 1.25, 6.2, 22);
    tank.rotateX(Math.PI / 2);
    add('white', tank, tx, 1.75, tz);
    const band = new CylinderGeometry(1.27, 1.27, 0.7, 22);
    band.rotateX(Math.PI / 2);
    add('roof', band, tx, 1.75, tz);
    for (const s of [-1, 1]) box('concrete', 2.2, 0.9, 0.5, tx, 0.45, tz + s * 2);
    box('yellow', 0.8, 1.3, 0.6, tx - 1.9, 0.65, tz + 2.6);
  }

  for (const [key, geos] of parts) {
    // Extruded shapes have no index, the rest do: unify before merging
    const merged = mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)), false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new Mesh(merged, mats[key]);
    mesh.name = `base-${key}`;
    mesh.castShadow = key !== 'glass' && key !== 'lamp';
    mesh.receiveShadow = true;
    if (key === 'glass') mesh.renderOrder = 5;
    group.add(mesh);
  }

  const deck = new Mesh(
    new CircleGeometry(PAD_RADIUS - 0.05, 72),
    new MeshStandardMaterial({ map: getDeckTexture(), roughness: 0.9 })
  );
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(px, py + 0.004, pz);
  deck.receiveShadow = true;
  group.add(deck);

  const front = HANGAR.z + HANGAR.d / 2;
  const sign = new Mesh(
    new PlaneGeometry(10.4, 1.3),
    new MeshStandardMaterial({ map: getSignTexture(), roughness: 0.6 })
  );
  sign.position.set(HANGAR.x, HANGAR.wall + 0.75, front + 0.03);
  group.add(sign);
  const emblemMat = createEmblemMaterial();
  for (const s of [-1, 1]) {
    const badge = new Mesh(new PlaneGeometry(2.5, 2.5), emblemMat);
    badge.position.set(HANGAR.x + s * (HANGAR.w / 2 - 4.1), 2.5, front + 0.26);
    group.add(badge);
  }

  const opsSign = new Mesh(new PlaneGeometry(8.4, 0.6), new MeshStandardMaterial({ map: opsSignTexture(), roughness: 0.6 }));
  opsSign.position.set(OPS.x - 2.2, 3.5, OPS.z + OPS.d / 2 + 0.05);
  group.add(opsSign, buildFlags());

  return { group, padBeaconMat: mats.padBeacon, towerBeaconMat: mats.towerBeacon };
}
