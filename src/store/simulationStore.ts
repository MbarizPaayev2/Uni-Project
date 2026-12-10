import { create } from 'zustand';
import { DEFAULT_IGNITION_ORIGIN } from '@/simulation/fireEngine';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import type {
  CellDiff,
  CompactCellDiff,
  CompactOverlayDiff,
  FireClusterSummary,
  QualityPreset,
  SimulationLifecycleStatus,
  SimulationMetrics,
  SimulationParams,
  SimulationState,
  WorkerStatus,
} from '@/types';

// ─── Grid Constants (Canonical: 100×100 = 2km×2km) ─────────────
export const GRID_SIZE = 100;

let cinematicSyncSeq = 0;

// ─── Default Values ───────────────────────────────────────────
const DEFAULT_PARAMS: SimulationParams = {
  windSpeed: 16,
  windDirection: 42, // NNE azimuth (toward forested mountain slopes)
  temperature: 31,
  humidity: 28,
  vegetationDensity: 'medium',
  fuelMoisture: 12,
  slopeAngle: 10,
  interventionLevel: 0,
};

const EMPTY_METRICS: SimulationMetrics = {
  activeBurningCount: 0,
  burnedCount: 0,
  scorchedCount: 0,
  atRiskCount: 0,
  meanIntensity: 0,
  peakIntensity: 0,
  intensityLevel: 'LOW',
  elapsedSimSeconds: 0,
  areaBurnedHectares: 0,
  isCompleted: false,
};

const createEmptyGrid = (): SimulationState['grid'] => ({
  cells: Array.from({ length: GRID_SIZE }, () =>
    Array<'healthy'>(GRID_SIZE).fill('healthy')
  ),
  fireOrigins: [],
});

export interface PendingIgnitionRequest {
  col: number;
  row: number;
  radiusCells: number;
}

export type PendingToolOperation =
  | {
      type: 'WATER_SUPPRESS';
      col: number;
      row: number;
      radiusCells: number;
      strength: number;
    }
  | {
      type: 'PLACE_FIREBREAK';
      cells: Array<{ col: number; row: number }>;
    };

export interface CameraFocusTarget {
  position: [number, number, number];
  target: [number, number, number];
  nonce: number;
}

// ─── Store Interface ──────────────────────────────────────────
interface SimulationStore extends SimulationState {
  // Lifecycle / Worker Sync Metadata
  runEpoch: number;
  seed: number;
  lifecycleStatus: SimulationLifecycleStatus;
  metrics: SimulationMetrics;
  lastChanged: CellDiff[];
  workerStatus: WorkerStatus;
  workerError: string | null;
  workerGeneration: number;
  workerRetryCount: number;
  pendingCinematicSync: { tSec: number; nonce: number } | null;

  // Interactive 3D Ignition & Response Tool Queues
  ignitionMode: boolean;
  ignitionNonce: number;
  pendingIgnitions: PendingIgnitionRequest[];
  toolOpNonce: number;
  pendingToolOps: PendingToolOperation[];
  initialFirebreaks: Array<{ col: number; row: number }>;
  cameraFocus: CameraFocusTarget | null;
  lastEffectSummary: {
    seq: number;
    suppressedCells: number;
    extinguishedCells: number;
    firebreakCellsPlaced: number;
  };

  // Param setters
  setParam: <K extends keyof SimulationParams>(
    key: K,
    value: SimulationParams[K]
  ) => void;
  setParams: (params: Partial<SimulationParams>) => void;
  setSeed: (seed: number) => void;

  // Interactive Ignition & Tool Controls
  setIgnitionMode: (enabled: boolean) => void;
  igniteAtCell: (col: number, row: number, radiusCells?: number, autoStart?: boolean) => void;
  drainPendingIgnitions: () => PendingIgnitionRequest[];
  enqueueWaterSuppress: (col: number, row: number, radiusCells: number, strength: number) => void;
  enqueueFirebreak: (cells: Array<{ col: number; row: number }>) => void;
  drainPendingToolOps: () => PendingToolOperation[];
  launchScenarioRun: (config: {
    seed: number;
    params: SimulationParams;
    origins: Array<{ col: number; row: number; radiusCells?: number }>;
    initialFirebreaks?: Array<{ col: number; row: number }>;
    autoStart?: boolean;
    tickRate?: number;
  }) => void;
  requestCameraFocus: (
    position: [number, number, number],
    target: [number, number, number]
  ) => void;
  requestCinematicFireSync: (tSec: number) => void;
  clearPendingCinematicSync: () => void;

  // Lifecycle
  startSimulation: () => void;
  pauseSimulation: () => void;
  resumeSimulation: () => void;
  stopSimulation: () => void;
  resetSimulation: (restoreDefaults?: boolean) => void;
  acknowledgeDisclaimer: () => void;

  // Grid & Worker Mutations
  setFireOrigin: (x: number, y: number) => void;
  applyTickDiff: (changed: CellDiff[], expectedEpoch: number) => void;
  applyWorkerResult: (
    changed: CellDiff[],
    compactChanges: CompactCellDiff[],
    clusters: FireClusterSummary[],
    metrics: SimulationMetrics,
    expectedEpoch: number,
    isFromTick?: boolean,
    overlayChanges?: CompactOverlayDiff[],
    effectSummary?: {
      suppressedCells: number;
      extinguishedCells: number;
      firebreakCellsPlaced: number;
    }
  ) => void;
  clearFireOrigins: () => void;

  // Worker status & recovery
  setWorkerStatus: (status: WorkerStatus, error?: string | null) => void;
  attemptWorkerRecovery: () => boolean;
  retryWorker: () => void;

  // Quality & performance
  setQualityPreset: (preset: QualityPreset) => void;
  setTickRate: (rate: number) => void;
}

// ─── Store ────────────────────────────────────────────────────
export const useSimulationStore = create<SimulationStore>((set, get) => ({
  grid: createEmptyGrid(),
  params: DEFAULT_PARAMS,
  isRunning: false,
  isPaused: false,
  tickCount: 0,
  tickRate: 500,
  qualityPreset: 'high',
  hasStarted: false,
  disclaimerAcknowledged: false,

  runEpoch: 0,
  seed: 20261128,
  lifecycleStatus: 'initializing',
  metrics: EMPTY_METRICS,
  lastChanged: [],
  workerStatus: 'idle',
  workerError: null,
  workerGeneration: 0,
  workerRetryCount: 0,
  pendingCinematicSync: null,

  ignitionMode: false,
  ignitionNonce: 0,
  pendingIgnitions: [],
  toolOpNonce: 0,
  pendingToolOps: [],
  initialFirebreaks: [],
  cameraFocus: null,
  lastEffectSummary: {
    seq: 0,
    suppressedCells: 0,
    extinguishedCells: 0,
    firebreakCellsPlaced: 0,
  },

  // Param setters
  setParam: (key, value) =>
    set((state) => ({ params: { ...state.params, [key]: value } })),
  setParams: (params) =>
    set((state) => ({ params: { ...state.params, ...params } })),
  setSeed: (seed) =>
    set({ seed: Number.isFinite(seed) ? Math.floor(seed) : 20261128 }),

  setIgnitionMode: (enabled) => set({ ignitionMode: enabled }),

  igniteAtCell: (col, row, radiusCells = 1, autoStart = false) =>
    set((state) => {
      if (
        !Number.isInteger(col) ||
        !Number.isInteger(row) ||
        col < 0 ||
        col >= GRID_SIZE ||
        row < 0 ||
        row >= GRID_SIZE
      ) {
        return state;
      }

      const alreadyOrigin = state.grid.fireOrigins.some(
        (o) => o.x === col && o.y === row
      );
      const nextOrigins = alreadyOrigin
        ? state.grid.fireOrigins
        : [...state.grid.fireOrigins, { x: col, y: row }];

      const startNow = autoStart || state.isRunning;

      return {
        grid: { ...state.grid, fireOrigins: nextOrigins },
        pendingIgnitions: [
          ...state.pendingIgnitions,
          { col, row, radiusCells },
        ],
        ignitionNonce: state.ignitionNonce + 1,
        isRunning: startNow ? true : state.isRunning,
        isPaused: startNow ? false : state.isPaused,
        hasStarted: startNow ? true : state.hasStarted,
        lifecycleStatus:
          startNow && !state.isPaused
            ? 'running'
            : state.lifecycleStatus === 'completed'
            ? 'running'
            : state.lifecycleStatus,
      };
    }),

  drainPendingIgnitions: () => {
    const current = get().pendingIgnitions;
    if (current.length === 0) return [];
    set({ pendingIgnitions: [] });
    return current;
  },

  enqueueWaterSuppress: (col, row, radiusCells, strength) =>
    set((state) => ({
      pendingToolOps: [
        ...state.pendingToolOps,
        { type: 'WATER_SUPPRESS', col, row, radiusCells, strength },
      ],
      toolOpNonce: state.toolOpNonce + 1,
    })),

  enqueueFirebreak: (cells) =>
    set((state) => {
      if (cells.length === 0) return state;
      return {
        pendingToolOps: [
          ...state.pendingToolOps,
          { type: 'PLACE_FIREBREAK', cells },
        ],
        toolOpNonce: state.toolOpNonce + 1,
      };
    }),

  drainPendingToolOps: () => {
    const current = get().pendingToolOps;
    if (current.length === 0) return [];
    set({ pendingToolOps: [] });
    return current;
  },

  launchScenarioRun: ({
    seed,
    params,
    origins,
    initialFirebreaks = [],
    autoStart = true,
    tickRate = 500,
  }) => {
    fireRuntimeState.reset();
    const mappedOrigins = origins.map((o) => ({ x: o.col, y: o.row }));
    const clampedTickRate = Number.isFinite(tickRate)
      ? Math.max(125, Math.min(2000, tickRate))
      : 500;
    set((state) => ({
      grid: {
        cells: Array.from({ length: GRID_SIZE }, () =>
          Array<'healthy'>(GRID_SIZE).fill('healthy')
        ),
        fireOrigins: mappedOrigins,
      },
      params: { ...params },
      seed: Number.isFinite(seed) ? Math.floor(seed) : 20261128,
      initialFirebreaks,
      lastChanged: [],
      metrics: EMPTY_METRICS,
      pendingIgnitions: [],
      pendingToolOps: [],
      pendingCinematicSync: null,
      ignitionMode: false,
      isRunning: autoStart,
      isPaused: false,
      tickCount: 0,
      tickRate: clampedTickRate,
      hasStarted: autoStart,
      disclaimerAcknowledged: true,
      workerRetryCount: 0,
      lifecycleStatus: state.workerStatus === 'error' ? 'error' : autoStart ? 'running' : 'idle',
      runEpoch: state.runEpoch + 1,
    }));
  },

  requestCameraFocus: (position, target) =>
    set((state) => ({
      cameraFocus: {
        position,
        target,
        nonce: (state.cameraFocus?.nonce ?? 0) + 1,
      },
    })),

  requestCinematicFireSync: (tSec) =>
    set(() => {
      cinematicSyncSeq += 1;
      return {
        pendingCinematicSync: {
          tSec,
          nonce: cinematicSyncSeq,
        },
      };
    }),

  clearPendingCinematicSync: () => set({ pendingCinematicSync: null }),

  // Lifecycle
  startSimulation: () => {
    const current = get();
    if (current.metrics.isCompleted || current.lifecycleStatus === 'completed') {
      current.resetSimulation(false);
    }
    set((state) => {
      const hasOrigins = state.grid.fireOrigins.length > 0;
      const fallbackOrigins = hasOrigins
        ? state.grid.fireOrigins
        : [{ x: DEFAULT_IGNITION_ORIGIN.col, y: DEFAULT_IGNITION_ORIGIN.row }];
      const newPending = hasOrigins
        ? state.pendingIgnitions
        : [
            ...state.pendingIgnitions,
            {
              col: DEFAULT_IGNITION_ORIGIN.col,
              row: DEFAULT_IGNITION_ORIGIN.row,
              radiusCells: 1,
            },
          ];

      return {
        grid: { ...state.grid, fireOrigins: fallbackOrigins },
        pendingIgnitions: newPending,
        ignitionNonce: hasOrigins ? state.ignitionNonce : state.ignitionNonce + 1,
        isRunning: true,
        isPaused: false,
        hasStarted: true,
        lifecycleStatus: state.workerStatus === 'error' ? 'error' : 'running',
      };
    });
  },

  pauseSimulation: () =>
    set((state) =>
      state.isRunning
        ? {
            isPaused: true,
            lifecycleStatus: state.workerStatus === 'error' ? 'error' : 'paused',
          }
        : state
    ),

  resumeSimulation: () =>
    set((state) =>
      state.isRunning
        ? {
            isPaused: false,
            lifecycleStatus: state.workerStatus === 'error' ? 'error' : 'running',
          }
        : state
    ),

  stopSimulation: () =>
    set((state) => ({
      isRunning: false,
      isPaused: false,
      lifecycleStatus: state.metrics.isCompleted ? 'completed' : 'idle',
    })),

  resetSimulation: (restoreDefaults = false) => {
    fireRuntimeState.reset();
    set((state) => {
      const needsWorkerRestart = state.workerStatus === 'error';
      return {
        grid: createEmptyGrid(),
        params: restoreDefaults ? { ...DEFAULT_PARAMS } : state.params,
        lastChanged: [],
        metrics: { ...EMPTY_METRICS },
        pendingIgnitions: [],
        pendingToolOps: [],
        pendingCinematicSync: null,
        initialFirebreaks: [],
        ignitionMode: false,
        isRunning: false,
        isPaused: false,
        tickCount: 0,
        tickRate: 500,
        hasStarted: false,
        lastEffectSummary: {
          seq: 0,
          suppressedCells: 0,
          extinguishedCells: 0,
          firebreakCellsPlaced: 0,
        },
        workerRetryCount: 0,
        workerError: null,
        workerStatus: needsWorkerRestart ? 'idle' : state.workerStatus,
        workerGeneration: needsWorkerRestart
          ? state.workerGeneration + 1
          : state.workerGeneration,
        lifecycleStatus: needsWorkerRestart ? 'initializing' : 'idle',
        runEpoch: state.runEpoch + 1,
      };
    });
  },

  acknowledgeDisclaimer: () => set({ disclaimerAcknowledged: true }),

  // Legacy-compatible manual grid mutation
  setFireOrigin: (x, y) => {
    get().igniteAtCell(x, y, 1, false);
  },

  applyTickDiff: (changed, expectedEpoch) =>
    set((state) => {
      if (
        expectedEpoch !== state.runEpoch ||
        !state.isRunning ||
        state.isPaused
      ) {
        return state;
      }
      if (changed.length === 0) {
        return { lastChanged: [], tickCount: state.tickCount + 1 };
      }

      const dirtyRows = new Map<number, Array<'healthy' | 'burning' | 'burned'>>();
      const applied: CellDiff[] = [];

      for (const item of changed) {
        if (
          item.y < 0 ||
          item.y >= GRID_SIZE ||
          item.x < 0 ||
          item.x >= GRID_SIZE
        ) {
          continue;
        }
        let row = dirtyRows.get(item.y);
        if (!row) {
          row = [...state.grid.cells[item.y]];
          dirtyRows.set(item.y, row);
        }
        if (row[item.x] !== item.state) {
          row[item.x] = item.state;
          applied.push(item);
        }
      }

      if (applied.length === 0) {
        return { lastChanged: [], tickCount: state.tickCount + 1 };
      }

      const nextCells = state.grid.cells.map(
        (row, idx) => dirtyRows.get(idx) ?? row
      );
      return {
        grid: { ...state.grid, cells: nextCells },
        lastChanged: applied,
        tickCount: state.tickCount + 1,
      };
    }),

  applyWorkerResult: (
    changed,
    compactChanges,
    clusters,
    metrics,
    expectedEpoch,
    isFromTick = true,
    overlayChanges = [],
    effectSummary
  ) => {
    const curState = get();
    if (expectedEpoch !== curState.runEpoch) {
      return;
    }

    // Update 60 FPS GPU typed arrays synchronously outside React tree
    fireRuntimeState.applyWorkerUpdate(compactChanges, clusters, overlayChanges);

    set((state) => {
      if (expectedEpoch !== state.runEpoch) return state;

      // Apply structural grid updates only when changed cells occur
      let nextCells = state.grid.cells;
      const applied: CellDiff[] = [];

      if (changed.length > 0) {
        const dirtyRows = new Map<number, Array<'healthy' | 'burning' | 'burned'>>();
        for (const item of changed) {
          if (
            item.y < 0 ||
            item.y >= GRID_SIZE ||
            item.x < 0 ||
            item.x >= GRID_SIZE
          ) {
            continue;
          }
          let row = dirtyRows.get(item.y);
          if (!row) {
            row = [...state.grid.cells[item.y]];
            dirtyRows.set(item.y, row);
          }
          if (row[item.x] !== item.state) {
            row[item.x] = item.state;
            applied.push(item);
          }
        }
        if (applied.length > 0) {
          nextCells = state.grid.cells.map(
            (row, idx) => dirtyRows.get(idx) ?? row
          );
        }
      }

      const nextCompleted = metrics.isCompleted;
      const nextIsRunning = nextCompleted ? false : state.isRunning;
      const nextLifecycle: SimulationLifecycleStatus =
        state.workerStatus === 'error'
          ? 'error'
          : nextCompleted
          ? 'completed'
          : state.isRunning
          ? state.isPaused
            ? 'paused'
            : 'running'
          : 'idle';

      return {
        grid: applied.length > 0 ? { ...state.grid, cells: nextCells } : state.grid,
        lastChanged: applied,
        metrics,
        tickCount: isFromTick ? state.tickCount + 1 : state.tickCount,
        isRunning: nextIsRunning,
        isPaused: nextCompleted ? false : state.isPaused,
        lifecycleStatus: nextLifecycle,
        lastEffectSummary: effectSummary
          ? {
              seq: state.lastEffectSummary.seq + 1,
              suppressedCells: effectSummary.suppressedCells,
              extinguishedCells: effectSummary.extinguishedCells,
              firebreakCellsPlaced: effectSummary.firebreakCellsPlaced,
            }
          : state.lastEffectSummary,
      };
    });
  },

  clearFireOrigins: () =>
    set((state) => ({
      grid: { ...state.grid, fireOrigins: [] },
    })),

  setWorkerStatus: (workerStatus, workerError = null) =>
    set((state) => ({
      workerStatus,
      workerError,
      lifecycleStatus:
        workerStatus === 'error'
          ? 'error'
          : workerStatus === 'ready' && state.lifecycleStatus === 'initializing'
          ? 'idle'
          : state.lifecycleStatus,
    })),

  attemptWorkerRecovery: () => {
    const state = get();
    if (state.workerRetryCount >= 2) {
      return false;
    }
    set((cur) => ({
      workerRetryCount: cur.workerRetryCount + 1,
      workerGeneration: cur.workerGeneration + 1,
      workerStatus: 'idle',
      workerError: null,
    }));
    return true;
  },

  retryWorker: () =>
    set((state) => ({
      workerRetryCount: 0,
      workerGeneration: state.workerGeneration + 1,
      workerStatus: 'idle',
      workerError: null,
      lifecycleStatus: state.metrics.isCompleted
        ? 'completed'
        : state.isRunning
        ? state.isPaused
          ? 'paused'
          : 'running'
        : 'idle',
    })),

  setQualityPreset: (preset) => set({ qualityPreset: preset }),
  setTickRate: (rate) =>
    set({
      tickRate: Number.isFinite(rate)
        ? Math.max(125, Math.min(2000, rate))
        : 500,
    }),
}));
