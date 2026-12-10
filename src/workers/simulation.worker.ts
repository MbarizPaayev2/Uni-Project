// ============================================================
// Web Worker — Phase 5 Forest Fire Simulation Engine Runner
// Executes deterministic typed-array fire propagation off main thread.
// Emits ONLY dirty compact diffs + spatial fire clusters + scalar metrics.
// ============================================================

import { worldToGrid } from '@/lib/worldGrid';
import { FireSimulationEngine } from '@/simulation/fireEngine';
import type {
  SimulationParams,
  WorkerInMessage,
  WorkerOutMessage,
  WorkerSyncCinematicMessage,
} from '@/types';

/** Deterministic cinematic wildfire configuration matching `src/r3f/cinematic/realFireSync.ts` */
const CINEMATIC_SIM_SEED = 20261202;
const CINEMATIC_EMBER_WORLD = { x: 8.4, z: 89.2 };
const CINEMATIC_FIRE_PARAMS: SimulationParams = {
  windSpeed: 20,
  windDirection: 340,
  temperature: 32,
  humidity: 32,
  vegetationDensity: 'medium',
  fuelMoisture: 14,
  slopeAngle: 14,
  interventionLevel: 0,
};

type ExtendedWorkerInMessage = WorkerInMessage;
type ExtendedWorkerOutMessage = WorkerOutMessage;

interface WorkerScope {
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<unknown>) => void
  ) => void;
  postMessage: (message: ExtendedWorkerOutMessage) => void;
}

const workerScope = self as unknown as WorkerScope;
const engine = new FireSimulationEngine();

function isValidWorkerInMessage(data: unknown): data is ExtendedWorkerInMessage {
  if (!data || typeof data !== 'object') return false;
  const msg = data as Partial<ExtendedWorkerInMessage>;

  if (
    typeof msg.requestId !== 'number' ||
    !Number.isFinite(msg.requestId) ||
    typeof msg.epoch !== 'number' ||
    !Number.isFinite(msg.epoch)
  ) {
    return false;
  }

  switch (msg.type) {
    case 'INIT':
    case 'RESET':
      return Boolean(msg.params && typeof msg.params === 'object');
    case 'IGNITE':
      return (
        typeof msg.col === 'number' &&
        Number.isFinite(msg.col) &&
        typeof msg.row === 'number' &&
        Number.isFinite(msg.row)
      );
    case 'WATER_SUPPRESS':
      return (
        typeof msg.col === 'number' &&
        Number.isFinite(msg.col) &&
        typeof msg.row === 'number' &&
        Number.isFinite(msg.row)
      );
    case 'PLACE_FIREBREAK':
      return Array.isArray((msg as { cells?: unknown }).cells);
    case 'TICK':
      return Boolean(msg.params && typeof msg.params === 'object');
    case 'SYNC_CINEMATIC': {
      const syncMsg = msg as Partial<WorkerSyncCinematicMessage>;
      const tVal = syncMsg.payload?.tSec ?? syncMsg.payload?.timeSec;
      return typeof tVal === 'number' && Number.isFinite(tVal);
    }
    default:
      return false;
  }
}

workerScope.addEventListener('message', (event: MessageEvent<unknown>) => {
  const data = event.data;

  if (!isValidWorkerInMessage(data)) {
    const fallbackReqId =
      data && typeof data === 'object' && 'requestId' in data && typeof data.requestId === 'number'
        ? data.requestId
        : -1;
    const fallbackEpoch =
      data && typeof data === 'object' && 'epoch' in data && typeof data.epoch === 'number'
        ? data.epoch
        : -1;
    workerScope.postMessage({
      type: 'WORKER_ERROR',
      requestId: fallbackReqId,
      epoch: fallbackEpoch,
      message: 'Invalid simulation worker message payload.',
    });
    return;
  }

  try {
    if (data.type === 'INIT') {
      const diffs = engine.reset(data.seed, data.origins, data.initialFirebreaks);
      const res = engine.buildStepResult(diffs);
      workerScope.postMessage({
        type: 'TICK_RESULT',
        requestId: data.requestId,
        epoch: data.epoch,
        ...res,
      });
      return;
    }

    if (data.type === 'RESET') {
      const diffs = engine.reset(data.seed, data.origins ?? [], data.initialFirebreaks);
      const res = engine.buildStepResult(diffs);
      workerScope.postMessage({
        type: 'TICK_RESULT',
        requestId: data.requestId,
        epoch: data.epoch,
        ...res,
      });
      return;
    }

    if (data.type === 'IGNITE') {
      const diffs = engine.igniteCell(data.col, data.row, data.radiusCells ?? 1);
      const res = engine.buildStepResult(diffs);
      workerScope.postMessage({
        type: 'TICK_RESULT',
        requestId: data.requestId,
        epoch: data.epoch,
        ...res,
      });
      return;
    }

    if (data.type === 'WATER_SUPPRESS') {
      const res = engine.applyWaterSuppression(
        data.col,
        data.row,
        data.radiusCells,
        data.strength
      );
      workerScope.postMessage({
        type: 'TICK_RESULT',
        requestId: data.requestId,
        epoch: data.epoch,
        ...res,
      });
      return;
    }

    if (data.type === 'PLACE_FIREBREAK') {
      const res = engine.applyFirebreakCells(data.cells);
      workerScope.postMessage({
        type: 'TICK_RESULT',
        requestId: data.requestId,
        epoch: data.epoch,
        ...res,
      });
      return;
    }

    if (data.type === 'TICK') {
      const res = engine.step(data.dtSeconds ?? 0.5, data.params);
      workerScope.postMessage({
        type: 'TICK_RESULT',
        requestId: data.requestId,
        epoch: data.epoch,
        ...res,
      });
      return;
    }

    if (data.type === 'SYNC_CINEMATIC') {
      const payload = data.payload;
      const rawT = payload.tSec ?? payload.timeSec ?? 0;
      const tSec = Math.max(0, Number.isFinite(rawT) ? rawT : 0);
      const seed = payload.seed ?? CINEMATIC_SIM_SEED;
      const params = payload.params ?? CINEMATIC_FIRE_PARAMS;
      const defaultOriginGrid = worldToGrid(
        CINEMATIC_EMBER_WORLD.x,
        CINEMATIC_EMBER_WORLD.z
      );
      const origin = payload.origin ?? {
        col: defaultOriginGrid.col,
        row: defaultOriginGrid.row,
      };

      const staleBaseline = engine.captureDirtySyncIndices();

      if (tSec < 105.5) {
        engine.reset(seed, [], []);
      } else {
        engine.reset(seed, [{ x: origin.col, y: origin.row }], []);
        let lastRes = engine.buildStepResult();

        const fireEnd = Math.min(176.5, tSec);
        const totalTicks = Math.max(
          1,
          Math.min(90, Math.floor((fireEnd - 105.5) * 1.05))
        );

        const heliDropTick = Math.floor((162.5 - 105.5) * 1.05);
        const hoseStartTick = Math.floor((168.0 - 105.5) * 1.05);

        for (let k = 1; k <= totalTicks; k++) {
          lastRes = engine.step(0.5, params);

          if (
            k === heliDropTick ||
            k === heliDropTick + 4 ||
            k === heliDropTick + 8
          ) {
            const target = lastRes.clusters[0];
            if (target) {
              const tg = worldToGrid(target.worldX, target.worldZ);
              lastRes = engine.applyWaterSuppression(tg.col, tg.row, 5, 0.92);
            }
          }

          if (k >= hoseStartTick && k % 3 === 0) {
            for (const c of lastRes.clusters.slice(0, 3)) {
              const cg = worldToGrid(c.worldX, c.worldZ);
              lastRes = engine.applyWaterSuppression(cg.col, cg.row, 4, 0.85);
            }
          }
        }

        if (tSec >= 175.8) {
          for (let pass = 0; pass < 3; pass++) {
            for (const c of lastRes.clusters) {
              const cg = worldToGrid(c.worldX, c.worldZ);
              lastRes = engine.applyWaterSuppression(cg.col, cg.row, 6, 1.0);
            }
          }
        }
      }

      engine.markFullSnapshotDirty(staleBaseline);
      const snapshotRes = engine.buildStepResult();
      workerScope.postMessage({
        type: 'TICK_RESULT',
        requestId: data.requestId,
        epoch: data.epoch,
        isSyncSnapshot: true,
        ...snapshotRes,
      });
    }
  } catch (err) {
    workerScope.postMessage({
      type: 'WORKER_ERROR',
      requestId: data.requestId,
      epoch: data.epoch,
      message:
        err instanceof Error ? err.message : 'Unknown simulation worker error',
    });
  }
});
