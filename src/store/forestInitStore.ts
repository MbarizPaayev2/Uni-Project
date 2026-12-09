// ============================================================
// Forest Environment Preparation & Incremental Hydration Store
// Strictly separated from cinematicStore playback state.
// Lifecycle: idle -> preparing -> rendering -> ready | error
// ============================================================

import { create } from 'zustand';

export type ForestInitPhase = 'idle' | 'preparing' | 'rendering' | 'ready' | 'error';

export type ForestSubsystemKey =
  | 'envReady'
  | 'terrainReady'
  | 'terrainGpuReady'
  | 'texturesReady'
  | 'treesReady'
  | 'treesGpuReady'
  | 'propsReady'
  | 'propsGpuReady'
  | 'understoryReady'
  | 'understoryGpuReady';

interface ForestInitState {
  phase: ForestInitPhase;
  progressPct: number;
  stageLabelAz: string;
  error: string | null;
  generationId: number;
  usedFallback: boolean;
  envReady: boolean;
  terrainReady: boolean;
  terrainGpuReady: boolean;
  texturesReady: boolean;
  treesReady: boolean;
  treesGpuReady: boolean;
  propsReady: boolean;
  propsGpuReady: boolean;
  understoryReady: boolean;
  understoryGpuReady: boolean;

  setProgress: (phase: ForestInitPhase, progressPct: number, stageLabelAz: string) => void;
  markSubsystemReady: (key: ForestSubsystemKey) => void;
  setUsedFallback: (used: boolean) => void;
  setError: (message: string) => void;
  retry: () => void;
  resetForTests: () => void;
}

export const useForestInitStore = create<ForestInitState>((set) => ({
  phase: 'idle',
  progressPct: 0,
  stageLabelAz: 'Meşə mühiti hazırlanır...',
  error: null,
  generationId: 1,
  usedFallback: false,
  envReady: false,
  terrainReady: false,
  terrainGpuReady: false,
  texturesReady: false,
  treesReady: false,
  treesGpuReady: false,
  propsReady: false,
  propsGpuReady: false,
  understoryReady: false,
  understoryGpuReady: false,

  setProgress: (phase, progressPct, stageLabelAz) =>
    set({
      phase,
      progressPct: Math.max(0, Math.min(100, Math.round(progressPct))),
      stageLabelAz,
      error: phase === 'error' ? undefined : null,
    }),

  markSubsystemReady: (key) => set({ [key]: true }),

  setUsedFallback: (used) => set({ usedFallback: used }),

  setError: (message) =>
    set({
      phase: 'error',
      error: message,
      stageLabelAz: 'Meşə mühiti hazırlanmasında xəta baş verdi',
    }),

  retry: () =>
    set((s) => ({
      phase: 'idle',
      progressPct: 0,
      stageLabelAz: 'Meşə mühiti yenidən hazırlanır...',
      error: null,
      generationId: s.generationId + 1,
    })),

  resetForTests: () =>
    set((s) => ({
      phase: 'idle',
      progressPct: 0,
      stageLabelAz: 'Meşə mühiti hazırlanır...',
      error: null,
      generationId: s.generationId + 1,
      usedFallback: false,
      envReady: false,
      terrainReady: false,
      terrainGpuReady: false,
      texturesReady: false,
      treesReady: false,
      treesGpuReady: false,
      propsReady: false,
      propsGpuReady: false,
      understoryReady: false,
      understoryGpuReady: false,
    })),
}));
