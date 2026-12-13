'use client';

import { distanceToRiverBank } from '@/r3f/environment/riverMath';
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  NormalBlending,
  Quaternion,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRID_SIZE, gridToWorldCenter } from '@/lib/worldGrid';
import { createSeededRng, distanceToAccessRoadMeters, sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import { cinematicSky } from '@/r3f/cinematic/cinematicSky';
import { sampleDeterministicWind } from '@/simulation/wind';
import { fireRuntimeState, RUNTIME_TOTAL_CELLS } from '@/store/fireRuntimeState';
import { useForestInitStore } from '@/store/forestInitStore';
import { useSimulationStore } from '@/store/simulationStore';
import { getForestLayout } from '@/r3f/environment/forestDistribution';
import type { QualityPreset } from '@/types';

const FLAME_BUDGET: Record<QualityPreset, { ground: number; tree: number }> = {
  high: { ground: 760, tree: 540 },
  medium: { ground: 420, tree: 300 },
  low: { ground: 180, tree: 130 },
};

const FLAME_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aFlameData; // x = phase [0..6.28], y = intensity [0..1.4], z = kind (0=ground, 1=trunk, 2=crown)

  uniform float uTime;
  uniform vec2 uWindVec;
  uniform float uWindStrength;

  varying vec2 vUv;
  varying float vPhase;
  varying float vIntensity;
  varying float vKind;

  void main() {
    vUv = uv;
    vPhase = aFlameData.x;
    vIntensity = aFlameData.y;
    vKind = aFlameData.z;

    vec3 pos = position;
    float h = clamp(uv.y, 0.0, 1.0);
    float speed = 4.6 + vPhase * 0.45 + vKind * 1.1;

    float wave1 = sin(uTime * speed + vPhase * 3.7 + h * 4.8);
    float wave2 = cos(uTime * (speed * 1.63) - vPhase * 2.1 + h * 7.2);
    float swayAmp = (0.16 + uWindStrength * 0.22) * pow(h, 1.35);

    pos.x += (wave1 * 0.65 + wave2 * 0.35) * swayAmp;
    pos.z += (wave2 * 0.65 - wave1 * 0.35) * swayAmp;
    pos.y *= 0.86 + 0.24 * sin(uTime * (speed * 0.85) + vPhase * 5.0);

    vec4 worldPos = instanceMatrix * vec4(pos, 1.0);
    float leanAmount = pow(h, 1.45) * (0.45 + uWindStrength * 2.8) * (0.6 + vIntensity * 0.5);
    worldPos.x += uWindVec.x * leanAmount;
    worldPos.z += uWindVec.y * leanAmount;
    worldPos.y -= uWindStrength * 0.32 * pow(h, 2.0);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FLAME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;

  varying vec2 vUv;
  varying float vPhase;
  varying float vIntensity;
  varying float vKind;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbmFlame(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = p * 2.15 + vec2(1.7, -2.3);
      a *= 0.48;
    }
    return v;
  }

  void main() {
    float xDist = abs(vUv.x - 0.5) * 2.0;
    float h = clamp(vUv.y, 0.0, 1.0);

    float scrollSpeed = 2.6 + fract(vPhase) * 1.4 + vKind * 0.4;
    // Tall trunk flames need finer, stretched tongues or they read as one flat blob
    vec2 grain = mix(vec2(3.4, 2.8), vec2(6.2, 4.6), step(0.5, vKind));
    vec2 noiseUv = vec2(vUv.x * grain.x + vPhase * 1.37, vUv.y * grain.y - uTime * scrollSpeed);
    float n1 = fbmFlame(noiseUv);
    float n2 = fbmFlame(noiseUv * 1.9 + vec2(-uTime * 0.65, -uTime * 1.7));
    float turb = n1 * 0.65 + n2 * 0.35;

    float radialMask = 1.0 - smoothstep(0.1, 0.9 - h * 0.46, xDist + (0.5 - turb) * 0.46);
    float heightFade = smoothstep(0.0, 0.05, h) * (1.0 - smoothstep(0.42, 0.96, h + (0.48 - turb) * 0.44));
    float breakup = smoothstep(0.3 + h * 0.26, 0.82, turb + (1.0 - h) * 0.28);
    float alpha = radialMask * heightFade * breakup;

    if (alpha < 0.05) discard;

    float temp = clamp(alpha * 1.15 + (1.0 - h) * 0.34 + vIntensity * 0.18, 0.0, 1.2);
    vec3 darkRed   = vec3(0.48, 0.04, 0.005);
    vec3 flameRed  = vec3(0.88, 0.18, 0.015);
    vec3 midOrange = vec3(1.0, 0.3, 0.03);
    vec3 warmGold  = vec3(1.0, 0.54, 0.14);

    vec3 col = mix(darkRed, flameRed, smoothstep(0.08, 0.38, temp));
    col = mix(col, midOrange, smoothstep(0.35, 0.72, temp));
    col = mix(col, warmGold, smoothstep(0.82, 1.2, temp) * (1.0 - h * 0.7));
    // Dark gaps inside the flame body
    col *= 0.5 + 0.75 * smoothstep(0.3, 0.62, n2);

    float alphaOut = clamp(alpha * (0.78 + vIntensity * 0.22), 0.0, 0.88);
    // Planes overlap additively: keep each layer modest so the sum stays orange, not flat yellow
    alphaOut *= mix(0.8, 0.46, step(0.5, vKind));
    gl_FragColor = vec4(col * (0.95 + vIntensity * 0.28), alphaOut);
  }
`;

function buildFlameTongueClusterGeometry(): BufferGeometry {
  const planes: BufferGeometry[] = [];
  const ribbonCount = 3;
  const rows = 5;
  const cols = 2;

  for (let p = 0; p < ribbonCount; p++) {
    const yaw = (p / ribbonCount) * Math.PI + (p === 1 ? 0.24 : -0.18);
    const geom = new BufferGeometry();
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      // Wide at the ground, narrowing to a tip (a pinched base reads as a floating ball)
      const width = 0.06 + 0.84 * Math.min(1, 0.78 + v * 1.2) * Math.pow(1 - v, 0.6);
      const bowZ = Math.sin(v * Math.PI) * (p === 0 ? 0.12 : -0.1);
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const x = (u - 0.5) * 2 * width;
        const y = v * 2.4;
        verts.push(x, y, bowZ);
        uvs.push(u, v);
      }
    }

    const stride = cols + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i0 = r * stride + c;
        const i1 = i0 + 1;
        const i2 = i0 + stride;
        const i3 = i2 + 1;
        indices.push(i0, i1, i2, i1, i3, i2);
      }
    }

    geom.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3));
    geom.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
    geom.setIndex(indices);
    geom.rotateY(yaw);
    planes.push(geom.toNonIndexed());
    geom.dispose();
  }

  const merged = mergeGeometries(planes, false);
  for (const g of planes) {
    if (g !== merged) g.dispose();
  }
  if (!merged) throw new Error('Failed to build flame tongue geometry');
  merged.computeVertexNormals();
  return merged;
}

export const FireRenderer: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const treesReady = useForestInitStore((s) => s.treesReady);
  const { camera } = useThree();
  const forestLayout = useMemo(() => (treesReady ? getForestLayout() : null), [treesReady]);

  const groundRef = useRef<InstancedMesh | null>(null);
  const treeRef = useRef<InstancedMesh | null>(null);

  const groundGeo = useMemo(() => buildFlameTongueClusterGeometry(), []);
  const treeGeo = useMemo(() => buildFlameTongueClusterGeometry(), []);

  // Precomputed sub-cell jitter positions
  const subCellOffsets = useMemo(() => {
    const rng = createSeededRng(1409);
    const arr = new Float32Array(RUNTIME_TOTAL_CELLS * 6);
    for (let i = 0; i < RUNTIME_TOTAL_CELLS; i++) {
      arr[i * 6 + 0] = (rng() - 0.5) * 14.5;
      arr[i * 6 + 1] = (rng() - 0.5) * 14.5;
      arr[i * 6 + 2] = rng() * Math.PI * 2;
      arr[i * 6 + 3] = (rng() - 0.5) * 15.0;
      arr[i * 6 + 4] = (rng() - 0.5) * 15.0;
      arr[i * 6 + 5] = rng() * Math.PI * 2;
    }
    return arr;
  }, []);

  // Reusable zero-GC priority sorting buffers for active cell selection
  const cellPriorities = useMemo(() => new Float32Array(RUNTIME_TOTAL_CELLS), []);
  const rankedBuffer = useMemo(() => new Int32Array(RUNTIME_TOTAL_CELLS), []);
  const lastRankTexVerRef = useRef(-1);
  const lastRankCamPos = useRef(new Vector3(99999, 99999, 99999));
  const rankedLenRef = useRef(0);

  const material = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: FLAME_VERTEX_SHADER,
      fragmentShader: FLAME_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: NormalBlending,
      side: DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uWindVec: { value: new Vector2(0, -1) },
        uWindStrength: { value: 0.2 },
      },
    });
  }, []);

  useEffect(() => {
    return () => {
      groundGeo.dispose();
      treeGeo.dispose();
      material.dispose();
    };
  }, [groundGeo, treeGeo, material]);

  useEffect(() => {
    const maxG = FLAME_BUDGET.high.ground;
    const maxT = FLAME_BUDGET.high.tree;

    if (!groundGeo.getAttribute('aFlameData')) {
      groundGeo.setAttribute(
        'aFlameData',
        new InstancedBufferAttribute(new Float32Array(maxG * 3), 3)
      );
    }
    if (!treeGeo.getAttribute('aFlameData')) {
      treeGeo.setAttribute(
        'aFlameData',
        new InstancedBufferAttribute(new Float32Array(maxT * 3), 3)
      );
    }
  }, [groundGeo, treeGeo]);

  const scratchPos = useMemo(() => new Vector3(), []);
  const scratchQuat = useMemo(() => new Quaternion(), []);
  const scratchScale = useMemo(() => new Vector3(), []);
  const scratchMat = useMemo(() => new Matrix4(), []);
  const upAxis = useMemo(() => new Vector3(0, 1, 0), []);
  const simTimeRef = useRef(0);

  useFrame((_, delta) => {
    const gMesh = groundRef.current;
    const tMesh = treeRef.current;
    if (!gMesh || !tMesh) return;

    const simStore = useSimulationStore.getState();
    const speedScale = Math.min(2.0, Math.max(0.65, 500 / simStore.tickRate));
    const dt = Math.min(0.06, delta) * (simStore.isPaused ? 0 : speedScale);
    if (!simStore.isPaused) {
      simTimeRef.current += dt;
    }
    material.uniforms.uTime.value = simTimeRef.current;

    const burning = fireRuntimeState.burningCells;
    if (burning.length === 0) {
      if (gMesh.count !== 0) {
        gMesh.count = 0;
        gMesh.visible = false;
      }
      if (tMesh.count !== 0) {
        tMesh.count = 0;
        tMesh.visible = false;
      }
      rankedLenRef.current = 0;
      return;
    }

    const wind = sampleDeterministicWind(
      simStore.params.windSpeed,
      simStore.params.windDirection,
      simTimeRef.current
    );
    material.uniforms.uWindVec.value.set(wind.vec.x, wind.vec.z);
    material.uniforms.uWindStrength.value = wind.speedKmH / 50;

    // Re-rank active burning cells by intensity + fire-front freshness + camera proximity
    // when worker changes occur or camera shifts significantly (> 12m), preventing row-order pool starvation!
    const camMovedSq = lastRankCamPos.current.distanceToSquared(camera.position);
    if (
      lastRankTexVerRef.current !== fireRuntimeState.terrainTextureVersion ||
      camMovedSq > 144
    ) {
      lastRankTexVerRef.current = fireRuntimeState.terrainTextureVersion;
      lastRankCamPos.current.copy(camera.position);

      const camX = camera.position.x;
      const camZ = camera.position.z;
      const len = burning.length;
      rankedLenRef.current = len;

      for (let i = 0; i < len; i++) {
        const idx = burning[i];
        rankedBuffer[i] = idx;
        const row = Math.floor(idx / GRID_SIZE);
        const col = idx % GRID_SIZE;
        const c = gridToWorldCenter(col, row);
        const dx = c.x - camX;
        const dz = c.z - camZ;
        const distSq = dx * dx + dz * dz;

        const inten = fireRuntimeState.cellIntensity[idx];
        const prog = fireRuntimeState.cellBurnProgress[idx];
        // Fresh advancing fire fronts & hot mid-burn cells score much higher than fading embers
        const frontBoost = prog < 0.72 ? 1.45 : 0.72;
        const camPriority = 1 / (1 + distSq * 0.000014);
        cellPriorities[idx] = inten * frontBoost * camPriority;
      }

      // Sort ranked slice cleanly by descending priority (partial/standard subarray sort)
      const activeView = rankedBuffer.subarray(0, len);
      activeView.sort((a, b) => cellPriorities[b] - cellPriorities[a]);
    }

    const activeTotal = rankedLenRef.current;
    const alive = 1 - cinematicSky.doused;
    const budget = FLAME_BUDGET[qualityPreset];
    const gAttr = groundGeo.getAttribute('aFlameData') as InstancedBufferAttribute;
    const tAttr = treeGeo.getAttribute('aFlameData') as InstancedBufferAttribute;

    // Overflow compensation: when burning front exceeds budget, allocate broadly across top front
    // & smoothly broaden proxy flame clusters so large fires remain cohesive instead of gapped
    const groundStride = Math.max(1, Math.floor(activeTotal / budget.ground));
    const groundProxyScale =
      activeTotal > budget.ground
        ? Math.min(1.85, Math.pow(activeTotal / budget.ground, 0.32))
        : 1.0;

    let gCount = 0;
    for (let i = 0; i < activeTotal && gCount < budget.ground; i += groundStride) {
      const idx = rankedBuffer[i];
      const intensity = fireRuntimeState.cellIntensity[idx] * alive;
      if (intensity < 0.08) continue;

      const row = Math.floor(idx / GRID_SIZE);
      const col = idx % GRID_SIZE;
      const center = gridToWorldCenter(col, row);
      const baseOff = idx * 6;

      // Dense spots only for closest/strongest cells when below half capacity
      const spots = intensity > 0.72 && gCount < budget.ground * 0.45 && groundStride === 1 ? 2 : 1;
      for (let s = 0; s < spots && gCount < budget.ground; s++) {
        const ox = subCellOffsets[baseOff + s * 3 + 0];
        const oz = subCellOffsets[baseOff + s * 3 + 1];
        const phase = subCellOffsets[baseOff + s * 3 + 2];
        const wx = center.x + ox;
        const wz = center.z + oz;
        if (distanceToRiverBank(wx, wz) < 1.2 || distanceToAccessRoadMeters(wx, wz) < 4.5) continue; // water and bare road do not burn
        const wy = sampleTerrainHeight(wx, wz) - 0.14;

        const wScale = (2.1 + intensity * 2.1) * (0.8 + (phase % 0.45)) * groundProxyScale;
        const hScale = (1.1 + intensity * 1.9) * (0.85 + ((phase * 1.7) % 0.4)) * (0.85 + groundProxyScale * 0.15);

        scratchPos.set(wx, wy, wz);
        scratchQuat.setFromAxisAngle(upAxis, phase);
        scratchScale.set(wScale, hScale, wScale);
        scratchMat.compose(scratchPos, scratchQuat, scratchScale);
        gMesh.setMatrixAt(gCount, scratchMat);
        gAttr.setXYZ(gCount, phase, intensity, 0);
        gCount += 1;
      }
    }

    // Independent allocation pass for Tree Trunk & Crown flames so overflow never starves other regions
    const treeStride = Math.max(1, Math.floor(activeTotal / (budget.tree * 0.65)));
    const treeProxyScale =
      activeTotal > budget.tree * 0.65
        ? Math.min(1.45, Math.pow(activeTotal / (budget.tree * 0.65), 0.22))
        : 1.0;

    let tCount = 0;
    for (let i = 0; i < activeTotal && tCount < budget.tree; i += treeStride) {
      const idx = rankedBuffer[i];
      const intensity = fireRuntimeState.cellIntensity[idx] * alive;
      if (intensity < 0.12) continue;

      const cellTrees = forestLayout ? forestLayout.cellToTreeIndices.get(idx) : undefined;
      if (!cellTrees || cellTrees.length === 0 || !forestLayout) continue;

      // Distribute across up to 2 trees per cell early, or 1 prioritized representative tree under large fire
      const maxPerCell = treeStride === 1 && tCount < budget.tree * 0.6 ? 2 : 1;
      const treesToIgnite = Math.min(cellTrees.length, maxPerCell);

      for (let k = 0; k < treesToIgnite && tCount < budget.tree; k++) {
        const tIdx = cellTrees[k];
        if (tIdx >= forestLayout.treeCount) continue;

        const tx = forestLayout.treePositions[tIdx * 3];
        const ty = forestLayout.treePositions[tIdx * 3 + 1];
        const tz = forestLayout.treePositions[tIdx * 3 + 2];
        const scaleXZ = forestLayout.treeScalesXZ[tIdx];
        const scaleY = forestLayout.treeScalesY[tIdx];
        const archIdx = forestLayout.treeArchetypeIndices[tIdx];

        const trunkPhase = (tIdx * 1.37) % (Math.PI * 2);
        const trunkW = (1.1 + intensity * 1.05) * scaleXZ * treeProxyScale;
        const trunkH = (2.1 + intensity * 2.5) * scaleY;

        scratchPos.set(tx, ty + 0.65 * scaleY, tz);
        scratchQuat.setFromAxisAngle(upAxis, trunkPhase);
        scratchScale.set(trunkW, trunkH, trunkW);
        scratchMat.compose(scratchPos, scratchQuat, scratchScale);
        tMesh.setMatrixAt(tCount, scratchMat);
        tAttr.setXYZ(tCount, trunkPhase, intensity, 1);
        tCount += 1;

        if (intensity > 0.56 && tCount < budget.tree) {
          const crownPhase = (trunkPhase + 2.35) % (Math.PI * 2);
          const crownBaseY =
            archIdx === 3
              ? ty + 6.4 * scaleY
              : archIdx === 0
              ? ty + 9.2 * scaleY
              : ty + 4.8 * scaleY;
          const crownW = (1.9 + intensity * 1.55) * scaleXZ * treeProxyScale;
          const crownH = (2.4 + intensity * 3.0) * scaleY;

          scratchPos.set(
            tx + Math.cos(crownPhase) * 0.45,
            crownBaseY,
            tz + Math.sin(crownPhase) * 0.45
          );
          scratchQuat.setFromAxisAngle(upAxis, crownPhase);
          scratchScale.set(crownW, crownH, crownW);
          scratchMat.compose(scratchPos, scratchQuat, scratchScale);
          tMesh.setMatrixAt(tCount, scratchMat);
          tAttr.setXYZ(tCount, crownPhase, intensity, 2);
          tCount += 1;
        }
      }
    }

    gMesh.count = gCount;
    gMesh.visible = gCount > 0;
    gMesh.instanceMatrix.needsUpdate = true;
    gAttr.needsUpdate = true;

    tMesh.count = tCount;
    tMesh.visible = tCount > 0;
    tMesh.instanceMatrix.needsUpdate = true;
    tAttr.needsUpdate = true;
  });

  return (
    <group name="phase5-fire-flames">
      <instancedMesh
        ref={groundRef}
        args={[groundGeo, material, FLAME_BUDGET.high.ground]}
        frustumCulled={false}
        renderOrder={2}
      />
      <instancedMesh
        ref={treeRef}
        args={[treeGeo, material, FLAME_BUDGET.high.tree]}
        frustumCulled={false}
        renderOrder={3}
      />
    </group>
  );
};
