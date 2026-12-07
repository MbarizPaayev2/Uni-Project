// ============================================================
// Custom Per-Scenario Live Guide Scripts (Auto-Pilot Demo)
// Each mission (MS-01..MS-04) has a tailored tactical sequence
// matching its exact corridors, wind vector, protected assets,
// timed events, and resource constraints.
// ============================================================

import { GRID_SIZE } from '@/lib/worldGrid';
import type { ScenarioDefinition, ScenarioObjectiveRuntime } from './types';

export interface FirebreakTacticSegment {
  colA: number;
  rowA: number;
  colB: number;
  rowB: number;
  labelAz: string;
}

export interface CustomScenarioLiveScript {
  scenarioId: string;
  /** Ordered firebreak segments that achieve >= target containment % */
  firebreakSegments: FirebreakTacticSegment[];
  /** Minimum water reserve % to preserve when possible (e.g. MS-03 15% bonus) */
  minWaterReservePct?: number;
  /** Priority asset coordinates to defend first when picking burning cells */
  priorityAssetPoints: Array<{ col: number; row: number; weight: number }>;
  /** Custom narrative messages per phase */
  messages: {
    diggingAz: (segLabel: string) => string;
    wateringAz: (targetCol: number, targetRow: number, burningCount: number) => string;
    conservingWaterAz: (waterPct: number) => string;
    stabilizingAz: (holdSec: number, targetSec: number) => string;
  };
}

export const CUSTOM_LIVE_SCRIPTS: Record<string, CustomScenarioLiveScript> = {
  'scenario-forest-edge': {
    scenarioId: 'scenario-forest-edge',
    firebreakSegments: [
      {
        colA: 42,
        rowA: 40,
        colB: 52,
        rowB: 40,
        labelAz: 'Şimal Zolağı 1-ci sıra (42,40 → 52,40)',
      },
      {
        colA: 42,
        rowA: 41,
        colB: 52,
        rowB: 41,
        labelAz: 'Şimal Zolağı 2-ci sıra (42,41 → 52,41)',
      },
    ],
    priorityAssetPoints: [{ col: 49, row: 35, weight: 2.0 }], // Meşəbəyi Düşərgəsi
    messages: {
      diggingAz: (seg) => `MS-01 Canlı Demo (1/3): [3] ${seg} qazılır...`,
      wateringAz: (c, r, n) =>
        `MS-01 Canlı Demo (2/3): [2] Düşərgəyə yaxın alova (${c},${r}) su vurulur (${n} ocaq qalıb)...`,
      conservingWaterAz: (pct) =>
        `MS-01 Canlı Demo: Su bərpası gözlənilir (${pct}%)...`,
      stabilizingAz: (s, t) =>
        `MS-01 Canlı Demo (3/3): Düşərgə təhlükəsizdir! Sabitləşmə: ${s}/${t}s`,
    },
  },

  'scenario-wind-wildfire': {
    scenarioId: 'scenario-wind-wildfire',
    firebreakSegments: [
      {
        colA: 40,
        rowA: 48,
        colB: 46,
        rowB: 40,
        labelAz: 'Diaqonal Kəsici 1-ci xətt (40,48 → 46,40)',
      },
      {
        colA: 41,
        rowA: 48,
        colB: 47,
        rowB: 40,
        labelAz: 'Diaqonal Kəsici 2-ci xətt (41,48 → 47,40)',
      },
    ],
    priorityAssetPoints: [
      { col: 46, row: 47, weight: 2.4 }, // Nasos Stansiyası (nearest threat)
      { col: 52, row: 52, weight: 1.8 }, // Dəmirçi Kəndi
    ],
    messages: {
      diggingAz: (seg) => `MS-02 Canlı Demo (1/3): [3] ${seg} qazılır...`,
      wateringAz: (c, r, n) =>
        `MS-02 Canlı Demo (2/3): [2] Küləyin önündəki alova (${c},${r}) su atılır (${n} ocaq)...`,
      conservingWaterAz: (pct) =>
        `MS-02 Canlı Demo: Hidrant təzyiqi yığılır (${pct}%)...`,
      stabilizingAz: (s, t) =>
        `MS-02 Canlı Demo (3/3): Stansiya və kənd qorundu! Sabitləşmə: ${s}/${t}s`,
    },
  },

  'scenario-dry-crisis': {
    scenarioId: 'scenario-dry-crisis',
    firebreakSegments: [
      {
        colA: 50,
        rowA: 44,
        colB: 61,
        rowB: 44,
        labelAz: 'Qoruq Tampon Zolağı 1-ci sıra (50,44 → 61,44)',
      },
      {
        colA: 50,
        rowA: 45,
        colB: 61,
        rowB: 45,
        labelAz: 'Qoruq Tampon Zolağı 2-ci sıra (50,45 → 61,45)',
      },
    ],
    minWaterReservePct: 16, // Preserves >= 15% water bonus objective
    priorityAssetPoints: [
      { col: 52, row: 49, weight: 2.2 }, // Nadir Flora Qoruğu
      { col: 59, row: 50, weight: 2.2 }, // Rabitə Qülləsi
      { col: 56, row: 42, weight: 1.5 }, // 42s secondary spark spot
    ],
    messages: {
      diggingAz: (seg) => `MS-03 Canlı Demo (1/3): [3] Təcrid zonasından uzaqda ${seg} qazılır...`,
      wateringAz: (c, r, n) =>
        `MS-03 Canlı Demo (2/3): [2] Qoruq/Qüllə önündəki cəbhəyə (${c},${r}) qənaətli su vurulur (${n} ocaq)...`,
      conservingWaterAz: (pct) =>
        `MS-03 Canlı Demo: 15% su bonusu qorunur — bərpa gözlənilir (${pct}%)...`,
      stabilizingAz: (s, t) =>
        `MS-03 Canlı Demo (3/3): Qoruq, qüllə və su rezervi qorundu! Sabitləşmə: ${s}/${t}s`,
    },
  },

  'scenario-multi-ignition': {
    scenarioId: 'scenario-multi-ignition',
    firebreakSegments: [
      {
        colA: 39,
        rowA: 49,
        colB: 60,
        rowB: 49,
        labelAz: 'Geniş Cənub Səddi 1-ci sıra (39,49 → 60,49)',
      },
      {
        colA: 42,
        rowA: 50,
        colB: 58,
        rowB: 50,
        labelAz: 'Əsas Cənub Səddi 2-ci sıra (42,50 → 58,50)',
      },
    ],
    priorityAssetPoints: [
      { col: 45, row: 53, weight: 2.8 }, // MM Qərargahı
      { col: 52, row: 56, weight: 2.6 }, // Yaşayış Massivi
      { col: 54, row: 45, weight: 1.8 }, // 45s eastern spark zone
      { col: 41, row: 46, weight: 1.6 }, // West flank threat
      { col: 58, row: 46, weight: 1.6 }, // East flank threat
    ],
    messages: {
      diggingAz: (seg) => `MS-04 Canlı Demo (1/3): [3] ${seg} qazılır...`,
      wateringAz: (c, r, n) =>
        `MS-04 Canlı Demo (2/3): [2] Ən yaxın cənub cəbhəsinə (${c},${r}) su vurulur (${n} ocaq)...`,
      conservingWaterAz: (pct) =>
        `MS-04 Canlı Demo: Su ehtiyatı bərpa olunur (${pct}%)...`,
      stabilizingAz: (s, t) =>
        `MS-04 Canlı Demo (3/3): 3+ cəbhə dayandırıldı! Sabitləşmə: ${s}/${t}s`,
    },
  },
};

/**
 * Finds the highest-priority burning cell (balancing proximity to protected/critical
 * assets with local fire cluster density so each water drop extinguishes maximum cells
 * while immediately sniping any ember that threatens an asset perimeter).
 */
export function pickPriorityBurningCell(
  burningCells: number[],
  script: CustomScenarioLiveScript,
  fallbackCol: number,
  fallbackRow: number
): { col: number; row: number } {
  if (burningCells.length === 0) {
    return { col: fallbackCol, row: fallbackRow };
  }

  const burningSet = new Set(burningCells);
  let bestCol = burningCells[0] % GRID_SIZE;
  let bestRow = Math.floor(burningCells[0] / GRID_SIZE);
  let bestScore = Infinity;

  for (let i = 0; i < burningCells.length; i++) {
    const idx = burningCells[i];
    const col = idx % GRID_SIZE;
    const row = Math.floor(idx / GRID_SIZE);

    let minWeightedDist = Infinity;
    let minRawDist = Infinity;
    for (const asset of script.priorityAssetPoints) {
      const raw = Math.hypot(col - asset.col, row - asset.row);
      const weighted = raw / Math.max(0.5, asset.weight);
      if (raw < minRawDist) minRawDist = raw;
      if (weighted < minWeightedDist) minWeightedDist = weighted;
    }

    // Immediate perimeter threat override: snipe any cell within 4.5 cells of a protected asset
    if (minRawDist <= 4.5) {
      const urgentScore = minRawDist - 100;
      if (urgentScore < bestScore) {
        bestScore = urgentScore;
        bestCol = col;
        bestRow = row;
      }
      continue;
    }

    // Count nearby burning neighbors in a 5x5 window to maximize water splash efficiency
    let neighbors = 0;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) {
          if (burningSet.has(nr * GRID_SIZE + nc)) neighbors++;
        }
      }
    }

    const score = minWeightedDist - neighbors * 0.35;
    if (score < bestScore) {
      bestScore = score;
      bestCol = col;
      bestRow = row;
    }
  }

  return { col: bestCol, row: bestRow };
}

export function isContainmentPending(
  scenario: ScenarioDefinition,
  objectives: ScenarioObjectiveRuntime[]
): boolean {
  return objectives.some(
    (o) =>
      o.status !== 'COMPLETED' &&
      scenario.objectives.find((def) => def.id === o.id)?.kind === 'BUILD_CONTAINMENT'
  );
}
