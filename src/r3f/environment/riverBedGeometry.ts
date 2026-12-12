// ============================================================
// Fine strip of ground carrying the river channel.
//
// The coarse terrain mesh is cut away (fragment discard) along the river and
// this strip takes its place. Outside the banks the strip reproduces the
// coarse triangles exactly (height, normal and colour), so there is no seam.
// ============================================================

import { BufferAttribute, BufferGeometry, Color } from 'three';
import { TERRAIN_SKIRT_SIZE } from '@/lib/worldGrid';
import {
  RIVER_BANK_WIDTH,
  RIVER_MOUTH_Z,
  RIVER_SOURCE_Z,
  carveRiverChannel,
  riverCenterX,
  riverHalfWidth,
  riverWaterY,
} from './riverMath';

/** The terrain shader discards ground closer to the water than this. */
export const RIVER_CUTOUT_MARGIN = 2.6;

/** Rows along the river: tight beside the glade, loose in the far valley. */
export function riverRowPositions(): number[] {
  const rows: number[] = [];
  let z = RIVER_SOURCE_Z;
  while (z < RIVER_MOUTH_Z) {
    rows.push(z);
    const d = Math.abs(z - 90);
    z += d < 90 ? 1.5 : d < 260 ? 4 : d < 700 ? 8 : 12;
  }
  rows.push(RIVER_MOUTH_Z);
  return rows;
}

const tmpSand = new Color('#8b7f68');
const tmpWet = new Color('#4c4437');
const tmpBed = new Color('#6f7263');

export function buildRiverBedGeometry(terrain: BufferGeometry, segs: number): BufferGeometry {
  const half = TERRAIN_SKIRT_SIZE * 0.5;
  const step = TERRAIN_SKIRT_SIZE / segs;
  const stride = segs + 1;
  const tPos = terrain.getAttribute('position');
  const tNor = terrain.getAttribute('normal');
  const tCol = terrain.getAttribute('color');

  // Barycentric sample of the drawn terrain triangle (PlaneGeometry split)
  const at = { y: 0, nx: 0, ny: 1, nz: 0, r: 0, g: 0, b: 0 };
  const sample = (x: number, z: number) => {
    const fx = Math.max(0, Math.min(segs - 1e-4, (x + half) / step));
    const fz = Math.max(0, Math.min(segs - 1e-4, (z + half) / step));
    const kx = Math.floor(fx);
    const kz = Math.floor(fz);
    const u = fx - kx;
    const v = fz - kz;
    const i00 = kz * stride + kx;
    const i10 = i00 + 1;
    const i01 = i00 + stride;
    const i11 = i01 + 1;
    let a: number, b: number, c: number, wa: number, wb: number, wc: number;
    if (u + v <= 1) {
      [a, b, c] = [i00, i10, i01];
      [wa, wb, wc] = [1 - u - v, u, v];
    } else {
      [a, b, c] = [i11, i01, i10];
      [wa, wb, wc] = [u + v - 1, 1 - u, 1 - v];
    }
    at.y = tPos.getY(a) * wa + tPos.getY(b) * wb + tPos.getY(c) * wc;
    at.nx = tNor.getX(a) * wa + tNor.getX(b) * wb + tNor.getX(c) * wc;
    at.ny = tNor.getY(a) * wa + tNor.getY(b) * wb + tNor.getY(c) * wc;
    at.nz = tNor.getZ(a) * wa + tNor.getZ(b) * wb + tNor.getZ(c) * wc;
    at.r = tCol.getX(a) * wa + tCol.getX(b) * wb + tCol.getX(c) * wc;
    at.g = tCol.getY(a) * wa + tCol.getY(b) * wb + tCol.getY(c) * wc;
    at.b = tCol.getZ(a) * wa + tCol.getZ(b) * wb + tCol.getZ(c) * wc;
  };

  const zs = riverRowPositions();
  // lateral stations: fraction of half width inside, metres beyond it outside
  const inside = [0, 0.25, 0.5, 0.72, 0.88, 1];
  const outside = [0.35, 0.8, 1.3, 1.8, RIVER_BANK_WIDTH, RIVER_CUTOUT_MARGIN + 0.3, 4.6];
  const cols = (inside.length + outside.length) * 2 - 1;

  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const strip: number[] = [];
  const idx: number[] = [];
  const c = new Color();

  const height = (x: number, z: number) => {
    sample(x, z);
    return carveRiverChannel(at.y, x, z);
  };

  for (const z of zs) {
    const cx = riverCenterX(z);
    const w = riverHalfWidth(z);
    const water = riverWaterY(z);
    const lats: number[] = [];
    for (let i = outside.length - 1; i >= 0; i--) lats.push(-(w + outside[i]));
    for (let i = inside.length - 1; i >= 0; i--) lats.push(-w * inside[i]);
    for (let i = 1; i < inside.length; i++) lats.push(w * inside[i]);
    for (const o of outside) lats.push(w + o);

    for (const lat of lats) {
      const x = cx + lat;
      const over = Math.abs(lat) - w;
      let y = height(x, z);
      let nx = at.nx;
      let ny = at.ny;
      let nz = at.nz;
      c.setRGB(at.r, at.g, at.b);
      if (over < RIVER_BANK_WIDTH) {
        const e = 0.3;
        const hx = height(x + e, z) - height(x - e, z);
        const hz = height(x, z + e) - height(x, z - e);
        const len = Math.hypot(hx, 2 * e, hz);
        nx = -hx / len;
        ny = (2 * e) / len;
        nz = -hz / len;
        // wet stones below the line, damp soil at it, dry gravel bar above
        const grain = 0.86 + 0.28 * Math.abs(Math.sin(x * 12.9898 + z * 78.233));
        if (over <= 0) c.copy(tmpBed).multiplyScalar(grain);
        else if (y < water + 0.08) c.copy(tmpWet).multiplyScalar(grain);
        else {
          const k = Math.min(1, over / RIVER_BANK_WIDTH);
          tmpSand.setStyle('#8b7f68').multiplyScalar(grain);
          c.lerp(tmpSand, (1 - k * k) * 0.8);
        }
      }
      // tuck the outer rim under the coarse ground it meets
      if (over > 4) y -= 0.12;
      pos.push(x, y, z);
      nor.push(nx, ny, nz);
      uv.push((x + half) / TERRAIN_SKIRT_SIZE, 1 - (z + half) / TERRAIN_SKIRT_SIZE);
      col.push(c.r, c.g, c.b);
      strip.push(1);
    }
  }

  for (let r = 0; r < zs.length - 1; r++) {
    for (let k = 0; k < cols - 1; k++) {
      const a = r * cols + k;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geom.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  geom.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geom.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  geom.setAttribute('aRiverStrip', new BufferAttribute(new Float32Array(strip), 1));
  geom.setIndex(idx);
  return geom;
}
