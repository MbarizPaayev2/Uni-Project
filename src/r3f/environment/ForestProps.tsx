'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import {
  FrontSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Vector2,
} from 'three';
import { useSimulationStore } from '@/store/simulationStore';
import { getForestLayout, PRESET_FRACTIONS } from './forestDistribution';
import { getPropGeometries } from './propGeometries';
import { getForestTextures } from './proceduralTextures';
import { WoodlandPond } from './WoodlandPond';

export const ForestProps: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const layout = useMemo(() => getForestLayout(), []);
  const propGeoms = useMemo(() => getPropGeometries(), []);
  const textures = useMemo(() => getForestTextures(), []);

  const rockRef = useRef<InstancedMesh | null>(null);
  const logRef = useRef<InstancedMesh | null>(null);

  const { rockMaterial, logMaterial } = useMemo(() => {
    const useDetail = qualityPreset !== 'low';
    const rockMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04,
      normalMap: useDetail ? textures.groundNormalMap : null,
      normalScale: useDetail ? new Vector2(0.45, 0.45) : undefined,
      side: FrontSide,
    });

    const logMat = new MeshStandardMaterial({
      vertexColors: true,
      map: textures.barkMap,
      normalMap: useDetail ? textures.barkNormalMap : null,
      normalScale: useDetail ? new Vector2(0.75, 0.75) : undefined,
      roughness: 0.94,
      metalness: 0.0,
      side: FrontSide,
    });

    return { rockMaterial: rockMat, logMaterial: logMat };
  }, [qualityPreset, textures]);

  useEffect(() => {
    return () => {
      rockMaterial.dispose();
      logMaterial.dispose();
    };
  }, [rockMaterial, logMaterial]);

  // Populate rock & fallen log matrices once on mount
  useEffect(() => {
    const rockMesh = rockRef.current;
    if (rockMesh) {
      if (!rockMesh.instanceColor) {
        rockMesh.instanceColor = new InstancedBufferAttribute(
          new Float32Array(layout.rocks.length * 3).fill(1),
          3
        );
      }
      for (let i = 0; i < layout.rocks.length; i++) {
        rockMesh.setMatrixAt(i, layout.rocks[i].matrix);
        rockMesh.setColorAt(i, layout.rocks[i].tint);
      }
      rockMesh.instanceMatrix.needsUpdate = true;
      if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    }

    const logMesh = logRef.current;
    if (logMesh) {
      if (!logMesh.instanceColor) {
        logMesh.instanceColor = new InstancedBufferAttribute(
          new Float32Array(layout.logs.length * 3).fill(1),
          3
        );
      }
      for (let i = 0; i < layout.logs.length; i++) {
        logMesh.setMatrixAt(i, layout.logs[i].matrix);
        logMesh.setColorAt(i, layout.logs[i].tint);
      }
      logMesh.instanceMatrix.needsUpdate = true;
      if (logMesh.instanceColor) logMesh.instanceColor.needsUpdate = true;
    }
  }, [layout]);

  // Slice visible instance count cleanly with quality preset without regenerating geometry
  useEffect(() => {
    const fraction = PRESET_FRACTIONS[qualityPreset];
    if (rockRef.current) {
      rockRef.current.count = Math.floor(layout.rocks.length * fraction);
    }
    if (logRef.current) {
      logRef.current.count = Math.floor(layout.logs.length * fraction);
    }
  }, [qualityPreset, layout]);

  const castPropShadow = qualityPreset === 'high';

  return (
    <group name="forest-props">
      <instancedMesh
        ref={rockRef}
        args={[propGeoms.rockBoulder, rockMaterial, Math.max(1, layout.rocks.length)]}
        castShadow={castPropShadow}
        receiveShadow={qualityPreset !== 'low'}
        frustumCulled={false}
      />
      <instancedMesh
        ref={logRef}
        args={[propGeoms.fallenLog, logMaterial, Math.max(1, layout.logs.length)]}
        castShadow={castPropShadow}
        receiveShadow={qualityPreset !== 'low'}
        frustumCulled={false}
      />

      {/* Woodland spring pond: real depression, water, rocks, reeds */}
      <WoodlandPond />
    </group>
  );
};
