'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { compileObjectAsync } from './asyncShaderCompile';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldToGrid } from '@/lib/worldGrid';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useForestInitStore } from '@/store/forestInitStore';
import { useSimulationStore } from '@/store/simulationStore';
import { PRESET_FRACTIONS } from './forestDistribution';
import { getForestTextures } from './proceduralTextures';
import type { UnderstoryWorkerBuffers } from './forestWorkerTypes';
import {
  createSeededRng,
  sampleForestDensityMask,
  sampleTerrainHeight,
  sampleTerrainSlopeDegrees,
} from './terrainMath';

function buildFernClumpGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const cards = 3;

  for (let i = 0; i < cards; i++) {
    const yaw = (i / cards) * Math.PI + (i === 1 ? 0.15 : -0.1);
    const geom = new BufferGeometry();
    // Crossed & bowed fern spray card
    const positions = new Float32Array([
      -0.62, 0.0, 0.0,
      0.62, 0.0, 0.0,
      -0.72, 0.46, 0.08,
      0.72, 0.46, 0.08,
      -0.55, 0.88, 0.22,
      0.55, 0.88, 0.22,
    ]);
    const uvs = new Float32Array([
      0.04, 0.02,
      0.96, 0.02,
      0.02, 0.5,
      0.98, 0.5,
      0.06, 0.98,
      0.94, 0.98,
    ]);
    const cBottom = new Color('#3e4e27');
    const cMid = new Color('#5f7236');
    const cTop = new Color('#778b42');
    const colors = new Float32Array([
      cBottom.r, cBottom.g, cBottom.b,
      cBottom.r, cBottom.g, cBottom.b,
      cMid.r, cMid.g, cMid.b,
      cMid.r, cMid.g, cMid.b,
      cTop.r, cTop.g, cTop.b,
      cTop.r, cTop.g, cTop.b,
    ]);

    geom.setAttribute('position', new BufferAttribute(positions, 3));
    geom.setAttribute('uv', new BufferAttribute(uvs, 2));
    geom.setAttribute('color', new BufferAttribute(colors, 3));
    geom.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
    geom.rotateY(yaw);
    geom.computeVertexNormals();
    parts.push(geom.toNonIndexed());
    geom.dispose();
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    if (p !== merged) p.dispose();
  }
  if (!merged) throw new Error('Failed to build fern clump geometry');
  return merged;
}

function buildForestPebbleGeometry(): BufferGeometry {
  const geom = new DodecahedronGeometry(0.28, 0);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();

  const pos = nonIndexed.getAttribute('position') as BufferAttribute;
  const rng = createSeededRng(731);
  const colors = new Float32Array(pos.count * 3);
  const cDark = new Color('#58544b');
  const cLight = new Color('#827d70');

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * (1.2 + (rng() - 0.5) * 0.25);
    const y = pos.getY(i) * 0.62;
    const z = pos.getZ(i) * (0.95 + (rng() - 0.5) * 0.25);
    pos.setXYZ(i, x, y, z);
    const col = new Color().copy(cDark).lerp(cLight, Math.max(0, Math.min(1, y + 0.5)));
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  nonIndexed.setAttribute('color', new BufferAttribute(colors, 3));
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

export interface UnderstoryLayout {
  fernCount: number;
  fernMatrices: Float32Array;
  fernTints: Float32Array;
  fernCellIndices: Uint16Array;
  stoneCount: number;
  stoneMatrices: Float32Array;
  stoneTints: Float32Array;
  cellToFernIndices: Map<number, number[]>;
}

let cachedUnderstoryLayout: UnderstoryLayout | null = null;

export function hasUnderstoryLayoutCached(): boolean {
  return cachedUnderstoryLayout !== null;
}

export function clearUnderstoryLayoutCache(): void {
  cachedUnderstoryLayout = null;
}

export async function hydrateUnderstoryIncremental(
  bufs: UnderstoryWorkerBuffers
): Promise<UnderstoryLayout> {
  if (cachedUnderstoryLayout) return cachedUnderstoryLayout;

  const cellToFernIndices = new Map<number, number[]>();
  const chunkSize = 6000;
  for (let start = 0; start < bufs.fernCount; start += chunkSize) {
    const end = Math.min(bufs.fernCount, start + chunkSize);
    for (let i = start; i < end; i++) {
      const cIdx = bufs.fernCellIndex[i];
      const list = cellToFernIndices.get(cIdx);
      if (list) list.push(i);
      else cellToFernIndices.set(cIdx, [i]);
    }
    if (end < bufs.fernCount && typeof requestAnimationFrame !== 'undefined') {
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
    }
  }

  cachedUnderstoryLayout = {
    fernCount: bufs.fernCount,
    fernMatrices: bufs.fernMatrices,
    fernTints: bufs.fernTints,
    fernCellIndices: bufs.fernCellIndex,
    stoneCount: bufs.stoneCount,
    stoneMatrices: bufs.stoneMatrices,
    stoneTints: bufs.stoneTints,
    cellToFernIndices,
  };
  return cachedUnderstoryLayout;
}

export async function generateUnderstoryChunkedFallback(): Promise<UnderstoryWorkerBuffers> {
  const rng = createSeededRng(20261128);
  const maxFerns = 16500;
  const maxStones = 1800;

  const fMats = new Float32Array(maxFerns * 16);
  const fTints = new Float32Array(maxFerns * 3);
  const fCells = new Uint16Array(maxFerns);
  let fernCount = 0;

  const sMats = new Float32Array(maxStones * 16);
  const sTints = new Float32Array(maxStones * 3);
  let stoneCount = 0;

  const pos = new Vector3();
  const quat = new Quaternion();
  const scale = new Vector3();
  const up = new Vector3(0, 1, 0);
  const matScratch = new Matrix4();
  const randAxis = new Vector3();
  let tBudget = performance.now();

  for (let i = 0; i < 36000 && fernCount < maxFerns; i++) {
    const nearCorridor = i < 10500;
    const x = nearCorridor ? (rng() - 0.5) * 560 : (rng() - 0.5) * 1880;
    const z = nearCorridor ? (rng() - 0.5) * 560 + 35 : (rng() - 0.5) * 1880;
    const slope = sampleTerrainSlopeDegrees(x, z);
    if (slope <= 32) {
      const density = sampleForestDensityMask(x, z, slope);
      if (density >= 0.08 && rng() <= 0.4 + density * 0.58) {
        const y = sampleTerrainHeight(x, z);
        const isLargeShrub = rng() < 0.42;
        const s = isLargeShrub ? 1.45 + rng() * 1.55 : 0.82 + rng() * 0.98;
        pos.set(x, y - 0.06, z);
        quat.setFromAxisAngle(up, rng() * Math.PI * 2);
        scale.set(
          s * (0.92 + rng() * 0.38),
          s * (isLargeShrub ? 1.15 + rng() * 0.45 : 0.8 + rng() * 0.45),
          s * (0.92 + rng() * 0.38)
        );
        matScratch.compose(pos, quat, scale);
        matScratch.toArray(fMats, fernCount * 16);
        const tone = (isLargeShrub ? 0.68 : 0.78) + rng() * 0.32;
        fTints[fernCount * 3] = tone * 0.94;
        fTints[fernCount * 3 + 1] = tone * 1.04;
        fTints[fernCount * 3 + 2] = tone * 0.84;
        fCells[fernCount] = worldToGrid(x, z).cellIndex;
        fernCount++;
      }
    }
    if ((i & 1023) === 1023 && performance.now() - tBudget >= 6.0 && typeof requestAnimationFrame !== 'undefined') {
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      tBudget = performance.now();
    }
  }

  for (let i = 0; i < 4200 && stoneCount < maxStones; i++) {
    const nearCorridor = i < 1500;
    const x = nearCorridor ? (rng() - 0.5) * 460 : (rng() - 0.5) * 1860;
    const z = nearCorridor ? (rng() - 0.5) * 460 + 40 : (rng() - 0.5) * 1860;
    const slope = sampleTerrainSlopeDegrees(x, z);
    if (rng() > (slope > 15 ? 0.65 : 0.28)) continue;
    const y = sampleTerrainHeight(x, z);
    const s = 0.55 + rng() * 1.35;
    pos.set(x, y - 0.05, z);
    randAxis.set(rng() - 0.5, rng(), rng() - 0.5).normalize();
    quat.setFromAxisAngle(randAxis, rng() * Math.PI * 2);
    scale.set(s, s * (0.65 + rng() * 0.45), s * (0.85 + rng() * 0.35));
    matScratch.compose(pos, quat, scale);
    matScratch.toArray(sMats, stoneCount * 16);
    const shade = 0.8 + rng() * 0.3;
    sTints[stoneCount * 3] = shade;
    sTints[stoneCount * 3 + 1] = shade * 0.98;
    sTints[stoneCount * 3 + 2] = shade * 0.95;
    stoneCount++;
  }

  return {
    fernCount,
    fernMatrices: fMats.slice(0, fernCount * 16),
    fernTints: fTints.slice(0, fernCount * 3),
    fernCellIndex: fCells.slice(0, fernCount),
    stoneCount,
    stoneMatrices: sMats.slice(0, stoneCount * 16),
    stoneTints: sTints.slice(0, stoneCount * 3),
  };
}

export function getUnderstoryLayout(): UnderstoryLayout {
  if (!cachedUnderstoryLayout) {
    throw new Error('getUnderstoryLayout() called before async hydration');
  }
  return cachedUnderstoryLayout;
}

export const ForestUnderstory: React.FC = () => {
  const ready = useForestInitStore((s) => s.understoryReady && s.texturesReady && s.envReady);
  if (!ready) return null;
  return <ForestUnderstoryInner />;
};

function syncUnderstoryBuffers(
  mesh: InstancedMesh | null,
  matrices: Float32Array,
  colors: Float32Array,
  count: number
) {
  if (!mesh || count <= 0) return;
  if (!mesh.instanceColor || mesh.instanceColor.count !== count) {
    mesh.instanceColor = new InstancedBufferAttribute(
      new Float32Array(count * 3).fill(1),
      3
    );
  }
  (mesh.instanceMatrix.array as Float32Array).set(matrices);
  (mesh.instanceColor.array as Float32Array).set(colors);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
}

const ForestUnderstoryInner: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const { gl, camera, scene } = useThree();
  const groupRef = useRef<Group | null>(null);
  const textures = useMemo(() => getForestTextures(), []);
  const layout = useMemo(() => getUnderstoryLayout(), []);

  const fernGeom = useMemo(() => buildFernClumpGeometry(), []);
  const stoneGeom = useMemo(() => buildForestPebbleGeometry(), []);

  const fernRef = useRef<InstancedMesh | null>(null);
  const stoneRef = useRef<InstancedMesh | null>(null);

  const { fernMat, stoneMat } = useMemo(() => {
    return {
      fernMat: new MeshStandardMaterial({
        vertexColors: true,
        map: textures.fernMap,
        alphaTest: 0.36,
        roughness: 0.86,
        metalness: 0.0,
        side: DoubleSide,
      }),
      stoneMat: new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.03,
      }),
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      fernGeom.dispose();
      stoneGeom.dispose();
      fernMat.dispose();
      stoneMat.dispose();
    };
  }, [fernGeom, stoneGeom, fernMat, stoneMat]);

  useEffect(() => {
    syncUnderstoryBuffers(
      fernRef.current,
      layout.fernMatrices,
      layout.fernTints,
      layout.fernCount
    );
    syncUnderstoryBuffers(
      stoneRef.current,
      layout.stoneMatrices,
      layout.stoneTints,
      layout.stoneCount
    );
  }, [layout]);

  useEffect(() => {
    const frac = PRESET_FRACTIONS[qualityPreset];
    const fMesh = fernRef.current;
    if (fMesh) {
      if (!fMesh.instanceColor && layout.fernCount > 0) {
        syncUnderstoryBuffers(
          fMesh,
          layout.fernMatrices,
          layout.fernTints,
          layout.fernCount
        );
      }
      fMesh.count = Math.floor(layout.fernCount * frac);
    }
    const sMesh = stoneRef.current;
    if (sMesh) {
      if (!sMesh.instanceColor && layout.stoneCount > 0) {
        syncUnderstoryBuffers(
          sMesh,
          layout.stoneMatrices,
          layout.stoneTints,
          layout.stoneCount
        );
      }
      sMesh.count = Math.floor(layout.stoneCount * frac);
    }
  }, [qualityPreset, layout]);

  const lastFernEpochRef = useRef(-1);
  const lastFernResetCountRef = useRef(-1);
  const lastFernTexVersionRef = useRef(-1);
  const lastFernActiveCountRef = useRef(-1);
  const scorchFernColor = useMemo(() => new Color('#6d4c1c'), []);
  const burnedFernColor = useMemo(() => new Color('#14110f'), []);
  const workFernColor = useMemo(() => new Color(), []);

  // Incrementally shrivel & blacken ferns inside scorched / burning / burned cells
  useFrame(() => {
    const fMesh = fernRef.current;
    if (!fMesh || !fMesh.instanceColor) return;
    const colArr = fMesh.instanceColor.array as Float32Array;

    const store = useSimulationStore.getState();
    const resetTriggered =
      store.runEpoch !== lastFernEpochRef.current ||
      fireRuntimeState.resetCount !== lastFernResetCountRef.current;
    const versionChanged =
      lastFernTexVersionRef.current !== fireRuntimeState.terrainTextureVersion;
    const countChanged = lastFernActiveCountRef.current !== fMesh.count;

    if (!resetTriggered && !versionChanged && !countChanged) return;

    lastFernEpochRef.current = store.runEpoch;
    lastFernResetCountRef.current = fireRuntimeState.resetCount;
    lastFernTexVersionRef.current = fireRuntimeState.terrainTextureVersion;
    lastFernActiveCountRef.current = fMesh.count;

    let anyUpdated = false;
    if (resetTriggered) {
      colArr.set(layout.fernTints);
      anyUpdated = true;
    }

    const activeCount = fMesh.count;
    for (let i = 0; i < activeCount; i++) {
      const stage = fireRuntimeState.cellStage[layout.fernCellIndices[i]];
      const baseR = layout.fernTints[i * 3];
      const baseG = layout.fernTints[i * 3 + 1];
      const baseB = layout.fernTints[i * 3 + 2];

      if (stage === 0) {
        if (
          !resetTriggered &&
          (Math.abs(colArr[i * 3] - baseR) > 0.01 ||
            Math.abs(colArr[i * 3 + 1] - baseG) > 0.01)
        ) {
          colArr[i * 3] = baseR;
          colArr[i * 3 + 1] = baseG;
          colArr[i * 3 + 2] = baseB;
          anyUpdated = true;
        }
        continue;
      }

      anyUpdated = true;
      if (stage === 1 || stage === 2) {
        const w = stage === 1 ? 0.35 : 0.78;
        workFernColor.setRGB(baseR, baseG, baseB).lerp(scorchFernColor, w);
        colArr[i * 3] = workFernColor.r;
        colArr[i * 3 + 1] = workFernColor.g;
        colArr[i * 3 + 2] = workFernColor.b;
      } else {
        colArr[i * 3] = burnedFernColor.r;
        colArr[i * 3 + 1] = burnedFernColor.g;
        colArr[i * 3 + 2] = burnedFernColor.b;
      }
    }
    if (anyUpdated) {
      fMesh.instanceColor.needsUpdate = true;
    }
  });

  useEffect(() => {
    let cancelled = false;
    const grp = groupRef.current;
    if (!grp) return;
    grp.visible = false;
    void compileObjectAsync(gl, grp, camera, scene, 4).then(() => {
      if (cancelled || !groupRef.current) return;
      groupRef.current.visible = true;
      useForestInitStore.getState().markSubsystemReady('understoryGpuReady');
    });
    return () => {
      cancelled = true;
    };
  }, [gl, camera, scene, fernMat, stoneMat]);

  return (
    <group ref={groupRef} visible={false} name="forest-understory">
      <instancedMesh
        ref={fernRef}
        args={[fernGeom, undefined, Math.max(1, layout.fernCount)]}
        material={fernMat}
        receiveShadow={qualityPreset !== 'low'}
        frustumCulled={false}
      />
      <instancedMesh
        ref={stoneRef}
        args={[stoneGeom, undefined, Math.max(1, layout.stoneCount)]}
        material={stoneMat}
        receiveShadow={qualityPreset !== 'low'}
        frustumCulled={false}
      />
    </group>
  );
};
