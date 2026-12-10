'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PointLight } from 'three';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import type { QualityPreset } from '@/types';

const LIGHT_POOL_SIZE: Record<QualityPreset, number> = {
  high: 8,
  medium: 5,
  low: 2,
};

const MAX_LIGHTS = 8;

export const FireLightingSystem: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const activePoolSize = LIGHT_POOL_SIZE[qualityPreset];
  const { camera } = useThree();

  const lightRefs = useRef<Array<PointLight | null>>(Array(MAX_LIGHTS).fill(null));
  const simTimeRef = useRef(0);
  const topIndices = useMemo(() => new Int32Array(MAX_LIGHTS), []);
  const topScores = useMemo(() => new Float64Array(MAX_LIGHTS), []);
  const lightSlotState = useMemo(
    () =>
      Array.from({ length: MAX_LIGHTS }, () => ({
        x: 0,
        y: 0,
        z: 0,
        intensity: 0,
        distance: 95,
      })),
    []
  );

  useEffect(() => {
    for (let i = activePoolSize; i < MAX_LIGHTS; i++) {
      lightSlotState[i].intensity = 0;
    }
  }, [activePoolSize, lightSlotState]);

  useFrame((_, delta) => {
    const store = useSimulationStore.getState();
    const dt = Math.min(0.06, delta);
    if (!store.isPaused) {
      simTimeRef.current += dt;
    }

    const activeMax = activePoolSize;
    const clusters = fireRuntimeState.clusters;
    const camX = camera.position.x;
    const camZ = camera.position.z;

    // Select top-K active clusters in place (zero per-frame heap allocations)
    let selectedCount = 0;
    for (let cIdx = 0; cIdx < clusters.length; cIdx++) {
      const c = clusters[cIdx];
      const dx = c.worldX - camX;
      const dz = c.worldZ - camZ;
      const distSq = dx * dx + dz * dz;
      const proximity = 1 / (1 + distSq * 0.000018);
      const score = c.intensity * (1 + Math.sqrt(c.cellCount) * 0.45) * proximity;

      if (selectedCount < activeMax) {
        let pos = selectedCount;
        while (pos > 0 && topScores[pos - 1] < score) {
          topScores[pos] = topScores[pos - 1];
          topIndices[pos] = topIndices[pos - 1];
          pos--;
        }
        topScores[pos] = score;
        topIndices[pos] = cIdx;
        selectedCount++;
      } else if (activeMax > 0 && score > topScores[activeMax - 1]) {
        let pos = activeMax - 1;
        while (pos > 0 && topScores[pos - 1] < score) {
          topScores[pos] = topScores[pos - 1];
          topIndices[pos] = topIndices[pos - 1];
          pos--;
        }
        topScores[pos] = score;
        topIndices[pos] = cIdx;
      }
    }

    const smoothStep = Math.min(1, dt * 4.5);

    for (let i = 0; i < activeMax; i++) {
      const light = lightRefs.current[i];
      if (!light) continue;

      const slot = lightSlotState[i];
      if (i < selectedCount) {
        const cl = clusters[topIndices[i]];
        const flicker =
          0.86 +
          Math.sin(simTimeRef.current * 8.4 + cl.id * 1.9) * 0.09 +
          Math.cos(simTimeRef.current * 15.1 - cl.id * 2.7) * 0.05;

        const targetX = cl.worldX;
        const targetY = cl.worldY + 6.5 + cl.crownRatio * 5.0;
        const targetZ = cl.worldZ;
        const targetInt =
          (38 + cl.intensity * 62 + Math.sqrt(cl.cellCount) * 14) * flicker;
        const targetDist = 85 + cl.radius * 1.85;

        if (slot.intensity < 0.5) {
          slot.x = targetX;
          slot.y = targetY;
          slot.z = targetZ;
        } else {
          slot.x += (targetX - slot.x) * smoothStep;
          slot.y += (targetY - slot.y) * smoothStep;
          slot.z += (targetZ - slot.z) * smoothStep;
        }
        slot.intensity += (targetInt - slot.intensity) * smoothStep;
        slot.distance += (targetDist - slot.distance) * smoothStep;

        light.position.set(slot.x, slot.y, slot.z);
        light.intensity = slot.intensity;
        light.distance = slot.distance;
        light.visible = true;
      } else {
        // Keep visible=true with intensity=0 so Three.js NUM_POINT_LIGHTS stays constant
        slot.intensity += (0 - slot.intensity) * smoothStep;
        light.intensity = slot.intensity > 0.25 ? slot.intensity : 0;
        light.visible = true;
      }
    }
  });

  return (
    <group name="phase5-fire-lights">
      {Array.from({ length: activePoolSize }, (_, idx) => (
        <pointLight
          key={idx}
          ref={(el) => {
            lightRefs.current[idx] = el;
          }}
          color="#ff6d18"
          intensity={0}
          distance={110}
          decay={1.45}
          visible
        />
      ))}
    </group>
  );
};
