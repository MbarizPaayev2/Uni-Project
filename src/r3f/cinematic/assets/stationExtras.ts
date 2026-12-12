// ============================================================
// Equipment of the rescue base: two-storey operations centre with a glazed
// control room, weather radar dome, flags, wind sock, solar field, stores.
// ============================================================

import {
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
  type Texture,
} from 'three';
import { getFhnEmblemTexture } from './fhnEmblem';
import type { PartBag } from './watchTower';

export const OPS = { x: -4.2, z: -16.2, w: 15, d: 9.4 };

export function addStationExtras(bag: PartBag): void {
  const { box, beam, add } = bag;

  // ── Operations centre ─────────────────────────────────────
  {
    const { x, z, w, d } = OPS;
    const front = z + d / 2;
    box('wall', w, 4, d, x, 2, z);
    box('roof', w + 0.06, 0.5, d + 0.06, x, 3.5, z);
    box('concrete', w + 1.2, 0.28, d + 1.2, x, 4.14, z);
    for (let k = 0; k < 4; k++) {
      const wx = x - w / 2 + 1.7 + k * 2.5;
      box('white', 2.0, 1.5, 0.1, wx, 1.85, front + 0.03);
      box('screen', 1.8, 1.3, 0.06, wx, 1.85, front + 0.07);
      box('white', 0.06, 1.3, 0.08, wx, 1.85, front + 0.1);
    }
    // entrance with canopy
    const ex = x + w / 2 - 2.3;
    box('dark', 2.5, 2.7, 0.1, ex, 1.35, front + 0.04);
    for (const s of [-1, 1]) box('screen', 1.05, 2.4, 0.06, ex + s * 0.57, 1.25, front + 0.1);
    box('roof', 3.4, 0.2, 1.9, ex, 2.95, front + 0.95);
    for (const s of [-1, 1]) beam('steel', [ex + s * 1.5, 0, front + 1.7], [ex + s * 1.5, 2.9, front + 1.7], 0.07);
    // control room on top: outward-leaning glass all round
    const cx = x - 1.6;
    const cz = z + 0.5;
    const glass = new CylinderGeometry(5.1, 4.5, 2.5, 8, 1, true);
    add('screen', glass, cx, 5.6, cz, Math.PI / 8);
    add('wall', new CylinderGeometry(4.55, 4.6, 0.75, 8), cx, 4.6, cz, Math.PI / 8);
    for (let k = 0; k < 16; k++) {
      const a = ((k / 16) * 2 + 0.125) * Math.PI;
      const c = k % 2 ? Math.cos(Math.PI / 8) : 1;
      beam('white', [cx + Math.sin(a) * 4.52 * c, 4.4, cz + Math.cos(a) * 4.52 * c], [cx + Math.sin(a) * 5.14 * c, 6.85, cz + Math.cos(a) * 5.14 * c], 0.06);
    }
    add('white', new CylinderGeometry(5.8, 5.8, 0.34, 8), cx, 7.0, cz, Math.PI / 8);
    add('roof', new CylinderGeometry(5.84, 5.84, 0.12, 8), cx, 6.9, cz, Math.PI / 8);
    add('dark', new CylinderGeometry(1.2, 1.4, 0.7, 12), cx - 1.6, 7.5, cz);
    // satellite dish and whips on the roof
    const dish = new SphereGeometry(1.5, 22, 10, 0, Math.PI * 2, 0, 0.95);
    dish.scale(1, 0.55, 1);
    dish.rotateX(Math.PI + 0.75);
    add('white', dish, cx + 1.9, 9.4, cz + 0.4, 0.6);
    beam('steel', [cx + 1.9, 7.1, cz], [cx + 1.9, 8.7, cz], 0.12);
    for (const [ax, az, h] of [[-3.4, -2, 4.4], [-2.6, 2.4, 3.2], [3.6, -2.2, 3.8]] as const) {
      beam('steel', [cx + ax, 7.1, cz + az], [cx + ax, 7.1 + h, cz + az], 0.035);
    }
    for (let k = 0; k < 5; k++) box('lamp', 0.5, 0.08, 0.16, x - w / 2 + 1.7 + k * 2.6, 3.94, front + 0.34);
    // roof terrace rail
    for (let k = 0; k <= 10; k++) beam('steel', [x - w / 2 + (w * k) / 10, 4.28, front + 0.4], [x - w / 2 + (w * k) / 10, 5.2, front + 0.4], 0.03);
    for (const h of [4.75, 5.2]) beam('steel', [x - w / 2, h, front + 0.4], [x + w / 2, h, front + 0.4], 0.035);
  }

  // ── Weather radar ─────────────────────────────────────────
  {
    const x = -28;
    const z = -18.5;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      beam('white', [x + sx * 1.9, 0, z + sz * 1.9], [x + sx * 1.4, 8, z + sz * 1.4], 0.13);
    }
    const ring: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let l = 0; l < 4; l++) {
      const s0 = 1.9 - l * 0.125;
      const s1 = 1.9 - (l + 1) * 0.125;
      ring.forEach(([ax, az], i) => {
        const [bx, bz] = ring[(i + 1) % 4];
        beam('white', [x + ax * s0, l * 2, z + az * s0], [x + bx * s1, (l + 1) * 2, z + bz * s1], 0.06);
        beam('white', [x + ax * s1, (l + 1) * 2, z + az * s1], [x + bx * s1, (l + 1) * 2, z + bz * s1], 0.06);
      });
    }
    add('steel', new CylinderGeometry(2.6, 2.4, 0.35, 20), x, 8.15, z);
    const dome = new IcosahedronGeometry(2.9, 2);
    add('white', dome, x, 10.7, z);
  }

  // ── Solar field and stores ────────────────────────────────
  for (let r = 0; r < 2; r++) {
    for (let k = 0; k < 3; k++) {
      const x = -29 + r * 3.4;
      const z = -10 + k * 2.6;
      const panel = new PlaneGeometry(2.3, 2.5);
      panel.rotateX(-Math.PI / 2);
      panel.rotateZ(-0.5);
      add('solar', panel, x, 1.25, z);
      const back = new PlaneGeometry(2.3, 2.5);
      back.rotateX(Math.PI / 2);
      back.rotateZ(-0.5);
      add('dark', back, x, 1.23, z);
      beam('steel', [x, 0, z], [x, 1.2, z], 0.06);
    }
  }
  const crates: Array<[number, number, number, number, 'yellow' | 'orange' | 'timber' | 'roof']> = [
    [28.2, 8, 1.5, 0.1, 'orange'], [28.4, 10, 1.2, 0.5, 'timber'], [29.6, 8.7, 1.1, 0.2, 'yellow'], [28.3, 8.1, 0.9, 0.4, 'timber'],
    [3.6, -9.6, 1.1, 0.2, 'orange'], [3.8, -11, 1.3, 0.05, 'timber'],
  ];
  crates.forEach(([x, z, s, r, m], i) => {
    const y = i === 3 ? 1.5 : 0;
    box(m, s, s * 0.8, s, x, y + s * 0.4, z, r);
    box('dark', s * 1.02, 0.06, s * 1.02, x, y + s * 0.4, z, r);
  });
  for (let k = 0; k < 6; k++) {
    add(k % 2 ? 'roof' : 'yellow', new CylinderGeometry(0.31, 0.31, 0.92, 16), 27.9 + (k % 3) * 0.7, 0.46, 13 + Math.floor(k / 3) * 0.72);
  }

  // ── Wind sock ─────────────────────────────────────────────
  {
    const x = 29.5;
    const z = 20.5;
    beam('white', [x, 0, z], [x, 6.6, z], 0.07);
    for (let k = 0; k < 5; k++) {
      const sock = new CylinderGeometry(0.44 - k * 0.055, 0.44 - (k + 1) * 0.055, 0.6, 14, 1, true);
      sock.rotateZ(Math.PI / 2 - 0.12);
      add(k % 2 ? 'white' : 'orange', sock, x - 0.4 - k * 0.59, 6.4 - k * 0.07, z);
    }
  }

  // ── Yellow lane and parking bays on the terrace ───────────
  const line = (w: number, d: number, x: number, z: number) => {
    const g = new PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    add('yellow', g, x, 0.012, z);
  };
  for (let k = 0; k < 4; k++) line(0.16, 7.4, -13 + k * 4.2, -5.6);
  for (let k = 0; k < 9; k++) line(1.6, 0.14, -15 + k * 3.2, 20.6);
  line(0.14, 4, 8.5, -8);
  line(0.14, 4, 21.5, -8);

  // Flag poles
  for (const x of FLAG_X) {
    beam('white', [x, 0, FLAG_Z], [x, 9.6, FLAG_Z], 0.075);
    add('steel', new SphereGeometry(0.14, 10, 8), x, 9.7, FLAG_Z);
    add('concrete', new CylinderGeometry(0.5, 0.6, 0.4, 12), x, 0.2, FLAG_Z);
  }
}

const FLAG_X = [-7.4, -3.2];
const FLAG_Z = 18.6;

function azerbaijanFlag(): Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ['#0092bc', '#e4002b', '#00ae65'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(0, (i * 256) / 3, 512, 256 / 3 + 1);
  });
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(248, 128, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e4002b';
  ctx.beginPath();
  ctx.arc(258, 128, 31, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? 11 : 21;
    const a = (i / 16) * Math.PI * 2;
    ctx.lineTo(280 + Math.cos(a) * r, 128 + Math.sin(a) * r);
  }
  ctx.fill();
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Two waving flags: the state flag and the ministry's. */
export function buildFlags(): Group {
  const group = new Group();
  const time = { value: 0 };
  const W = 4;
  const H = 2;
  FLAG_X.forEach((x, i) => {
    const geo: BufferGeometry = new PlaneGeometry(W, H, 24, 8);
    geo.translate(-W / 2, 0, 0);
    const mat = new MeshStandardMaterial({
      color: i === 0 ? '#ffffff' : '#15357c',
      map: i === 0 ? azerbaijanFlag() : null,
      roughness: 0.8,
      side: DoubleSide,
    });
    const wave = (shader: { uniforms: Record<string, { value: unknown }>; vertexShader: string }) => {
      shader.uniforms.uWave = time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWave;')
        .replace(
          '#include <beginnormal_vertex>',
          `float fd = -position.x / ${W.toFixed(1)};
           float fp = position.x * 2.1 + uWave * 6.0 + position.y * 0.5;
           vec3 objectNormal = normalize(vec3(-cos(fp) * 0.62 * fd, 0.0, 1.0));`
        )
        .replace(
          '#include <begin_vertex>',
          'vec3 transformed = position + vec3(0.0, -0.22 * fd * fd, sin(fp) * 0.3 * fd);'
        );
    };
    mat.onBeforeCompile = wave;
    const flag = new Mesh(geo, mat);
    flag.position.set(x - 0.08, 8.45, FLAG_Z);
    flag.onBeforeRender = () => {
      time.value = performance.now() / 1000;
    };
    group.add(flag);
    if (i === 1) {
      const badgeMat = new MeshStandardMaterial({ map: getFhnEmblemTexture(), transparent: true, alphaTest: 0.25, roughness: 0.8 });
      badgeMat.onBeforeCompile = wave;
      for (const s of [-1, 1]) {
        const badge = new CircleGeometry(0.78, 24);
        if (s < 0) badge.rotateY(Math.PI);
        badge.translate(-W / 2, 0, s * 0.02);
        const mesh = new Mesh(badge, badgeMat);
        mesh.position.copy(flag.position);
        group.add(mesh);
      }
    }
  });
  return group;
}

export function opsSignTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 72;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7d1f1d';
  ctx.fillRect(0, 0, 1024, 72);
  ctx.fillStyle = '#f5f5f0';
  ctx.font = 'bold 50px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ƏMƏLİYYAT İDARƏETMƏ MƏRKƏZİ', 512, 39);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
