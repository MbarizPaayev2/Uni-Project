'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { GRID_SIZE, gridToWorldCenter } from '@/lib/worldGrid';
import {
  sampleForestDensityMask,
  sampleTerrainHeight,
} from '@/r3f/environment/terrainMath';
import { windDirectionToVector2 } from '@/simulation/wind';
import { getZoneCells } from '@/scenarios/engine';
import type { ScenarioDefinition } from '@/scenarios/types';
import { fireRuntimeState } from '@/store/fireRuntimeState';
import { useSimulationStore } from '@/store/simulationStore';

export interface ScenarioMinimapProps {
  scenario: ScenarioDefinition;
  className?: string;
  sizePx?: number;
}

/**
 * Live 100×100 (2km × 2km) Tactical Minimap synced directly to FireRuntimeState:
 *  - Pre-shaded relief topography & vegetation tones
 *  - Dynamic real fire fronts, burned charcoal, water cooling pockets & firebreaks
 *  - Protected / Critical / Containment / Safe / Exclusion zone outlines
 *  - Click anywhere on minimap to glide camera focus cleanly to that grid sector
 */
export const ScenarioMinimap: React.FC<ScenarioMinimapProps> = ({
  scenario,
  className = '',
  sizePx = 176,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tickCount = useSimulationStore((s) => s.tickCount);
  const effectSeq = useSimulationStore((s) => s.lastEffectSummary.seq);
  const params = useSimulationStore((s) => s.params);

  // Cache static 100×100 terrain topography ImageData once per mount
  const terrainImageData = useMemo(() => {
    const data = new Uint8ClampedArray(GRID_SIZE * GRID_SIZE * 4);
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const idx = row * GRID_SIZE + col;
        const { x, z } = gridToWorldCenter(col, row);
        const h = sampleTerrainHeight(x, z);
        const cover = sampleForestDensityMask(x, z);
        const elevShade = Math.min(1, h / 65);
        const r = Math.round(14 + elevShade * 24 + (1 - cover) * 16);
        const g = Math.round(32 + cover * 24 + elevShade * 16);
        const b = Math.round(18 + elevShade * 14);
        const p = idx * 4;
        data[p] = r;
        data[p + 1] = g;
        data[p + 2] = b;
        data[p + 3] = 255;
      }
    }
    return data;
  }, []);

  // Precompute zone masks for lightweight crisp rendering
  const zoneCellsByType = useMemo(() => {
    return scenario.zones.map((zone) => ({
      zone,
      cells: getZoneCells(zone),
    }));
  }, [scenario]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Render 100x100 base simulation cells cleanly
    const offscreen =
      typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (!offscreen) return;
    offscreen.width = GRID_SIZE;
    offscreen.height = GRID_SIZE;
    const octx = offscreen.getContext('2d');
    if (!octx) return;

    const img = octx.createImageData(GRID_SIZE, GRID_SIZE);
    img.data.set(terrainImageData);

    const pulse = (Date.now() % 900) / 900;

    for (let idx = 0; idx < GRID_SIZE * GRID_SIZE; idx++) {
      const p = idx * 4;
      const st = fireRuntimeState.cellStage[idx];
      const fb = fireRuntimeState.cellFirebreak[idx];
      const wc = fireRuntimeState.cellWaterCooling[idx];

      if (st === 4) {
        // Burned charcoal dark ash
        img.data[p] = 28;
        img.data[p + 1] = 24;
        img.data[p + 2] = 23;
      } else if (st === 3) {
        // Active bright flame red-orange
        const inten = Math.min(1, fireRuntimeState.cellIntensity[idx]);
        img.data[p] = 255;
        img.data[p + 1] = Math.round(85 + inten * 110);
        img.data[p + 2] = 16;
      } else if (st === 2) {
        // Preheated scorched amber
        img.data[p] = 186;
        img.data[p + 1] = 112;
        img.data[p + 2] = 28;
      }

      if (fb === 1 && st !== 3) {
        // Excavated brown mineral firebreak trench
        img.data[p] = 178;
        img.data[p + 1] = 128;
        img.data[p + 2] = 68;
      }

      if (wc > 0.08 && st !== 3) {
        // Cool cyan moisture pocket
        const k = Math.min(0.85, wc * 0.85);
        img.data[p] = Math.round(img.data[p] * (1 - k) + 56 * k);
        img.data[p + 1] = Math.round(img.data[p + 1] * (1 - k) + 189 * k);
        img.data[p + 2] = Math.round(img.data[p + 2] * (1 - k) + 248 * k);
      }
    }

    // Subtle highlight for containment target corridors
    for (const { zone, cells } of zoneCellsByType) {
      if (zone.type !== 'CONTAINMENT') continue;
      for (const idx of cells) {
        if (fireRuntimeState.cellFirebreak[idx] === 1) continue;
        const p = idx * 4;
        img.data[p] = Math.round(img.data[p] * 0.55 + 56 * 0.45);
        img.data[p + 1] = Math.round(img.data[p + 1] * 0.55 + 189 * 0.45);
        img.data[p + 2] = Math.round(img.data[p + 2] * 0.55 + 248 * 0.45);
      }
    }

    octx.putImageData(img, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);

    // 2. Crisp vector overlays for zones
    const scale = canvas.width / GRID_SIZE;
    for (const zone of scenario.zones) {
      ctx.save();
      ctx.strokeStyle = zone.colorHex;
      ctx.lineWidth = zone.type === 'PROTECTED' || zone.type === 'CRITICAL' ? 2 : 1.4;
      if (zone.type === 'CONTAINMENT' || zone.type === 'EXCLUSION') {
        ctx.setLineDash([4, 3]);
      }

      if (zone.shape === 'corridor' && zone.corridorStart && zone.corridorEnd) {
        ctx.beginPath();
        ctx.moveTo(
          (zone.corridorStart.col + 0.5) * scale,
          (zone.corridorStart.row + 0.5) * scale
        );
        ctx.lineTo(
          (zone.corridorEnd.col + 0.5) * scale,
          (zone.corridorEnd.row + 0.5) * scale
        );
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(
          (zone.centerCol + 0.5) * scale,
          (zone.centerRow + 0.5) * scale,
          zone.radiusCells * scale,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    // Subtle grid crosshair labels
    ctx.fillStyle = 'rgba(240, 247, 241, 0.72)';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('N', canvas.width / 2 - 3, 10);
    void pulse;
  }, [scenario, terrainImageData, zoneCellsByType, tickCount, effectSeq]);

  const windVec = windDirectionToVector2(params.windDirection);
  const windAngleDeg = (Math.atan2(windVec.x, -windVec.z) * 180) / Math.PI;

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    const col = Math.max(5, Math.min(94, Math.round(nx * GRID_SIZE)));
    const row = Math.max(5, Math.min(94, Math.round(ny * GRID_SIZE)));
    const targetXZ = gridToWorldCenter(col, row);
    const ty = sampleTerrainHeight(targetXZ.x, targetXZ.z) + 6;
    useSimulationStore.getState().requestCameraFocus(
      [targetXZ.x, ty + 88, Math.min(920, targetXZ.z + 150)],
      [targetXZ.x, ty, targetXZ.z]
    );
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between text-[10px] font-mono text-text-secondary">
        <span>TAKTİKİ XƏRİTƏ (2×2 km)</span>
        <span className="inline-flex items-center gap-1 text-fire-400">
          <svg
            viewBox="0 0 16 16"
            className="w-3 h-3"
            style={{ transform: `rotate(${windAngleDeg}deg)` }}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M8 13V3" />
            <path d="m4.5 6.5 3.5-3.5 3.5 3.5" />
          </svg>
          {params.windSpeed} km/s
        </span>
      </div>

      <div className="relative rounded border border-forest-600/60 overflow-hidden bg-forest-950">
        <canvas
          ref={canvasRef}
          width={sizePx}
          height={sizePx}
          onClick={handleMinimapClick}
          title="Kameranızı həmin sektora yönəltmək üçün klikləyin"
          className="block w-full h-auto cursor-pointer"
        />
      </div>

      {/* Compact legend dots */}
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9px] font-mono text-text-muted">
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#06b6d4] inline-block" /> Qorunan
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#f59e0b] inline-block" /> Kritik
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#ff5a1f] inline-block" /> Alov
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#b28044] inline-block" /> Zolaq
        </span>
      </div>
    </div>
  );
};
