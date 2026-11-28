'use client';

import React, { useEffect } from 'react';
import { ForestAtmosphere } from './ForestAtmosphere';
import { ForestTerrain } from './ForestTerrain';
import { ForestTrees } from './ForestTrees';
import { ForestProps } from './ForestProps';
import { ForestUnderstory } from './ForestUnderstory';
import { disposeForestTextures } from './proceduralTextures';
import { disposeTreeArchetypeGeometries } from './treeGeometries';
import { disposePropGeometries } from './propGeometries';

/**
 * Complete Phase 4 3D Forest Environment Assembly.
 * Replaces Phase 2/3 PlaceholderHorizon while keeping SceneCanvas composable
 * for Phase 5 fire/smoke/ember systems.
 */
export const ForestEnvironment: React.FC = () => {
  // Dispose cached GPU textures & procedural geometries cleanly when canvas unmounts
  useEffect(() => {
    return () => {
      disposeForestTextures();
      disposeTreeArchetypeGeometries();
      disposePropGeometries();
    };
  }, []);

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
