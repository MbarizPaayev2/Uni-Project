// ============================================================
// SIMULATION TYPES
// Civil Defense: Meşə Yanğınları İnteraktiv Simulyasiya
// ============================================================

export type CellState = 'healthy' | 'burning' | 'burned';

// Phase 2 (Post-MVP) extended states — do NOT use in MVP
export type CellStateExtended = 'healthy' | 'at-risk' | 'burning' | 'ember' | 'charred';

export interface SimulationCell {
  state: CellState;
  fuelLoad: number;        // 0–1 (how much fuel remains)
  burnTimer: number;       // ticks remaining while burning
}

export interface SimulationParameters {
  windSpeed: number;        // 0–50 km/h
  windDirection: number;    // 0–360 degrees (0 = North)
  temperature: number;      // 10–45 °C
  relativeHumidity: number; // 0–100 %
  fuelMoisture: number;     // 5–30 % (FMC — separate from RH)
  vegetationDensity: 'low' | 'medium' | 'high';
  terrainSlope: number;     // 0–45 degrees (Post-MVP)
  interventionLevel: number; // 0–1 (0 = none, 1 = full suppression)
}

export interface SimulationState {
  // Grid — 100×100 cells, each 20m → 2km×2km world
  grid: SimulationCell[][];
  gridSize: 100;
  cellSize: 20; // metres per cell

  // Runtime
  isRunning: boolean;
  isPaused: boolean;
  tickCount: number;
  tickRateMs: number;       // 200–2000ms (default 500ms)

  // Parameters (user-controllable via sliders)
  params: SimulationParameters;

  // Fire origin
  ignitionPoint: { x: number; y: number } | null;

  // Statistics (updated each tick)
  stats: {
    cellsBurning: number;
    cellsBurned: number;
    percentAffected: number;
  };
}

export interface SimulationActions {
  startSimulation: () => void;
  pauseSimulation: () => void;
  resetSimulation: () => void;
  setIgnitionPoint: (x: number, y: number) => void;
  updateParam: (key: keyof SimulationParameters, value: number | string) => void;
  setTickRate: (ms: number) => void;
  applyGridUpdate: (update: GridUpdate) => void;
}

// Web Worker message types
export interface GridUpdate {
  changedCells: Array<{
    x: number;
    y: number;
    state: CellState;
    fuelLoad: number;
    burnTimer: number;
  }>;
  stats: SimulationState['stats'];
  tickCount: number;
}

export type WorkerMessage =
  | { type: 'TICK_RESULT'; payload: GridUpdate }
  | { type: 'READY' };

export type WorkerCommand =
  | { type: 'INIT'; payload: { gridSize: number; params: SimulationParameters } }
  | { type: 'TICK' }
  | { type: 'IGNITE'; payload: { x: number; y: number } }
  | { type: 'UPDATE_PARAMS'; payload: Partial<SimulationParameters> }
  | { type: 'RESET' };
