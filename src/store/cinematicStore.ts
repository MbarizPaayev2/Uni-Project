// ============================================================
// Cinematic Intro Story State Store (Zustand)
// Drives deterministic 44s 3D opening sequence, audio mute state,
// seamless transition into platform, and full clean Skip / Replay.
// ============================================================

import { create } from 'zustand';
import {
  DEFAULT_CAMERA_POSITION,
  DEFAULT_CAMERA_TARGET,
} from '@/r3f/camera/cameraConstants';
import { useSimulationStore } from '@/store/simulationStore';

export type CinematicStatus = 'PLAYING' | 'COMPLETED' | 'SKIPPED';

export const CINEMATIC_TOTAL_DURATION = 45.0;

interface CinematicStoreState {
  status: CinematicStatus;
  elapsedSec: number;
  isMuted: boolean;
  volume: number;
  replayNonce: number;
  hasCompletedOnce: boolean;

  tickIntro: (deltaSec: number) => void;
  setElapsedSec: (sec: number) => void;
  skipIntro: () => void;
  completeIntro: () => void;
  replayIntro: () => void;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
}

export const useCinematicStore = create<CinematicStoreState>((set, get) => ({
  status: 'PLAYING',
  elapsedSec: 0,
  isMuted: true,
  volume: 0.85,
  replayNonce: 0,
  hasCompletedOnce: false,

  tickIntro: (deltaSec) => {
    const state = get();
    if (state.status !== 'PLAYING') return;
    const clampedDt = Math.max(0, Math.min(0.08, deltaSec));
    const nextElapsed = state.elapsedSec + clampedDt;
    if (nextElapsed >= CINEMATIC_TOTAL_DURATION) {
      set({
        elapsedSec: CINEMATIC_TOTAL_DURATION,
        status: 'COMPLETED',
        hasCompletedOnce: true,
      });
      return;
    }
    set({ elapsedSec: nextElapsed });
  },

  setElapsedSec: (sec) => {
    const clamped = Math.max(0, Math.min(CINEMATIC_TOTAL_DURATION, sec));
    set({ elapsedSec: clamped });
  },

  skipIntro: () => {
    if (get().status !== 'PLAYING') return;
    // Immediately align main platform camera to canonical vista on skip
    useSimulationStore
      .getState()
      .requestCameraFocus(DEFAULT_CAMERA_POSITION, DEFAULT_CAMERA_TARGET);
    set({
      status: 'SKIPPED',
      elapsedSec: CINEMATIC_TOTAL_DURATION,
      hasCompletedOnce: true,
    });
  },

  completeIntro: () => {
    if (get().status !== 'PLAYING') return;
    useSimulationStore
      .getState()
      .requestCameraFocus(DEFAULT_CAMERA_POSITION, DEFAULT_CAMERA_TARGET);
    set({
      status: 'COMPLETED',
      elapsedSec: CINEMATIC_TOTAL_DURATION,
      hasCompletedOnce: true,
    });
  },

  replayIntro: () => {
    // Ensure main landing top section is visible & worker isn't running stale fire underneath
    const sim = useSimulationStore.getState();
    if (sim.isRunning || sim.metrics.activeBurningCount > 0) {
      sim.resetSimulation(true);
    }
    set((state) => ({
      status: 'PLAYING',
      elapsedSec: 0,
      replayNonce: state.replayNonce + 1,
    }));
  },

  toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),
  setMuted: (muted) => set({ isMuted: muted }),
  setVolume: (volume) =>
    set({
      volume: Math.max(0, Math.min(1, volume)),
      ...(volume > 0.01 ? { isMuted: false } : {}),
    }),
}));
