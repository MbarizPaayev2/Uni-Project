'use client';

import React, { useEffect } from 'react';
import type { PointLight } from 'three';
import {
  CAMPFIRE_POS,
  WILDFIRE_CENTER_X,
  WILDFIRE_CENTER_Z,
} from '@/r3f/cinematic/timeline';
import { useSimulationStore } from '@/store/simulationStore';
import { sampleTerrainHeight } from './terrainMath';

/**
 * Shared mutable references to the 3 cinematic PointLights so they remain
 * permanently mounted (visible=true, intensity=0 when inactive) from Frame 0.
 * Keeping NUM_POINT_LIGHTS constant prevents Three.js from invalidating and
 * synchronously recompiling all forest MeshStandardMaterial shaders mid-scene.
 */
export const scenePointLights: {
  beaconLight: PointLight | null;
  campLight: PointLight | null;
  fireLight: PointLight | null;
} = {
  beaconLight: null,
  campLight: null,
  fireLight: null,
};

export const ScenePointLightRig: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const enableAccentLights = qualityPreset !== 'low';
  const fireY = sampleTerrainHeight(WILDFIRE_CENTER_X, WILDFIRE_CENTER_Z) + 7;

  useEffect(() => {
    if (!enableAccentLights) {
      scenePointLights.beaconLight = null;
      scenePointLights.campLight = null;
    }
  }, [enableAccentLights]);

  return (
    <group name="scene-constant-point-lights">
      {enableAccentLights && (
        <>
          <pointLight
            ref={(el) => {
              scenePointLights.beaconLight = el;
            }}
            position={[0, 10, 100]}
            distance={26}
            decay={2}
            intensity={0}
            visible
          />
          <pointLight
            ref={(el) => {
              scenePointLights.campLight = el;
            }}
            position={[CAMPFIRE_POS[0], CAMPFIRE_POS[1] + 0.7, CAMPFIRE_POS[2]]}
            color="#ff8a34"
            distance={14}
            decay={2}
            intensity={0}
            visible
          />
        </>
      )}
      <pointLight
        ref={(el) => {
          scenePointLights.fireLight = el;
        }}
        position={[WILDFIRE_CENTER_X, fireY, WILDFIRE_CENTER_Z]}
        color="#ff5a16"
        distance={85}
        decay={1.8}
        intensity={0}
        visible
      />
    </group>
  );
};
