// ============================================================
// Phase 6 — Interactive Scenario Store (Zustand)
// Drives selection, briefing, initialization, active emergency
// response tools, pause/resume, resource accounting, events & scoring.
// ============================================================

import { create } from 'zustand';
import { GRID_SIZE, gridToWorldCenter, worldToGrid } from '@/lib/worldGrid';
import { sampleTerrainHeight } from '@/r3f/environment/terrainMath';
import {
  DEFAULT_CAMERA_POSITION,
  DEFAULT_CAMERA_TARGET,
} from '@/r3f/camera/cameraConstants';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';
import { getScenarioById, SCENARIO_DEFINITIONS } from '@/scenarios/definitions';
import {
  computeFirebreakLineCells,
  computeScenarioEvaluation,
  evaluateScenarioStep,
  precomputeScenarioRuntime,
  type ScenarioPrecomputedRuntime,
} from '@/scenarios/engine';
import type {
  ScenarioDefinition,
  ScenarioEvaluationResult,
  ScenarioEventSeverity,
  ScenarioLifecyclePhase,
  ScenarioLogEntry,
  ScenarioObjectiveRuntime,
  ScenarioResponseTool,
  ZoneTelemetrySnapshot,
} from '@/scenarios/types';

export interface ScenarioToastNotice {
  id: string;
  titleAz: string;
  messageAz: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS';
}

interface ScenarioStoreState {
  phase: ScenarioLifecyclePhase;
  phaseBeforePause: 'ACTIVE' | 'OBJECTIVE_COMPLETED';
  selectedScenarioId: string | null;
  activeScenario: ScenarioDefinition | null;
  runtimeData: ScenarioPrecomputedRuntime | null;
  missionRunNonce: number;

  // Tool & interaction state
  activeTool: ScenarioResponseTool;
  firebreakHasAnchor: boolean;
  waterRemaining: number;
  waterMax: number;
  waterCooldownRemaining: number;
  waterUsed: number;
  firebreakRemaining: number;
  firebreakMax: number;
  firebreakCooldownRemaining: number;
  firebreakCellsBuilt: number;
  lastToolFeedbackAz: string | null;

  // Scenario simulation progress & evaluation
  elapsedScenarioSeconds: number;
  lastSyncedSimSeconds: number;
  stabilizeTimerSeconds: number;
  zoneTelemetry: Record<string, ZoneTelemetrySnapshot>;
  objectives: ScenarioObjectiveRuntime[];
  triggeredEventIds: string[];
  eventLog: ScenarioLogEntry[];
  latestToast: ScenarioToastNotice | null;
  evaluation: ScenarioEvaluationResult | null;

  // Actions
  selectScenario: (scenarioId: string) => void;
  deployScenario: () => void;
  setActiveTool: (tool: ScenarioResponseTool) => void;
  setFirebreakHasAnchor: (hasAnchor: boolean) => void;
  cancelFirebreakAnchor: () => void;
  pauseScenario: () => void;
  resumeScenario: () => void;
  replayScenario: () => void;
  exitScenario: () => void;
  resetCameraToScenario: () => void;
  dismissToast: () => void;

  // Interactive 3D response tool execution
  deployWaterAtCell: (
    col: number,
    row: number,
    worldX: number,
    worldY: number,
    worldZ: number
  ) => boolean;
  commitFirebreakSegment: (
    colA: number,
    rowA: number,
    colB: number,
    rowB: number
  ) => boolean;
  autoCarveContainmentCorridor: () => boolean;
  autoWaterFrontline: () => boolean;

  // Authoritative step evaluator (called cleanly as worker progresses)
  syncFromSimulationTick: () => void;
}

function buildInitialObjectives(
  scenario: ScenarioDefinition
): ScenarioObjectiveRuntime[] {
  return scenario.objectives.map((def) => ({
    id: def.id,
    titleAz: def.titleAz,
    descriptionAz: def.descriptionAz,
    priority: def.priority,
    status: def.dependsOn && def.dependsOn.length > 0 ? 'LOCKED' : 'ACTIVE',
    progressPct: 0,
    detailAz:
      def.dependsOn && def.dependsOn.length > 0
        ? 'Əvvəlki əsas məqsəd tamamlandıqdan sonra aktivləşir'
        : 'Gözləmə rejimində',
    scoreWeight: def.scoreWeight,
  }));
}

export const useScenarioStore = create<ScenarioStoreState>((set, get) => ({
  phase: 'IDLE',
  phaseBeforePause: 'ACTIVE',
  selectedScenarioId: null,
  activeScenario: null,
  runtimeData: null,
  missionRunNonce: 0,

  activeTool: 'NONE',
  firebreakHasAnchor: false,
  waterRemaining: 100,
  waterMax: 100,
  waterCooldownRemaining: 0,
  waterUsed: 0,
  firebreakRemaining: 80,
  firebreakMax: 80,
  firebreakCooldownRemaining: 0,
  firebreakCellsBuilt: 0,
  lastToolFeedbackAz: null,

  elapsedScenarioSeconds: 0,
  lastSyncedSimSeconds: 0,
  stabilizeTimerSeconds: 0,
  zoneTelemetry: {},
  objectives: [],
  triggeredEventIds: [],
  eventLog: [],
  latestToast: null,
  evaluation: null,

  selectScenario: (scenarioId) => {
    const scenario = getScenarioById(scenarioId) ?? SCENARIO_DEFINITIONS[0];
    if (!scenario) return;

    const runtime = precomputeScenarioRuntime(scenario);
    fireRuntimeState.firebreakAnchor = null;
    fireRuntimeState.hoverGrid = null;

    // Preview scenario sector in 3D forest cleanly while in Briefing (paused until Deploy)
    const simStore = useSimulationStore.getState();
    simStore.launchScenarioRun({
      seed: scenario.seed,
      params: scenario.initialParams,
      origins: scenario.origins,
      autoStart: false,
    });
    simStore.requestCameraFocus(
      scenario.cameraView.position,
      scenario.cameraView.target
    );

    const initSnapshot = evaluateScenarioStep({
      scenario,
      runtime,
      snapshot: {
        cellStage: fireRuntimeState.cellStage,
        cellFirebreak: fireRuntimeState.cellFirebreak,
        burningCells: fireRuntimeState.burningCells,
        metrics: useSimulationStore.getState().metrics,
      },
      elapsedScenarioSeconds: 0,
      stabilizeTimerSeconds: 0,
      waterRemaining: scenario.resources.waterInitial,
      waterMax: scenario.resources.waterMax,
      triggeredEventIds: new Set(),
    });

    set((state) => ({
      phase: 'BRIEFING',
      phaseBeforePause: 'ACTIVE',
      selectedScenarioId: scenario.id,
      activeScenario: scenario,
      runtimeData: runtime,
      missionRunNonce: state.missionRunNonce + 1,
      activeTool: 'NONE',
      firebreakHasAnchor: false,
      waterRemaining: scenario.resources.waterInitial,
      waterMax: scenario.resources.waterMax,
      waterCooldownRemaining: 0,
      waterUsed: 0,
      firebreakRemaining: scenario.resources.firebreakInitial,
      firebreakMax: scenario.resources.firebreakMax,
      firebreakCooldownRemaining: 0,
      firebreakCellsBuilt: 0,
      lastToolFeedbackAz: null,
      elapsedScenarioSeconds: 0,
      lastSyncedSimSeconds: 0,
      stabilizeTimerSeconds: 0,
      zoneTelemetry: initSnapshot.zoneTelemetry,
      objectives: buildInitialObjectives(scenario),
      triggeredEventIds: [],
      eventLog: [
        {
          id: `log-brief-${state.missionRunNonce + 1}`,
          simTimeSeconds: 0,
          titleAz: `${scenario.code} Brifinq Hazırdır`,
          messageAz: `${scenario.locationAz} üzrə əməliyyat məlumatı yükləndi.`,
          severity: 'INFO',
        },
      ],
      latestToast: null,
      evaluation: null,
    }));
  },

  deployScenario: () => {
    const state = get();
    const scenario = state.activeScenario;
    if (!scenario) return;

    fireRuntimeState.firebreakAnchor = null;
    fireRuntimeState.hoverGrid = null;

    const simStore = useSimulationStore.getState();
    simStore.launchScenarioRun({
      seed: scenario.seed,
      params: scenario.initialParams,
      origins: scenario.origins,
      autoStart: true,
    });
    // Start scenarios at a comfortable 0.5x tactical pace so players have time to plan & react
    simStore.setTickRate(1100);
    simStore.requestCameraFocus(
      scenario.cameraView.position,
      scenario.cameraView.target
    );

    const runtime = state.runtimeData ?? precomputeScenarioRuntime(scenario);

    set((prev) => ({
      phase: 'ACTIVE',
      phaseBeforePause: 'ACTIVE',
      runtimeData: runtime,
      missionRunNonce: prev.missionRunNonce + 1,
      activeTool: 'FIREBREAK', // Ready for immediate containment planning
      firebreakHasAnchor: false,
      waterRemaining: scenario.resources.waterInitial,
      waterMax: scenario.resources.waterMax,
      waterCooldownRemaining: 0,
      waterUsed: 0,
      firebreakRemaining: scenario.resources.firebreakInitial,
      firebreakMax: scenario.resources.firebreakMax,
      firebreakCooldownRemaining: 0,
      firebreakCellsBuilt: 0,
      lastToolFeedbackAz: 'Aləti seçib xəritəyə klikləyin · Sürüşdürmə kameranı fırladır',
      elapsedScenarioSeconds: 0,
      lastSyncedSimSeconds: 0,
      stabilizeTimerSeconds: 0,
      objectives: buildInitialObjectives(scenario),
      triggeredEventIds: [],
      eventLog: [
        {
          id: `log-start-${prev.missionRunNonce + 1}`,
          simTimeSeconds: 0,
          titleAz: 'Əməliyyat Başladı',
          messageAz: `${scenario.origins.length} ocaqlı yanğın qeydə alındı. Qorunan zonaları müdafiə edin.`,
          severity: 'WARNING',
        },
      ],
      latestToast: {
        id: `toast-start-${prev.missionRunNonce + 1}`,
        titleAz: `${scenario.code} Aktivləşdi`,
        messageAz: 'Yanğın zolağı açmaq və ya su atmaq üçün aşağıdan alət seçin.',
        severity: 'INFO',
      },
      evaluation: null,
    }));
  },

  setActiveTool: (tool) => {
    fireRuntimeState.firebreakAnchor = null;
    set({
      activeTool: tool,
      firebreakHasAnchor: false,
      lastToolFeedbackAz:
        tool === 'WATER'
          ? 'Su müdaxiləsi aktivdir: alov üzərinə və ya qabağına klikləyin'
          : tool === 'FIREBREAK'
          ? 'Yanğın zolağı: xəttin 1-ci və 2-ci nöqtəsinə klikləyin (və ya tək klik)'
          : 'Kamera baxışı: sürüşdürərək ətrafı yoxlayın',
    });
  },

  setFirebreakHasAnchor: (hasAnchor) => set({ firebreakHasAnchor: hasAnchor }),

  cancelFirebreakAnchor: () => {
    fireRuntimeState.firebreakAnchor = null;
    set({ firebreakHasAnchor: false });
  },

  pauseScenario: () => {
    const { phase } = get();
    if (phase !== 'ACTIVE' && phase !== 'OBJECTIVE_COMPLETED') return;
    fireRuntimeState.firebreakAnchor = null;
    useSimulationStore.getState().pauseSimulation();
    set({
      phase: 'PAUSED',
      phaseBeforePause: phase,
      firebreakHasAnchor: false,
    });
  },

  resumeScenario: () => {
    const { phase, phaseBeforePause } = get();
    if (phase !== 'PAUSED') return;
    useSimulationStore.getState().resumeSimulation();
    set({
      phase: phaseBeforePause,
    });
  },

  replayScenario: () => {
    const { activeScenario } = get();
    if (!activeScenario) return;
    get().deployScenario();
  },

  exitScenario: () => {
    fireRuntimeState.firebreakAnchor = null;
    fireRuntimeState.hoverGrid = null;
    const simStore = useSimulationStore.getState();
    simStore.resetSimulation(true);
    simStore.requestCameraFocus(DEFAULT_CAMERA_POSITION, DEFAULT_CAMERA_TARGET);

    set((state) => ({
      phase: 'IDLE',
      phaseBeforePause: 'ACTIVE',
      selectedScenarioId: null,
      activeScenario: null,
      runtimeData: null,
      missionRunNonce: state.missionRunNonce + 1,
      activeTool: 'NONE',
      firebreakHasAnchor: false,
      lastToolFeedbackAz: null,
      elapsedScenarioSeconds: 0,
      lastSyncedSimSeconds: 0,
      stabilizeTimerSeconds: 0,
      zoneTelemetry: {},
      objectives: [],
      triggeredEventIds: [],
      eventLog: [],
      latestToast: null,
      evaluation: null,
    }));
  },

  resetCameraToScenario: () => {
    const { activeScenario } = get();
    if (!activeScenario) return;
    useSimulationStore
      .getState()
      .requestCameraFocus(
        activeScenario.cameraView.position,
        activeScenario.cameraView.target
      );
  },

  dismissToast: () => set({ latestToast: null }),

  deployWaterAtCell: (col, row, worldX, worldY, worldZ) => {
    const state = get();
    const scenario = state.activeScenario;
    if (
      !scenario ||
      (state.phase !== 'ACTIVE' && state.phase !== 'OBJECTIVE_COMPLETED')
    ) {
      return false;
    }

    if (state.waterCooldownRemaining > 0.05) {
      set({
        lastToolFeedbackAz: `Su soyuma gözləməsi: ${state.waterCooldownRemaining.toFixed(1)}s`,
      });
      return false;
    }

    const cost = scenario.resources.waterCostPerUse;
    if (state.waterRemaining < cost) {
      set({
        lastToolFeedbackAz: 'Su ehtiyatı kifayət deyil — bərpanı gözləyin',
        latestToast: {
          id: `toast-nowater-${Date.now()}`,
          titleAz: 'Su Ehtiyatı Tükəndi',
          messageAz: 'Anbar təzyiqinin bərpasını gözləyin.',
          severity: 'WARNING',
        },
      });
      return false;
    }

    fireRuntimeState.pushWaterBurst(
      worldX,
      worldY,
      worldZ,
      scenario.resources.waterRadiusCells * 20
    );

    useSimulationStore
      .getState()
      .enqueueWaterSuppress(
        col,
        row,
        scenario.resources.waterRadiusCells,
        scenario.resources.waterStrength
      );

    set({
      waterRemaining: Math.max(0, Number((state.waterRemaining - cost).toFixed(1))),
      waterCooldownRemaining: scenario.resources.waterCooldownSec,
      waterUsed: state.waterUsed + cost,
      lastToolFeedbackAz: `Su atışı: (${col}, ${row}) sektoru soyuduldu (−${cost} su)`,
    });
    return true;
  },

  autoCarveContainmentCorridor: () => {
    const state = get();
    const scenario = state.activeScenario;
    if (!scenario) return false;
    const zone = scenario.zones.find((z) => z.type === 'CONTAINMENT');
    if (!zone) return false;
    const start = zone.corridorStart ?? { col: Math.max(4, zone.centerCol - 4), row: zone.centerRow };
    const end = zone.corridorEnd ?? { col: Math.min(95, zone.centerCol + 4), row: zone.centerRow };
    set({ activeTool: 'FIREBREAK', firebreakHasAnchor: false });
    fireRuntimeState.firebreakAnchor = null;
    return get().commitFirebreakSegment(start.col, start.row, end.col, end.row);
  },

  autoWaterFrontline: () => {
    const state = get();
    const scenario = state.activeScenario;
    if (!scenario) return false;
    const cluster = fireRuntimeState.clusters[0];
    let col = scenario.origins[0]?.col ?? 50;
    let row = scenario.origins[0]?.row ?? 50;
    let wx: number;
    let wz: number;
    if (cluster) {
      const g = worldToGrid(cluster.worldX, cluster.worldZ);
      col = g.col;
      row = g.row;
      wx = cluster.worldX;
      wz = cluster.worldZ;
    } else {
      const w = gridToWorldCenter(col, row);
      wx = w.x;
      wz = w.z;
    }
    const wy = sampleTerrainHeight(wx, wz);
    set({ activeTool: 'WATER' });
    return get().deployWaterAtCell(col, row, wx, wy, wz);
  },

  commitFirebreakSegment: (colA, rowA, colB, rowB) => {
    const state = get();
    const scenario = state.activeScenario;
    const runtime = state.runtimeData;
    if (
      !scenario ||
      !runtime ||
      (state.phase !== 'ACTIVE' && state.phase !== 'OBJECTIVE_COMPLETED')
    ) {
      return false;
    }

    if (state.firebreakCooldownRemaining > 0.05) {
      set({
        lastToolFeedbackAz: `Briqada hazırlanır: ${state.firebreakCooldownRemaining.toFixed(1)}s`,
      });
      return false;
    }

    const windDir = useSimulationStore.getState().params.windDirection;
    const rawCells = computeFirebreakLineCells(
      colA,
      rowA,
      colB,
      rowB,
      windDir,
      scenario.resources.firebreakWidthCells,
      runtime.exclusionSet
    );

    if (rawCells.length === 0) {
      fireRuntimeState.firebreakAnchor = null;
      set({
        firebreakHasAnchor: false,
        lastToolFeedbackAz: 'Təcrid zonası daxilində zolaq qazmaq qadağandır!',
        latestToast: {
          id: `toast-excl-${Date.now()}`,
          titleAz: 'Təcrid Zonası',
          messageAz: 'Bu təhlükəli ərazidə mexaniki yanğın zolağı qazmaq mümkün deyil.',
          severity: 'WARNING',
        },
      });
      return false;
    }

    // Filter already-dug firebreak cells so overlapping clicks don't waste resource
    const newCells = rawCells.filter(
      (c) => fireRuntimeState.cellFirebreak[c.row * GRID_SIZE + c.col] === 0
    );

    if (newCells.length === 0) {
      fireRuntimeState.firebreakAnchor = null;
      set({
        firebreakHasAnchor: false,
        lastToolFeedbackAz: 'Seçilən xətt artıq qazılmış yanğın zolağıdır',
      });
      return false;
    }

    const costPerCell = scenario.resources.firebreakCostPerCell;
    const maxAffordable = Math.floor(state.firebreakRemaining / costPerCell);
    if (maxAffordable <= 0) {
      fireRuntimeState.firebreakAnchor = null;
      set({
        firebreakHasAnchor: false,
        lastToolFeedbackAz: 'Zolaq resursu kifayət deyil — briqadanın bərpasını gözləyin',
        latestToast: {
          id: `toast-nofb-${Date.now()}`,
          titleAz: 'Zolaq Resursu Məhduddur',
          messageAz: 'Torpaq briqadası resursunun dolmasını gözləyin.',
          severity: 'WARNING',
        },
      });
      return false;
    }

    const dugCells =
      newCells.length > maxAffordable ? newCells.slice(0, maxAffordable) : newCells;
    const totalCost = dugCells.length * costPerCell;

    // Optimistically reflect cleared trench on main buffer instantaneously while worker applies truth
    for (const c of dugCells) {
      const idx = c.row * GRID_SIZE + c.col;
      fireRuntimeState.cellFirebreak[idx] = 1;
      fireRuntimeState.scenarioOverlayRGBA[idx * 4] = 255;
      fireRuntimeState.dirtyTreeCells.add(idx);
    }
    fireRuntimeState.overlayTextureVersion += 1;
    fireRuntimeState.treeVisualVersion += 1;
    fireRuntimeState.firebreakAnchor = null;

    useSimulationStore.getState().enqueueFirebreak(dugCells);

    // Ensure target coordinate exists visually cleanly
    const lastPt = gridToWorldCenter(
      dugCells[dugCells.length - 1].col,
      dugCells[dugCells.length - 1].row
    );
    void lastPt;

    set({
      firebreakHasAnchor: false,
      firebreakRemaining: Math.max(
        0,
        Number((state.firebreakRemaining - totalCost).toFixed(1))
      ),
      firebreakCooldownRemaining: scenario.resources.firebreakCooldownSec,
      firebreakCellsBuilt: state.firebreakCellsBuilt + dugCells.length,
      lastToolFeedbackAz: `${dugCells.length} hüceyrəlik (${dugCells.length * 20}m) yanğın zolağı açıldı`,
    });
    return true;
  },

  syncFromSimulationTick: () => {
    const state = get();
    const scenario = state.activeScenario;
    const runtime = state.runtimeData;
    if (
      !scenario ||
      !runtime ||
      (state.phase !== 'ACTIVE' && state.phase !== 'OBJECTIVE_COMPLETED')
    ) {
      return;
    }

    const simState = useSimulationStore.getState();
    const metrics = simState.metrics;
    const simElapsed = metrics.elapsedSimSeconds;
    const dtSim = Math.max(0, simElapsed - state.lastSyncedSimSeconds);

    // Pause cleanly freezes timers & progression
    if (simState.isPaused || !simState.isRunning) {
      return;
    }

    const nextElapsed = state.elapsedScenarioSeconds + dtSim;
    const nextWater = Math.min(
      scenario.resources.waterMax,
      state.waterRemaining + scenario.resources.waterRegenPerSec * dtSim
    );
    const nextFirebreak = Math.min(
      scenario.resources.firebreakMax,
      state.firebreakRemaining + scenario.resources.firebreakRegenPerSec * dtSim
    );
    const nextWaterCd = Math.max(0, state.waterCooldownRemaining - dtSim);
    const nextFbCd = Math.max(0, state.firebreakCooldownRemaining - dtSim);

    const activeBurning = metrics.activeBurningCount;
    const nextStabHold =
      activeBurning <= scenario.stabilizeMaxBurningCells
        ? state.stabilizeTimerSeconds + dtSim
        : 0;

    const triggeredSet = new Set(state.triggeredEventIds);
    const result = evaluateScenarioStep({
      scenario,
      runtime,
      snapshot: {
        cellStage: fireRuntimeState.cellStage,
        cellFirebreak: fireRuntimeState.cellFirebreak,
        burningCells: fireRuntimeState.burningCells,
        metrics,
      },
      elapsedScenarioSeconds: nextElapsed,
      stabilizeTimerSeconds: nextStabHold,
      waterRemaining: nextWater,
      waterMax: scenario.resources.waterMax,
      triggeredEventIds: triggeredSet,
    });

    if (result.weatherPatch) {
      simState.setParams(result.weatherPatch);
    }
    if (result.spawnOrigins.length > 0) {
      for (const o of result.spawnOrigins) {
        simState.igniteAtCell(o.col, o.row, o.radiusCells, true);
      }
    }

    const mergedTriggered =
      result.newlyTriggeredEvents.length > 0
        ? [
            ...state.triggeredEventIds,
            ...result.newlyTriggeredEvents.map((e) => e.id),
          ]
        : state.triggeredEventIds;

    const mergedLogs =
      result.newLogs.length > 0
        ? [...result.newLogs.reverse(), ...state.eventLog].slice(0, 40)
        : state.eventLog;

    const newestEvent = result.newlyTriggeredEvents[result.newlyTriggeredEvents.length - 1];
    const nextToast: ScenarioToastNotice | null = newestEvent
      ? {
          id: `toast-${newestEvent.id}`,
          titleAz: newestEvent.titleAz,
          messageAz: newestEvent.messageAz,
          severity: newestEvent.severity,
        }
      : state.latestToast;

    if (result.shouldFail || result.shouldComplete) {
      const evaluation = computeScenarioEvaluation({
        scenario,
        zoneTelemetry: result.zoneTelemetry,
        objectives: result.objectives,
        burnedHectares: metrics.areaBurnedHectares,
        elapsedSimSeconds: nextElapsed,
        waterUsed: state.waterUsed,
        firebreakCellsBuilt: state.firebreakCellsBuilt,
        failed: result.shouldFail,
        failureReasonAz: result.failureReasonAz,
      });

      simState.pauseSimulation();
      fireRuntimeState.firebreakAnchor = null;

      set({
        phase: result.shouldFail ? 'FAILED' : 'COMPLETED',
        waterRemaining: Number(nextWater.toFixed(1)),
        firebreakRemaining: Number(nextFirebreak.toFixed(1)),
        waterCooldownRemaining: nextWaterCd,
        firebreakCooldownRemaining: nextFbCd,
        elapsedScenarioSeconds: Number(nextElapsed.toFixed(1)),
        lastSyncedSimSeconds: simElapsed,
        stabilizeTimerSeconds: result.nextStabilizeTimerSeconds,
        zoneTelemetry: result.zoneTelemetry,
        objectives: result.objectives,
        triggeredEventIds: mergedTriggered,
        eventLog: [
          {
            id: `log-end-${Date.now()}`,
            simTimeSeconds: Math.round(nextElapsed),
            titleAz: result.shouldFail ? 'Əməliyyat Uğursuz Oldu' : 'Əməliyyat Tamamlandı',
            messageAz: evaluation.summaryAz,
            severity: (result.shouldFail ? 'CRITICAL' : 'SUCCESS') as ScenarioEventSeverity,
          },
          ...mergedLogs,
        ].slice(0, 40),
        latestToast: nextToast,
        evaluation,
        firebreakHasAnchor: false,
      });
      return;
    }

    const nextPhase: ScenarioLifecyclePhase =
      result.allPrimaryCompleted ? 'OBJECTIVE_COMPLETED' : 'ACTIVE';

    set({
      phase: nextPhase,
      waterRemaining: Number(nextWater.toFixed(1)),
      firebreakRemaining: Number(nextFirebreak.toFixed(1)),
      waterCooldownRemaining: nextWaterCd,
      firebreakCooldownRemaining: nextFbCd,
      elapsedScenarioSeconds: Number(nextElapsed.toFixed(1)),
      lastSyncedSimSeconds: simElapsed,
      stabilizeTimerSeconds: result.nextStabilizeTimerSeconds,
      zoneTelemetry: result.zoneTelemetry,
      objectives: result.objectives,
      triggeredEventIds: mergedTriggered,
      eventLog: mergedLogs,
      latestToast: nextToast,
    });
  },
}));
