// ============================================================
// Web Worker — Phase 5 Forest Fire Simulation Engine Runner
// Executes deterministic typed-array fire propagation off main thread.
// Emits ONLY dirty compact diffs + spatial fire clusters + scalar metrics.
// ============================================================

import { FireSimulationEngine } from '@/simulation/fireEngine';
import type { WorkerInMessage, WorkerOutMessage } from '@/types';

interface WorkerScope {
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<unknown>) => void
  ) => void;
  postMessage: (message: WorkerOutMessage) => void;
}

const workerScope = self as unknown as WorkerScope;
const engine = new FireSimulationEngine();

function isValidWorkerInMessage(data: unknown): data is WorkerInMessage {
  if (!data || typeof data !== 'object') return false;
  const msg = data as Partial<WorkerInMessage>;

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
