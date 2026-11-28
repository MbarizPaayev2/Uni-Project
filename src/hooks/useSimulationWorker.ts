'use client';

import { useEffect, useRef } from 'react';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import type { WorkerInMessage, WorkerOutMessage } from '@/types';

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

  const nextRequestId = () => {
    requestIdRef.current += 1;
    return requestIdRef.current;
  };

  // Mount & terminate Worker once
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      useSimulationStore
        .getState()
        .setWorkerStatus('error', 'Web Worker is not supported in this browser.');
      return;
    }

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
        store.setWorkerStatus('error', msg.message);
        store.pauseSimulation();
        return;
      }

      // Discard late tick payloads if paused or stopped while in flight
      if (wasTick && (!store.isRunning || store.isPaused)) {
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
      inFlightTickRef.current = false;
      const store = useSimulationStore.getState();
      store.setWorkerStatus(
        'error',
        event.message || 'Simulation worker runtime failure.'
      );
      store.pauseSimulation();
    };

    const handleMessageError = () => {
      inFlightTickRef.current = false;
      const store = useSimulationStore.getState();
      store.setWorkerStatus('error', 'Failed to deserialize worker message.');
      store.pauseSimulation();
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);
    worker.addEventListener('messageerror', handleMessageError);

    return () => {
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
  }, []);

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
        inFlightTickRef.current = false;
        tickRequestIdsRef.current.delete(reqId);
        state.setWorkerStatus(
          'error',
          err instanceof Error ? err.message : 'Failed to post worker tick.'
        );
        state.pauseSimulation();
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
  }, [isRunning, isPaused, tickRate]);

  return { workerStatus, workerError };
}
