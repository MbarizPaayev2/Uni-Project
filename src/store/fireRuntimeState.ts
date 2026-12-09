// ============================================================
// Off-React Mutable Runtime Buffer for 60 FPS Fire Rendering
// Avoids storing 10,000-cell typed arrays or per-frame flame/particle
// buffers inside React/Zustand state.
//
// Updated incrementally ONLY for dirty cells emitted by the Worker.
// Read safely inside R3F `useFrame` hooks with monotonic version tokens.
// ============================================================

import { GRID_SIZE } from '@/lib/worldGrid';
import type {
  CompactCellDiff,
  CompactOverlayDiff,
  FireClusterSummary,
} from '@/types';

export interface HoverGridCell {
  col: number;
  row: number;
  x: number;
  y: number;
  z: number;
  inBounds: boolean;
}

export interface WaterBurstFX {
  id: number;
  x: number;
  y: number;
  z: number;
  radiusMeters: number;
  createdAt: number;
}

export const RUNTIME_TOTAL_CELLS = GRID_SIZE * GRID_SIZE; // 10,000

class FireRuntimeState {
  public readonly cellStage = new Uint8Array(RUNTIME_TOTAL_CELLS);
  public readonly cellIntensity = new Float32Array(RUNTIME_TOTAL_CELLS);
  public readonly cellBurnProgress = new Float32Array(RUNTIME_TOTAL_CELLS);
  public readonly cellHeat = new Float32Array(RUNTIME_TOTAL_CELLS);
  public readonly cellEmberHeat = new Float32Array(RUNTIME_TOTAL_CELLS);

  /**
   * 100×100 RGBA Uint8Array mapped directly to GPU DataTexture for burned ground:
   *   R = active combustion glow + cooling ember heat
   *   G = pre-heat scorched ground browning (desiccated leaf litter)
   *   B = permanent burned ash / char progress
   *   A = 255
   */
  public readonly terrainBurnRGBA = new Uint8Array(RUNTIME_TOTAL_CELLS * 4);

  /** Phase 6 cell-level firebreak barrier mask (0 | 1) and active water cooling [0..1] */
  public readonly cellFirebreak = new Uint8Array(RUNTIME_TOTAL_CELLS);
  public readonly cellWaterCooling = new Float32Array(RUNTIME_TOTAL_CELLS);

  /**
   * 100×100 RGBA Uint8Array mapped to GPU DataTexture for tactical terrain modifications:
   *   R = firebreak dug earth strip (0 or 255)
   *   G = water retardant/cooling wetness [0..255]
   *   B = 0
   *   A = 255
   */
  public readonly scenarioOverlayRGBA = new Uint8Array(RUNTIME_TOTAL_CELLS * 4);

  /** Current list of active BURNING (stage === 3) cell indices for O(active) emitters */
  public burningCells: number[] = [];
  /** Current spatial fire clusters (max 24) sorted by intensity */
  public clusters: FireClusterSummary[] = [];

  /** Dirty tracking tokens consumed independently by each renderer subsystem */
  public terrainTextureVersion = 0;
  public overlayTextureVersion = 0;
  public treeVisualVersion = 0;
  /** Incremented on every reset() so visual layers can drop cached burn state. */
  public resetSeq = 0;
  public readonly dirtyTreeCells = new Set<number>();

  /** Ephemeral 3D interaction & burst state (read inside useFrame at 60 FPS) */
  public hoverGrid: HoverGridCell | null = null;
  public firebreakAnchor: HoverGridCell | null = null;
  public waterBursts: WaterBurstFX[] = [];
  private waterBurstSeq = 0;

  constructor() {
    this.reset();
  }

  public pushWaterBurst(x: number, y: number, z: number, radiusMeters: number): void {
    this.waterBurstSeq += 1;
    this.waterBursts.push({
      id: this.waterBurstSeq,
      x,
      y,
      z,
      radiusMeters,
      createdAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    });
    if (this.waterBursts.length > 16) {
      this.waterBursts.shift();
    }
  }

  public reset(): void {
    this.resetSeq += 1;
    this.cellStage.fill(0);
    this.cellIntensity.fill(0);
    this.cellBurnProgress.fill(0);
    this.cellHeat.fill(0);
    this.cellEmberHeat.fill(0);
    this.cellFirebreak.fill(0);
    this.cellWaterCooling.fill(0);

    for (let i = 0; i < RUNTIME_TOTAL_CELLS; i++) {
      const p = i * 4;
      this.terrainBurnRGBA[p] = 0;
      this.terrainBurnRGBA[p + 1] = 0;
      this.terrainBurnRGBA[p + 2] = 0;
      this.terrainBurnRGBA[p + 3] = 255;

      this.scenarioOverlayRGBA[p] = 0;
      this.scenarioOverlayRGBA[p + 1] = 0;
      this.scenarioOverlayRGBA[p + 2] = 0;
      this.scenarioOverlayRGBA[p + 3] = 255;
    }

    this.burningCells = [];
    this.clusters = [];
    this.dirtyTreeCells.clear();
    this.hoverGrid = null;
    this.firebreakAnchor = null;
    this.waterBursts = [];
    // Mark all 0..9999 cells dirty if any lingering trees need restore on reset
    this.treeVisualVersion += 1;
    this.terrainTextureVersion += 1;
    this.overlayTextureVersion += 1;
  }

  public applyWorkerUpdate(
    compactChanges: CompactCellDiff[],
    clusters: FireClusterSummary[],
    overlayChanges: CompactOverlayDiff[] = []
  ): void {
    this.clusters = clusters;

    if (overlayChanges.length > 0) {
      for (let i = 0; i < overlayChanges.length; i++) {
        const o = overlayChanges[i];
        const idx = o.idx;
        if (idx < 0 || idx >= RUNTIME_TOTAL_CELLS) continue;

        const prevFb = this.cellFirebreak[idx];
        this.cellFirebreak[idx] = o.firebreak;
        this.cellWaterCooling[idx] = o.waterCooling;

        const p = idx * 4;
        this.scenarioOverlayRGBA[p] = o.firebreak ? 255 : 0;
        this.scenarioOverlayRGBA[p + 1] = Math.round(
          Math.max(0, Math.min(1, o.waterCooling)) * 255
        );
        this.scenarioOverlayRGBA[p + 2] = 0;
        this.scenarioOverlayRGBA[p + 3] = 255;

        if (prevFb !== o.firebreak) {
          this.dirtyTreeCells.add(idx);
        }
      }
      this.overlayTextureVersion += 1;
      if (this.dirtyTreeCells.size > 0) {
        this.treeVisualVersion += 1;
      }
    }

    if (compactChanges.length > 0) {
      for (let i = 0; i < compactChanges.length; i++) {
        const c = compactChanges[i];
        const idx = c.idx;
        if (idx < 0 || idx >= RUNTIME_TOTAL_CELLS) continue;

        this.cellStage[idx] = c.stage;
        this.cellIntensity[idx] = c.intensity;
        this.cellBurnProgress[idx] = c.burnProgress;
        this.cellHeat[idx] = c.heat;
        this.cellEmberHeat[idx] = c.emberHeat;

        // Encode smoothed terrain char / scorch / glow RGBA texel
        const glow =
          c.stage === 3
            ? Math.min(1, c.intensity * 0.85)
            : c.stage === 4
            ? c.emberHeat * 0.65
            : 0;
        const scorched =
          c.stage === 1
            ? c.heat * 0.45
            : c.stage === 2
            ? Math.max(0.45, c.heat)
            : c.stage >= 3
            ? 1.0
            : 0;
        const charred =
          c.stage === 3
            ? Math.min(1, c.burnProgress * 0.92)
            : c.stage === 4
            ? 1.0
            : 0;

        const p = idx * 4;
        this.terrainBurnRGBA[p] = Math.round(glow * 255);
        this.terrainBurnRGBA[p + 1] = Math.round(scorched * 255);
        this.terrainBurnRGBA[p + 2] = Math.round(charred * 255);
        this.terrainBurnRGBA[p + 3] = 255;

        this.dirtyTreeCells.add(idx);
      }

      // Rebuild compact active burning index array cleanly once per worker tick
      const nextBurning: number[] = [];
      for (let idx = 0; idx < RUNTIME_TOTAL_CELLS; idx++) {
        if (this.cellStage[idx] === 3) {
          nextBurning.push(idx);
        }
      }
      this.burningCells = nextBurning;
      this.terrainTextureVersion += 1;
      this.treeVisualVersion += 1;
    }
  }
}

export const fireRuntimeState = new FireRuntimeState();
