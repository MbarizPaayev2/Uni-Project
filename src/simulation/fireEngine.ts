// ============================================================
// Deterministic Typed-Array Forest Fire Simulation Engine
// Runs purely on CPU typed arrays (Web Worker safe — zero React/Three imports).
//
// Models continuous thermal pre-heating, anisotropic wind spread,
// directional slope acceleration, natural clearings/vegetation density,
// spotting embers, variable burn durations, and spatial cluster extraction.
//
// Scientific disclaimer: Educational visualization model inspired by wildfire
// propagation principles; NOT a validated operational wildfire predictor.
// ============================================================

import {
  CELL_SIZE_METERS,
  GRID_SIZE,
  gridToWorldCenter,
} from '@/lib/worldGrid';
import {
  sampleForestDensityMask,
  sampleTerrainHeight,
  sampleTerrainSlopeDegrees,
} from '@/r3f/environment/terrainMath';
import type {
  CellDiff,
  CellState,
  CompactCellDiff,
  CompactOverlayDiff,
  FireCellStage,
  FireClusterSummary,
  FireIntensityLevel,
  SimulationMetrics,
  SimulationParams,
} from '@/types';
import { sampleDeterministicWind } from './wind';

export const TOTAL_CELLS = GRID_SIZE * GRID_SIZE; // 10,000

const STAGE_HEALTHY: FireCellStage = 0;
const STAGE_AT_RISK: FireCellStage = 1;
const STAGE_SCORCHED: FireCellStage = 2;
const STAGE_BURNING: FireCellStage = 3;
const STAGE_BURNED: FireCellStage = 4;

/** Default atmospheric ignition corridor right inside main forested camera vista */
export const DEFAULT_IGNITION_ORIGIN: { col: number; row: number } = {
  col: 50,
  row: 48,
};

function stageToLegacyCellState(stage: FireCellStage): CellState {
  if (stage === STAGE_BURNING) return 'burning';
  if (stage === STAGE_BURNED) return 'burned';
  return 'healthy';
}

function deterministicCellRand(seed: number, tick: number, idx: number, salt = 0): number {
  let h = (seed ^ Math.imul(tick + 1, 374761393) ^ Math.imul(idx + 1, 668265263) ^ Math.imul(salt + 1, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vegetationDensityToScalar(d: SimulationParams['vegetationDensity']): number {
  switch (d) {
    case 'low':
      return 0.58;
    case 'medium':
      return 1.0;
    case 'high':
      return 1.42;
  }
}

export function classifyIntensityLevel(peakIntensity: number): FireIntensityLevel {
  if (peakIntensity >= 1.02) return 'EXTREME';
  if (peakIntensity >= 0.72) return 'HIGH';
  if (peakIntensity >= 0.4) return 'MODERATE';
  return 'LOW';
}

export class FireSimulationEngine {
  private readonly elevation = new Float32Array(TOTAL_CELLS);
  private readonly slopeDeg = new Float32Array(TOTAL_CELLS);
  private readonly forestCover = new Float32Array(TOTAL_CELLS);

  private readonly stage = new Uint8Array(TOTAL_CELLS);
  private readonly heat = new Float32Array(TOTAL_CELLS);
  private readonly heatDelta = new Float32Array(TOTAL_CELLS);
  private readonly intensity = new Float32Array(TOTAL_CELLS);
  private readonly emberHeat = new Float32Array(TOTAL_CELLS);
  private readonly burnElapsed = new Float32Array(TOTAL_CELLS);
  private readonly burnDuration = new Float32Array(TOTAL_CELLS);
  private readonly initialFuel = new Float32Array(TOTAL_CELLS);
  private readonly firebreak = new Uint8Array(TOTAL_CELLS);
  private readonly waterCooling = new Float32Array(TOTAL_CELLS);

  // Dirty-diff baseline tracking to avoid cloning/emitting unchanged cells
  private readonly syncedStage = new Uint8Array(TOTAL_CELLS);
  private readonly syncedIntensity = new Float32Array(TOTAL_CELLS);
  private readonly syncedBurnProgress = new Float32Array(TOTAL_CELLS);
  private readonly syncedEmber = new Float32Array(TOTAL_CELLS);
  private readonly syncedHeat = new Float32Array(TOTAL_CELLS);
  private readonly syncedFirebreak = new Uint8Array(TOTAL_CELLS);
  private readonly syncedWater = new Float32Array(TOTAL_CELLS);

  private lastEffectSummary = {
    suppressedCells: 0,
    extinguishedCells: 0,
    firebreakCellsPlaced: 0,
  };

  private seed = 20261128;
  private tickNumber = 0;
  private elapsedSimSeconds = 0;
  private initializedTerrain = false;

  constructor() {
    this.precomputeTerrainFields();
  }

  private precomputeTerrainFields(): void {
    if (this.initializedTerrain) return;
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const idx = row * GRID_SIZE + col;
        const { x, z } = gridToWorldCenter(col, row);
        this.elevation[idx] = sampleTerrainHeight(x, z);
        this.slopeDeg[idx] = sampleTerrainSlopeDegrees(x, z);
        this.forestCover[idx] = sampleForestDensityMask(x, z);
      }
    }
    this.initializedTerrain = true;
  }

  public reset(
    seed: number,
    origins: Array<{ x: number; y: number }> = [],
    initialFirebreaks: Array<{ col: number; row: number }> = []
  ): CompactCellDiff[] {
    this.seed = Number.isFinite(seed) ? Math.floor(seed) : 20261128;
    this.tickNumber = 0;
    this.elapsedSimSeconds = 0;
    this.lastEffectSummary = {
      suppressedCells: 0,
      extinguishedCells: 0,
      firebreakCellsPlaced: 0,
    };

    for (let idx = 0; idx < TOTAL_CELLS; idx++) {
      this.stage[idx] = STAGE_HEALTHY;
      this.heat[idx] = 0;
      this.heatDelta[idx] = 0;
      this.intensity[idx] = 0;
      this.emberHeat[idx] = 0;
      this.burnElapsed[idx] = 0;
      this.firebreak[idx] = 0;
      this.waterCooling[idx] = 0;

      // Combine real landscape tree density with natural micro-patch fuel variation
      const cover = this.forestCover[idx];
      const fuelJitter = 0.8 + deterministicCellRand(this.seed, 0, idx, 11) * 0.4;
      const fuel = Math.max(0.18, Math.min(1.35, (0.28 + cover * 0.92) * fuelJitter));
      this.initialFuel[idx] = fuel;
      this.burnDuration[idx] = 9 + fuel * 14;

      this.syncedStage[idx] = STAGE_HEALTHY;
      this.syncedIntensity[idx] = 0;
      this.syncedBurnProgress[idx] = 0;
      this.syncedEmber[idx] = 0;
      this.syncedHeat[idx] = 0;
      this.syncedFirebreak[idx] = 0;
      this.syncedWater[idx] = 0;
    }

    if (initialFirebreaks.length > 0) {
      for (const fb of initialFirebreaks) {
        if (
          Number.isInteger(fb.col) &&
          Number.isInteger(fb.row) &&
          fb.col >= 0 &&
          fb.col < GRID_SIZE &&
          fb.row >= 0 &&
          fb.row < GRID_SIZE
        ) {
          const idx = fb.row * GRID_SIZE + fb.col;
          this.firebreak[idx] = 1;
          this.initialFuel[idx] = 0.06;
          this.burnDuration[idx] = 4;
        }
      }
    }

    const touched: CompactCellDiff[] = [];
    for (const o of origins) {
      touched.push(...this.igniteCell(o.x, o.y, 1));
    }
    return touched;
  }

  /**
   * Ignites target grid cell (col, row) and gently heats immediate perimeter.
   */
  public igniteCell(col: number, row: number, radiusCells = 1): CompactCellDiff[] {
    if (
      !Number.isInteger(col) ||
      !Number.isInteger(row) ||
      col < 0 ||
      col >= GRID_SIZE ||
      row < 0 ||
      row >= GRID_SIZE
    ) {
      return [];
    }

    const rMax = Math.max(0, Math.min(3, Math.floor(radiusCells)));
    const coreRadius = rMax >= 2 ? 1.15 : 0.65;
    for (let dr = -rMax; dr <= rMax; dr++) {
      for (let dc = -rMax; dc <= rMax; dc++) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
        const dist = Math.hypot(dr, dc);
        if (dist > rMax + 0.35) continue;

        const idx = nr * GRID_SIZE + nc;
        if (this.stage[idx] === STAGE_BURNED || this.isBarrierCell(idx)) continue;

        if (dist <= coreRadius) {
          this.stage[idx] = STAGE_BURNING;
          this.heat[idx] = 1.0;
          this.intensity[idx] = Math.max(this.intensity[idx], 0.58 + this.initialFuel[idx] * 0.25);
          this.burnElapsed[idx] = Math.min(this.burnElapsed[idx], 0.5);
        } else if (this.stage[idx] < STAGE_BURNING) {
          const boost = 0.45 * (1 - dist / (rMax + 0.6));
          this.heat[idx] = Math.min(0.95, Math.max(this.heat[idx], boost));
          if (this.heat[idx] >= 0.58) {
            this.stage[idx] = STAGE_SCORCHED;
          } else if (this.heat[idx] >= 0.22 && this.stage[idx] < STAGE_AT_RISK) {
            this.stage[idx] = STAGE_AT_RISK;
          }
        }
      }
    }

    return this.collectDirtyCells();
  }

  /**
   * Deploys water / retardant spray onto grid sector (col, row), cooling active
   * heat, knocking down flame intensity (bounded by fuel/burn progress), and
   * applying persistent moisture dampness against immediate re-ignition.
   */
  public applyWaterSuppression(
    col: number,
    row: number,
    radiusCells = 2.2,
    strength = 0.9
  ) {
    if (
      !Number.isFinite(col) ||
      !Number.isFinite(row) ||
      col < 0 ||
      col >= GRID_SIZE ||
      row < 0 ||
      row >= GRID_SIZE
    ) {
      this.lastEffectSummary = {
        suppressedCells: 0,
        extinguishedCells: 0,
        firebreakCellsPlaced: 0,
      };
      return this.buildStepResult();
    }

    const rCap = Math.max(0.5, Math.min(5, Number.isFinite(radiusCells) ? radiusCells : 2.2));
    const powerCap = Math.max(0.2, Math.min(1.0, Number.isFinite(strength) ? strength : 0.9));
    const rCeil = Math.ceil(rCap);
    let suppressedCells = 0;
    let extinguishedCells = 0;

    for (let dr = -rCeil; dr <= rCeil; dr++) {
      for (let dc = -rCeil; dc <= rCeil; dc++) {
        const nr = Math.round(row) + dr;
        const nc = Math.round(col) + dc;
        if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
        const dist = Math.hypot(dc, dr);
        if (dist > rCap + 0.35) continue;

        const falloff = Math.max(0.18, 1 - dist / (rCap + 0.55));
        const coolPower = Math.min(1, powerCap * falloff);
        const idx = nr * GRID_SIZE + nc;

        this.waterCooling[idx] = Math.min(
          1,
          Math.max(this.waterCooling[idx], 0.35 + coolPower * 0.65)
        );
        this.heat[idx] = Math.max(
          0,
          this.heat[idx] * (1 - 0.86 * coolPower) - 0.24 * coolPower
        );
        this.emberHeat[idx] *= 1 - 0.9 * coolPower;

        const st = this.stage[idx];
        if (st === STAGE_BURNING) {
          suppressedCells += 1;
          this.intensity[idx] *= 1 - 0.9 * coolPower;
          if (this.intensity[idx] < 0.16) {
            extinguishedCells += 1;
            const dur = Math.max(1, this.burnDuration[idx]);
            const prog = this.burnElapsed[idx] / dur;
            this.intensity[idx] = 0;
            this.emberHeat[idx] *= 0.12;
            this.heat[idx] = Math.min(this.heat[idx], 0.28);
            this.stage[idx] = prog > 0.62 ? STAGE_BURNED : STAGE_AT_RISK;
          }
        } else if (st === STAGE_SCORCHED || st === STAGE_AT_RISK) {
          suppressedCells += 1;
          this.stage[idx] =
            this.heat[idx] >= 0.58
              ? STAGE_SCORCHED
              : this.heat[idx] >= 0.22
              ? STAGE_AT_RISK
              : STAGE_HEALTHY;
        }
      }
    }

    this.lastEffectSummary = {
      suppressedCells,
      extinguishedCells,
      firebreakCellsPlaced: 0,
    };
    return this.buildStepResult();
  }

  /**
   * Constructs mineral-soil firebreak / containment barrier cells directly
   * in the simulation grid, stripping available fuel cleanly along the line.
   */
  public applyFirebreakCells(cells: Array<{ col: number; row: number }>) {
    let firebreakCellsPlaced = 0;

    for (const c of cells) {
      if (
        !Number.isInteger(c.col) ||
        !Number.isInteger(c.row) ||
        c.col < 0 ||
        c.col >= GRID_SIZE ||
        c.row < 0 ||
        c.row >= GRID_SIZE
      ) {
        continue;
      }

      const idx = c.row * GRID_SIZE + c.col;
      if (this.firebreak[idx] === 0) {
        firebreakCellsPlaced += 1;
      }
      this.firebreak[idx] = 1;

      if (this.stage[idx] < STAGE_BURNING) {
        this.initialFuel[idx] = Math.min(this.initialFuel[idx], 0.06);
        this.burnDuration[idx] = 4;
        this.heat[idx] *= 0.25;
        this.stage[idx] =
          this.heat[idx] >= 0.58
            ? STAGE_SCORCHED
            : this.heat[idx] >= 0.22
            ? STAGE_AT_RISK
            : STAGE_HEALTHY;
      } else if (this.stage[idx] === STAGE_BURNING) {
        // Scraping containment edge along an active burning boundary slightly reduces remaining fuel
        this.initialFuel[idx] = Math.min(this.initialFuel[idx], 0.35);
        this.intensity[idx] *= 0.72;
      }
    }

    this.lastEffectSummary = {
      suppressedCells: 0,
      extinguishedCells: 0,
      firebreakCellsPlaced,
    };
    return this.buildStepResult();
  }

  public step(dtSeconds: number, rawParams: SimulationParams): {
    changed: CellDiff[];
    compactChanges: CompactCellDiff[];
    overlayChanges: CompactOverlayDiff[];
    clusters: FireClusterSummary[];
    metrics: SimulationMetrics;
    effectSummary: {
      suppressedCells: number;
      extinguishedCells: number;
      firebreakCellsPlaced: number;
    };
  } {
    const dt = Math.max(0.05, Math.min(2.5, Number.isFinite(dtSeconds) ? dtSeconds : 0.5));
    this.tickNumber += 1;
    this.elapsedSimSeconds += dt;

    // Sanitize incoming UI parameters
    const windSpeedBase = Math.max(0, Math.min(50, Number.isFinite(rawParams.windSpeed) ? rawParams.windSpeed : 10));
    const windDirBase = Number.isFinite(rawParams.windDirection) ? rawParams.windDirection : 0;
    const temperature = Math.max(10, Math.min(45, Number.isFinite(rawParams.temperature) ? rawParams.temperature : 25));
    const humidity = Math.max(0, Math.min(100, Number.isFinite(rawParams.humidity) ? rawParams.humidity : 40));
    const fuelMoisture = Math.max(5, Math.min(30, Number.isFinite(rawParams.fuelMoisture) ? rawParams.fuelMoisture : 15));
    const intervention = Math.max(0, Math.min(1, Number.isFinite(rawParams.interventionLevel) ? rawParams.interventionLevel : 0));
    const globalDensity = vegetationDensityToScalar(rawParams.vegetationDensity);

    const wind = sampleDeterministicWind(windSpeedBase, windDirBase, this.elapsedSimSeconds);
    const windNorm = wind.speedKmH / 50;

    // Normalized environmental flammability scalar
    const tempFactor = 0.65 + ((temperature - 10) / 35) * 0.95;          // [0.65..1.60]
    const humidityFactor = 1.18 - (humidity / 100) * 0.62;               // [0.56..1.18]
    const fmcFactor = Math.max(0.28, 1.25 - ((fuelMoisture - 5) / 25) * 0.88); // [0.37..1.25]
    const suppressionFactor = 1.0 - intervention * 0.72;
    const weatherMult = tempFactor * humidityFactor * fmcFactor * globalDensity * suppressionFactor;
    const evapRate =
      (0.01 + ((temperature - 10) / 35) * 0.017 + windNorm * 0.009) * dt;

    this.lastEffectSummary = {
      suppressedCells: 0,
      extinguishedCells: 0,
      firebreakCellsPlaced: 0,
    };
    this.heatDelta.fill(0);

    // ── Pass 1: Combustion evolution + flux cast to 8 neighbors (+ wind spotting) ──
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const idx = row * GRID_SIZE + col;
        const st = this.stage[idx];

        if (st === STAGE_BURNED) {
          // Gradually cool glowing ground/trunk embers over ~18s while staying burned
          if (this.emberHeat[idx] > 0.005) {
            this.emberHeat[idx] = Math.max(0, this.emberHeat[idx] - dt * 0.055);
          }
          this.intensity[idx] = 0;
          continue;
        }

        if (st !== STAGE_BURNING) continue;

        this.burnElapsed[idx] += dt * (0.85 + weatherMult * 0.22);
        const dur = Math.max(4, this.burnDuration[idx]);
        const progress = Math.min(1, this.burnElapsed[idx] / dur);

        // Intensity envelope: brisk climb (0..0.22), hot plateau/peak (0.22..0.7), decay tail
        let curve = 1.0;
        if (progress < 0.22) {
          curve = 0.35 + (progress / 0.22) * 0.65;
        } else if (progress > 0.7) {
          curve = Math.max(0.12, 1 - (progress - 0.7) / 0.32);
        }

        const localFuel = this.initialFuel[idx];
        const flicker = 0.92 + deterministicCellRand(this.seed, this.tickNumber, idx, 3) * 0.16;
        const wetDamp = 1 - this.waterCooling[idx] * 0.68;
        const curIntensity = Math.min(
          1.45,
          Math.max(
            0.05,
            (0.42 + localFuel * 0.56) *
              Math.min(1.4, weatherMult * 0.85) *
              (0.85 + windNorm * 0.48) *
              curve *
              flicker *
              wetDamp
          )
        );
        this.intensity[idx] = curIntensity;

        if (this.waterCooling[idx] > 0.35 && curIntensity < 0.1) {
          this.stage[idx] = progress > 0.6 ? STAGE_BURNED : STAGE_AT_RISK;
          this.intensity[idx] = 0;
          this.heat[idx] *= 0.35;
          continue;
        }

        if (progress >= 1.0) {
          this.stage[idx] = STAGE_BURNED;
          this.intensity[idx] = 0;
          this.emberHeat[idx] = 0.85;
          continue;
        }

        // Cast thermal radiation & convective spread flux to 8 neighbors
        const myElev = this.elevation[idx];
        const rMin = Math.max(0, row - 1);
        const rMax = Math.min(GRID_SIZE - 1, row + 1);
        const cMin = Math.max(0, col - 1);
        const cMax = Math.min(GRID_SIZE - 1, col + 1);

        for (let nr = rMin; nr <= rMax; nr++) {
          for (let nc = cMin; nc <= cMax; nc++) {
            if (nr === row && nc === col) continue;
            const nIdx = nr * GRID_SIZE + nc;
            const nStage = this.stage[nIdx];
            if (nStage === STAGE_BURNING || nStage === STAGE_BURNED) continue;

            const dx = nc - col;
            const dz = nr - row;

            // Block diagonal spread across a 4-connected barrier when both orthogonal corners are blocked
            if (dx !== 0 && dz !== 0) {
              const corner1Idx = row * GRID_SIZE + nc;
              const corner2Idx = nr * GRID_SIZE + col;
              if (this.isBarrierCell(corner1Idx) && this.isBarrierCell(corner2Idx)) {
                continue;
              }
            }

            const stepLen = Math.hypot(dx, dz);
            const dirX = dx / stepLen;
            const dirZ = dz / stepLen;

            // Canonical wind alignment dot product [-1..+1]
            const windDot = dirX * wind.vec.x + dirZ * wind.vec.z;
            const windBoost = Math.exp(windNorm * (windDot * 1.45));

            // Actual terrain elevation slope factor (upslope accelerates cleanly, bounded under extreme grade)
            const elevDiff = this.elevation[nIdx] - myElev;
            const slopeTan = Math.max(-0.8, Math.min(1.2, elevDiff / (stepLen * CELL_SIZE_METERS)));
            const slopeBoost = Math.min(3.8, Math.exp(slopeTan * 1.85));

            // Organic perimeter noise prevents geometric square/circle rings
            const edgeNoise = 0.62 + deterministicCellRand(this.seed, this.tickNumber, nIdx, 7 + idx) * 0.78;
            const distAtten = 1 / (stepLen * stepLen);
            const coverFactor = 0.3 + this.forestCover[nIdx] * 0.85;
            const fbAtten = this.firebreak[nIdx] ? 0.045 : this.firebreak[idx] ? 0.22 : 1.0;
            const wetAtten = 1 - this.waterCooling[nIdx] * 0.86;

            const rawFlux =
              0.24 *
              curIntensity *
              weatherMult *
              windBoost *
              slopeBoost *
              coverFactor *
              edgeNoise *
              distAtten *
              fbAtten *
              wetAtten *
              dt;

            const flux = Number.isFinite(rawFlux) ? Math.min(0.82, Math.max(0, rawFlux)) : 0;
            this.heatDelta[nIdx] += flux;
          }
        }

        // Long-range wind-driven ember spotting (realistically scaled at strong wind & hot crowns)
        if (windNorm > 0.42 && curIntensity > 0.78) {
          const spotRoll = deterministicCellRand(this.seed, this.tickNumber, idx, 91);
          const spotChance = (windNorm - 0.35) * curIntensity * 0.011;
          if (spotRoll < spotChance) {
            const hopDist = 2 + Math.floor(deterministicCellRand(this.seed, this.tickNumber, idx, 92) * 2.5 * windNorm);
            const jitterX = (deterministicCellRand(this.seed, this.tickNumber, idx, 93) - 0.5) * 1.1;
            const jitterZ = (deterministicCellRand(this.seed, this.tickNumber, idx, 94) - 0.5) * 1.1;
            const targetCol = Math.round(col + wind.vec.x * hopDist + jitterX);
            const targetRow = Math.round(row + wind.vec.z * hopDist + jitterZ);
            if (targetCol >= 0 && targetCol < GRID_SIZE && targetRow >= 0 && targetRow < GRID_SIZE) {
              const sIdx = targetRow * GRID_SIZE + targetCol;
              if (
                this.stage[sIdx] < STAGE_BURNING &&
                !this.isBarrierCell(sIdx) &&
                !this.isPathBlockedByBarrier(col, row, targetCol, targetRow)
              ) {
                const spotBarrier = 1 - this.waterCooling[sIdx] * 0.85;
                this.heatDelta[sIdx] += 0.38 * weatherMult * spotBarrier;
              }
            }
          }
        }
      }
    }

    // ── Pass 2: Apply accumulated heat, moisture cooling, evaporation & stage transitions ──
    for (let idx = 0; idx < TOTAL_CELLS; idx++) {
      if (this.waterCooling[idx] > 0) {
        this.waterCooling[idx] = Math.max(0, this.waterCooling[idx] - evapRate);
      }

      const st = this.stage[idx];
      if (st === STAGE_BURNING || st === STAGE_BURNED) continue;

      const dH = this.heatDelta[idx];
      const wetCool = this.waterCooling[idx] * 0.42 * dt;
      if (dH > 0) {
        this.heat[idx] = Math.max(0, Math.min(1.25, this.heat[idx] + dH - wetCool));
      } else if (this.heat[idx] > 0.001) {
        // Unburned cells cool passively + accelerated cooling when dampened with water
        this.heat[idx] = Math.max(0, this.heat[idx] - dt * 0.032 - wetCool);
      }

      const h = this.heat[idx];
      if (h <= 0.001 && st === STAGE_HEALTHY) continue;

      if (h >= 1.0 && !this.isBarrierCell(idx)) {
        this.stage[idx] = STAGE_BURNING;
        this.heat[idx] = 1.0;
        this.burnElapsed[idx] = 0;
        this.intensity[idx] = 0.4 + this.initialFuel[idx] * 0.35;
      } else if (h >= 0.58) {
        this.stage[idx] = STAGE_SCORCHED;
      } else if (h >= 0.22) {
        this.stage[idx] = STAGE_AT_RISK;
      } else if (this.waterCooling[idx] > 0.1) {
        this.stage[idx] = STAGE_HEALTHY;
      }
    }

    return this.buildStepResult();
  }

  private isBarrierCell(idx: number): boolean {
    return this.firebreak[idx] === 1 || this.initialFuel[idx] <= 0;
  }

  private isPathBlockedByBarrier(c0: number, r0: number, c1: number, r1: number): boolean {
    let x = c0;
    let y = r0;
    const dx = Math.abs(c1 - c0);
    const dy = Math.abs(r1 - r0);
    const sx = c0 < c1 ? 1 : -1;
    const sy = r0 < r1 ? 1 : -1;
    let err = dx - dy;

    const maxSteps = dx + dy + 2;
    for (let step = 0; step < maxSteps; step++) {
      if (x === c1 && y === r1) break;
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
        const corner1Idx = prevY * GRID_SIZE + (prevX + sx);
        const corner2Idx = (prevY + sy) * GRID_SIZE + prevX;
        if (this.isBarrierCell(corner1Idx) && this.isBarrierCell(corner2Idx)) {
          return true;
        }
      }

      if (this.isBarrierCell(y * GRID_SIZE + x)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Captures currently synced cell/overlay indices so a full reset + fast-forward
   * can emit cleared diffs for cells that reverted back to healthy/dry.
   */
  public captureDirtySyncIndices(): {
    cellIndices: number[];
    overlayIndices: number[];
  } {
    const cellIndices: number[] = [];
    const overlayIndices: number[] = [];
    for (let idx = 0; idx < TOTAL_CELLS; idx++) {
      if (
        this.syncedStage[idx] !== STAGE_HEALTHY ||
        this.syncedIntensity[idx] > 0 ||
        this.syncedBurnProgress[idx] > 0 ||
        this.syncedEmber[idx] > 0 ||
        this.syncedHeat[idx] > 0
      ) {
        cellIndices.push(idx);
      }
      if (this.syncedFirebreak[idx] !== 0 || this.syncedWater[idx] > 0) {
        overlayIndices.push(idx);
      }
    }
    return { cellIndices, overlayIndices };
  }

  /**
   * Resets internal dirty-diff baseline so the next `buildStepResult()` emits a
   * full snapshot of all non-default cells/overlays plus any stale cleared cells.
   */
  public markFullSnapshotDirty(staleBaseline?: {
    cellIndices: number[];
    overlayIndices: number[];
  }): void {
    this.syncedStage.fill(STAGE_HEALTHY);
    this.syncedIntensity.fill(0);
    this.syncedBurnProgress.fill(0);
    this.syncedEmber.fill(0);
    this.syncedHeat.fill(0);
    this.syncedFirebreak.fill(0);
    this.syncedWater.fill(0);

    if (staleBaseline) {
      for (const idx of staleBaseline.cellIndices) {
        if (
          this.stage[idx] === STAGE_HEALTHY &&
          this.intensity[idx] === 0 &&
          this.burnElapsed[idx] === 0 &&
          this.emberHeat[idx] === 0 &&
          this.heat[idx] === 0
        ) {
          this.syncedStage[idx] = 255;
        }
      }
      for (const idx of staleBaseline.overlayIndices) {
        if (this.firebreak[idx] === 0 && this.waterCooling[idx] === 0) {
          this.syncedFirebreak[idx] = 255;
        }
      }
    }
  }

  private collectDirtyCells(): CompactCellDiff[] {
    const diffs: CompactCellDiff[] = [];
    for (let idx = 0; idx < TOTAL_CELLS; idx++) {
      const st = this.stage[idx] as FireCellStage;
      const inten = this.intensity[idx];
      const dur = Math.max(1, this.burnDuration[idx]);
      const prog = st === STAGE_BURNED ? 1 : Math.min(1, this.burnElapsed[idx] / dur);
      const ember = this.emberHeat[idx];
      const h = this.heat[idx];

      const stageChanged = st !== this.syncedStage[idx];
      const valChanged =
        Math.abs(inten - this.syncedIntensity[idx]) >= 0.04 ||
        Math.abs(prog - this.syncedBurnProgress[idx]) >= 0.04 ||
        Math.abs(ember - this.syncedEmber[idx]) >= 0.05 ||
        Math.abs(h - this.syncedHeat[idx]) >= 0.06;

      if (!stageChanged && !valChanged) continue;

      this.syncedStage[idx] = st;
      this.syncedIntensity[idx] = inten;
      this.syncedBurnProgress[idx] = prog;
      this.syncedEmber[idx] = ember;
      this.syncedHeat[idx] = h;

      const row = Math.floor(idx / GRID_SIZE);
      const col = idx % GRID_SIZE;
      diffs.push({
        idx,
        col,
        row,
        stage: st,
        intensity: inten,
        burnProgress: prog,
        heat: Math.min(1, h),
        emberHeat: ember,
      });
    }
    return diffs;
  }

  private collectDirtyOverlays(): CompactOverlayDiff[] {
    const diffs: CompactOverlayDiff[] = [];
    for (let idx = 0; idx < TOTAL_CELLS; idx++) {
      const fb = this.firebreak[idx] ? 1 : 0;
      const wc = this.waterCooling[idx];
      if (
        fb !== this.syncedFirebreak[idx] ||
        Math.abs(wc - this.syncedWater[idx]) >= 0.04 ||
        (wc === 0 && this.syncedWater[idx] !== 0)
      ) {
        this.syncedFirebreak[idx] = fb;
        this.syncedWater[idx] = wc;
        diffs.push({ idx, firebreak: fb as 0 | 1, waterCooling: wc });
      }
    }
    return diffs;
  }

  public buildStepResult(extraDiffs: CompactCellDiff[] = []): {
    changed: CellDiff[];
    compactChanges: CompactCellDiff[];
    overlayChanges: CompactOverlayDiff[];
    clusters: FireClusterSummary[];
    metrics: SimulationMetrics;
    effectSummary: {
      suppressedCells: number;
      extinguishedCells: number;
      firebreakCellsPlaced: number;
    };
  } {
    const freshDiffs = this.collectDirtyCells();
    const compactChanges =
      extraDiffs.length > 0 ? [...extraDiffs, ...freshDiffs] : freshDiffs;
    const overlayChanges = this.collectDirtyOverlays();
    const changed: CellDiff[] = compactChanges.map((d) => ({
      x: d.col,
      y: d.row,
      state: stageToLegacyCellState(d.stage),
    }));

    let activeBurningCount = 0;
    let burnedCount = 0;
    let scorchedCount = 0;
    let atRiskCount = 0;
    let sumIntensity = 0;
    let peakIntensity = 0;

    // Coarse 5×5 cell spatial cluster aggregation (20×20 = 400 macro regions)
    const MACRO_DIM = 20;
    const MACRO_CELLS = 5;
    const binSumX = new Float32Array(MACRO_DIM * MACRO_DIM);
    const binSumY = new Float32Array(MACRO_DIM * MACRO_DIM);
    const binSumZ = new Float32Array(MACRO_DIM * MACRO_DIM);
    const binSumInt = new Float32Array(MACRO_DIM * MACRO_DIM);
    const binMaxInt = new Float32Array(MACRO_DIM * MACRO_DIM);
    const binCrownSum = new Float32Array(MACRO_DIM * MACRO_DIM);
    const binCount = new Uint16Array(MACRO_DIM * MACRO_DIM);

    for (let idx = 0; idx < TOTAL_CELLS; idx++) {
      const st = this.stage[idx];
      if (st === STAGE_BURNING) {
        activeBurningCount++;
        const inten = this.intensity[idx];
        sumIntensity += inten;
        if (inten > peakIntensity) peakIntensity = inten;

        const row = Math.floor(idx / GRID_SIZE);
        const col = idx % GRID_SIZE;
        const mRow = Math.floor(row / MACRO_CELLS);
        const mCol = Math.floor(col / MACRO_CELLS);
        const mIdx = mRow * MACRO_DIM + mCol;

        const { x, z } = gridToWorldCenter(col, row);
        binSumX[mIdx] += x * inten;
        binSumY[mIdx] += this.elevation[idx] * inten;
        binSumZ[mIdx] += z * inten;
        binSumInt[mIdx] += inten;
        if (inten > binMaxInt[mIdx]) binMaxInt[mIdx] = inten;
        if (inten > 0.62) binCrownSum[mIdx] += 1;
        binCount[mIdx] += 1;
      } else if (st === STAGE_BURNED) {
        burnedCount++;
      } else if (st === STAGE_SCORCHED) {
        scorchedCount++;
      } else if (st === STAGE_AT_RISK) {
        atRiskCount++;
      }
    }

    const clusters: FireClusterSummary[] = [];
    for (let m = 0; m < MACRO_DIM * MACRO_DIM; m++) {
      const cnt = binCount[m];
      if (cnt === 0) continue;
      const wSum = Math.max(0.001, binSumInt[m]);
      clusters.push({
        id: m,
        worldX: binSumX[m] / wSum,
        worldY: binSumY[m] / wSum,
        worldZ: binSumZ[m] / wSum,
        intensity: binMaxInt[m],
        radius: 18 + Math.sqrt(cnt) * 14,
        cellCount: cnt,
        crownRatio: binCrownSum[m] / cnt,
      });
    }

    // Prioritize strongest active fire clusters for lighting & volumetric focus (cap at 24)
    clusters.sort((a, b) => b.intensity * b.cellCount - a.intensity * a.cellCount);
    if (clusters.length > 24) clusters.length = 24;

    const meanIntensity = activeBurningCount > 0 ? sumIntensity / activeBurningCount : 0;
    // Each cell is 20m × 20m = 400 m² = 0.04 hectares
    const areaBurnedHectares = Number(((activeBurningCount + burnedCount) * 0.04).toFixed(2));
    const isCompleted =
      this.tickNumber > 0 && activeBurningCount === 0 && burnedCount > 0;

    return {
      changed,
      compactChanges,
      overlayChanges,
      clusters,
      metrics: {
        activeBurningCount,
        burnedCount,
        scorchedCount,
        atRiskCount,
        meanIntensity,
        peakIntensity,
        intensityLevel: classifyIntensityLevel(peakIntensity),
        elapsedSimSeconds: Number(this.elapsedSimSeconds.toFixed(1)),
        areaBurnedHectares,
        isCompleted,
      },
      effectSummary: { ...this.lastEffectSummary },
    };
  }
}
