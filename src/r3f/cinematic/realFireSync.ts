// ============================================================
// Real Fire Simulation Synchronizer for THE LAST EMBER Cinematic
// Drives the ACTUAL Web Worker / FireSimulationEngine cellular propagation
// in Acts 4-7 so fire spread, charred forest, smoke, embers, and helicopter/
// hose water suppression reflect genuine simulation physics rather than
// prerecorded illusions.
// ============================================================

import { worldToGrid } from '@/lib/worldGrid';
import { FireSimulationEngine } from '@/simulation/fireEngine';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import type { SimulationParams } from '@/types';
import { EMBER_LANDING_POS } from './timeline';

export const CINEMATIC_SIM_SEED = 20261202;

export const CINEMATIC_FIRE_PARAMS: SimulationParams = {
  windSpeed: 20,
  windDirection: 340, // NNW blow pushing fire uphill away from BOTH picnic clearing and NE Mountain Station
  temperature: 32,
  humidity: 32,
  vegetationDensity: 'medium',
  fuelMoisture: 14,
  slopeAngle: 14,
  interventionLevel: 0,
};

export function getCinematicIgnitionCell(): { col: number; row: number } {
  const g = worldToGrid(EMBER_LANDING_POS[0], EMBER_LANDING_POS[2]);
  return { col: g.col, row: g.row };
}

/**
 * Triggers the real simulation Web Worker from Act 4 touchdown onward.
 */
export function startLiveCinematicFire(): void {
  const origin = getCinematicIgnitionCell();
  const store = useSimulationStore.getState();
  store.launchScenarioRun({
    seed: CINEMATIC_SIM_SEED,
    params: CINEMATIC_FIRE_PARAMS,
    origins: [{ col: origin.col, row: origin.row, radiusCells: 1 }],
    autoStart: true,
  });
  // Match scrubRealSimulationToTime (~1.05 ticks/sec) so cinematic fire burns a realistic ~8-14 ha scar framed by living forest
  store.setTickRate(950);
}

/**
 * Resets both runtime 3D fire buffers and simulation store cleanly before
 * entering interactive platform or restarting intro.
 */
export function resetCinematicFireSync(): void {
  fireRuntimeState.reset();
  const sim = useSimulationStore.getState();
  if (sim.isRunning || sim.hasStarted || sim.metrics.activeBurningCount > 0 || sim.metrics.burnedCount > 0) {
    sim.resetSimulation(true);
  }
}

/**
 * Deterministic catch-up helper when scrubbing via `cinematic:seek`:
 * Executes genuine `FireSimulationEngine` steps matching elapsed wildfire time [100s..200s]
 * and dispatches helicopter / ground hose water suppression events in Act 6.
 */
export function scrubRealSimulationToTime(tSec: number): void {
  const sim = useSimulationStore.getState();

  if (tSec < 105.5) {
    fireRuntimeState.reset();
    if (
      sim.isRunning ||
      sim.hasStarted ||
      sim.isPaused ||
      sim.metrics.activeBurningCount > 0 ||
      sim.metrics.burnedCount > 0 ||
      sim.metrics.isCompleted
    ) {
      sim.resetSimulation(true);
    }
    useSimulationStore.getState().requestCinematicFireSync(tSec);
    return;
  }

  const origin = getCinematicIgnitionCell();
  const shouldKeepLive = tSec < 176.5;

  // Ensure store + worker run with exact cinematic seed/params and deterministic live tickRate
  sim.launchScenarioRun({
    seed: CINEMATIC_SIM_SEED,
    params: CINEMATIC_FIRE_PARAMS,
    origins: [{ col: origin.col, row: origin.row, radiusCells: 1 }],
    autoStart: shouldKeepLive,
    tickRate: 950,
  });

  fireRuntimeState.reset();

  const engine = new FireSimulationEngine();
  const initDiffs = engine.reset(CINEMATIC_SIM_SEED, [{ x: origin.col, y: origin.row }], []);
  const initRes = engine.buildStepResult(initDiffs);
  fireRuntimeState.applyWorkerUpdate(
    initRes.compactChanges,
    initRes.clusters,
    initRes.overlayChanges
  );

  // Compute simulated ticks (0.5s sim per tick; ~1.05 ticks/real sec across [105.5..176.5s])
  const fireEnd = Math.min(176.5, tSec);
  const totalTicks = Math.max(1, Math.min(90, Math.floor((fireEnd - 105.5) * 1.05)));

  const heliDropTick = Math.floor((162.5 - 105.5) * 1.05);
  const hoseStartTick = Math.floor((168.0 - 105.5) * 1.05);
  let lastRes = initRes;

  for (let k = 1; k <= totalTicks; k++) {
    lastRes = engine.step(0.5, CINEMATIC_FIRE_PARAMS);
    fireRuntimeState.applyWorkerUpdate(
      lastRes.compactChanges,
      lastRes.clusters,
      lastRes.overlayChanges
    );

    if (k === heliDropTick || k === heliDropTick + 4 || k === heliDropTick + 8) {
      const target = lastRes.clusters[0];
      if (target) {
        const tg = worldToGrid(target.worldX, target.worldZ);
        const wRes = engine.applyWaterSuppression(tg.col, tg.row, 5, 0.92);
        fireRuntimeState.applyWorkerUpdate(wRes.compactChanges, wRes.clusters, wRes.overlayChanges);
        lastRes = wRes;
      }
    }

    if (k >= hoseStartTick && k % 3 === 0) {
      for (const c of lastRes.clusters.slice(0, 3)) {
        const cg = worldToGrid(c.worldX, c.worldZ);
        const hRes = engine.applyWaterSuppression(cg.col, cg.row, 4, 0.85);
        fireRuntimeState.applyWorkerUpdate(hRes.compactChanges, hRes.clusters, hRes.overlayChanges);
        lastRes = hRes;
      }
    }
  }

  // After Act 6 (t >= 176s Aftermath mop-up), suppress remaining active hotspots so charred ruins smolder
  if (tSec >= 175.8) {
    for (let pass = 0; pass < 3; pass++) {
      for (const c of lastRes.clusters) {
        const cg = worldToGrid(c.worldX, c.worldZ);
        const cleanRes = engine.applyWaterSuppression(cg.col, cg.row, 6, 1.0);
        fireRuntimeState.applyWorkerUpdate(cleanRes.compactChanges, cleanRes.clusters, cleanRes.overlayChanges);
        lastRes = cleanRes;
      }
    }
  }

  // Push immediate metrics snapshot + synchronize off-thread Web Worker so live spread resumes seamlessly
  const updatedSim = useSimulationStore.getState();
  updatedSim.applyWorkerResult([], [], lastRes.clusters, lastRes.metrics, updatedSim.runEpoch, false);
  updatedSim.requestCinematicFireSync(tSec);
}
