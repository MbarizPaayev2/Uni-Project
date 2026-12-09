'use client';

import React, { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { PointLight } from 'three';
import { useCinematicStore } from '@/store/cinematicStore';

/**
 * The intro's point lights live here permanently (intensity 0 when unused).
 *
 * PERF: three.js bakes the NUMBER of lights into every lit shader. When the
 * intro unmounted its 3 point lights, every material in the forest was
 * recompiled at once — the freeze right when the intro ends / is skipped.
 */
export const cinematicLights: {
  camp: PointLight | null;
  fire: PointLight | null;
  beacon: PointLight | null;
} = { camp: null, fire: null, beacon: null };

export const PersistentCinematicLights: React.FC = () => {
  const camp = useRef<PointLight>(null);
  const fire = useRef<PointLight>(null);
  const beacon = useRef<PointLight>(null);

  useLayoutEffect(() => {
    cinematicLights.camp = camp.current;
    cinematicLights.fire = fire.current;
    cinematicLights.beacon = beacon.current;
    return () => {
      cinematicLights.camp = null;
      cinematicLights.fire = null;
      cinematicLights.beacon = null;
    };
  }, []);

  useFrame(() => {
    if (useCinematicStore.getState().status === 'PLAYING') return;
    if (camp.current) camp.current.intensity = 0;
    if (fire.current) fire.current.intensity = 0;
    if (beacon.current) beacon.current.intensity = 0;
  });

  return (
    <group name="persistent-cinematic-lights">
      <pointLight ref={camp} color="#ff8a34" distance={14} decay={2} intensity={0} />
      <pointLight ref={fire} color="#ff5a16" distance={85} decay={1.8} intensity={0} />
      <pointLight ref={beacon} distance={26} decay={2} intensity={0} />
    </group>
  );
};
