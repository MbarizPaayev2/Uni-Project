'use client';

import { useEffect, useRef } from 'react';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import type {
  WorkerInMessage,
  WorkerOutMessage,
  WorkerStatus,
  WorkerSyncCinematicMessage,
} from '@/types';

export interface SimWorkerDebugHandle {
  getStatus: () => {
    workerStatus: WorkerStatus;
    workerError: string | null;
    retryCount: number;
    workerGeneration: number;
    runEpoch: number;
    isRunning: boolean;
    isPaused: boolean;
  };
  simulateCrash: (message?: string) => {
    workerStatus: WorkerStatus;
    retryCount: number;
    workerGeneration: number;
  };
  retryWorker: () => void;
}

declare global {
  interface Window {
    __SIM_WORKER_DEBUG__?: SimWorkerDebugHandle;
  }
}

function isValidWorkerOutMessage(data: unknown): data is WorkerOutMessage {
  if (!data || typeof data !== 'object') return false;
  const msg = data as Partial<WorkerOutMessage>;
  if (typeof msg.requestId !== 'number' || typeof msg.epoch !== 'number') {
    return false;
  }
  if (msg.type === 'TICK_RESULT') {
    return (
      Array.isArray((msg as { changed?: unknown }).changed) &&
      Array.isArray((msg as { compactChanges?: unknown }).compactChanges) &&
      Array.isArray((msg as { clusters?: unknown }).clusters) &&
      Boolean((msg as { metrics?: unknown }).metrics)
    );
  }
  if (msg.type === 'WORKER_ERROR') {
    return typeof (msg as { message?: unknown }).message === 'string';
  }
  return false;
}

/**
 * Manages the Phase 5 simulation Web Worker lifecycle.
 * - Single Worker instance created on mount with clean disposal on unmount.
 * - Handles INIT, IGNITE, RESET, and interval-paced TICK dispatches.
 * - Routes typed compact diffs to `fireRuntimeState` outside React + metrics to Zustand.
 */
export function useSimulationWorker() {
  const workerRef = useRef<Worker | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inFlightTickRef = useRef<boolean>(false);
  const requestIdRef = useRef<number>(0);
  const tickRequestIdsRef = useRef<Set<number>>(new Set());
  const prevEpochRef = useRef<number>(0);
  const wasActivelySteppingRef = useRef<boolean>(false);

  const isRunning = useSimulationStore((s) => s.isRunning);
  const isPaused = useSimulationStore((s) => s.isPaused);
  const tickRate = useSimulationStore((s) => s.tickRate);
  const runEpoch = useSimulationStore((s) => s.runEpoch);
  const ignitionNonce = useSimulationStore((s) => s.ignitionNonce);
  const toolOpNonce = useSimulationStore((s) => s.toolOpNonce);
  const workerStatus = useSimulationStore((s) => s.workerStatus);
  const workerError = useSimulationStore((s) => s.workerError);
  const workerGeneration = useSimulationStore((s) => s.workerGeneration);
  const pendingCinematicSync = useSimulationStore((s) => s.pendingCinematicSync);

  const nextRequestId = () => {
    requestIdRef.current += 1;
    return requestIdRef.current;
  };

  const triggerWorkerFailure = (reason: string) => {
    inFlightTickRef.current = false;
    const store = useSimulationStore.getState();
    if (store.workerStatus === 'error') {
      return;
    }
    const recovered = store.attemptWorkerRecovery();
    if (!recovered) {
      store.setWorkerStatus('error', reason);
      store.pauseSimulation();
    }
  };

  // Expose safe client-side debug & QA crash simulation handle
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const debugHandle: SimWorkerDebugHandle = {
      getStatus: () => {
        const s = useSimulationStore.getState();
        return {
          workerStatus: s.workerStatus,
          workerError: s.workerError,
          retryCount: s.workerRetryCount,
          workerGeneration: s.workerGeneration,
          runEpoch: s.runEpoch,
          isRunning: s.isRunning,
          isPaused: s.isPaused,
        };
      },
      simulateCrash: (message = 'Simulated worker crash (QA debug)') => {
        triggerWorkerFailure(message);
        const s = useSimulationStore.getState();
        return {
          workerStatus: s.workerStatus,
          retryCount: s.workerRetryCount,
          workerGeneration: s.workerGeneration,
        };
      },
      retryWorker: () => {
        useSimulationStore.getState().retryWorker();
      },
    };
    window.__SIM_WORKER_DEBUG__ = debugHandle;
    return () => {
      if (window.__SIM_WORKER_DEBUG__ === debugHandle) {
        delete window.__SIM_WORKER_DEBUG__;
      }
    };
  }, []);

  // Mount & terminate Worker (recreated cleanly on workerGeneration recovery/retry)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      useSimulationStore
        .getState()
        .setWorkerStatus('error', 'Web Worker is not supported in this browser.');
      return;
    }

    let disposed = false;
    const worker = new Worker(
      new URL('../workers/simulation.worker.ts', import.meta.url)
    );
    workerRef.current = worker;
    inFlightTickRef.current = false;
    const tickIds = tickRequestIdsRef.current;
    tickIds.clear();

    const stateOnMount = useSimulationStore.getState();
    prevEpochRef.current = stateOnMount.runEpoch;
    stateOnMount.setWorkerStatus('ready', null);

    // Initialize worker terrain & initial origins cleanly
    const initId = nextRequestId();
    const initPayload: WorkerInMessage = {
      type: 'INIT',
      requestId: initId,
      epoch: stateOnMount.runEpoch,
      seed: stateOnMount.seed,
      params: stateOnMount.params,
      origins: stateOnMount.grid.fireOrigins,
      initialFirebreaks: stateOnMount.initialFirebreaks,
    };
    worker.postMessage(initPayload);

    const handleMessage = (event: MessageEvent<unknown>) => {
      if (disposed) return;
      const msg = event.data;
      if (!isValidWorkerOutMessage(msg)) {
        inFlightTickRef.current = false;
        return;
      }

      const store = useSimulationStore.getState();
      if (msg.epoch !== store.runEpoch) {
        tickRequestIdsRef.current.delete(msg.requestId);
        return;
      }

      const wasTick = tickRequestIdsRef.current.delete(msg.requestId);
      if (wasTick) {
        inFlightTickRef.current = false;
      }

      if (msg.type === 'WORKER_ERROR') {
        disposed = true;
        triggerWorkerFailure(msg.message);
        return;
      }

      // Discard late tick payloads only when simulation stopped/reset;
      // apply current-epoch in-flight ticks while paused so no cell updates are lost.
      if (wasTick && !store.isRunning) {
        return;
      }

      store.applyWorkerResult(
        msg.changed,
        msg.compactChanges,
        msg.clusters,
        msg.metrics,
        msg.epoch,
        wasTick,
        msg.overlayChanges,
        msg.effectSummary
      );
    };

    const handleError = (event: ErrorEvent) => {
      if (disposed) return;
      disposed = true;
      triggerWorkerFailure(
        event.message || 'Simulation worker runtime failure.'
      );
    };

    const handleMessageError = () => {
      if (disposed) return;
      disposed = true;
      triggerWorkerFailure('Failed to deserialize worker message.');
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);
    worker.addEventListener('messageerror', handleMessageError);

    return () => {
      disposed = true;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      worker.removeEventListener('messageerror', handleMessageError);
      worker.terminate();
      workerRef.current = null;
      inFlightTickRef.current = false;
      tickIds.clear();
      fireRuntimeState.reset();
      useSimulationStore.getState().setWorkerStatus('idle', null);
    };
  }, [workerGeneration]);

  // Reset worker cleanly when runEpoch advances
  useEffect(() => {
    if (runEpoch === prevEpochRef.current) return;
    prevEpochRef.current = runEpoch;
    inFlightTickRef.current = false;
    const tickIds = tickRequestIdsRef.current;
    tickIds.clear();

    const worker = workerRef.current;
    if (!worker) return;

    const state = useSimulationStore.getState();
    const resetMsg: WorkerInMessage = {
      type: 'RESET',
      requestId: nextRequestId(),
      epoch: state.runEpoch,
      seed: state.seed,
      params: state.params,
      origins: state.grid.fireOrigins,
      initialFirebreaks: state.initialFirebreaks,
    };
    worker.postMessage(resetMsg);
  }, [runEpoch]);

  // Flush emergency response tool commands (Water Suppression / Firebreak) to worker
  useEffect(() => {
    const worker = workerRef.current;
    if (!worker) return;
    const state = useSimulationStore.getState();
    const ops = state.drainPendingToolOps();
    if (ops.length === 0) return;

    for (const op of ops) {
      if (op.type === 'WATER_SUPPRESS') {
        const msg: WorkerInMessage = {
          type: 'WATER_SUPPRESS',
          requestId: nextRequestId(),
          epoch: state.runEpoch,
          col: op.col,
          row: op.row,
          radiusCells: op.radiusCells,
          strength: op.strength,
        };
        worker.postMessage(msg);
      } else if (op.type === 'PLACE_FIREBREAK') {
        const msg: WorkerInMessage = {
          type: 'PLACE_FIREBREAK',
          requestId: nextRequestId(),
          epoch: state.runEpoch,
          cells: op.cells,
        };
        worker.postMessage(msg);
      }
    }
  }, [toolOpNonce]);

  // Flush interactive click-to-ignite requests cleanly to the worker
  useEffect(() => {
    const worker = workerRef.current;
    if (!worker) return;
    const state = useSimulationStore.getState();
    const queue = state.drainPendingIgnitions();
    if (queue.length === 0) return;

    for (const item of queue) {
      const msg: WorkerInMessage = {
        type: 'IGNITE',
        requestId: nextRequestId(),
        epoch: state.runEpoch,
        col: item.col,
        row: item.row,
        radiusCells: item.radiusCells,
      };
      worker.postMessage(msg);
    }
  }, [ignitionNonce]);

  // Flush pending cinematic seek/catch-up sync requests to the worker
  useEffect(() => {
    if (!pendingCinematicSync) return;
    const worker = workerRef.current;
    if (!worker || workerStatus === 'error') return;

    const state = useSimulationStore.getState();
    const pending = state.pendingCinematicSync;
    if (!pending) return;

    state.clearPendingCinematicSync();

    const msg: WorkerSyncCinematicMessage = {
      type: 'SYNC_CINEMATIC',
      requestId: nextRequestId(),
      epoch: state.runEpoch,
      payload: {
        tSec: pending.tSec,
      },
    };

    try {
      worker.postMessage(msg);
    } catch (err) {
      triggerWorkerFailure(
        err instanceof Error ? err.message : 'Failed to post cinematic sync.'
      );
    }
  }, [pendingCinematicSync, workerGeneration, workerStatus]);

  // Manage simulation tick interval
  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (!isRunning || isPaused) {
      inFlightTickRef.current = false;
      wasActivelySteppingRef.current = false;
      return;
    }

    const justResumedOrStarted = !wasActivelySteppingRef.current;
    wasActivelySteppingRef.current = true;

    const dispatchTick = () => {
      const worker = workerRef.current;
      if (!worker || inFlightTickRef.current) return;

      const state = useSimulationStore.getState();
      if (!state.isRunning || state.isPaused || state.workerStatus === 'error') {
        return;
      }

      const reqId = nextRequestId();
      tickRequestIdsRef.current.add(reqId);
      inFlightTickRef.current = true;

      // Simulation physics step calibrated consistently around 0.55s per base tick;
      // faster tickRate produces smoother, more responsive propagation visually.
      const payload: WorkerInMessage = {
        type: 'TICK',
        requestId: reqId,
        epoch: state.runEpoch,
        dtSeconds: 0.55,
        params: state.params,
      };

      try {
        worker.postMessage(payload);
      } catch (err) {
        tickRequestIdsRef.current.delete(reqId);
        triggerWorkerFailure(
          err instanceof Error ? err.message : 'Failed to post worker tick.'
        );
      }
    };

    // Run first tick promptly ONLY on start/resume transition (not on speed knob tweaks)
    const immediateTimer = justResumedOrStarted
      ? setTimeout(dispatchTick, Math.min(180, tickRate))
      : null;
    intervalRef.current = setInterval(dispatchTick, tickRate);

    return () => {
      if (immediateTimer) clearTimeout(immediateTimer);
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isRunning, isPaused, tickRate, workerGeneration]);

  return { workerStatus, workerError };
}
