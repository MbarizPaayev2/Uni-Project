'use client';

// ============================================================
// The big picture of the fire: crown fire above the canopy and the giant
// smoke columns over it (one black with fire, one white, one grey), haze
// drifting over the treetops and the orange sky behind.
// ============================================================

import React, { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { useSimulationStore } from '@/store/simulationStore';
import { PuffField, getBillowTexture } from './puffs';
import { cinematicSky } from './cinematicSky';

const step = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const rnd = (i: number, k: number): number => {
  const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

interface Column {
  x: number;
  z: number;
  /** Story second at which it starts to climb. */
  start: number;
  height: number;
  radius: number;
  spread: number;
  /** Lean at the top, metres. */
  leanX: number;
  leanZ: number;
  albedo: number;
  heat: number;
  share: number;
  seconds: number;
}

// Spread along the burning belt so that they stand side by side in the wide shot
const COLUMNS: Column[] = [
  { x: -34, z: 22, start: 113, height: 250, radius: 17, spread: 66, leanX: -30, leanZ: -40, albedo: 0.085, heat: 1, share: 0.4, seconds: 34 },
  { x: -62, z: 92, start: 118, height: 240, radius: 16, spread: 62, leanX: -46, leanZ: 34, albedo: 0.66, heat: 0.4, share: 0.34, seconds: 40 },
  { x: -70, z: -42, start: 121, height: 215, radius: 16, spread: 66, leanX: -40, leanZ: -66, albedo: 0.27, heat: 0.7, share: 0.26, seconds: 38 },
];

const CROWN_FLAMES = 46;

const FLAME_VERT = /* glsl */ `
  attribute vec4 aPosSize;
  attribute vec2 aSeed;
  varying vec2 vP;
  varying vec2 vSeed;
  void main() {
    vP = vec2(position.x * 2.0, position.y + 0.5);
    vSeed = aSeed;
    vec4 mv = viewMatrix * vec4(aPosSize.xyz, 1.0);
    vSeed.y *= smoothstep(18.0, 45.0, -mv.z);
    // stands upright in the world, only turns towards the lens
    vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
    mv.xyz += vec3(1.0, 0.0, 0.0) * vP.x * aPosSize.w * 0.42 + up * vP.y * aPosSize.w;
    gl_Position = projectionMatrix * mv;
  }
`;
const FLAME_FRAG = /* glsl */ `
  uniform sampler2D uBillow;
  uniform float uTime;
  varying vec2 vP;
  varying vec2 vSeed;
  void main() {
    float h = vP.y;
    float s = vSeed.x;
    vec2 q = vec2(vP.x * 0.32 + s * 5.3, h * 0.42 - uTime * 0.42 + s * 3.1);
    float a = texture2D(uBillow, q).b;
    float b = texture2D(uBillow, q * 2.3 + vec2(0.3, -uTime * 0.35)).b;
    float sway = (texture2D(uBillow, vec2(s, h * 0.25 - uTime * 0.2)).b - 0.6) * h * 1.5;
    float body = (1.0 - abs(vP.x + sway) / (0.95 * pow(max(0.0, 1.0 - h), 0.55) + 0.02));
    float f = body + (a * 0.65 + b * 0.35 - 0.80) * (0.9 + h * 2.2);
    float alpha = smoothstep(0.02, 0.45, f) * smoothstep(0.0, 0.12, h) * vSeed.y;
    if (alpha < 0.01) discard;
    float hot = smoothstep(0.25, 0.95, f) * (1.0 - h * 0.6);
    vec3 col = mix(vec3(0.95, 0.16, 0.015), vec3(1.0, 0.62, 0.14), hot) * (0.55 + hot * 0.75);
    gl_FragColor = vec4(col, alpha);
  }
`;

export interface WildfireSmokeProps {
  elapsedRef: React.MutableRefObject<number>;
}

/** 0..1 size of the disaster as seen from afar (story seconds). */
export function smokeLevel(t: number): number {
  return step(113, 136, t) * (1 - 0.72 * step(170, 186, t)) * (1 - step(196, 199, t));
}

export const WildfireSmoke: React.FC<WildfireSmokeProps> = ({ elapsedRef }) => {
  const { camera } = useThree();
  const quality = useSimulationStore((s) => s.qualityPreset);
  const budget = quality === 'high' ? 420 : quality === 'medium' ? 270 : 190;
  // fewer puffs must be larger to keep the columns closed
  const swell = Math.pow(420 / budget, 0.36);

  const field = useMemo(
    () =>
      new PuffField(budget + 30, {
        sun: [1.25, 0.98, 0.72],
        sky: [0.30, 0.33, 0.38],
        ground: [0.22, 0.12, 0.07],
        relief: 2.1,
        detail: 1,
        edge: 0.95,
        scale: 27,
        nearFade: 42,
        rim: [0.62, 0.24, 0.07],
      }),
    [budget]
  );
  useEffect(() => () => field.dispose(), [field]);

  const flames = useMemo(() => {
    const quad = new PlaneGeometry(1, 1);
    const geo = new InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    const pos = new InstancedBufferAttribute(new Float32Array(CROWN_FLAMES * 4), 4);
    const seed = new InstancedBufferAttribute(new Float32Array(CROWN_FLAMES * 2), 2);
    pos.setUsage(DynamicDrawUsage);
    seed.setUsage(DynamicDrawUsage);
    geo.setAttribute('aPosSize', pos);
    geo.setAttribute('aSeed', seed);
    geo.instanceCount = 0;
    const mat = new ShaderMaterial({
      vertexShader: FLAME_VERT,
      fragmentShader: FLAME_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uBillow: { value: getBillowTexture() }, uTime: { value: 0 } },
    });
    const mesh = new Mesh(geo, mat);
    mesh.frustumCulled = false;
    // Fixed spots: a dense seat of fire under the black column, loose ones further out
    const spots = Array.from({ length: CROWN_FLAMES }, (_, i) => {
      const c = COLUMNS[i < 30 ? 0 : i < 38 ? 1 : 2];
      const ang = i * 2.3999;
      const r = (i < 30 ? 24 : 18) * Math.sqrt(rnd(i, 1));
      const x = c.x + 10 + Math.cos(ang) * r;
      const z = c.z + Math.sin(ang) * r * 1.25;
      return { x, z, y: sampleTerrainHeight(x, z) + 10 + rnd(i, 2) * 9, size: 18 + rnd(i, 3) * 22 * (1 - r / 40), start: c.start + 2 + rnd(i, 4) * 10, seed: rnd(i, 5) };
    });
    return { geo, pos, seed, mat, mesh, spots };
  }, []);
  useEffect(
    () => () => {
      flames.geo.dispose();
      flames.mat.dispose();
      cinematicSky.fireGlow = 0;
      cinematicSky.doused = 0;
    },
    [flames]
  );

  const groundY = useMemo(() => COLUMNS.map((c) => sampleTerrainHeight(c.x, c.z)), []);

  useFrame(({ clock }) => {
    const t = elapsedRef.current;
    const time = clock.elapsedTime;
    const level = smokeLevel(t);
    const dying = step(168, 184, t);

    // Sky
    cinematicSky.doused = step(176.4, 179.4, t);
    cinematicSky.fireGlow = level * (1 - 0.6 * dying) * (1 - 0.75 * step(179, 190, t));
    const dx = COLUMNS[0].x - camera.position.x;
    const dz = COLUMNS[0].z - camera.position.z;
    const dl = Math.hypot(dx, dz) || 1;
    cinematicSky.dirX = dx / dl;
    cinematicSky.dirZ = dz / dl;

    field.begin();
    if (level > 0.005) {
      COLUMNS.forEach((c, k) => {
        const n = Math.round(budget * 0.88 * c.share);
        const reach = step(c.start, c.start + 24, t);
        if (reach <= 0) return;
        const albedo = c.albedo + (0.7 - c.albedo) * dying * 0.75;
        const heat = c.heat * (1 - 0.9 * dying);
        for (let i = 0; i < n; i++) {
          const age = (time / c.seconds + i / n) % 1;
          if (age > reach) continue;
          // column accelerates out of the fire, then rolls and leans with the wind
          const up = Math.pow(age, 0.82);
          const wid = c.radius + (c.spread - c.radius) * Math.pow(age, 0.85);
          const ang = i * 2.3999 + age * 2.2 * (i % 2 ? 1 : -1);
          const off = wid * (0.25 + 0.75 * Math.sqrt(rnd(i, k + 7)));
          const sway = Math.sin(age * 9 - time * 0.16 + k * 2) * wid * 0.28;
          const lean = age * age;
          const size = swell * wid * (0.34 + 0.5 * rnd(i, k + 13) * rnd(i, k + 17));
          const fade =
            step(0, 0.05, age) * (1 - step(0.8, 1, age)) * (1 - step(reach - 0.12, reach, age) * (reach < 0.999 ? 1 : 0));
          const near = Math.max(0, 1 - age / 0.34);
          field.add(
            c.x + c.leanX * lean + Math.cos(ang) * off + sway * 0.6,
            groundY[k] + 14 + c.height * up * (1 - 0.35 * dying) + (rnd(i, k + 19) - 0.5) * size * 0.5,
            c.z + c.leanZ * lean + Math.sin(ang) * off + sway,
            size,
            Math.min(0.9, albedo * (0.85 + 0.35 * rnd(i, k + 23)) + age * age * 0.12),
            heat * near * near * 0.9,
            0.96 * fade * (1 - 0.62 * dying),
            rnd(i, k + 29),
            ang * 0.15,
            1,
            Math.cos(ang) * (off / wid), 0.15 + 0.5 * age, Math.sin(ang) * (off / wid)
          );
        }
      });
      // Thin blue-white haze creeping over the treetops
      for (let i = 0; i < 26; i++) {
        const age = (time / 46 + i / 26) % 1;
        const x = -20 + (rnd(i, 41) - 0.5) * 190 - age * 46;
        const z = 40 + (rnd(i, 43) - 0.5) * 240 - age * 20;
        field.add(
          x, sampleTerrainHeight(x, z) + 20 + age * 16, z, 20 + age * 24,
          0.6, 0, 0.2 * level * Math.sin(age * Math.PI), rnd(i, 47), i, 0.5
        );
      }
    }
    field.commit(camera, time);

    const p = flames.pos.array as Float32Array;
    const s = flames.seed.array as Float32Array;
    let n = 0;
    if (level > 0.01) {
      for (const f of flames.spots) {
        const on = step(f.start, f.start + 8, t) * (1 - step(163, 174, t));
        if (on < 0.03) continue;
        p.set([f.x, f.y, f.z, f.size * (1 - 0.42 * step(157, 160, t)) * (0.45 + 0.55 * on) * (0.9 + 0.1 * Math.sin(time * 3 + f.seed * 40))], n * 4);
        s[n * 2] = f.seed;
        s[n * 2 + 1] = 0.85 * on;
        n++;
      }
      flames.pos.needsUpdate = true;
      flames.seed.needsUpdate = true;
      flames.mat.uniforms.uTime.value = time;
    }
    flames.geo.instanceCount = n;
    flames.mesh.visible = n > 0;
  });

  return (
    <>
      <primitive object={field.mesh} renderOrder={3} />
      <primitive object={flames.mesh} renderOrder={4} />
    </>
  );
};
