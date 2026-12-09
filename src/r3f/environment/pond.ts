// ============================================================
// Woodland spring pond: shared shape + geometry builders.
//
// The pond is a real depression: the terrain mesh discards its fragments
// inside the pond outline (see POND_GLSL in ForestTerrain), a basin mesh
// drawn with the terrain's own material slopes down from the exact rendered
// ground height at the rim to a muddy bed, and the water surface sits below
// the surrounding ground, so the shoreline is where water meets the bank.
// ============================================================

import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { noise2D, sampleTerrainHeight } from './terrainMath';

export const POND = { x: 15.5, z: 102.0, rx: 5.0, rz: 4.15 };

/** Radial wobble that keeps the outline organic (same formula in GLSL). */
export function pondWobble(angle: number): number {
  return 1 + 0.06 * Math.sin(3 * angle + 0.7) + 0.04 * Math.cos(5 * angle) + 0.025 * Math.sin(7 * angle + 1.3);
}

/** 0 at the centre, 1 on the outline. */
export function pondNormDist(x: number, z: number): number {
  const dx = (x - POND.x) / POND.rx;
  const dz = (z - POND.z) / POND.rz;
  return Math.hypot(dx, dz) / pondWobble(Math.atan2(dz, dx));
}

/** World (x, z) of the point at normalised distance d along angle a. */
export function pondPoint(a: number, d: number): [number, number] {
  const w = pondWobble(a) * d;
  return [POND.x + Math.cos(a) * POND.rx * w, POND.z + Math.sin(a) * POND.rz * w];
}

export const POND_GLSL = /* glsl */ `
  float pondDist(vec2 p) {
    vec2 d = (p - vec2(${POND.x.toFixed(3)}, ${POND.z.toFixed(3)})) / vec2(${POND.rx.toFixed(3)}, ${POND.rz.toFixed(3)});
    float a = atan(d.y, d.x);
    float w = 1.0 + 0.06 * sin(3.0 * a + 0.7) + 0.04 * cos(5.0 * a) + 0.025 * sin(7.0 * a + 1.3);
    return length(d) / w;
  }
`;

/** Normalised distance where the water line meets the bank. */
export const POND_WATERLINE_D = 0.86;
const RIM_SEGMENTS = 112;
const MAX_DEPTH = 0.95;

let cachedWaterY: number | null = null;
/** Water level: a little below the lowest point of the rim. */
export function getPondWaterY(): number {
  if (cachedWaterY !== null) return cachedWaterY;
  let minRim = Infinity;
  for (let i = 0; i < RIM_SEGMENTS; i++) {
    const [x, z] = pondPoint((i / RIM_SEGMENTS) * Math.PI * 2, 1);
    minRim = Math.min(minRim, sampleTerrainHeight(x, z));
  }
  cachedWaterY = minRim - 0.17;
  return cachedWaterY;
}

/** Basin height at (angle, d): rim = rendered terrain, bank -> waterline -> bowl. */
function basinHeight(a: number, d: number, rimY: number, waterY: number): number {
  const dw = POND_WATERLINE_D;
  if (d >= dw) {
    const k = (d - dw) / (1 - dw);
    return waterY + (rimY - waterY) * Math.pow(k, 1.35);
  }
  const k = d / dw;
  // gently uneven bed so it doesn't look like a perfect bowl
  const lumps = 1 + 0.12 * Math.sin(a * 4 + 1.1) * (1 - k);
  return waterY - MAX_DEPTH * lumps * (1 - k * k) - 0.03 * (1 - k);
}

/**
 * Basin mesh (bank + bed). `colorAt` returns the terrain vertex colour at a
 * world point so the bank blends seamlessly with the surrounding ground.
 */
export function buildPondBasinGeometry(colorAt: (x: number, z: number) => [number, number, number]): BufferGeometry {
  const waterY = getPondWaterY();
  const ringsD = [1.012, 0.975, 0.95, 0.92, 0.895, 0.875, 0.86, 0.84, 0.8, 0.72, 0.6, 0.45, 0.3, 0.15, 0.0];
  const segs = RIM_SEGMENTS;
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r < ringsD.length; r++) {
    const d = ringsD[r];
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const [rx, rz] = pondPoint(a, 1);
      const rimY = sampleTerrainHeight(rx, rz);
      const [x, z] = pondPoint(a, d);
      const y = r === 0 ? sampleTerrainHeight(x, z) : basinHeight(a, d, rimY, waterY);
      pos.push(x, y, z);
      const c = colorAt(x, z);
      col.push(c[0], c[1], c[2]);
      uv.push(x * 0.2, z * 0.2);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < ringsD.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Flat water sheet following the outline; RGBA vertex colours give depth tint. */
export function buildPondWaterGeometry(): BufferGeometry {
  const ringsD = [0.97, 0.9, 0.86, 0.82, 0.76, 0.66, 0.5, 0.3, 0.0];
  const segs = 80;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const shallow = [0.2, 0.22, 0.14];
  const deep = [0.03, 0.07, 0.075];
  for (let r = 0; r < ringsD.length; r++) {
    const d = ringsD[r];
    // 0 at the shore, 1 in deep water
    const depthK = Math.min(1, Math.max(0, (POND_WATERLINE_D - d) / 0.4));
    const e = depthK * depthK * (3 - 2 * depthK);
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const [x, z] = pondPoint(a, d);
      pos.push(x - POND.x, 0, z - POND.z);
      col.push(
        shallow[0] + (deep[0] - shallow[0]) * e,
        shallow[1] + (deep[1] - shallow[1]) * e,
        shallow[2] + (deep[2] - shallow[2]) * e,
        0.3 + 0.62 * e
      );
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < ringsD.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Irregular weathered boulder (noise-displaced icosphere, flattened base). */
export function buildRockGeometry(seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 3);
  const p = g.getAttribute('position') as BufferAttribute;
  const v = new Vector3();
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n =
      noise2D(v.x * 1.6 + seed, v.z * 1.6 + v.y * 0.7 - seed) * 0.22 +
      noise2D(v.x * 4.2 - seed, v.y * 4.2 + v.z * 1.3) * 0.08;
    const r = 1 + n;
    let y = v.y * r * 0.62;
    if (y < -0.18) y = -0.18 + (y + 0.18) * 0.25; // flat-ish underside
    p.setXYZ(i, v.x * r, y, v.z * r * 0.85);
    // lichen / moss on the top, darker wet base
    const up = Math.max(0, v.y);
    const base = 0.42 + n * 0.5;
    const moss = up * up * 0.55;
    colors[i * 3] = base * (1 - moss * 0.45);
    colors[i * 3 + 1] = base * (1 - moss * 0.1) + moss * 0.06;
    colors[i * 3 + 2] = base * (1 - moss * 0.55) * 0.95;
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** One reed / sedge blade: tapered, slightly curved strip (origin at its base). */
export function buildReedBladeGeometry(): BufferGeometry {
  const seg = 5;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const k = i / seg;
    const w = 0.018 * (1 - k * 0.92);
    const bend = k * k * 0.18;
    pos.push(-w, k, bend, w, k, bend);
    const g = 0.75 + k * 0.35;
    const tipDry = Math.max(0, k - 0.75) * 1.6;
    col.push(
      0.3 * g + tipDry * 0.25,
      0.42 * g + tipDry * 0.1,
      0.16 * g,
      0.3 * g + tipDry * 0.25,
      0.42 * g + tipDry * 0.1,
      0.16 * g
    );
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Lily pad: flat disc with the characteristic notch (origin at its centre). */
export function buildLilyPadGeometry(): BufferGeometry {
  const segs = 18;
  const notch = 0.5;
  const pos: number[] = [0, 0, 0];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = notch / 2 + (i / segs) * (Math.PI * 2 - notch);
    const r = 1 + 0.04 * Math.sin(a * 5);
    pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    if (i > 0) idx.push(0, i + 1, i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
