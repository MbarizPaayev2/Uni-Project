'use client';

// ============================================================
// The distant massif, its waterfall and the river running past the glade.
//   - Massif: one continuous surface swept column by column from the foot,
//     up a layered cliff, over the hanging valley and on to the ridge.
//   - Falls: horseshoe curtain. The flow texture moves with sqrt(drop), i.e.
//     the water really accelerates as it falls, so the motion stays smooth.
//   - River: flow-mapped water following the centreline of riverMath.ts.
// ============================================================

import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import {
  FALLS_FRAG,
  FALLS_VERT,
  MASSIF_FRAG,
  MASSIF_VERT,
  MIST_FRAG,
  MIST_VERT,
  RIVER_FRAG,
  RIVER_VERT,
} from './mountainRiverShaders';
import { fbm2D, ridged2D, sampleTerrainHeight } from './terrainMath';
import { riverRowPositions } from './riverBedGeometry';
import {
  FALLS_BASE_Y,
  FALLS_CREST_Y,
  FALLS_FRONT_Z,
  FALLS_HALF_WIDTH,
  FALLS_HEIGHT,
  FALLS_X,
  fallsCrestHeight,
  riverCenterX,
  riverHalfWidth,
  riverWaterY,
} from './riverMath';

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// ── Massif ──────────────────────────────────────────────────

/** Plan curve of the cliff face: a horseshoe bitten into the wall at the falls. */
function cliffFrontZ(dx: number): number {
  const a = Math.abs(dx);
  const bite = 62 * Math.exp(-Math.pow(dx / 80, 4));
  const ragged = smoothstep(70, 150, a) * fbm2D(dx * 0.011 + 4.1, 2.7, 4) * 58;
  return FALLS_FRONT_Z - bite - a * 0.1 + ragged;
}

function buildMassifGeometry(): BufferGeometry {
  const COLS = 264;
  const TALUS = 8;
  const CLIFF = 34;
  const UPPER = 44;
  const BACK = 4;
  const rows = TALUS + CLIFF + UPPER + BACK;
  const pos = new Float32Array((COLS + 1) * rows * 3);
  const face = new Float32Array((COLS + 1) * rows); // 1 on the bare cliff
  let p = 0;
  let q = 0;

  for (let ci = 0; ci <= COLS; ci++) {
    const u = (ci / COLS) * 2 - 1;
    const dx = Math.sign(u) * Math.pow(Math.abs(u), 1.7) * 1080;
    const a = Math.abs(dx);
    const x = FALLS_X + dx;
    const taper = 1 - smoothstep(430, 1080, a);
    const inFalls = 1 - smoothstep(FALLS_HALF_WIDTH, FALLS_HALF_WIDTH + 34, a);

    const zf = cliffFrontZ(dx);
    const footZ = Math.max(zf + 60, FALLS_FRONT_Z + 46) + 85 * (1 - inFalls);
    const ground = sampleTerrainHeight(x, footZ);
    const talusTop =
      ground +
      (34 + fbm2D(dx * 0.011, 8.3, 3) * 16) * (1 - inFalls) * (0.35 + taper * 0.65) -
      inFalls * 3;
    const shoulder = smoothstep(FALLS_HALF_WIDTH + 4, 210, a);
    const top =
      fallsCrestHeight(dx) * (1 - shoulder) +
      (FALLS_CREST_Y + 58 + fbm2D(dx * 0.013 + 9.2, 5.1, 4) * 62) * shoulder;
    const cliffTop = talusTop + (top - 1.6 * inFalls - talusTop) * (0.16 + 0.84 * taper);
    const peaks =
      300 +
      380 * Math.exp(-Math.pow((dx + 235) / 190, 2)) +
      270 * Math.exp(-Math.pow((dx - 320) / 230, 2)) +
      120 * Math.exp(-Math.pow((dx + 640) / 190, 2));
    const ridge = Math.max(
      cliffTop + 6,
      ground + (peaks + (ridged2D(dx * 0.0068 + 3.3, 1.7, 4) - 0.55) * 210) * (0.1 + 0.9 * taper)
    );
    const ridgeZ = -1500 + fbm2D(dx * 0.006 + 1.4, 7.7, 3) * 90;

    for (let r = 0; r < rows; r++) {
      let y: number;
      let z: number;
      let cliffness = 0;
      if (r < TALUS) {
        const w = r / TALUS;
        y = ground - 7 + (talusTop - ground + 7) * Math.pow(w, 1.4);
        z = footZ + (zf + 10 - footZ) * w;
        if (inFalls < 0.5) y += fbm2D(x * 0.06, z * 0.06, 3) * 7 * w;
      } else if (r < TALUS + CLIFF) {
        const w = (r - TALUS) / (CLIFF - 1);
        y = talusTop + (cliffTop - talusTop) * w;
        // rock strata: hard beds stand proud, soft ones are cut back
        const bed = y / 19 + fbm2D(dx * 0.008, 3.1, 2) * 1.3;
        const ledge = smoothstep(0.1, 0.45, bed - Math.floor(bed));
        const rough = fbm2D(dx * 0.045 + 6.1, y * 0.035, 4);
        const gully = ridged2D(dx * 0.021 + 2.2, y * 0.006, 3) - 0.5;
        const calm = 1 - inFalls * 0.8;
        z =
          zf +
          8 -
          15 * w -
          (ledge * 5 + rough * 15 + gully * 24) * calm * Math.sin(Math.PI * (0.12 + 0.88 * w));
        cliffness = 1;
      } else if (r < TALUS + CLIFF + UPPER) {
        const w = (r - TALUS - CLIFF + 1) / UPPER;
        // hanging valley behind the crest feeds the falls
        const flat = 0.3 * (1 - smoothstep(FALLS_HALF_WIDTH - 10, 190, a));
        const rise = Math.max(0, (w - flat) / (1 - flat));
        const zTop = zf - 8;
        z = zTop + (ridgeZ - zTop) * w;
        const crag = ridged2D(x * 0.0105 + 1.9, z * 0.0105 + 4.2, 5) - 0.5;
        const spur = ridged2D(x * 0.0042 - 2.1, z * 0.002 + 1.3, 3) - 0.5;
        y =
          cliffTop +
          (ridge - cliffTop) * (0.35 * rise + 0.65 * rise * rise) +
          (crag * 88 + spur * 130) * Math.sin(Math.PI * Math.min(1, rise)) * (0.2 + 0.8 * taper) +
          crag * 34 * smoothstep(0.75, 1, rise) * taper;
        cliffness = 0.25 + 0.45 * smoothstep(0.35, 1, w);
      } else {
        const w = (r - TALUS - CLIFF - UPPER + 1) / BACK;
        z = ridgeZ - 240 * w;
        y = ridge + (-30 - ridge) * w;
      }
      pos[p++] = x;
      pos[p++] = y;
      pos[p++] = z;
      face[q++] = cliffness;
    }
  }

  const idx: number[] = [];
  for (let ci = 0; ci < COLS; ci++) {
    for (let r = 0; r < rows - 1; r++) {
      const a = ci * rows + r;
      const b = a + rows;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aCliff', new BufferAttribute(face, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ── Falls ───────────────────────────────────────────────────

/** Curtain following the horseshoe crest, thrown clear of the wall as it drops. */
function buildFallsGeometry(throwOut: number): BufferGeometry {
  const COLS = 96;
  const ROWS = 48;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let arc = 0;
  for (let c = 0; c <= COLS; c++) {
    const dx = -FALLS_HALF_WIDTH + (c / COLS) * FALLS_HALF_WIDTH * 2;
    const z = cliffFrontZ(dx);
    const dz = cliffFrontZ(dx + 0.5) - cliffFrontZ(dx - 0.5);
    const len = Math.hypot(dz, 1);
    const nx = -dz / len;
    const nz = 1 / len;
    if (c > 0) arc += ((2 * FALLS_HALF_WIDTH) / COLS) * len;
    const crest = fallsCrestHeight(dx);
    for (let r = 0; r <= ROWS; r++) {
      const v = r / ROWS;
      const drop = v * v * 0.35 + v * 0.65;
      // the lip rolls over the edge, then the sheet falls on a parabola
      const out = -5 + 14 * smoothstep(0, 0.06, v) + throwOut * Math.sqrt(drop);
      const fallen = drop * (FALLS_HEIGHT + 2) * smoothstep(0, 0.07, v);
      pos.push(FALLS_X + dx + nx * out, crest + 0.4 - fallen, z - 2 + nz * out);
      uv.push(arc, drop);
    }
  }
  const n = ROWS + 1;
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const a = c * n + r;
      idx.push(a, a + 1, a + n, a + n, a + 1, a + n + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  return g;
}

function buildMistGeometry(): InstancedBufferGeometry {
  const N = 54;
  const base = new PlaneGeometry(1, 1);
  const g = new InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.getAttribute('position'));
  g.setAttribute('uv', base.getAttribute('uv'));
  const origin = new Float32Array(N * 3);
  const seed = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const u = ((i * 0.618034) % 1) * 2 - 1;
    const dx = u * FALLS_HALF_WIDTH * 0.98;
    origin[i * 3] = FALLS_X + dx * 0.94;
    origin[i * 3 + 1] = FALLS_BASE_Y - 6;
    origin[i * 3 + 2] = cliffFrontZ(dx) + 22 + ((i * 7) % 5) * 5;
    seed[i * 2] = (i * 0.7548) % 1;
    seed[i * 2 + 1] = (i * 0.5698) % 1;
  }
  g.setAttribute('aOrigin', new InstancedBufferAttribute(origin, 3));
  g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 2));
  g.instanceCount = N;
  return g;
}

// ── River surface ───────────────────────────────────────────

function finishWater(pos: number[], flow: number[], rows: number, n: number): BufferGeometry {
  const idx: number[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let k = 0; k < n - 1; k++) {
      const a = r * n + k;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  // metres downstream, lateral -1..1, half width, foam
  g.setAttribute('aFlow', new BufferAttribute(new Float32Array(flow), 4));
  g.setIndex(idx);
  return g;
}

function buildRiverGeometry(): BufferGeometry {
  const zs = riverRowPositions();
  const lat = [-1.16, -1, -0.82, -0.58, -0.3, 0, 0.3, 0.58, 0.82, 1, 1.16];
  const pos: number[] = [];
  const flow: number[] = [];
  let s = 0;
  let px = riverCenterX(zs[0]);
  let pz = zs[0];
  for (const z of zs) {
    const cx = riverCenterX(z);
    s += Math.hypot(cx - px, z - pz);
    px = cx;
    pz = z;
    const w = riverHalfWidth(z);
    const foam = 1 - smoothstep(-1120, -985, z);
    for (const l of lat) {
      pos.push(cx + l * w, riverWaterY(z), z);
      flow.push(s, l, w, foam);
    }
  }
  return finishWater(pos, flow, zs.length, lat.length);
}

/** Flat water in the hanging valley above the crest. */
function buildUpperRiverGeometry(): BufferGeometry {
  const pos: number[] = [];
  const flow: number[] = [];
  const COLS = 24;
  const ROWS = 8;
  for (let r = 0; r <= ROWS; r++) {
    const back = 1 - r / ROWS;
    for (let c = 0; c <= COLS; c++) {
      const l = (c / COLS) * 2 - 1;
      const dx = l * FALLS_HALF_WIDTH * (1 - back * 0.35);
      pos.push(FALLS_X + dx, fallsCrestHeight(dx) + 0.35, cliffFrontZ(dx) - 4 - back * 110);
      flow.push(r * 14, l * 0.98, FALLS_HALF_WIDTH, 0.25 * (1 - back));
    }
  }
  return finishWater(pos, flow, ROWS + 1, COLS + 1);
}

export const MountainRiver: React.FC = () => {
  const parts = useMemo(() => {
    const time = { value: 0 };
    const massifGeo = buildMassifGeometry();
    const massifMat = new ShaderMaterial({
      vertexShader: MASSIF_VERT,
      fragmentShader: MASSIF_FRAG,
      side: DoubleSide,
      uniforms: {
        // light skimming across the south face; the true sun stands behind it
        uSun: { value: new Vector3(0.78, 0.52, 0.34).normalize() },
        uBaseY: { value: FALLS_BASE_Y },
        uFalls: { value: new Vector2(FALLS_X, FALLS_HALF_WIDTH) },
      },
    });

    const fallsGeo = buildFallsGeometry(13);
    const veilGeo = buildFallsGeometry(22);
    const uvs = fallsGeo.getAttribute('uv');
    const arc = uvs.getX(uvs.count - 1);
    const fallsMaterial = (veil: number) =>
      new ShaderMaterial({
        vertexShader: FALLS_VERT,
        fragmentShader: FALLS_FRAG,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { uTime: time, uVeil: { value: veil }, uArc: { value: arc } },
      });
    const fallsMat = fallsMaterial(0);
    const veilMat = fallsMaterial(1);

    const mistGeo = buildMistGeometry();
    const mistMat = new ShaderMaterial({
      vertexShader: MIST_VERT,
      fragmentShader: MIST_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: time },
    });

    const riverGeo = buildRiverGeometry();
    const upperGeo = buildUpperRiverGeometry();
    const riverMat = new ShaderMaterial({
      vertexShader: RIVER_VERT,
      fragmentShader: RIVER_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: time,
        uSun: { value: new Vector3(220, 145, -140).normalize() },
        uFogColor: { value: new Color('#5c6d5c') },
        uFogDensity: { value: 0.00066 },
      },
    });
    return {
      time,
      massifGeo,
      massifMat,
      fallsGeo,
      veilGeo,
      fallsMat,
      veilMat,
      mistGeo,
      mistMat,
      riverGeo,
      upperGeo,
      riverMat,
    };
  }, []);

  useFrame((_, delta) => {
    parts.time.value += Math.min(0.05, delta);
  });

  useEffect(
    () => () => {
      for (const part of Object.values(parts)) {
        if ('dispose' in part) part.dispose();
      }
    },
    [parts]
  );

  return (
    <group name="mountain-river">
      <mesh geometry={parts.massifGeo} material={parts.massifMat} frustumCulled={false} />
      <mesh geometry={parts.riverGeo} material={parts.riverMat} frustumCulled={false} renderOrder={1} />
      <mesh geometry={parts.upperGeo} material={parts.riverMat} frustumCulled={false} renderOrder={1} />
      <mesh geometry={parts.fallsGeo} material={parts.fallsMat} frustumCulled={false} renderOrder={2} />
      <mesh geometry={parts.veilGeo} material={parts.veilMat} frustumCulled={false} renderOrder={3} />
      <mesh geometry={parts.mistGeo} material={parts.mistMat} frustumCulled={false} renderOrder={4} />
    </group>
  );
};
