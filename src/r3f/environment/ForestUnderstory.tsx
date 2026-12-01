'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DodecahedronGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldToGrid } from '@/lib/worldGrid';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import { PRESET_FRACTIONS } from './forestDistribution';
import { getForestTextures } from './proceduralTextures';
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

export interface UnderstoryItemRecord {
  matrix: Matrix4;
  tint: Color;
  cellIndex: number;
}

export interface UnderstoryLayout {
  ferns: UnderstoryItemRecord[];
  stones: UnderstoryItemRecord[];
  cellToFernIndices: Map<number, number[]>;
}

let cachedUnderstoryLayout: UnderstoryLayout | null = null;

export function getUnderstoryLayout(): UnderstoryLayout {
  if (cachedUnderstoryLayout) return cachedUnderstoryLayout;

  const rng = createSeededRng(20261128);
  const ferns: UnderstoryItemRecord[] = [];
  const stones: UnderstoryItemRecord[] = [];
  const cellToFernIndices = new Map<number, number[]>();

  const pos = new Vector3();
  const quat = new Quaternion();
  const scale = new Vector3();
  const up = new Vector3(0, 1, 0);

  // Rich lush forest floor ferns + mid-height wild woodland shrubs
  for (let i = 0; i < 36000 && ferns.length < 16500; i++) {
    const nearCorridor = i < 10500;
    const x = nearCorridor ? (rng() - 0.5) * 560 : (rng() - 0.5) * 1880;
    const z = nearCorridor ? (rng() - 0.5) * 560 + 35 : (rng() - 0.5) * 1880;

    const slope = sampleTerrainSlopeDegrees(x, z);
    if (slope > 32) continue;

    const density = sampleForestDensityMask(x, z, slope);
    if (density < 0.08) continue;
    // Dense undergrowth thrives inside forest stands and along woodland glade edges
    if (rng() > 0.4 + density * 0.58) continue;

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

    const tone = (isLargeShrub ? 0.68 : 0.78) + rng() * 0.32;
    const tint = new Color(tone * 0.94, tone * 1.04, tone * 0.84);
    const cell = worldToGrid(x, z);
    const idx = ferns.length;
    ferns.push({
      matrix: new Matrix4().compose(pos, quat, scale),
      tint,
      cellIndex: cell.cellIndex,
    });

    const list = cellToFernIndices.get(cell.cellIndex);
    if (list) list.push(idx);
    else cellToFernIndices.set(cell.cellIndex, [idx]);
  }

  for (let i = 0; i < 4200 && stones.length < 1800; i++) {
    const nearCorridor = i < 1500;
    const x = nearCorridor ? (rng() - 0.5) * 460 : (rng() - 0.5) * 1860;
    const z = nearCorridor ? (rng() - 0.5) * 460 + 40 : (rng() - 0.5) * 1860;
    const slope = sampleTerrainSlopeDegrees(x, z);
    if (rng() > (slope > 15 ? 0.65 : 0.28)) continue;

    const y = sampleTerrainHeight(x, z);
    const s = 0.55 + rng() * 1.35;
    pos.set(x, y - 0.05, z);
    quat.setFromAxisAngle(
      new Vector3(rng() - 0.5, rng(), rng() - 0.5).normalize(),
      rng() * Math.PI * 2
    );
    scale.set(s, s * (0.65 + rng() * 0.45), s * (0.85 + rng() * 0.35));
    const shade = 0.8 + rng() * 0.3;
    stones.push({
      matrix: new Matrix4().compose(pos, quat, scale),
      tint: new Color(shade, shade * 0.98, shade * 0.95),
      cellIndex: worldToGrid(x, z).cellIndex,
    });
  }

  cachedUnderstoryLayout = { ferns, stones, cellToFernIndices };
  return cachedUnderstoryLayout;
}

export const ForestUnderstory: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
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
    const fMesh = fernRef.current;
    if (fMesh) {
      if (!fMesh.instanceColor) {
        fMesh.instanceColor = new InstancedBufferAttribute(
          new Float32Array(layout.ferns.length * 3).fill(1),
          3
        );
      }
      for (let i = 0; i < layout.ferns.length; i++) {
        fMesh.setMatrixAt(i, layout.ferns[i].matrix);
        fMesh.setColorAt(i, layout.ferns[i].tint);
      }
      fMesh.instanceMatrix.needsUpdate = true;
      if (fMesh.instanceColor) fMesh.instanceColor.needsUpdate = true;
    }

    const sMesh = stoneRef.current;
    if (sMesh) {
      if (!sMesh.instanceColor) {
        sMesh.instanceColor = new InstancedBufferAttribute(
          new Float32Array(layout.stones.length * 3).fill(1),
          3
        );
      }
      for (let i = 0; i < layout.stones.length; i++) {
        sMesh.setMatrixAt(i, layout.stones[i].matrix);
        sMesh.setColorAt(i, layout.stones[i].tint);
      }
      sMesh.instanceMatrix.needsUpdate = true;
      if (sMesh.instanceColor) sMesh.instanceColor.needsUpdate = true;
    }
  }, [layout]);

  useEffect(() => {
    const frac = PRESET_FRACTIONS[qualityPreset];
    if (fernRef.current) {
      fernRef.current.count = Math.floor(layout.ferns.length * frac);
    }
    if (stoneRef.current) {
      stoneRef.current.count = Math.floor(layout.stones.length * frac);
    }
  }, [qualityPreset, layout]);

  const lastFernEpochRef = useRef(-1);
  const lastFernTexVersionRef = useRef(-1);
  const scorchFernColor = useMemo(() => new Color('#6d4c1c'), []);
  const burnedFernColor = useMemo(() => new Color('#14110f'), []);
  const workFernColor = useMemo(() => new Color(), []);

  // Incrementally shrivel & blacken ferns inside scorched / burning / burned cells
  useFrame(() => {
    const fMesh = fernRef.current;
    if (!fMesh || !fMesh.instanceColor) return;

    const store = useSimulationStore.getState();
    if (store.runEpoch !== lastFernEpochRef.current) {
      lastFernEpochRef.current = store.runEpoch;
      for (let i = 0; i < layout.ferns.length; i++) {
        fMesh.setColorAt(i, layout.ferns[i].tint);
      }
      fMesh.instanceColor.needsUpdate = true;
      lastFernTexVersionRef.current = fireRuntimeState.terrainTextureVersion;
      return;
    }

    if (lastFernTexVersionRef.current === fireRuntimeState.terrainTextureVersion) return;
    lastFernTexVersionRef.current = fireRuntimeState.terrainTextureVersion;

    let anyUpdated = false;
    const activeCount = fMesh.count;
    for (let i = 0; i < activeCount; i++) {
      const f = layout.ferns[i];
      const stage = fireRuntimeState.cellStage[f.cellIndex];
      if (stage === 0) continue;

      anyUpdated = true;
      if (stage === 1 || stage === 2) {
        const w = stage === 1 ? 0.35 : 0.78;
        workFernColor.copy(f.tint).lerp(scorchFernColor, w);
        fMesh.setColorAt(i, workFernColor);
      } else {
        fMesh.setColorAt(i, burnedFernColor);
      }
    }
    if (anyUpdated) {
      fMesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group name="forest-understory">
      <instancedMesh
        ref={fernRef}
        args={[fernGeom, fernMat, Math.max(1, layout.ferns.length)]}
        receiveShadow={qualityPreset !== 'low'}
        frustumCulled={false}
      />
      <instancedMesh
        ref={stoneRef}
        args={[stoneGeom, stoneMat, Math.max(1, layout.stones.length)]}
        receiveShadow={qualityPreset !== 'low'}
        frustumCulled={false}
      />
    </group>
  );
};
