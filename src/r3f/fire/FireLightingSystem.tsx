'use client';

import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PointLight } from 'three';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import type { QualityPreset } from '@/types';

// PERF: every point light is evaluated per-pixel on every lit material
// (11k+ tree instances), so keep the pool small.
const LIGHT_POOL_SIZE: Record<QualityPreset, number> = {
  high: 4,
  medium: 3,
  low: 2,
};

export const FireLightingSystem: React.FC = () => {
  const qualityPreset = useSimulationStore((s) => s.qualityPreset);
  const { camera } = useThree();

  const activeMax = LIGHT_POOL_SIZE[qualityPreset];
  const lightRefs = useRef<Array<PointLight | null>>([]);
  const simTimeRef = useRef(0);
  const lightSlotState = useMemo(
    () =>
      Array.from({ length: 8 }, () => ({
        x: 0,
        y: 0,
        z: 0,
        intensity: 0,
        distance: 95,
      })),
    []
  );

  useFrame((_, delta) => {
    const store = useSimulationStore.getState();
    const dt = Math.min(0.06, delta);
    if (!store.isPaused) {
      simTimeRef.current += dt;
    }

    const clusters = fireRuntimeState.clusters;

    // Prioritize top active clusters factoring intensity, cluster area, and camera proximity
    const scored = clusters.map((c) => {
      const dx = c.worldX - camera.position.x;
      const dz = c.worldZ - camera.position.z;
      const distSq = dx * dx + dz * dz;
      const proximity = 1 / (1 + distSq * 0.000018);
      return {
        cluster: c,
        score: c.intensity * (1 + Math.sqrt(c.cellCount) * 0.45) * proximity,
      };
    });
    scored.sort((a, b) => b.score - a.score);

    const smoothStep = Math.min(1, dt * 4.5);

    for (let i = 0; i < activeMax; i++) {
      const light = lightRefs.current[i];
      if (!light) continue;

      const slot = lightSlotState[i];
      if (i < activeMax && i < scored.length) {
        const cl = scored[i].cluster;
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
        // PERF: never toggle `visible` on lights. Changing the number of visible
        // lights forces three.js to recompile EVERY shader in the scene, which
        // freezes the page for hundreds of ms. Intensity 0 is visually the same.
      } else {
        // Smooth decay out of unused pooled lights so no abrupt popping occurs
        slot.intensity += (0 - slot.intensity) * smoothStep;
        light.intensity = slot.intensity < 0.25 ? 0 : slot.intensity;
      }
    }
  });

  return (
    <group name="phase5-fire-lights">
      {Array.from({ length: activeMax }, (_, idx) => (
        <pointLight
          key={idx}
          ref={(el) => {
            lightRefs.current[idx] = el;
          }}
          color="#ff6d18"
          intensity={0}
          distance={110}
          decay={1.45}
        />
      ))}
    </group>
  );
};
