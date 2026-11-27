// ============================================================
// SCENARIO TYPES
// Civil Defense: Meşə Yanğınları İnteraktiv Simulyasiya
// ============================================================

export type StageType = 'briefing' | 'decision' | 'update' | 'outcome' | 'debrief';

export type DebriefDimension =
  | 'safety'
  | 'responseTime'
  | 'communication'
  | 'resourceMgmt'
  | 'riskAwareness';

export interface ScoreImpact {
  safety: number;        // -2 to 2
  responseTime: number;  // -2 to 2
  communication: number; // -2 to 2
  resourceMgmt: number;  // -2 to 2
  riskAwareness: number; // -2 to 2
}

export interface DecisionOption {
  id: string;
  text: string;             // Azerbaijani display text
  immediateEffect: string;  // Short consequence shown instantly
  longTermConsequence: string;
  sceneChanges: {           // 3D scene state changes
    fireSize?: 'small' | 'medium' | 'large';
    smokeIntensity?: number;
    helicopterVisible?: boolean;
    evacuationArrows?: boolean;
    riskZoneHighlight?: string | null;
  };
  scoreImpact: ScoreImpact;
  educationalNote: string;
  isRecommended: boolean;
}

export interface ScenarioStage {
  id: string;
  type: StageType;
  titleAz?: string;
  text: string;             // Azerbaijani narrative text
  timeLabel?: string;       // e.g. "Saat 12:34"
  options?: DecisionOption[];
  sceneState?: {
    fireSizePercent?: number;
    smokePlumeHeight?: number;
    villageDistanceKm?: number;
  };
  debriefDimensions?: DebriefScore[];
  outcomeType?: 'optimal' | 'mixed' | 'poor';
}

export interface Scenario {
  id: string;
  title: string;
  titleAz: string;
  description: string;
  stages: ScenarioStage[];
}

export interface DebriefScore {
  dimension: DebriefDimension;
  labelAz: string;
  score: number;    // accumulated -6 to +6 across all decisions
  maxScore: number; // e.g. +6 (3 decisions × +2)
  explanation: string;
}

export interface ScenarioState {
  activeScenario: Scenario | null;
  currentStageIndex: number;
  selectedOptions: Record<string, string>; // stageId → optionId
  accumulatedScores: Record<DebriefDimension, number>;
  isComplete: boolean;
  outcomeType: 'optimal' | 'mixed' | 'poor' | null;
}

export interface ScenarioActions {
  startScenario: (scenario: Scenario) => void;
  makeDecision: (stageId: string, optionId: string) => void;
  advanceStage: () => void;
  resetScenario: () => void;
}
