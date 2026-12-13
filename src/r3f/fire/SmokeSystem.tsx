'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { sampleDeterministicWind } from '@/simulation/wind';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { cinematicSky } from '@/r3f/cinematic/cinematicSky';
import { useSimulationStore } from '@/store/simulationStore';
import type { FireClusterSummary, QualityPreset } from '@/types';
import { getSmokeSpriteTexture } from './fireTextures';

const SMOKE_BUDGET: Record<QualityPreset, { count: number; spawnRate: number }> = {
  high: { count: 420, spawnRate: 52 },
  medium: { count: 230, spawnRate: 32 },
  low: { count: 105, spawnRate: 18 },
};

const SMOKE_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aSmokeData; // x = alpha, y = life [0..1], z = heatTint [0..1], w = seed

  uniform float uTime;

  varying vec2 vUv;
  varying float vAlpha;
  varying float vLife;
  varying float vHeat;
  varying float vSeed;
  varying float vCamDist;
  varying float vHeightMask;

  void main() {
    vUv = uv;
    vAlpha = aSmokeData.x;
    vLife = aSmokeData.y;
    vHeat = aSmokeData.z;
    vSeed = aSmokeData.w;
    vHeightMask = uv.y;

    // Gentle vertex billowing warp
    vec4 worldPos = instanceMatrix * vec4(position, 1.0);
    vec4 mvPos = viewMatrix * worldPos;
    vCamDist = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SMOKE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSmokeTex;
  uniform float uTime;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uFarDim; // seen from afar the film's big smoke columns take over

  varying vec2 vUv;
  varying float vAlpha;
  varying float vLife;
  varying float vHeat;
  varying float vSeed;
  varying float vCamDist;
  varying float vHeightMask;

  float sHash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 19.19);
    return fract(p.x * p.y);
  }

  float sNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x),
      mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    // Scroll & curl-warp UV slightly with life + seed so adjacent plumes never read identically
    float tFlow = uTime * 0.22 + vSeed * 6.0;
    vec2 warp = vec2(
      sNoise(vUv * 3.1 + vec2(tFlow * 0.7, -tFlow * 0.5)) - 0.5,
      sNoise(vUv * 3.1 + vec2(-tFlow * 0.5, tFlow * 0.9 + 4.3)) - 0.5
    ) * (0.09 + vLife * 0.11);

    vec2 sampleUv = clamp(vUv + warp, 0.01, 0.99);
    vec4 tex = texture2D(uSmokeTex, sampleUv);

    // Multi-frequency turbulent wispy breakup prevents solid circular overlaps
    float wisp = sNoise(vUv * 5.2 + vec2(vSeed * 11.0, -uTime * 0.35)) * 0.55
               + sNoise(vUv * 9.5 + vec2(-uTime * 0.25, vSeed * 4.0)) * 0.45;
    float edgeDist = length((vUv - 0.5) * 2.0);
    float edgeBreak = smoothstep(1.0, 0.25, edgeDist + (0.5 - wisp) * 0.38);

    // Softly attenuate billboards very close to camera lens to eliminate muddy curtain walls
    float nearFade = smoothstep(7.0, 26.0, vCamDist);
    float finalAlpha = tex.a * edgeBreak * vAlpha * nearFade * 0.88 * (1.0 - uFarDim * smoothstep(60.0, 150.0, vCamDist));
    if (finalAlpha < 0.012) discard;

    // Color progression: sunlit mist-gray top, dark charcoal core, faint warm fire underlighting near ground
    vec3 warmUnderside = vec3(0.42, 0.22, 0.12);
    vec3 denseCharcoal = vec3(0.19, 0.185, 0.18);
    vec3 midPlume      = vec3(0.37, 0.38, 0.37);
    vec3 sunlitTop     = vec3(0.62, 0.65, 0.64);

    // Darker dense smoke for intense flames, lighter gray smoke aloft
    float densityBias = clamp(vHeat * 0.75, 0.0, 0.85);
    vec3 baseCol = mix(midPlume, denseCharcoal, densityBias * (1.0 - vLife * 0.55));
    // Daylight sky illumination brightening upper edges
    float topLit = smoothstep(0.28, 0.88, vHeightMask + (wisp - 0.5) * 0.3);
    vec3 col = mix(baseCol, sunlitTop, topLit * (0.28 + vLife * 0.52));

    // Fire under-glow strictly on young low smoke directly over intense combustion
    float underGlow = (1.0 - smoothstep(0.0, 0.24, vLife)) * (1.0 - vHeightMask) * vHeat;
    col = mix(col, warmUnderside, underGlow * 0.65);

    // Multiply subtle internal sprite shading variation
    col *= (0.72 + tex.rgb * 0.42);

    // Exponential scene fog blend matching ForestAtmosphere fogExp2
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vCamDist * vCamDist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, clamp(finalAlpha, 0.0, 0.78));
  }
`;

interface SmokeParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  roll: number;
  rollSpeed: number;
  baseAlpha: number;
  heatTint: number;
  seed: number;
}

function createEmptyPool(capacity: number): SmokeParticle[] {
  return Array.from({ length: capacity }, () => ({
    active: false,
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    maxAge: 1,
    startScale: 1,
    endScale: 1,
    roll: 0,
    rollSpeed: 0,
    baseAlpha: 0,
    heatTint: 0,
    seed: 0,
  }));
}

export const SmokeSystem: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const { camera } = useThree();

  const meshRef = useRef<InstancedMesh | null>(null);
  const texture = useMemo(() => getSmokeSpriteTexture(), []);
  const geometry = useMemo(() => new PlaneGeometry(1, 1), []);

  const material = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: SMOKE_VERTEX_SHADER,
      fragmentShader: SMOKE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSmokeTex: { value: texture },
        uTime: { value: 0 },
        uFogColor: { value: new Color('#5c6d5c') },
        uFogDensity: { value: 0.00066 },
        uFarDim: { value: 0 },
      },
    });
  }, [texture]);

  useEffect(() => {
    const maxCap = SMOKE_BUDGET.high.count;
    if (!geometry.getAttribute('aSmokeData')) {
      geometry.setAttribute(
        'aSmokeData',
        new InstancedBufferAttribute(new Float32Array(maxCap * 4), 4)
      );
    }
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  const poolRef = useRef<SmokeParticle[]>(createEmptyPool(SMOKE_BUDGET.high.count));
  const nextSlotRef = useRef(0);
  const spawnAccumRef = useRef(0);
  const lastEpochRef = useRef(-1);
  const lastResetCountRef = useRef(-1);
  const simTimeRef = useRef(0);
  const spawnPrngState = useRef(987654321);

  // Scratch weighted cluster selection buffer (zero GC per frame)
  const clusterWeights = useMemo(() => new Float32Array(24), []);

  const nextRand = () => {
    let s = (spawnPrngState.current + 0x6d2b79f5) | 0;
    spawnPrngState.current = s;
    s = Math.imul(s ^ (s >>> 15), 1 | s);
    s = (s + Math.imul(s ^ (s >>> 7), 61 | s)) ^ s;
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };

  const posVec = useMemo(() => new Vector3(), []);
  const scaleVec = useMemo(() => new Vector3(), []);
  const quatCam = useMemo(() => new Quaternion(), []);
  const rollQuat = useMemo(() => new Quaternion(), []);
  const zAxis = useMemo(() => new Vector3(0, 0, 1), []);
  const mat4 = useMemo(() => new Matrix4(), []);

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
    material.uniforms.uTime.value = simTimeRef.current;

    const clusters = fireRuntimeState.clusters;
    const pool = poolRef.current;
    const budget = SMOKE_BUDGET[qualityPreset];
    const wind = sampleDeterministicWind(
      store.params.windSpeed,
      store.params.windDirection,
      simTimeRef.current
    );

    // 1. Intensity- & proximity-weighted emission prevents starving active fronts or double-stacking one spot
    if (!store.isPaused && clusters.length > 0) {
      const rateScale = Math.min(1.4, 0.55 + Math.sqrt(clusters.length) * 0.22);
      spawnAccumRef.current += dt * budget.spawnRate * rateScale;
      const maxSpawns = Math.min(10, Math.floor(spawnAccumRef.current));
      spawnAccumRef.current -= maxSpawns;

      if (maxSpawns > 0) {
        let weightSum = 0;
        const cLen = Math.min(24, clusters.length);
        for (let c = 0; c < cLen; c++) {
          const cl: FireClusterSummary = clusters[c];
          const dx = cl.worldX - camera.position.x;
          const dz = cl.worldZ - camera.position.z;
          const distAtten = 1 / (1 + (dx * dx + dz * dz) * 0.000004);
          const w = cl.intensity * (1 + Math.min(18, cl.cellCount) * 0.14) * distAtten;
          clusterWeights[c] = w;
          weightSum += w;
        }

        for (let s = 0; s < maxSpawns; s++) {
          let rTarget = nextRand() * weightSum;
          let pickedIdx = 0;
          for (let c = 0; c < cLen; c++) {
            rTarget -= clusterWeights[c];
            if (rTarget <= 0) {
              pickedIdx = c;
              break;
            }
          }
          const cluster = clusters[pickedIdx];

          // Reuse oldest / inactive slot cleanly instead of clobbering active nearby billows blindly
          const slotIdx = nextSlotRef.current % budget.count;
          nextSlotRef.current += 1;
          const p = pool[slotIdx];

          const angle = nextRand() * Math.PI * 2;
          const spread = Math.sqrt(nextRand()) * Math.min(22, cluster.radius * 0.52);
          const inten = cluster.intensity;

          // Moderate dense plume sizing limits overlapping wall fill-rate
          const densityOverlapScale = 1 - Math.min(0.28, clusters.length * 0.014);

          p.active = true;
          p.x = cluster.worldX + Math.cos(angle) * spread;
          p.y = cluster.worldY + 4.0 + nextRand() * (3.5 + cluster.crownRatio * 6.5);
          p.z = cluster.worldZ + Math.sin(angle) * spread;
          p.vx = wind.vec.x * (0.5 + wind.speedKmH * 0.2) + (nextRand() - 0.5) * 1.8;
          p.vy = 4.5 + inten * 5.2 + nextRand() * 2.2;
          p.vz = wind.vec.z * (0.5 + wind.speedKmH * 0.2) + (nextRand() - 0.5) * 1.8;
          p.age = 0;
          p.maxAge = 7.5 + inten * 4.5 + nextRand() * 3.0;
          p.startScale = (6.0 + inten * 4.2) * densityOverlapScale;
          p.endScale = (24 + inten * 18 + nextRand() * 8) * densityOverlapScale;
          p.roll = nextRand() * Math.PI * 2;
          p.rollSpeed = (nextRand() - 0.5) * 0.3;
          p.baseAlpha = (0.34 + Math.min(0.32, inten * 0.28)) * densityOverlapScale;
          p.heatTint = Math.min(1, inten);
          p.seed = nextRand();
        }
      }
    }

    const dataAttr = geometry.getAttribute('aSmokeData') as InstancedBufferAttribute;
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

        const tLife = p.age / p.maxAge;
        const windHeightBoost = 0.4 + tLife * 1.35;
        const targetVx = wind.vec.x * (0.55 + wind.speedKmH * 0.3) * windHeightBoost;
        const targetVz = wind.vec.z * (0.55 + wind.speedKmH * 0.3) * windHeightBoost;

        const curlX = Math.sin(simTimeRef.current * 0.75 + p.seed * 8.0 + tLife * 4.2) * 1.65;
        const curlZ = Math.cos(simTimeRef.current * 0.7 - p.seed * 6.0 + tLife * 3.8) * 1.65;

        p.vx += ((targetVx + curlX) - p.vx) * Math.min(1, dt * 1.2);
        p.vz += ((targetVz + curlZ) - p.vz) * Math.min(1, dt * 1.2);
        p.vy *= Math.max(0.92, 1 - dt * 0.085);

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.roll += p.rollSpeed * dt;
      }

      const life = p.age / p.maxAge;
      const curScale = p.startScale + (p.endScale - p.startScale) * Math.pow(life, 0.7);
      const fadeIn = Math.min(1, life / 0.14);
      const fadeOut = Math.max(0, 1 - Math.max(0, (life - 0.45) / 0.55));
      const alpha = p.baseAlpha * fadeIn * Math.pow(fadeOut, 1.3) * (1 - 0.8 * cinematicSky.doused);
      if (alpha < 0.01) continue;

      posVec.set(p.x, p.y, p.z);
      rollQuat.setFromAxisAngle(zAxis, p.roll);
      quatCam.copy(camera.quaternion).multiply(rollQuat);
      scaleVec.set(curScale, curScale, curScale);
      mat4.compose(posVec, quatCam, scaleVec);

      mesh.setMatrixAt(activeCount, mat4);
      dataAttr.setXYZW(activeCount, alpha, life, p.heatTint, p.seed);
      activeCount += 1;
    }

    material.uniforms.uFarDim.value = 0.85 * cinematicSky.fireGlow;
    mesh.count = activeCount;
    mesh.visible = activeCount > 0;
    if (activeCount > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      dataAttr.needsUpdate = true;
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, SMOKE_BUDGET.high.count]}
      frustumCulled={false}
      renderOrder={4}
    />
  );
};
