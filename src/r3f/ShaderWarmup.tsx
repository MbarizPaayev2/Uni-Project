'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { useCinematicStore } from '@/store/cinematicStore';
import { preloadScenarioHelicopter } from '@/r3f/scenarios/ScenarioHelicopter3D';

/**
 * PERF: pre-builds and pre-compiles (asynchronously, during idle time) the
 * heavy scenario-only assets, so opening a scenario doesn't stall the page
 * while ~15 new shader programs link on the main thread.
 */
export function ShaderWarmup() {
  const { gl, scene, camera } = useThree();
  const status = useCinematicStore((s) => s.status);

  useEffect(() => {
    if (status === 'PLAYING') return;
    let cancelled = false;

    const run = async () => {
      try {
        const heli = await preloadScenarioHelicopter();
        if (cancelled || heli.root.parent) return;
        await gl.compileAsync(heli.root, camera, scene);
      } catch {
        // Warm-up is best effort only
      }
    };

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    if (w.requestIdleCallback) {
      idleId = w.requestIdleCallback(() => void run(), { timeout: 5000 });
    } else {
      timeoutId = setTimeout(() => void run(), 2500);
    }

    return () => {
      cancelled = true;
      if (idleId !== null) w.cancelIdleCallback?.(idleId);
      if (timeoutId !== null) clearTimeout(timeoutId);
    };
  }, [status, gl, scene, camera]);

  return null;
}
