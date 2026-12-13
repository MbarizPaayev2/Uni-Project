// ============================================================
// Cinematic Intro Story State Store (Zustand)
// Drives deterministic 200s (3m20s) THE LAST EMBER 8-Act experience,
// audio mute/volume controls, seamless simulation integration & clean reset.
// ============================================================

import { create } from 'zustand';
import {
  DEFAULT_CAMERA_POSITION,
  DEFAULT_CAMERA_TARGET,
} from '@/r3f/camera/cameraConstants';
import { FILM_DURATION } from '@/r3f/cinematic/filmClock';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';

export type CinematicStatus = 'PLAYING' | 'COMPLETED' | 'SKIPPED';

export const CINEMATIC_TOTAL_DURATION = FILM_DURATION;

interface CinematicStoreState {
  status: CinematicStatus;
  elapsedSec: number;
  isMuted: boolean;
  volume: number;
  replayNonce: number;
  hasCompletedOnce: boolean;
  /** The film stands still because the people and vehicles of this scene are still loading. */
  isBuffering: boolean;

  tickIntro: (deltaSec: number) => void;
  setElapsedSec: (sec: number) => void;
  setBuffering: (on: boolean) => void;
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
  isBuffering: false,

  tickIntro: (deltaSec) => {
    const state = get();
    if (state.status !== 'PLAYING') return;
    const clampedDt = Math.max(0, Math.min(0.08, deltaSec));
    const nextElapsed = state.elapsedSec + clampedDt;
    if (nextElapsed >= CINEMATIC_TOTAL_DURATION) {
      get().completeIntro();
      return;
    }
    set({ elapsedSec: nextElapsed });
  },

  setElapsedSec: (sec) => {
    const clamped = Math.max(0, Math.min(CINEMATIC_TOTAL_DURATION, sec));
    set({ elapsedSec: clamped });
  },

  setBuffering: (on) => {
    if (get().isBuffering !== on) set({ isBuffering: on });
  },

  skipIntro: () => {
    if (get().status !== 'PLAYING') return;
    fireRuntimeState.reset();
    const sim = useSimulationStore.getState();
    sim.resetSimulation(true);
    sim.requestCameraFocus(DEFAULT_CAMERA_POSITION, DEFAULT_CAMERA_TARGET);
    set({
      status: 'SKIPPED',
      elapsedSec: CINEMATIC_TOTAL_DURATION,
      hasCompletedOnce: true,
    });
  },

  completeIntro: () => {
    if (get().status !== 'PLAYING') return;
    fireRuntimeState.reset();
    const sim = useSimulationStore.getState();
    sim.resetSimulation(true);
    sim.requestCameraFocus(DEFAULT_CAMERA_POSITION, DEFAULT_CAMERA_TARGET);
    set({
      status: 'COMPLETED',
      elapsedSec: CINEMATIC_TOTAL_DURATION,
      hasCompletedOnce: true,
    });
  },

  replayIntro: () => {
    fireRuntimeState.reset();
    const sim = useSimulationStore.getState();
    if (sim.isRunning || sim.hasStarted || sim.metrics.activeBurningCount > 0 || sim.metrics.burnedCount > 0) {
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
