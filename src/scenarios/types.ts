// ============================================================
// Phase 6 — Interactive Emergency Response Scenario System Types
// Grounded natively on the 100×100 / 2km×2km grid & Worker engine.
// ============================================================

import type { SimulationParams } from '@/types';

export type ScenarioDifficulty = 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT';

export type ScenarioLifecyclePhase =
  | 'IDLE'
  | 'BRIEFING'
  | 'READY'
  | 'INITIALIZING'
  | 'ACTIVE'
  | 'PAUSED'
  | 'OBJECTIVE_COMPLETED'
  | 'COMPLETED'
  | 'FAILED';

export type ScenarioZoneType =
  | 'INCIDENT'
  | 'PROTECTED'
  | 'CRITICAL'
  | 'CONTAINMENT'
  | 'SAFE'
  | 'EXCLUSION';

export type ScenarioResponseTool = 'NONE' | 'WATER' | 'FIREBREAK';

export type ObjectivePriority = 'PRIMARY' | 'SECONDARY' | 'OPTIONAL';

export type ObjectiveStatus = 'LOCKED' | 'ACTIVE' | 'COMPLETED' | 'FAILED';

export type ScenarioEventSeverity = 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS';

export type ScenarioGrade = 'EXCELLENT' | 'SUCCESS' | 'PARTIAL' | 'FAILED';

export interface GridCoordinatePoint {
  col: number;
  row: number;
}

export interface ScenarioZone {
  id: string;
  nameAz: string;
  descriptionAz: string;
  type: ScenarioZoneType;
  shape: 'circle' | 'corridor';
  centerCol: number;
  centerRow: number;
  radiusCells: number;
  /** Corridor endpoints (inclusive grid bounds) when shape === 'corridor' */
  corridorStart?: GridCoordinatePoint;
  corridorEnd?: GridCoordinatePoint;
  corridorWidthCells?: number;
  colorHex: string;
  /** Number of burning/burned cells tolerated inside zone before immediate failure breach */
  breachToleranceCells?: number;
  /** Optional damage ceiling % before CRITICAL zone fails (0..100) */
  minIntegrityPct?: number;
}

export type ObjectiveConditionKind =
  | 'PROTECT_ZONE'          // Maintain zone integrity >= threshold
  | 'EXTINGUISH_OR_STABILIZE' // Reduce active burning cells <= maxActiveBurning for stabilizeHoldSeconds
  | 'BUILD_CONTAINMENT'     // Reach containment coverage % along designated corridor
  | 'CAP_BURNED_AREA'       // Keep burned area <= maxBurnedHectares
  | 'PRESERVE_RESOURCES';   // Finish mission with water % >= targetValue

export interface ScenarioObjectiveDef {
  id: string;
  titleAz: string;
  descriptionAz: string;
  priority: ObjectivePriority;
  dependsOn?: string[];
  kind: ObjectiveConditionKind;
  zoneId?: string;
  targetValue?: number;
  scoreWeight: number;
}

export interface ScenarioObjectiveRuntime {
  id: string;
  titleAz: string;
  descriptionAz: string;
  priority: ObjectivePriority;
  status: ObjectiveStatus;
  progressPct: number; // 0..100
  detailAz: string;
  scoreWeight: number;
}

export type ScenarioEventTriggerKind =
  | 'TIME'
  | 'AREA_HA'
  | 'ZONE_THREAT'
  | 'CONTAINMENT_PCT';

export interface ScenarioEventDef {
  id: string;
  titleAz: string;
  messageAz: string;
  severity: ScenarioEventSeverity;
  triggerKind: ScenarioEventTriggerKind;
  threshold: number;
  zoneId?: string;
  weatherPatch?: Partial<SimulationParams>;
  spawnOrigin?: { col: number; row: number; radiusCells?: number };
}

export interface ScenarioLogEntry {
  id: string;
  eventId?: string;
  simTimeSeconds: number;
  titleAz: string;
  messageAz: string;
  severity: ScenarioEventSeverity;
}

export interface ScenarioResourceConfig {
  waterMax: number;
  waterInitial: number;
  waterRegenPerSec: number;
  waterCostPerUse: number;
  waterCooldownSec: number;
  waterRadiusCells: number;
  waterStrength: number;
  firebreakMax: number;
  firebreakInitial: number;
  firebreakRegenPerSec: number;
  firebreakCostPerCell: number;
  firebreakCooldownSec: number;
  firebreakWidthCells: number;
}

export interface ScenarioCameraView {
  position: [number, number, number];
  target: [number, number, number];
}

export interface ScenarioDefinition {
  id: string;
  code: string;
  difficulty: ScenarioDifficulty;
  titleAz: string;
  subtitleAz: string;
  locationAz: string;
  sectorLabel: string;
  briefingAz: string;
  estimatedDurationLabel: string;
  seed: number;
  timeLimitSeconds: number;
  stabilizeMaxBurningCells: number;
  stabilizeHoldSeconds: number;
  initialParams: SimulationParams;
  origins: Array<{ col: number; row: number; radiusCells: number }>;
  zones: ScenarioZone[];
  objectives: ScenarioObjectiveDef[];
  events: ScenarioEventDef[];
  resources: ScenarioResourceConfig;
  cameraView: ScenarioCameraView;
}

export interface ZoneTelemetrySnapshot {
  zoneId: string;
  nameAz: string;
  type: ScenarioZoneType;
  totalCells: number;
  burningCells: number;
  burnedCells: number;
  firebreakCells: number;
  integrityPct: number;
  containmentPct: number;
  minFireDistMeters: number;
  breached: boolean;
}

export interface ScenarioEvaluationResult {
  scenarioId: string;
  grade: ScenarioGrade;
  totalScore: number; // 0..100
  breakdown: {
    protectionScore: number;   // 0..35
    containmentScore: number;  // 0..35
    efficiencyScore: number;   // 0..15
    speedBonus: number;        // 0..15
  };
  burnedHectares: number;
  protectedIntegrityPct: number;
  criticalIntegrityPct: number;
  containmentCoveragePct: number;
  completedObjectives: number;
  totalObjectives: number;
  elapsedSimSeconds: number;
  waterUsed: number;
  firebreakCellsBuilt: number;
  failureReasonAz?: string;
  summaryAz: string;
  recommendationsAz: string[];
}
