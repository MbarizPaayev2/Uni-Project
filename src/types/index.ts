// ============================================================
// Civil Defense: Forest Fire Interactive Simulation
// TypeScript Type Definitions — Phase 2
// Source: Phase 1 Part 4, Sections 15.4–15.6
// ============================================================

// ─── Cell States ────────────────────────────────────────────
export type CellState = 'healthy' | 'burning' | 'burned';
export type CellStateFull =
  | 'healthy'
  | 'at-risk'
  | 'burning'
  | 'ember'
  | 'charred';

/** Compact numeric stage codes for typed arrays across simulation + 3D shaders */
export type FireCellStage = 0 | 1 | 2 | 3 | 4;
// 0 = HEALTHY, 1 = AT_RISK, 2 = SCORCHED, 3 = BURNING, 4 = BURNED

export type FireIntensityLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'EXTREME';

export type SimulationLifecycleStatus =
  | 'idle'
  | 'initializing'
  | 'running'
  | 'paused'
  | 'completed'
  | 'error';

export interface CellDiff {
  x: number;
  y: number;
  state: CellState;
}

export interface CompactCellDiff {
  idx: number;
  col: number;
  row: number;
  stage: FireCellStage;
  /** Normalized instantaneous fire combustion intensity [0..1.5] */
  intensity: number;
  /** Burn completion fraction [0..1] */
  burnProgress: number;
  /** Normalized pre-heat / scorching fraction [0..1] */
  heat: number;
  /** Residual coal ember glow after burned [0..1] */
  emberHeat: number;
}

export interface CompactOverlayDiff {
  idx: number;
  firebreak: 0 | 1;
  waterCooling: number;
}

export interface FireClusterSummary {
  id: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  intensity: number;
  radius: number;
  cellCount: number;
  crownRatio: number;
}

export interface SimulationMetrics {
  activeBurningCount: number;
  burnedCount: number;
  scorchedCount: number;
  atRiskCount: number;
  meanIntensity: number;
  peakIntensity: number;
  intensityLevel: FireIntensityLevel;
  elapsedSimSeconds: number;
  areaBurnedHectares: number;
  isCompleted: boolean;
}

// ─── Simulation Parameters (all 8) ──────────────────────────
export interface SimulationParams {
  windSpeed: number;         // 0–50 km/h
  windDirection: number;     // 0–360° (0 = North)
  temperature: number;       // 10–45°C
  humidity: number;          // 0–100%
  vegetationDensity: 'low' | 'medium' | 'high';
  fuelMoisture: number;      // 5–30% (FMC — Fuel Moisture Content)
  slopeAngle: number;        // 0–45° (degrees from horizontal)
  interventionLevel: number; // 0.0–1.0 (0 = no intervention, 1 = maximum)
}

// ─── Simulation Grid ─────────────────────────────────────────
export interface SimulationGrid {
  cells: CellState[][];                    // [row][col], 100×100
  fireOrigins: Array<{ x: number; y: number }>;
}

export type QualityPreset = 'high' | 'medium' | 'low';

// ─── Partial Simulation State (for scene overrides in scenarios) ──
export interface PartialSimulationState {
  grid?: Partial<SimulationGrid>;
  params?: Partial<SimulationParams>;
  isRunning?: boolean;
  isPaused?: boolean;
  tickCount?: number;
  tickRate?: number;
  qualityPreset?: QualityPreset;
  hasStarted?: boolean;
  disclaimerAcknowledged?: boolean;
}

// ─── Full Simulation State ───────────────────────────────────
export interface SimulationState {
  grid: SimulationGrid;
  params: SimulationParams;
  isRunning: boolean;
  isPaused: boolean;
  tickCount: number;
  tickRate: number;           // ms between ticks (200–2000, default 500)
  qualityPreset: QualityPreset;
  hasStarted: boolean;
  disclaimerAcknowledged: boolean;
}

// ─── Score Impact Dimensions ─────────────────────────────────
export type ScoreImpactDimension =
  | 'safety'
  | 'responseTime'
  | 'communication'
  | 'resourceMgmt'
  | 'riskAwareness';

export interface ScoreImpact {
  safety: number;        // -2 to +2 per decision
  responseTime: number;  // -2 to +2 per decision
  communication: number; // -2 to +2 per decision
  resourceMgmt: number;  // -2 to +2 per decision
  riskAwareness: number; // -2 to +2 per decision
}

// ─── Decision Option ─────────────────────────────────────────
export interface DecisionOption {
  id: string;
  text: string;                              // Azerbaijani
  immediateEffect: string;                   // Azerbaijani
  longTermConsequence: string;               // Azerbaijani
  sceneChanges: PartialSimulationState;
  scoreImpact: ScoreImpact;
  educationalNote: string;                   // Azerbaijani
  isRecommended: boolean;
}

// ─── Scenario Stage Types ─────────────────────────────────────
export type ScenarioStageType =
  | 'briefing'
  | 'decision'
  | 'update'
  | 'outcome'
  | 'debrief';

export interface OutcomeVariants {
  optimal: string;
  mixed: string;
  poor: string;
}

export interface ScenarioStage {
  id: string;
  type: ScenarioStageType;
  text: string;                              // Azerbaijani
  options?: DecisionOption[];
  sceneState?: PartialSimulationState;
  outcomeVariants?: OutcomeVariants;
  debriefDimensions?: DebriefScore[];
}

// ─── Scenario ────────────────────────────────────────────────
export interface Scenario {
  id: string;
  title: string;                            // Azerbaijani
  description: string;                      // Azerbaijani
  stages: ScenarioStage[];
}

// ─── Debrief Score ────────────────────────────────────────────
export interface DebriefScore {
  dimension: ScoreImpactDimension;
  labelAz: string;                          // Azerbaijani label
  score: number;                            // accumulated -6 to +6 across 3 decisions
  explanation: string;                      // Azerbaijani
}

// ─── Scenario State ───────────────────────────────────────────
export interface ScenarioState {
  activeScenario: Scenario | null;
  currentStageIndex: number;
  decisions: Record<string, string>;        // stageId → optionId
  cumulativeScore: ScoreImpact;
  isComplete: boolean;
}

// ─── Quiz Source Tags ─────────────────────────────────────────
export type QuizSourceTag =
  | 'BOTH-SOURCES'
  | 'DOCX-BASED'
  | 'PPTX-BASED'
  | 'RESEARCH-ENRICHED'
  | 'SUPPLEMENTARY';

export type QuizDifficulty = 'basic' | 'understanding' | 'applied' | 'scenario';

// ─── Quiz Question ────────────────────────────────────────────
export interface QuizQuestion {
  id: number;
  text: string;                            // Azerbaijani
  options: [string, string, string, string]; // A, B, C, D — Azerbaijani
  correctIndex: number;                    // 0-based
  explanation: string;                     // Azerbaijani
  sourceTag: QuizSourceTag;
  section: string;
  difficulty: QuizDifficulty;
}

// ─── Quiz State ───────────────────────────────────────────────
export interface QuizState {
  questions: QuizQuestion[];
  currentIndex: number;
  answers: Record<number, number>;         // questionId → selectedIndex
  isComplete: boolean;
  score: number;
}

// ─── Navigation / App State ───────────────────────────────────
export type SectionId =
  | 'landing'
  | 'section-a'
  | 'section-c'
  | 'section-d'
  | 'section-i'
  | 'section-j'
  | 'section-k'
  | 'simulation'
  | 'scenario'
  | 'quiz'
  | 'conclusion';

export interface AppState {
  currentSection: SectionId;
  isMobile: boolean;
  prefersReducedMotion: boolean;
}

// ─── Worker Message Protocol ──────────────────────────────────
export type WorkerStatus = 'idle' | 'ready' | 'error';

export interface WorkerInitMessage {
  type: 'INIT';
  requestId: number;
  epoch: number;
  seed: number;
  params: SimulationParams;
  origins: Array<{ x: number; y: number }>;
  initialFirebreaks?: Array<{ col: number; row: number }>;
}

export interface WorkerIgniteMessage {
  type: 'IGNITE';
  requestId: number;
  epoch: number;
  col: number;
  row: number;
  radiusCells?: number;
}

export interface WorkerWaterSuppressMessage {
  type: 'WATER_SUPPRESS';
  requestId: number;
  epoch: number;
  col: number;
  row: number;
  radiusCells: number;
  strength: number;
}

export interface WorkerPlaceFirebreakMessage {
  type: 'PLACE_FIREBREAK';
  requestId: number;
  epoch: number;
  cells: Array<{ col: number; row: number }>;
}

export interface WorkerTickMessage {
  type: 'TICK';
  requestId: number;
  epoch: number;
  dtSeconds: number;
  params: SimulationParams;
  /** Optional legacy 2D grid compatibility payload when calling standalone tests */
  grid?: CellState[][];
}

export interface WorkerResetMessage {
  type: 'RESET';
  requestId: number;
  epoch: number;
  seed: number;
  params: SimulationParams;
  origins?: Array<{ x: number; y: number }>;
  initialFirebreaks?: Array<{ col: number; row: number }>;
}

export interface WorkerSyncCinematicPayload {
  tSec: number;
  timeSec?: number;
  seed?: number;
  params?: SimulationParams;
  origin?: { col: number; row: number };
}

export interface WorkerSyncCinematicMessage {
  type: 'SYNC_CINEMATIC';
  requestId: number;
  epoch: number;
  payload: WorkerSyncCinematicPayload;
}

export interface WorkerTickResult {
  type: 'TICK_RESULT';
  requestId: number;
  epoch: number;
  isSyncSnapshot?: boolean;
  changed: CellDiff[];
  compactChanges: CompactCellDiff[];
  overlayChanges?: CompactOverlayDiff[];
  clusters: FireClusterSummary[];
  metrics: SimulationMetrics;
  effectSummary?: {
    suppressedCells: number;
    extinguishedCells: number;
    firebreakCellsPlaced: number;
  };
}

export interface WorkerErrorResult {
  type: 'WORKER_ERROR';
  requestId: number;
  epoch: number;
  message: string;
}

export type WorkerInMessage =
  | WorkerInitMessage
  | WorkerIgniteMessage
  | WorkerWaterSuppressMessage
  | WorkerPlaceFirebreakMessage
  | WorkerTickMessage
  | WorkerResetMessage
  | WorkerSyncCinematicMessage;
export type WorkerOutMessage = WorkerTickResult | WorkerErrorResult;
