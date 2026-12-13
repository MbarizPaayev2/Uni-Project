'use client';

// ============================================================
// Mossy outcrops on the forest floor: groups of weathered boulders with
// moss on their upper faces, shrubs and ferns between them. They keep clear
// of the picnic glade, the road, the river, every animal's path and every
// line of sight of the film camera.
// ============================================================

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Euler,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FILM_DURATION, filmToStory } from '@/r3f/cinematic/filmClock';
import { PARKED, evaluateServiceCamera, serviceShotActive } from '@/r3f/cinematic/serviceRoute';
import { evaluateCinematicCamera } from '@/r3f/cinematic/timeline';
import { worldToGrid } from '@/lib/worldGrid';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import { getForestTextures } from './proceduralTextures';
import { distanceToRiverBank } from './riverMath';
import {
  STATION_POS,
  createSeededRng,
  distanceToAccessRoadMeters,
  sampleTerrainHeight,
  sampleTerrainSlopeDegrees,
} from './terrainMath';

const VARIANTS = 4;
const PICNIC: [number, number, number] = [4, 98, 25];
/** Paths that must stay walkable: animals, hose teams. */
const PATHS: Array<Array<[number, number]>> = [
  [[25, 97], [29, 104], [33, 120], [40, 142], [52, 168]],
  [[28, 100], [35, 126], [43, 147], [55, 172]],
  [[30, 103], [37, 129], [46, 150], [58, 176]],
  [[35, 111], [39, 126], [43, 144]],
  [[37, 113], [42, 128], [48, 146]],
  [[2, 108], [-12, 120], [-32, 138], [-48, 152]],
  [[-2.5, 97.5], [14, 82], [14, 70]],
  [[2, 104], [14.5, 76]],
];

function segmentDistance(px: number, pz: number, ax: number, az: number, bx: number, bz: number): [number, number] {
  const dx = bx - ax;
  const dz = bz - az;
  const k = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return [Math.hypot(px - ax - k * dx, pz - az - k * dz), k];
}

/** Weathered block: a ball cut by a few planes, then roughened at three scales. */
export function buildRock(seed: number, detail: number): BufferGeometry {
  const rng = createSeededRng(seed);
  const raw = new IcosahedronGeometry(1, detail);
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  const geo = mergeVertices(raw, 1e-4);
  raw.dispose();
  const pos = geo.getAttribute('position') as BufferAttribute;
  const cuts = Array.from({ length: 9 }, () => ({
    n: new Vector3(rng() - 0.5, (rng() - 0.5) * 0.9, rng() - 0.5).normalize(),
    d: 0.55 + rng() * 0.3,
  }));
  const waves = Array.from({ length: 9 }, (_, i) => ({
    k: new Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar([3.2, 7, 15][i % 3] * (0.8 + rng() * 0.5)),
    p: rng() * 6.28,
    a: [0.05, 0.026, 0.012][i % 3],
  }));
  const v = new Vector3();
  const u = new Vector3();
  const squash = 0.62 + rng() * 0.25;
  const long = 1.05 + rng() * 0.4;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    u.copy(v);
    for (const c of cuts) {
      const over = v.dot(c.n) - c.d;
      if (over > 0) v.addScaledVector(c.n, -over * 0.88);
    }
    let rough = 0;
    for (const w of waves) rough += (1 - 2 * Math.abs(Math.sin(u.dot(w.k) + w.p))) * w.a;
    v.addScaledVector(u, rough);
    pos.setXYZ(i, v.x * long, v.y * squash, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Leafy dome out of oak-spray cards, lit as one round mass. */
function buildShrub(): BufferGeometry {
  const rng = createSeededRng(3307);
  const cards: BufferGeometry[] = [];
  const m = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  for (let i = 0; i < 34; i++) {
    const yaw = i * 2.3999;
    const up = Math.pow((i + 0.5) / 34, 0.8);
    const r = (0.4 + rng() * 0.3) * Math.sqrt(1 - up * up * 0.8);
    const s = 0.34 + rng() * 0.34;
    const g = new BufferGeometry();
    const p = new Float32Array([-s, -s * 0.55, 0, s, -s * 0.55, 0, s, s * 0.9, 0.12, -s, s * 0.9, 0.12]);
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array([0.02, 0.01, 0.98, 0.01, 0.98, 0.49, 0.02, 0.49]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    e.set(-0.25 - up * 1.0 + (rng() - 0.5) * 0.5, yaw, (rng() - 0.5) * 0.7, 'YXZ');
    m.compose(new Vector3(Math.sin(yaw) * r, 0.16 + up * (0.4 + rng() * 0.36), Math.cos(yaw) * r), q.setFromEuler(e), new Vector3(1, 1, 1));
    g.applyMatrix4(m);
    cards.push(g);
  }
  const geo = mergeGeometries(cards)!;
  cards.forEach((c) => c.dispose());
  const pos = geo.getAttribute('position') as BufferAttribute;
  const n = new Float32Array(pos.count * 3);
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(new Vector3(0, -0.1, 0)).normalize().toArray(n, i * 3);
  }
  geo.setAttribute('normal', new BufferAttribute(n, 3));
  return geo;
}

const NOISE = /* glsl */ `
  float rh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float rn(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(rh(i), rh(i + vec3(1,0,0)), f.x), mix(rh(i + vec3(0,1,0)), rh(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(rh(i + vec3(0,0,1)), rh(i + vec3(1,0,1)), f.x), mix(rh(i + vec3(0,1,1)), rh(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float rf(vec3 p) { return rn(p) * 0.5 + rn(p * 2.1 + 3.7) * 0.28 + rn(p * 4.3 + 9.1) * 0.14 + rn(p * 9.1) * 0.08; }
`;

export function buildRockMaterial(fine: boolean): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vRockP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
         vRockN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec3 rp = vRockP;
         float broad = rf(rp * 1.1);
         float grain = rf(rp * 6.5);
         // moss sits on what faces the sky and creeps down the damp side
         float moss = smoothstep(0.30, 0.62, vRockN.y * 0.72 + (broad - 0.5) * 1.25 + 0.12);
         float crack = smoothstep(0.035, 0.0, abs(rn(rp * 2.3 + 5.0) - 0.5)) * (1.0 - moss);
         vec3 stone = mix(vec3(0.115, 0.112, 0.105), vec3(0.33, 0.32, 0.295), smoothstep(0.25, 0.78, broad * 0.5 + grain * 0.5));
         stone = mix(stone, vec3(0.40, 0.41, 0.36), smoothstep(0.62, 0.72, rn(rp * 3.7 + 11.0)) * 0.5);
         stone *= 1.0 - crack * 0.65;
         vec3 green = mix(vec3(0.045, 0.075, 0.016), vec3(0.17, 0.22, 0.045), smoothstep(0.3, 0.75, rf(rp * 13.0)));
         diffuseColor.rgb *= mix(stone, green, moss);`
      );
    if (fine) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         {
           float hgt = grain * 0.05 * (1.0 - moss) + moss * (0.05 + rf(rp * 19.0) * 0.035) - crack * 0.03;
           vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
           float hx = dFdx(hgt), hy = dFdy(hgt);
           vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
           float det = dot(dpx, r1);
           normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2));
         }`
      );
    }
  };
  mat.customProgramCacheKey = () => `mossy-rock-${fine}`;
  return mat;
}

const work = new Color();
const scaled = new Matrix4();
const shrink = new Vector3();
const rockTint = (i: number, c: Color): Color => c.setScalar(0.85 + ((i * 37) % 11) * 0.035);
const shrubTint = (i: number, c: Color): Color => {
  const k = 0.75 + ((i * 29) % 9) * 0.06;
  return c.setRGB((0.17 + ((i * 13) % 7) * 0.014) * k, 0.25 * k, 0.07 * k);
};

interface Layout {
  rocks: Matrix4[][];
  pebbles: Matrix4[];
  shrubs: Matrix4[];
}

let layoutCache: Layout | null = null;

function layoutOutcrops(): Layout {
  if (layoutCache) return layoutCache;
  const rng = createSeededRng(60113);
  const views: Array<{ p: [number, number, number]; t: [number, number, number]; low: boolean }> = [];
  for (let f = 0; f < FILM_DURATION; f += 0.2) {
    const c = serviceShotActive(f) ? evaluateServiceCamera(f) : evaluateCinematicCamera(filmToStory(f));
    const above = c.pos[1] - sampleTerrainHeight(c.pos[0], c.pos[2]);
    if (above < 45) views.push({ p: c.pos, t: c.target, low: above < 22 });
  }
  const low = views.filter((v) => v.low);

  const clear = (x: number, z: number, r: number, h: number): boolean => {
    if (Math.hypot(x - PICNIC[0], z - PICNIC[1]) < PICNIC[2] + r) return false;
    if (Math.hypot(x - STATION_POS[0], z - STATION_POS[1]) < 41 + r) return false;
    if (distanceToAccessRoadMeters(x, z) < 3.4 + r) return false;
    if (distanceToRiverBank(x, z) < 2.4 + r) return false;
    if (sampleTerrainSlopeDegrees(x, z) > 30) return false;
    for (const [px, pz] of Object.values(PARKED)) {
      if (Math.hypot(x - px, z - pz) < 3.4 + r) return false;
    }
    for (const path of PATHS) {
      for (let i = 0; i < path.length - 1; i++) {
        if (segmentDistance(x, z, ...path[i], ...path[i + 1])[0] < 1.7 + r) return false;
      }
    }
    const top = sampleTerrainHeight(x, z) + h + 0.35;
    for (const v of views) {
      if (Math.hypot(x - v.p[0], z - v.p[2]) < 2.6 + r && v.p[1] < top + 2) return false;
      const [d, k] = segmentDistance(x, z, v.p[0], v.p[2], v.t[0], v.t[2]);
      if (d < r + 0.5 && k < 0.97 && v.p[1] + (v.t[1] - v.p[1]) * k < top) return false;
    }
    return true;
  };

  const out: Layout = { rocks: Array.from({ length: VARIANTS }, () => []), pebbles: [], shrubs: [] };
  const q = new Quaternion();
  const e = new Euler();
  const put = (list: Matrix4[], x: number, y: number, z: number, sx: number, sy: number, sz: number, tilt: number) => {
    e.set((rng() - 0.5) * tilt, rng() * 6.283, (rng() - 0.5) * tilt);
    list.push(new Matrix4().compose(new Vector3(x, y, z), q.setFromEuler(e), new Vector3(sx, sy, sz)));
  };
  let groups = 0;
  for (let tries = 0; tries < 2600 && groups < 74; tries++) {
    // two thirds stand where the film looks, the rest is spread through the woods
    let x: number;
    let z: number;
    if (rng() < 0.68) {
      const v = low[Math.floor(rng() * low.length)];
      const a = Math.atan2(v.t[0] - v.p[0], v.t[2] - v.p[2]) + (rng() - 0.5) * 1.15;
      const d = 7 + rng() * 30;
      x = v.p[0] + Math.sin(a) * d;
      z = v.p[2] + Math.cos(a) * d;
    } else {
      x = -70 + rng() * 140;
      z = 10 + rng() * 175;
    }
    const main = 0.85 + Math.pow(rng(), 1.6) * 1.75;
    if (!clear(x, z, main * 1.2, main * 1.1)) continue;
    groups++;
    const n = 3 + Math.floor(rng() * 5);
    for (let i = 0; i < n; i++) {
      const s = i === 0 ? main : main * (0.22 + rng() * 0.5);
      const a = rng() * 6.283;
      const d = i === 0 ? 0 : main * (0.85 + rng() * 1.3);
      const rx = x + Math.cos(a) * d;
      const rz = z + Math.sin(a) * d;
      if (i > 0 && !clear(rx, rz, s, s * 0.8)) continue;
      const list = out.rocks[Math.floor(rng() * VARIANTS)];
      put(list, rx, sampleTerrainHeight(rx, rz) + s * 0.16, rz, s * (0.85 + rng() * 0.35), s * (0.75 + rng() * 0.4), s * (0.85 + rng() * 0.35), 0.5);
    }
    for (let i = 0; i < 7; i++) {
      const a = rng() * 6.283;
      const d = main * (1.1 + rng() * 1.7);
      const s = 0.07 + rng() * 0.17;
      const rx = x + Math.cos(a) * d;
      const rz = z + Math.sin(a) * d;
      if (clear(rx, rz, s, s)) put(out.pebbles, rx, sampleTerrainHeight(rx, rz) + s * 0.2, rz, s * 1.2, s * 0.8, s, 0.6);
    }
    const bushes = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < bushes; i++) {
      const a = rng() * 6.283;
      const d = main * (1.0 + rng() * 0.9);
      const s = 0.65 + rng() * 0.8;
      const rx = x + Math.cos(a) * d;
      const rz = z + Math.sin(a) * d;
      if (clear(rx, rz, s * 0.7, s * 0.9)) put(out.shrubs, rx, sampleTerrainHeight(rx, rz) - 0.06, rz, s * (0.9 + rng() * 0.4), s, s * (0.9 + rng() * 0.4), 0.16);
    }
  }
  layoutCache = out;
  return out;
}

export const MossyRocks: React.FC = () => {
  const quality = useSimulationStore((s) => s.qualityPreset);
  const layout = useMemo(layoutOutcrops, []);
  const rockRefs = useRef<Array<InstancedMesh | null>>([]);
  const pebbleRef = useRef<InstancedMesh | null>(null);
  const shrubRef = useRef<InstancedMesh | null>(null);

  const fireVersion = useRef(-1);
  const shrubCells = useMemo(
    () => layout.shrubs.map((m) => worldToGrid(m.elements[12], m.elements[14]).cellIndex),
    [layout]
  );
  const parts = useMemo(() => {
    const detail = quality === 'high' ? 9 : quality === 'medium' ? 6 : 3;
    return {
      rocks: Array.from({ length: VARIANTS }, (_, i) => buildRock(501 + i * 37, detail)),
      pebble: buildRock(977, 1),
      shrub: buildShrub(),
      stone: buildRockMaterial(quality !== 'low'),
      leaf: new MeshStandardMaterial({ map: getForestTextures().foliageMap, alphaTest: 0.42, side: DoubleSide, roughness: 0.82 }),
    };
  }, [quality]);

  useEffect(
    () => () => {
      [...parts.rocks, parts.pebble, parts.shrub].forEach((g) => g.dispose());
      parts.stone.dispose();
      parts.leaf.dispose();
    },
    [parts]
  );

  useEffect(() => {
    const fill = (mesh: InstancedMesh | null, list: Matrix4[], tint: (i: number, c: Color) => Color) => {
      if (!mesh) return;
      const c = new Color();
      list.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, tint(i, c));
      });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    layout.rocks.forEach((list, k) => fill(rockRefs.current[k], list, rockTint));
    fill(pebbleRef.current, layout.pebbles, rockTint);
    fill(shrubRef.current, layout.shrubs, shrubTint);
    fireVersion.current = -1;
  }, [layout, parts]);

  // Shrubs the fire has reached are charred sticks
  useFrame(() => {
    const mesh = shrubRef.current;
    if (!mesh || fireVersion.current === fireRuntimeState.terrainTextureVersion) return;
    fireVersion.current = fireRuntimeState.terrainTextureVersion;
    layout.shrubs.forEach((m, i) => {
      const stage = fireRuntimeState.cellStage[shrubCells[i]];
      mesh.setColorAt(i, stage === 0 ? shrubTint(i, work) : work.setRGB(0.035, 0.028, 0.022));
      const k = stage === 0 ? 1 : 0.62;
      mesh.setMatrixAt(i, scaled.copy(m).scale(shrink.set(k, k, k)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // and the stones in the burnt ground are sooty
    layout.rocks.forEach((list, k) => {
      const rocks = rockRefs.current[k];
      if (!rocks) return;
      list.forEach((m, i) => {
        const stage = fireRuntimeState.cellStage[worldToGrid(m.elements[12], m.elements[14]).cellIndex];
        rocks.setColorAt(i, stage === 0 ? rockTint(i, work) : work.setRGB(0.4, 0.33, 0.3));
      });
      if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    });
  });

  const shadows = quality !== 'low';
  return (
    <group name="mossy-outcrops">
      {layout.rocks.map((list, k) => (
        <instancedMesh
          key={k}
          ref={(m) => {
            rockRefs.current[k] = m;
          }}
          args={[parts.rocks[k], undefined, Math.max(1, list.length)]}
          material={parts.stone}
          castShadow={quality === 'high'}
          receiveShadow={shadows}
        />
      ))}
      <instancedMesh
        ref={pebbleRef}
        args={[parts.pebble, undefined, Math.max(1, layout.pebbles.length)]}
        material={parts.stone}
        receiveShadow={shadows}
      />
      <instancedMesh
        ref={shrubRef}
        args={[parts.shrub, undefined, Math.max(1, layout.shrubs.length)]}
        material={parts.leaf}
        castShadow={quality === 'high'}
        receiveShadow={shadows}
      />
    </group>
  );
};
