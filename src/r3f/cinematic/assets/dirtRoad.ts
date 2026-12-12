// ============================================================
// Forest dirt road: two pale wheel tracks, tractor-tread ruts beside them and
// a grassy strip down the middle. The edges and the middle are translucent,
// so the road fades into whatever ground lies under it.
// ============================================================

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
} from 'three';
import { sampleCoarseTerrainHeight } from '@/r3f/environment/terrainMath';
import { ROAD_HALF_WIDTH, createRoadCurve, roadCrown } from '../vehicleGround';

/** Metres of road covered by one repeat of the texture. */
const TILE_LENGTH = 6.2;

export function buildDirtRoadGeometry(terrainSegs = 180): BufferGeometry {
  const curve = createRoadCurve();
  const ROWS = 200;
  const COLS = 18;
  const pos: number[] = [];
  const uv: number[] = [];
  const colors: number[] = [];
  const idx: number[] = [];
  const total = curve.getLength();

  for (let i = 0; i <= ROWS; i++) {
    const p = curve.getPointAt(i / ROWS);
    const tan = curve.getTangentAt(i / ROWS).setY(0).normalize();
    const s = (i / ROWS) * total;
    // worn away gradually at both ends instead of being cut off
    const end = Math.min(1, s / 5, (total - s) / 9);
    for (let j = 0; j <= COLS; j++) {
      const u = (j / COLS) * 2 - 1;
      const x = p.x - tan.z * ROAD_HALF_WIDTH * u;
      const z = p.z + tan.x * ROAD_HALF_WIDTH * u;
      pos.push(x, sampleCoarseTerrainHeight(x, z, terrainSegs) + roadCrown(u), z);
      uv.push(j / COLS, s / TILE_LENGTH);
      colors.push(1, 1, 1, Math.max(0, end));
    }
  }
  const n = COLS + 1;
  for (let i = 0; i < ROWS; i++) {
    for (let j = 0; j < COLS; j++) {
      const a = i * n + j;
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  }
  const geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geom.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geom.setAttribute('color', new BufferAttribute(new Float32Array(colors), 4));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  return geom;
}

const SIZE = 1024;
let cached: { map: CanvasTexture; normal: DataTexture } | null = null;

const step01 = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Value noise that repeats every `py` cells along the road. */
function tileNoise(x: number, y: number, py: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const h = (a: number, b: number): number => {
    const bb = ((b % py) + py) % py;
    let n = Math.imul(a + seed * 57, 374761393) + Math.imul(bb + seed * 13, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  return (h(ix, iy) * (1 - u) + h(ix + 1, iy) * u) * (1 - v) + (h(ix, iy + 1) * (1 - u) + h(ix + 1, iy + 1) * u) * v;
}

function buildTextures(): { map: CanvasTexture; normal: DataTexture } {
  const height = new Float32Array(SIZE * SIZE);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(SIZE, SIZE);
  const width = ROAD_HALF_WIDTH * 2;

  for (let py = 0; py < SIZE; py++) {
    const v = py / SIZE;
    // the tracks wander a little
    const sway = (tileNoise(3.5, v * 3, 3, 4) - 0.5) * 0.26;
    for (let px = 0; px < SIZE; px++) {
      const x = (px / (SIZE - 1) - 0.5) * width + sway;
      const d = Math.abs(x);
      const side = x < 0 ? 0 : 1;
      const big = tileNoise(x * 1.4 + 20, v * 8, 8, 1);
      const mid = tileNoise(x * 5 + 40, v * 30, 30, 2);
      const grit = tileNoise(x * 26 + 90, v * 160, 160, 3);
      const rag = (big - 0.5) * 0.5 + (mid - 0.5) * 0.28;

      // middle strip | pale wheel track | lugged rut | crumbling shoulder
      const middle = 1 - step01(0.26, 0.5, d + rag * 0.55);
      const track = step01(0.34, 0.56, d) * (1 - step01(1.08, 1.34, d + rag * 0.22));
      const rut = step01(1.1, 1.32, d) * (1 - step01(2.12, 2.42, d + rag * 0.4));

      // tread bars: slanted lugs, out of step between the two halves of the tyre
      const half = d < 1.74 ? 0 : 1;
      const slant = (d - 1.74) * (half ? 0.62 : -0.62);
      const phase = (v * 22 + slant * 3.4 + half * 0.5 + side * 0.27) % 1;
      const bar = step01(0.08, 0.24, phase) * (1 - step01(0.56, 0.74, phase));
      const wear = step01(0.22, 0.62, big * 0.6 + mid * 0.55);
      const lug = bar * wear * rut;
      const groove = Math.exp(-Math.pow((d - 1.74) / 0.05, 2)) * rut;
      // long smear lines where wheels polished the track
      const streak = tileNoise(x * 16 + 7, v * 4, 4, 5);

      const i = py * SIZE + px;
      height[i] =
        lug * 0.5 - rut * 0.34 - groove * 0.16 - track * 0.08 +
        (streak - 0.5) * 0.08 * track + (mid - 0.5) * 0.22 + (grit - 0.5) * 0.13;

      const dry = 0.8 + big * 0.28 + (grit - 0.5) * 0.3 + (mid - 0.5) * 0.18;
      // sRGB 0..255: damp brown soil, dry sandy track, dark hollows between lugs
      let r = 112;
      let g = 88;
      let b = 62;
      const mix = (k: number, cr: number, cg: number, cb: number) => {
        r += (cr - r) * k;
        g += (cg - g) * k;
        b += (cb - b) * k;
      };
      mix(track * (0.62 + streak * 0.38), 166, 140, 106);
      mix(rut * (1 - lug) * 0.85, 62, 46, 32);
      mix(lug * 0.8, 126, 101, 73);
      mix(middle * 0.75, 74, 72, 38);
      mix(step01(2.2, 2.7, d + rag * 0.5) * 0.6, 84, 72, 44);
      const o = i * 4;
      img.data[o] = r * dry;
      img.data[o + 1] = g * dry;
      img.data[o + 2] = b * dry;

      const shoulder = 1 - step01(2.3, 2.96, d + rag * 0.95 + (grit - 0.5) * 0.22);
      const bare = 1 - middle * (0.5 + 0.35 * step01(0.35, 0.7, mid * 0.6 + big * 0.5));
      const rim = 1 - step01(0.94, 1, d / ROAD_HALF_WIDTH);
      img.data[o + 3] = 255 * shoulder * bare * rim;
    }
  }
  ctx.putImageData(img, 0, 0);

  const nrm = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    const y0 = ((y + SIZE - 1) % SIZE) * SIZE;
    const y1 = ((y + 1) % SIZE) * SIZE;
    for (let x = 0; x < SIZE; x++) {
      const xl = Math.max(0, x - 1);
      const xr = Math.min(SIZE - 1, x + 1);
      const nx = (height[y * SIZE + xl] - height[y * SIZE + xr]) * 5.2;
      const ny = (height[y0 + x] - height[y1 + x]) * 5.2;
      const l = Math.hypot(nx, ny, 1);
      const o = (y * SIZE + x) * 4;
      nrm[o] = ((nx / l) * 0.5 + 0.5) * 255;
      nrm[o + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      nrm[o + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      nrm[o + 3] = 255;
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.flipY = false;
  const normal = new DataTexture(nrm, SIZE, SIZE, RGBAFormat);
  normal.magFilter = LinearFilter;
  normal.minFilter = LinearMipmapLinearFilter;
  normal.generateMipmaps = true;
  for (const t of [map, normal]) {
    t.wrapS = ClampToEdgeWrapping;
    t.wrapT = RepeatWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
  }
  return { map, normal };
}

export function createDirtRoadMaterial(): MeshStandardMaterial {
  cached ??= buildTextures();
  return new MeshStandardMaterial({
    map: cached.map,
    normalMap: cached.normal,
    normalScale: new Vector2(1.1, 1.1),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 0.96,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}
