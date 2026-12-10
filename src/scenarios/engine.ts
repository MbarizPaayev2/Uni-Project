// ============================================================
// Phase 6 — Deterministic Scenario Engine (Zone Telemetry,
// Firebreak Line Geometry, Objective Graph, Events & Evaluation)
// Zero Three/DOM dependencies — 100% testable in Node & Browser.
// ============================================================

import { CELL_SIZE_METERS, GRID_SIZE } from '@/lib/worldGrid';
import { windDirectionToVector2 } from '@/simulation/wind';
import type { SimulationMetrics, SimulationParams } from '@/types';
import type {
  ScenarioDefinition,
  ScenarioEvaluationResult,
  ScenarioEventDef,
  ScenarioLogEntry,
  ScenarioObjectiveRuntime,
  ScenarioZone,
  ZoneTelemetrySnapshot,
} from './types';

export interface ScenarioPrecomputedRuntime {
  scenarioId: string;
  zoneCellMap: Map<string, number[]>;
  exclusionSet: Set<number>;
}

/**
 * Generates integer grid coordinates forming a crisp connected line between (c0, r0) and (c1, r1),
 * falling back to a 3-cell cross-wind barrier if single point clicked, omitting exclusion cells.
 */
export function computeFirebreakLineCells(
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  windDirectionDeg: number,
  widthCells = 1,
  exclusionSet?: Set<number>
): Array<{ col: number; row: number }> {
  const seen = new Set<number>();
  const out: Array<{ col: number; row: number }> = [];

  const pushCell = (col: number, row: number) => {
    if (col < 0 || col >= GRID_SIZE || row < 0 || row >= GRID_SIZE) return;
    const idx = row * GRID_SIZE + col;
    if (exclusionSet?.has(idx)) return;
    if (seen.has(idx)) return;
    seen.add(idx);
    out.push({ col, row });
  };

  let startC = Math.round(c0);
  let startR = Math.round(r0);
  let endC = Math.round(c1);
  let endR = Math.round(r1);

  // If user clicked a single cell without dragging to a distant second anchor,
  // place a handy 3-cell barrier perpendicular to current wind direction.
  if (startC === endC && startR === endR) {
    const wVec = windDirectionToVector2(windDirectionDeg);
    const perpX = -wVec.z;
    const perpZ = wVec.x;
    startC = Math.round(c0 - perpX);
    startR = Math.round(r0 - perpZ);
    endC = Math.round(c0 + perpX);
    endR = Math.round(r0 + perpZ);
  }

  let x = startC;
  let y = startR;
  const dx = Math.abs(endC - startC);
  const dy = Math.abs(endR - startR);
  const sx = startC < endC ? 1 : -1;
  const sy = startR < endR ? 1 : -1;
  let err = dx - dy;

  const minOffset = -Math.floor((widthCells - 1) / 2);
  const maxOffset = Math.floor(widthCells / 2);

  const stampBrush = (cx: number, cy: number) => {
    for (let oy = minOffset; oy <= maxOffset; oy++) {
      for (let ox = minOffset; ox <= maxOffset; ox++) {
        pushCell(cx + ox, cy + oy);
      }
    }
  };

  // 4-connected orthogonal-stepped Bresenham walk with bounded loop guard
  // (bridges diagonal steps orthogonally so 8-neighbor fire spread cannot leak through corners)
  for (let steps = 0; steps < 400; steps++) {
    stampBrush(x, y);
    if (x === endC && y === endR) break;

    const prevX = x;
    const prevY = y;
    const e2 = 2 * err;
    let movedX = false;
    let movedY = false;

    if (e2 > -dy) {
      err -= dy;
      x += sx;
      movedX = true;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
      movedY = true;
    }

    if (movedX && movedY) {
      const bridgeAX = prevX + sx;
      const bridgeAY = prevY;
      const bridgeBX = prevX;
      const bridgeBY = prevY + sy;

      const primaryIsA = dx >= dy;
      const pX = primaryIsA ? bridgeAX : bridgeBX;
      const pY = primaryIsA ? bridgeAY : bridgeBY;
      const sX = primaryIsA ? bridgeBX : bridgeAX;
      const sY = primaryIsA ? bridgeBY : bridgeAY;

      const pInBounds = pX >= 0 && pX < GRID_SIZE && pY >= 0 && pY < GRID_SIZE;
      const pExcluded = !pInBounds || (exclusionSet?.has(pY * GRID_SIZE + pX) ?? false);

      if (!pExcluded || widthCells > 1) {
        stampBrush(pX, pY);
      }
      if (pExcluded) {
        stampBrush(sX, sY);
      }
    }
  }

  return out;
}

export function getZoneCells(zone: ScenarioZone): number[] {
  const cells: number[] = [];
  const seen = new Set<number>();

  if (zone.shape === 'corridor' && zone.corridorStart && zone.corridorEnd) {
    const line = computeFirebreakLineCells(
      zone.corridorStart.col,
      zone.corridorStart.row,
      zone.corridorEnd.col,
      zone.corridorEnd.row,
      0,
      zone.corridorWidthCells ?? 2
    );
    for (const pt of line) {
      const idx = pt.row * GRID_SIZE + pt.col;
      if (!seen.has(idx)) {
        seen.add(idx);
        cells.push(idx);
      }
    }
    return cells;
  }

  const rCeil = Math.ceil(zone.radiusCells);
  for (let dr = -rCeil; dr <= rCeil; dr++) {
    for (let dc = -rCeil; dc <= rCeil; dc++) {
      const r = zone.centerRow + dr;
      const c = zone.centerCol + dc;
      if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) continue;
      if (Math.hypot(dc, dr) <= zone.radiusCells + 0.25) {
        const idx = r * GRID_SIZE + c;
        if (!seen.has(idx)) {
          seen.add(idx);
          cells.push(idx);
        }
      }
    }
  }
  return cells;
}

export function precomputeScenarioRuntime(
  scenario: ScenarioDefinition
): ScenarioPrecomputedRuntime {
  const zoneCellMap = new Map<string, number[]>();
  const exclusionSet = new Set<number>();

  for (const zone of scenario.zones) {
    const indices = getZoneCells(zone);
    zoneCellMap.set(zone.id, indices);
    if (zone.type === 'EXCLUSION') {
      for (const idx of indices) {
        exclusionSet.add(idx);
      }
    }
  }

  return {
    scenarioId: scenario.id,
    zoneCellMap,
    exclusionSet,
  };
}

export interface FireGridSnapshot {
  cellStage: Uint8Array;
  cellFirebreak: Uint8Array;
  burningCells: number[];
  metrics: SimulationMetrics;
}

export function computeZoneTelemetry(
  scenario: ScenarioDefinition,
  runtime: ScenarioPrecomputedRuntime,
  snapshot: FireGridSnapshot
): Record<string, ZoneTelemetrySnapshot> {
  const result: Record<string, ZoneTelemetrySnapshot> = {};

  for (const zone of scenario.zones) {
    const indices = runtime.zoneCellMap.get(zone.id) ?? [];
    let burningCells = 0;
    let burnedCells = 0;
    let firebreakCells = 0;

    for (let i = 0; i < indices.length; i++) {
      const idx = indices[i];
      const st = snapshot.cellStage[idx];
      if (st === 3) burningCells++;
      else if (st === 4) burnedCells++;
      if (snapshot.cellFirebreak[idx] === 1) firebreakCells++;
    }

    const total = Math.max(1, indices.length);
    const damaged = burningCells + burnedCells;
    const integrityPct = Math.max(0, Math.round(((total - damaged) / total) * 100));
    const containmentPct = Math.min(100, Math.round((firebreakCells / total) * 100));

    // Estimate closest burning cell distance to zone center
    let minFireDistMeters = 9999;
    if (snapshot.burningCells.length > 0) {
      for (let i = 0; i < snapshot.burningCells.length; i++) {
        const bIdx = snapshot.burningCells[i];
        const bRow = Math.floor(bIdx / GRID_SIZE);
        const bCol = bIdx % GRID_SIZE;
        const distCells = Math.max(
          0,
          Math.hypot(bCol - zone.centerCol, bRow - zone.centerRow) - zone.radiusCells
        );
        const dMeters = distCells * CELL_SIZE_METERS;
        if (dMeters < minFireDistMeters) {
          minFireDistMeters = dMeters;
        }
      }
    }

    const minReq = zone.minIntegrityPct ?? 100;
    const tol = zone.breachToleranceCells ?? 0;
    const breached =
      (zone.type === 'PROTECTED' || zone.type === 'CRITICAL') &&
      (damaged > tol || integrityPct < minReq);

    result[zone.id] = {
      zoneId: zone.id,
      nameAz: zone.nameAz,
      type: zone.type,
      totalCells: indices.length,
      burningCells,
      burnedCells,
      firebreakCells,
      integrityPct,
      containmentPct,
      minFireDistMeters: Math.round(minFireDistMeters),
      breached,
    };
  }

  return result;
}

export interface ScenarioTickEvaluationInput {
  scenario: ScenarioDefinition;
  runtime: ScenarioPrecomputedRuntime;
  snapshot: FireGridSnapshot;
  elapsedScenarioSeconds: number;
  stabilizeTimerSeconds: number;
  waterRemaining: number;
  waterMax: number;
  triggeredEventIds: Set<string>;
}

export interface ScenarioTickEvaluationOutput {
  zoneTelemetry: Record<string, ZoneTelemetrySnapshot>;
  objectives: ScenarioObjectiveRuntime[];
  nextStabilizeTimerSeconds: number;
  newlyTriggeredEvents: ScenarioEventDef[];
  weatherPatch: Partial<SimulationParams> | null;
  spawnOrigins: Array<{ col: number; row: number; radiusCells: number }>;
  newLogs: ScenarioLogEntry[];
  allPrimaryCompleted: boolean;
  shouldComplete: boolean;
  shouldFail: boolean;
  failureReasonAz?: string;
}

export function evaluateScenarioStep(
  input: ScenarioTickEvaluationInput
): ScenarioTickEvaluationOutput {
  const {
    scenario,
    runtime,
    snapshot,
    elapsedScenarioSeconds,
    stabilizeTimerSeconds,
    waterRemaining,
    waterMax,
    triggeredEventIds,
  } = input;

  const zoneTelemetry = computeZoneTelemetry(scenario, runtime, snapshot);

  // Evaluate stabilization readiness only after initial progression & containment readiness
  const activeBurning = snapshot.metrics.activeBurningCount;
  const containmentDefs = scenario.objectives.filter(
    (o) => o.kind === 'BUILD_CONTAINMENT'
  );
  const containmentReady =
    containmentDefs.length === 0 ||
    containmentDefs.every((def) => {
      const zt = def.zoneId ? zoneTelemetry[def.zoneId] : undefined;
      return (zt?.containmentPct ?? 0) >= (def.targetValue ?? 60);
    });
  const canCountStabilize = elapsedScenarioSeconds >= 8 && containmentReady;
  const stabilizedNow = canCountStabilize && activeBurning <= scenario.stabilizeMaxBurningCells;
  const nextStabilizeTimerSeconds = stabilizedNow
    ? stabilizeTimerSeconds
    : 0;
  const stabilizeCompleted =
    canCountStabilize &&
    ((activeBurning === 0 && snapshot.metrics.burnedCount > 0) ||
      nextStabilizeTimerSeconds >= scenario.stabilizeHoldSeconds);

  // Evaluate Events
  const newlyTriggeredEvents: ScenarioEventDef[] = [];
  let weatherPatch: Partial<SimulationParams> | null = null;
  const spawnOrigins: Array<{ col: number; row: number; radiusCells: number }> = [];
  const newLogs: ScenarioLogEntry[] = [];

  for (const ev of scenario.events) {
    if (triggeredEventIds.has(ev.id)) continue;

    let fired = false;
    if (ev.triggerKind === 'TIME' && elapsedScenarioSeconds >= ev.threshold) {
      fired = true;
    } else if (
      ev.triggerKind === 'AREA_HA' &&
      snapshot.metrics.areaBurnedHectares >= ev.threshold
    ) {
      fired = true;
    } else if (ev.triggerKind === 'ZONE_THREAT' && ev.zoneId) {
      const zt = zoneTelemetry[ev.zoneId];
      if (zt && zt.minFireDistMeters <= ev.threshold) {
        fired = true;
      }
    } else if (ev.triggerKind === 'CONTAINMENT_PCT' && ev.zoneId) {
      const zt = zoneTelemetry[ev.zoneId];
      if (zt && zt.containmentPct >= ev.threshold) {
        fired = true;
      }
    }

    if (fired) {
      newlyTriggeredEvents.push(ev);
      if (ev.weatherPatch) {
        weatherPatch = { ...(weatherPatch ?? {}), ...ev.weatherPatch };
      }
      if (ev.spawnOrigin) {
        spawnOrigins.push({
          col: ev.spawnOrigin.col,
          row: ev.spawnOrigin.row,
          radiusCells: ev.spawnOrigin.radiusCells ?? 1,
        });
      }
      newLogs.push({
        id: `log-${ev.id}-${Math.round(elapsedScenarioSeconds * 10)}`,
        eventId: ev.id,
        simTimeSeconds: Math.round(elapsedScenarioSeconds),
        titleAz: ev.titleAz,
        messageAz: ev.messageAz,
        severity: ev.severity,
      });
    }
  }

  // Evaluate Objective dependency DAG + real state progress
  const resolvedStatuses = new Map<string, ScenarioObjectiveRuntime>();
  for (const def of scenario.objectives) {
    const depsMet =
      !def.dependsOn ||
      def.dependsOn.every((depId) => resolvedStatuses.get(depId)?.status === 'COMPLETED');

    if (!depsMet) {
      resolvedStatuses.set(def.id, {
        id: def.id,
        titleAz: def.titleAz,
        descriptionAz: def.descriptionAz,
        priority: def.priority,
        status: 'LOCKED',
        progressPct: 0,
        detailAz: 'Əvvəlki əsas məqsəd tamamlandıqdan sonra aktivləşir',
        scoreWeight: def.scoreWeight,
      });
      continue;
    }

    let status: ScenarioObjectiveRuntime['status'] = 'ACTIVE';
    let progressPct = 0;
    let detailAz = '';

    switch (def.kind) {
      case 'PROTECT_ZONE': {
        const zt = def.zoneId ? zoneTelemetry[def.zoneId] : undefined;
        const integrity = zt ? zt.integrityPct : 100;
        const breached = zt?.breached ?? false;
        if (breached) {
          status = 'FAILED';
          progressPct = integrity;
          detailAz = `${zt?.nameAz ?? 'Zona'} zədələndi (${integrity}%)`;
        } else if (stabilizeCompleted) {
          status = 'COMPLETED';
          progressPct = 100;
          detailAz = `Tam qorundu (${integrity}%)`;
        } else {
          status = 'ACTIVE';
          progressPct = integrity;
          detailAz =
            zt && zt.minFireDistMeters < 800
              ? `Bütövlük ${integrity}% · Alov ${zt.minFireDistMeters}m`
              : `Bütövlük ${integrity}%`;
        }
        break;
      }

      case 'BUILD_CONTAINMENT': {
        const zt = def.zoneId ? zoneTelemetry[def.zoneId] : undefined;
        const target = def.targetValue ?? 60;
        const current = zt ? zt.containmentPct : 0;
        progressPct = Math.min(100, Math.round((current / Math.max(1, target)) * 100));
        if (current >= target) {
          status = 'COMPLETED';
          progressPct = 100;
          detailAz = `Tamamlandı (${current}% / ${target}%)`;
        } else {
          status = 'ACTIVE';
          detailAz = `Hazırlıq: ${current}% / Hədəf ${target}%`;
        }
        break;
      }

      case 'EXTINGUISH_OR_STABILIZE': {
        if (stabilizeCompleted) {
          status = 'COMPLETED';
          progressPct = 100;
          detailAz =
            activeBurning === 0
              ? 'Bütün alovlar söndürüldü'
              : `Sabitləşdirildi (≤${scenario.stabilizeMaxBurningCells} ocaq)`;
        } else if (stabilizedNow) {
          status = 'ACTIVE';
          progressPct = Math.min(
            99,
            Math.round(
              (nextStabilizeTimerSeconds / Math.max(1, scenario.stabilizeHoldSeconds)) *
                100
            )
          );
          detailAz = `Sabitləşmə saxlanılır: ${Math.ceil(
            Math.max(0, scenario.stabilizeHoldSeconds - nextStabilizeTimerSeconds)
          )} san`;
        } else {
          status = 'ACTIVE';
          const ratio = Math.max(
            0,
            1 - activeBurning / Math.max(8, activeBurning + 12)
          );
          progressPct = Math.min(85, Math.round(ratio * 65));
          detailAz = `${activeBurning} aktiv ocaq (Hədəf: ≤${scenario.stabilizeMaxBurningCells})`;
        }
        break;
      }

      case 'CAP_BURNED_AREA': {
        const limit = def.targetValue ?? 5.0;
        const burned = snapshot.metrics.areaBurnedHectares;
        if (burned > limit) {
          status = 'FAILED';
          progressPct = 0;
          detailAz = `Limit aşıldı: ${burned.toFixed(2)} / ${limit.toFixed(1)} ha`;
        } else {
          progressPct = Math.max(10, Math.round((1 - burned / (limit * 1.15)) * 100));
          status = stabilizeCompleted ? 'COMPLETED' : 'ACTIVE';
          detailAz = `${burned.toFixed(2)} ha / Maks ${limit.toFixed(1)} ha`;
        }
        break;
      }

      case 'PRESERVE_RESOURCES': {
        const targetPct = def.targetValue ?? 15;
        const pct = Math.round((waterRemaining / Math.max(1, waterMax)) * 100);
        if (pct < targetPct) {
          status = 'FAILED';
          progressPct = pct;
          detailAz = `Su rezervi ${pct}% (< ${targetPct}%)`;
        } else {
          progressPct = 100;
          status = stabilizeCompleted ? 'COMPLETED' : 'ACTIVE';
          detailAz = `Su rezervi: ${pct}%`;
        }
        break;
      }
    }

    resolvedStatuses.set(def.id, {
      id: def.id,
      titleAz: def.titleAz,
      descriptionAz: def.descriptionAz,
      priority: def.priority,
      status,
      progressPct,
      detailAz,
      scoreWeight: def.scoreWeight,
    });
  }

  const objectives = scenario.objectives.map((d) => resolvedStatuses.get(d.id)!);

  // Check immediate failure conditions
  let shouldFail = false;
  let failureReasonAz: string | undefined;

  for (const zone of scenario.zones) {
    const zt = zoneTelemetry[zone.id];
    if (zt?.breached) {
      shouldFail = true;
      failureReasonAz =
        zone.type === 'CRITICAL'
          ? `Kritik obyekt zədələndi: ${zone.nameAz} (${zt.integrityPct}% bütövlük).`
          : `Qorunan zona alovlara məruz qaldı: ${zone.nameAz} (${zt.integrityPct}% bütövlük).`;
      break;
    }
  }

  if (!shouldFail && elapsedScenarioSeconds >= scenario.timeLimitSeconds) {
    shouldFail = true;
    failureReasonAz =
      'Əməliyyat vaxt limiti bitdi — yanğın tam nəzarət altına alınmadı.';
  }

  const primaryObjectives = objectives.filter((o) => o.priority === 'PRIMARY');
  const allPrimaryCompleted =
    !shouldFail &&
    primaryObjectives.length > 0 &&
    primaryObjectives.every((o) => o.status === 'COMPLETED');

  const shouldComplete = allPrimaryCompleted && stabilizeCompleted;

  return {
    zoneTelemetry,
    objectives,
    nextStabilizeTimerSeconds,
    newlyTriggeredEvents,
    weatherPatch,
    spawnOrigins,
    newLogs,
    allPrimaryCompleted,
    shouldComplete,
    shouldFail,
    failureReasonAz,
  };
}

export function computeScenarioEvaluation(params: {
  scenario: ScenarioDefinition;
  zoneTelemetry: Record<string, ZoneTelemetrySnapshot>;
  objectives: ScenarioObjectiveRuntime[];
  burnedHectares: number;
  elapsedSimSeconds: number;
  waterUsed: number;
  firebreakCellsBuilt: number;
  failed: boolean;
  failureReasonAz?: string;
}): ScenarioEvaluationResult {
  const {
    scenario,
    zoneTelemetry,
    objectives,
    burnedHectares,
    elapsedSimSeconds,
    waterUsed,
    firebreakCellsBuilt,
    failed,
    failureReasonAz,
  } = params;

  const protectedZones = Object.values(zoneTelemetry).filter((z) => z.type === 'PROTECTED');
  const criticalZones = Object.values(zoneTelemetry).filter((z) => z.type === 'CRITICAL');
  const containmentZones = Object.values(zoneTelemetry).filter((z) => z.type === 'CONTAINMENT');

  const protectedIntegrityPct =
    protectedZones.length > 0
      ? Math.round(
          protectedZones.reduce((s, z) => s + z.integrityPct, 0) / protectedZones.length
        )
      : 100;
  const criticalIntegrityPct =
    criticalZones.length > 0
      ? Math.round(
          criticalZones.reduce((s, z) => s + z.integrityPct, 0) / criticalZones.length
        )
      : 100;
  const containmentCoveragePct =
    containmentZones.length > 0
      ? Math.round(
          containmentZones.reduce((s, z) => s + z.containmentPct, 0) /
            containmentZones.length
        )
      : 0;

  const avgAssetIntegrity =
    criticalZones.length > 0
      ? (protectedIntegrityPct + criticalIntegrityPct) / 2
      : protectedIntegrityPct;

  const protectionScore = Math.round((avgAssetIntegrity / 100) * 35);
  const completedCount = objectives.filter((o) => o.status === 'COMPLETED').length;
  const totalWeight = objectives.reduce((s, o) => s + o.scoreWeight, 0) || 1;
  const earnedWeight = objectives
    .filter((o) => o.status === 'COMPLETED')
    .reduce((s, o) => s + o.scoreWeight, 0);
  const containmentScore = Math.round((earnedWeight / totalWeight) * 35);

  const areaPenalty = Math.min(1, burnedHectares / Math.max(4, scenario.timeLimitSeconds * 0.04));
  const efficiencyScore = failed
    ? Math.max(0, Math.round(6 * (1 - areaPenalty)))
    : Math.max(3, Math.round((1 - areaPenalty * 0.65) * 15));

  const timeFrac = Math.max(
    0,
    Math.min(1, 1 - elapsedSimSeconds / Math.max(1, scenario.timeLimitSeconds))
  );
  const speedBonus = failed ? 0 : Math.round(timeFrac * 15);

  const totalScore = failed
    ? Math.min(48, Math.max(8, Math.round((protectionScore + containmentScore) * 0.65)))
    : Math.max(0, Math.min(100, protectionScore + containmentScore + efficiencyScore + speedBonus));

  let grade: ScenarioEvaluationResult['grade'] = 'FAILED';
  if (!failed) {
    if (totalScore >= 85 && completedCount === objectives.length) grade = 'EXCELLENT';
    else if (totalScore >= 65) grade = 'SUCCESS';
    else grade = 'PARTIAL';
  }

  const recommendationsAz: string[] = [];
  if (containmentCoveragePct < 60) {
    recommendationsAz.push(
      'Yanğın cəbhəsinin qarşısında daha bütöv yanğın zolaqları quraraq külək istiqamətini əvvəlcədən kəsin.'
    );
  }
  if (waterUsed > scenario.resources.waterMax * 1.1) {
    recommendationsAz.push(
      'Suyu yalnız aktiv kritik cəbhə uclarına və təhlükəyə yaxın zonalara yönəltməklə qənaət edin.'
    );
  }
  if (protectedIntegrityPct < 100 || criticalIntegrityPct < 100) {
    recommendationsAz.push(
      'Qorunan və kritik zonaların küləküstü kənarlarını erkən soyudun.'
    );
  }
  if (recommendationsAz.length === 0) {
    recommendationsAz.push(
      'Müdafiə zolağı və su müdaxiləsinin vaxtında əlaqələndirilməsi əla nəticə verdi.'
    );
  }

  const summaryAz = failed
    ? failureReasonAz ?? 'Yanğın müdafiə sədlərini aşdı.'
    : grade === 'EXCELLENT'
    ? 'Əla taktiki koordinasiya! Bütün müdafiə zonaları tam qorundu və yanğın sürətlə lokallaşdırıldı.'
    : grade === 'SUCCESS'
    ? 'Missiya uğurla yerinə yetirildi: əsas obyektlər qorundu və alov cəbhəsi sabitləşdirildi.'
    : 'Əsas məqsədlər yerinə yetirildi, lakin yanğın sahəsi genişlənib və əlavə itkilər baş verib.';

  return {
    scenarioId: scenario.id,
    grade,
    totalScore,
    breakdown: {
      protectionScore,
      containmentScore,
      efficiencyScore,
      speedBonus,
    },
    burnedHectares,
    protectedIntegrityPct,
    criticalIntegrityPct,
    containmentCoveragePct,
    completedObjectives: completedCount,
    totalObjectives: objectives.length,
    elapsedSimSeconds: Math.round(elapsedSimSeconds),
    waterUsed: Math.round(waterUsed),
    firebreakCellsBuilt,
    failureReasonAz,
    summaryAz,
    recommendationsAz,
  };
}
