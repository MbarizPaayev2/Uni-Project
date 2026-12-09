'use client';

import React, { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { Group } from 'three';
import { compileObjectAsync } from '@/r3f/environment/asyncShaderCompile';
import { useForestInitStore } from '@/store/forestInitStore';
import { EmberSystem } from './EmberSystem';
import { FireLightingSystem } from './FireLightingSystem';
import { FireRenderer } from './FireRenderer';
import { SmokeSystem } from './SmokeSystem';
import { disposeFireTextures } from './fireTextures';

/**
 * Orchestrates all Phase 5 3D fire subsystems inside SceneCanvas:
 *  - Cluster-prioritized dynamic PointLight pool (mounted permanently at Frame 0
 *    so NUM_POINT_LIGHTS stays constant across forest shader compilation)
 *  - Multi-layer GLSL ground, trunk & crown flames
 *  - Volumetric billowing wind-driven smoke plumes
 *  - Buoyant helical glowing ember particles
 */
export const FireSimulationVisuals: React.FC = () => {
  const ready = useForestInitStore((s) => s.texturesReady && s.envReady);

  useEffect(() => {
    return () => {
      disposeFireTextures();
    };
  }, []);

  return (
    <>
      <FireLightingSystem />
      {ready && <FireSimulationVisualsInner />}
    </>
  );
};

const FireSimulationVisualsInner: React.FC = () => {
  const { gl, camera, scene } = useThree();
  const groupRef = useRef<Group | null>(null);

  useEffect(() => {
    let cancelled = false;
    const grp = groupRef.current;
    if (!grp) return;
    grp.visible = false;
    void compileObjectAsync(gl, grp, camera, scene, 8).then(() => {
      if (!cancelled && groupRef.current) {
        groupRef.current.visible = true;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [gl, camera, scene]);

  return (
    <group ref={groupRef} visible={false} name="phase5-fire-visuals">
      <FireRenderer />
      <SmokeSystem />
      <EmberSystem />
    </group>
  );
};
