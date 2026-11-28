'use client';

import { useEffect } from 'react';
import { useScenarioStore } from '@/store/scenarioStore';
import { useSimulationStore } from '@/store/simulationStore';

/**
 * Synchronizes the Phase 6 scenario engine directly with authoritative
 * Web Worker fire simulation ticks. Freezes automatically on PAUSED/IDLE.
 */
export function useScenarioRunner() {
  const scenarioPhase = useScenarioStore((s) => s.phase);
  const tickCount = useSimulationStore((s) => s.tickCount);
  const effectSeq = useSimulationStore((s) => s.lastEffectSummary.seq);

  useEffect(() => {
    if (scenarioPhase !== 'ACTIVE' && scenarioPhase !== 'OBJECTIVE_COMPLETED') {
      return;
    }
    useScenarioStore.getState().syncFromSimulationTick();
  }, [scenarioPhase, tickCount, effectSeq]);
}
