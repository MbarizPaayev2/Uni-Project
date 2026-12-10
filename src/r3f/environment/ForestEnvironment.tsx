'use client';

import React, { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { useForestInitStore } from '@/store/forestInitStore';
import { useSimulationStore } from '@/store/simulationStore';
import { ForestAtmosphere, disposeCachedPMREM } from './ForestAtmosphere';
import { ForestTerrain, TERRAIN_SEGMENTS, clearTerrainBuffersCache } from './ForestTerrain';
import { ForestTrees } from './ForestTrees';
import { ForestProps } from './ForestProps';
import { ForestUnderstory, clearUnderstoryLayoutCache } from './ForestUnderstory';
import { cancelForestPrepWorker, ensureForestPrepared } from './forestBootstrap';
import { disposeShadowDepthWarmup } from './asyncShaderCompile';
import { disposeForestTextures } from './proceduralTextures';
import { disposeTreeArchetypeGeometries } from './treeGeometries';
import { disposePropGeometries } from './propGeometries';

let activeCanvasMountCount = 0;
let pendingCleanupTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Complete Phase 4 3D Forest Environment Assembly.
 * Coordinates non-blocking off-main-thread Worker preparation & incremental
 * GPU hydration while guarding singleton disposal across React Strict Mode.
 */
export const ForestEnvironment: React.FC = () => {
  const { gl } = useThree();
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const generationId = useForestInitStore((s) => s.generationId);
  const initPhase = useForestInitStore((s) => s.phase);

  useEffect(() => {
    if (initPhase === 'error') return;
    void ensureForestPrepared(TERRAIN_SEGMENTS[qualityPreset]);
  }, [qualityPreset, generationId, initPhase]);

  useEffect(() => {
    if (pendingCleanupTimer !== null) {
      clearTimeout(pendingCleanupTimer);
      pendingCleanupTimer = null;
    }
    activeCanvasMountCount += 1;
    return () => {
      activeCanvasMountCount = Math.max(0, activeCanvasMountCount - 1);
      // Defer cleanup slightly so React 18 Strict Mode synchronous remount reuses cached assets
      pendingCleanupTimer = setTimeout(() => {
        pendingCleanupTimer = null;
        if (activeCanvasMountCount === 0) {
          cancelForestPrepWorker();
          disposeForestTextures();
          disposeTreeArchetypeGeometries();
          disposePropGeometries();
          clearTerrainBuffersCache();
          clearUnderstoryLayoutCache();
          disposeShadowDepthWarmup(gl);
          disposeCachedPMREM(gl);
          useForestInitStore.getState().resetForTests();
        }
      }, 150);
    };
  }, [gl]);

  return (
    <group name="phase4-forest-environment">
      <ForestAtmosphere />
      <ForestTerrain />
      <ForestTrees />
      <ForestProps />
      <ForestUnderstory />
    </group>
  );
};
