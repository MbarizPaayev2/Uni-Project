'use client';

import React, { useEffect } from 'react';
import { EmberSystem } from './EmberSystem';
import { FireLightingSystem } from './FireLightingSystem';
import { FireRenderer } from './FireRenderer';
import { SmokeSystem } from './SmokeSystem';
import { disposeFireTextures } from './fireTextures';

/**
 * Orchestrates all Phase 5 3D fire subsystems inside SceneCanvas:
 *  - Multi-layer GLSL ground, trunk & crown flames
 *  - Volumetric billowing wind-driven smoke plumes
 *  - Buoyant helical glowing ember particles
 *  - Cluster-prioritized dynamic PointLight pool
 */
export const FireSimulationVisuals: React.FC = () => {
  useEffect(() => {
    return () => {
      disposeFireTextures();
    };
  }, []);

  return (
    <group name="phase5-fire-visuals">
      <FireRenderer />
      <SmokeSystem />
      <EmberSystem />
      <FireLightingSystem />
    </group>
  );
};
