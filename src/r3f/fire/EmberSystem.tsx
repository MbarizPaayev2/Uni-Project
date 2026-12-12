'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { MeshBasicMaterial } from 'three';
import { GRID_SIZE, gridToWorldCenter } from '@/lib/worldGrid';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { sampleDeterministicWind } from '@/simulation/wind';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import type { QualityPreset } from '@/types';

const EMBER_BUDGET: Record<QualityPreset, { count: number; spawnRate: number }> = {
  high: { count: 720, spawnRate: 135 },
  medium: { count: 360, spawnRate: 70 },
  low: { count: 140, spawnRate: 30 },
};

interface EmberParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size: number;
  heatSeed: number;
}

function createEmberPool(cap: number): EmberParticle[] {
  return Array.from({ length: cap }, () => ({
    active: false,
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    maxAge: 1,
    size: 0.1,
    heatSeed: 0,
  }));
}

export const EmberSystem: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const { camera } = useThree();

  const meshRef = useRef<InstancedMesh | null>(null);
  const geometry = useMemo(() => new PlaneGeometry(1, 1), []);

  const material = useMemo(() => {
    const mat = new MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec2 vEmberUv;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vEmberUv = uv;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec2 vEmberUv;`
        )
        .replace(
          '#include <dithering_fragment>',
          `float d = length((vEmberUv - 0.5) * 2.0);
           float spark = smoothstep(1.0, 0.1, d);
           gl_FragColor.a *= spark * spark;
           if (gl_FragColor.a < 0.02) discard;
           #include <dithering_fragment>`
        );
    };
    mat.customProgramCacheKey = () => 'ember-spark-v1';
    return mat;
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  const poolRef = useRef<EmberParticle[]>(createEmberPool(EMBER_BUDGET.high.count));
  const nextSlotRef = useRef(0);
  const spawnAccumRef = useRef(0);
  const lastEpochRef = useRef(-1);
  const lastResetCountRef = useRef(-1);
  const simTimeRef = useRef(0);
  const prngState = useRef(314159265);

  const nextRand = () => {
    let s = (prngState.current + 0x6d2b79f5) | 0;
    prngState.current = s;
    s = Math.imul(s ^ (s >>> 15), 1 | s);
    s = (s + Math.imul(s ^ (s >>> 7), 61 | s)) ^ s;
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };

  const posVec = useMemo(() => new Vector3(), []);
  const scaleVec = useMemo(() => new Vector3(), []);
  const quat = useMemo(() => new Quaternion(), []);
  const mat4 = useMemo(() => new Matrix4(), []);
  const cHot = useMemo(() => new Color('#fff2b2'), []);
  const cMid = useMemo(() => new Color('#ff7417'), []);
  const cCool = useMemo(() => new Color('#7a1202'), []);
  const cScratch = useMemo(() => new Color(), []);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const store = useSimulationStore.getState();
    const speedScale = Math.min(2.0, Math.max(0.6, 500 / store.tickRate));
    const dt = Math.min(0.06, delta) * (store.isPaused ? 0 : speedScale);

    if (
      store.runEpoch !== lastEpochRef.current ||
      fireRuntimeState.resetCount !== lastResetCountRef.current
    ) {
      lastEpochRef.current = store.runEpoch;
      lastResetCountRef.current = fireRuntimeState.resetCount;
      const pool = poolRef.current;
      for (let i = 0; i < pool.length; i++) pool[i].active = false;
      spawnAccumRef.current = 0;
      mesh.count = 0;
      mesh.visible = false;
      if (fireRuntimeState.burningCells.length === 0) {
        return;
      }
    }

    if (!store.isPaused) {
      simTimeRef.current += dt;
    }

    const burning = fireRuntimeState.burningCells;
    const pool = poolRef.current;
    const budget = EMBER_BUDGET[qualityPreset];
    const wind = sampleDeterministicWind(
      store.params.windSpeed,
      store.params.windDirection,
      simTimeRef.current
    );

    if (!store.isPaused && burning.length > 0) {
      spawnAccumRef.current += dt * budget.spawnRate * Math.min(1.4, 0.4 + burning.length * 0.04);
      const spawns = Math.min(20, Math.floor(spawnAccumRef.current));
      spawnAccumRef.current -= spawns;

      for (let s = 0; s < spawns; s++) {
        const cellIdx = burning[Math.floor(nextRand() * burning.length)];
        const inten = fireRuntimeState.cellIntensity[cellIdx];
        if (inten < 0.2) continue;

        const row = Math.floor(cellIdx / GRID_SIZE);
        const col = cellIdx % GRID_SIZE;
        const c = gridToWorldCenter(col, row);
        const ex = c.x + (nextRand() - 0.5) * 16;
        const ez = c.z + (nextRand() - 0.5) * 16;
        const ey = sampleTerrainHeight(ex, ez) + 1.5 + nextRand() * (6 + inten * 9);

        const slot = nextSlotRef.current % budget.count;
        nextSlotRef.current += 1;
        const p = pool[slot];
        p.active = true;
        p.x = ex;
        p.y = ey;
        p.z = ez;
        p.vx = wind.vec.x * (1.2 + wind.speedKmH * 0.32) + (nextRand() - 0.5) * 3.5;
        p.vy = 2.8 + inten * 4.5 + nextRand() * 3.4;
        p.vz = wind.vec.z * (1.2 + wind.speedKmH * 0.32) + (nextRand() - 0.5) * 3.5;
        p.age = 0;
        p.maxAge = 2.6 + nextRand() * 3.0;
        p.size = 0.06 + nextRand() * 0.13;
        p.heatSeed = nextRand() * Math.PI * 2;
      }
    }

    if (!mesh.instanceColor) {
      mesh.instanceColor = new InstancedBufferAttribute(
        new Float32Array(EMBER_BUDGET.high.count * 3).fill(1),
        3
      );
    }

    let activeCount = 0;
    for (let i = 0; i < budget.count; i++) {
      const p = pool[i];
      if (!p.active) continue;

      if (!store.isPaused) {
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.active = false;
          continue;
        }

        // Helical updraft buoyancy followed by slight cooling gravity descent
        const life = p.age / p.maxAge;
        const swirl = simTimeRef.current * 4.5 + p.heatSeed;
        const windAccel = 0.8 + wind.speedKmH * 0.18;

        p.vx += (wind.vec.x * windAccel + Math.cos(swirl) * 1.8 - p.vx * 0.45) * dt;
        p.vz += (wind.vec.z * windAccel + Math.sin(swirl) * 1.8 - p.vz * 0.45) * dt;
        p.vy += (2.4 * (1 - life * 1.55) - p.vy * 0.35) * dt;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        // Ground contact settle cleanly on terrain surface
        if (life > 0.45) {
          const groundY = sampleTerrainHeight(p.x, p.z) + 0.15;
          if (p.y < groundY) {
            p.y = groundY;
            p.vy = Math.abs(p.vy) * 0.25;
            p.vx *= 0.4;
            p.vz *= 0.4;
          }
        }
      }

      const life = p.age / p.maxAge;
      const flicker = 0.45 + 0.55 * Math.sin(simTimeRef.current * 14 + p.heatSeed * 7);
      const lifeFade = Math.min(1, life / 0.1) * Math.max(0, 1 - Math.max(0, (life - 0.55) / 0.45));

      // Stretch along speed vector subtly for glowing spark streaks
      const speedLen = Math.hypot(p.vx, p.vy, p.vz);
      const streakY = 1.0 + Math.min(1.6, speedLen * 0.08);
      posVec.set(p.x, p.y, p.z);
      quat.copy(camera.quaternion);
      scaleVec.set(p.size, p.size * streakY, p.size);
      mat4.compose(posVec, quat, scaleVec);
      mesh.setMatrixAt(activeCount, mat4);

      if (life < 0.38) {
        cScratch.copy(cHot).lerp(cMid, life / 0.38);
      } else {
        cScratch.copy(cMid).lerp(cCool, (life - 0.38) / 0.62);
      }
      cScratch.multiplyScalar((0.75 + flicker * 0.7) * lifeFade);
      mesh.setColorAt(activeCount, cScratch);
      activeCount += 1;
    }

    mesh.count = activeCount;
    mesh.visible = activeCount > 0;
    if (activeCount > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, EMBER_BUDGET.high.count]}
      frustumCulled={false}
      renderOrder={5}
    />
  );
};
