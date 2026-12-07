'use client';

import React, { useEffect, useState } from 'react';
import type { ScenarioDefinition } from '@/scenarios/types';

interface ScenarioGuideTacticalMapProps {
  scenario: ScenarioDefinition;
  activeStep: number; // 1 | 2 | 3
  autoPlay: boolean;
  onSelectStep: (step: number) => void;
  onToggleAutoPlay: () => void;
}

const GRID_MIN = 31;
const GRID_MAX = 66;
const SPAN = GRID_MAX - GRID_MIN;

function toPct(v: number): number {
  return ((v - GRID_MIN) / SPAN) * 100;
}

export const ScenarioGuideTacticalMap: React.FC<ScenarioGuideTacticalMapProps> = ({
  scenario,
  activeStep,
  autoPlay,
  onSelectStep,
  onToggleAutoPlay,
}) => {
  const [pulsePhase, setPulsePhase] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setPulsePhase((p) => (p + 1) % 100);
    }, 60);
    return () => clearInterval(id);
  }, []);

  // Auto-advance step every 3.5s when autoPlay is enabled
  useEffect(() => {
    if (!autoPlay) return;
    const id = setInterval(() => {
      onSelectStep(activeStep >= 3 ? 1 : activeStep + 1);
    }, 3500);
    return () => clearInterval(id);
  }, [autoPlay, activeStep, onSelectStep]);

  const progress = pulsePhase / 100; // 0..1 smooth loop

  const containmentZone = scenario.zones.find((z) => z.shape === 'corridor');
  const startPt = containmentZone?.corridorStart ?? {
    col: containmentZone?.centerCol ?? 45,
    row: containmentZone?.centerRow ?? 45,
  };
  const endPt = containmentZone?.corridorEnd ?? {
    col: (containmentZone?.centerCol ?? 45) + 8,
    row: containmentZone?.centerRow ?? 45,
  };

  // Interpolated cursor along corridor for Step 1
  const cursorCol = startPt.col + (endPt.col - startPt.col) * progress;
  const cursorRow = startPt.row + (endPt.row - startPt.row) * progress;

  // Wind vector in SVG space (0° = North/-row, 90° = East/+col)
  const rad = (scenario.initialParams.windDirection * Math.PI) / 180;
  const windDx = Math.sin(rad);
  const windDy = -Math.cos(rad);

  // Primary fire front water target: slightly downwind of first origin
  const mainOrigin = scenario.origins[0] ?? { col: 45, row: 45, radiusCells: 2 };
  const waterTargetCol = mainOrigin.col + windDx * 3.2;
  const waterTargetRow = mainOrigin.row + windDy * 3.2;

  // Secondary spark event if defined
  const sparkEvent = scenario.events.find((e) => e.spawnOrigin);

  return (
    <div className="rounded-hud border border-forest-600/70 bg-forest-950/90 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-mono uppercase tracking-wider text-sky-300 font-semibold">
          Praktiki Taktiki Sxem ({scenario.code}) · Addım {activeStep}/3
        </span>
        <div className="flex items-center gap-1.5">
          {[1, 2, 3].map((step) => (
            <button
              key={step}
              type="button"
              onClick={() => onSelectStep(step)}
              className={`px-2 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                activeStep === step
                  ? 'bg-fire-500/25 border-fire-400 text-fire-200 font-bold'
                  : 'bg-forest-900/70 border-forest-700 text-text-muted hover:text-text-primary'
              }`}
            >
              Addım {step}
            </button>
          ))}
          <button
            type="button"
            onClick={onToggleAutoPlay}
            className={`px-2 py-0.5 rounded text-[10px] font-mono border transition-colors ${
              autoPlay
                ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                : 'bg-forest-900/70 border-forest-700 text-text-secondary'
            }`}
          >
            {autoPlay ? '⏸ Avto' : '▶ Oynat'}
          </button>
        </div>
      </div>

      {/* SVG Tactical Grid */}
      <div className="relative w-full aspect-[16/10] max-h-64 rounded border border-forest-700/80 bg-[#08150b] overflow-hidden">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
          {/* Subtle Grid lines */}
          {[20, 40, 60, 80].map((pos) => (
            <React.Fragment key={pos}>
              <line
                x1={pos}
                y1={0}
                x2={pos}
                y2={100}
                stroke="rgba(74, 222, 128, 0.08)"
                strokeWidth="0.3"
              />
              <line
                x1={0}
                y1={pos}
                x2={100}
                y2={pos}
                stroke="rgba(74, 222, 128, 0.08)"
                strokeWidth="0.3"
              />
            </React.Fragment>
          ))}

          {/* Zones (Protected, Critical, Exclusion, Safe) */}
          {scenario.zones
            .filter((z) => z.shape === 'circle' && z.type !== 'INCIDENT')
            .map((z) => {
              const cx = toPct(z.centerCol);
              const cy = toPct(z.centerRow);
              const r = (z.radiusCells / SPAN) * 100;
              return (
                <g key={z.id}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill={`${z.colorHex}26`}
                    stroke={z.colorHex}
                    strokeWidth="0.7"
                    strokeDasharray={z.type === 'EXCLUSION' ? '1.5 1' : undefined}
                  />
                  <text
                    x={cx}
                    y={Math.max(5, cy - r - 1.8)}
                    textAnchor="middle"
                    fill={z.colorHex}
                    fontSize="3.1"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {z.nameAz}
                  </text>
                </g>
              );
            })}

          {/* Target Containment Corridor */}
          {containmentZone && (
            <g>
              <line
                x1={toPct(startPt.col)}
                y1={toPct(startPt.row)}
                x2={toPct(endPt.col)}
                y2={toPct(endPt.row)}
                stroke="#38bdf8"
                strokeWidth="2.4"
                strokeDasharray="2 1.4"
                strokeLinecap="round"
                opacity={activeStep === 1 ? 0.95 : 0.45}
              />
              {/* Carved trench progress (animated in Step 1, solid in Steps 2-3) */}
              <line
                x1={toPct(startPt.col)}
                y1={toPct(startPt.row)}
                x2={toPct(activeStep === 1 ? cursorCol : endPt.col)}
                y2={toPct(activeStep === 1 ? cursorRow : endPt.row)}
                stroke="#d97706"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              {/* Anchor pins */}
              <circle
                cx={toPct(startPt.col)}
                cy={toPct(startPt.row)}
                r="1.6"
                fill="#fbbf24"
              />
              <circle
                cx={toPct(endPt.col)}
                cy={toPct(endPt.row)}
                r="1.6"
                fill="#fbbf24"
              />
              <text
                x={(toPct(startPt.col) + toPct(endPt.col)) / 2}
                y={(toPct(startPt.row) + toPct(endPt.row)) / 2 - 3}
                textAnchor="middle"
                fill="#7dd3fc"
                fontSize="3.1"
                fontFamily="monospace"
              >
                {containmentZone.nameAz}
              </text>
            </g>
          )}

          {/* Fire Origins */}
          {scenario.origins.map((orig, idx) => {
            const ox = toPct(orig.col);
            const oy = toPct(orig.row);
            const baseR = (orig.radiusCells / SPAN) * 100;
            const spreadScale = activeStep === 3 ? 0.55 : 1 + progress * 0.45;
            return (
              <g key={idx}>
                <circle
                  cx={ox}
                  cy={oy}
                  r={baseR * spreadScale}
                  fill="rgba(249, 115, 22, 0.35)"
                  stroke="#f97316"
                  strokeWidth="0.7"
                />
                <circle cx={ox} cy={oy} r={1.8} fill="#ef4444" />
                {/* Wind push arrow from origin */}
                <line
                  x1={ox}
                  y1={oy}
                  x2={ox + windDx * 9}
                  y2={oy + windDy * 9}
                  stroke="#fb923c"
                  strokeWidth="0.8"
                  strokeDasharray="1.2 1"
                />
              </g>
            );
          })}

          {/* Step 1 Animated Digging Cursor */}
          {activeStep === 1 && (
            <g>
              <circle
                cx={toPct(cursorCol)}
                cy={toPct(cursorRow)}
                r={2.5 + Math.sin(progress * Math.PI * 4) * 0.7}
                fill="rgba(251, 191, 36, 0.28)"
                stroke="#fbbf24"
                strokeWidth="0.9"
              />
              <text
                x={toPct(cursorCol)}
                y={toPct(cursorRow) + 5.5}
                textAnchor="middle"
                fill="#fde68a"
                fontSize="3.1"
                fontFamily="monospace"
                fontWeight="bold"
              >
                [3] Zolaq Qazılır...
              </text>
            </g>
          )}

          {/* Step 2 Animated Water Drop */}
          {activeStep === 2 && (
            <g>
              <circle
                cx={toPct(waterTargetCol)}
                cy={toPct(waterTargetRow)}
                r={2 + progress * 6.5}
                fill="rgba(56, 189, 248, 0.25)"
                stroke="#38bdf8"
                strokeWidth="0.9"
                opacity={1 - progress * 0.7}
              />
              <circle
                cx={toPct(waterTargetCol)}
                cy={toPct(waterTargetRow)}
                r="2.1"
                fill="#0ea5e9"
              />
              <text
                x={toPct(waterTargetCol)}
                y={toPct(waterTargetRow) - 4.5}
                textAnchor="middle"
                fill="#bae6fd"
                fontSize="3.2"
                fontFamily="monospace"
                fontWeight="bold"
              >
                [2] Ön Cəbhəyə Su At!
              </text>
            </g>
          )}

          {/* Step 3 Secondary Spark Event & Stabilization */}
          {activeStep === 3 && (
            <g>
              {sparkEvent?.spawnOrigin && (
                <>
                  <circle
                    cx={toPct(sparkEvent.spawnOrigin.col)}
                    cy={toPct(sparkEvent.spawnOrigin.row)}
                    r={2.5 + Math.sin(progress * Math.PI * 6) * 1.1}
                    fill="rgba(239, 68, 68, 0.35)"
                    stroke="#ef4444"
                    strokeWidth="0.9"
                  />
                  <text
                    x={toPct(sparkEvent.spawnOrigin.col)}
                    y={toPct(sparkEvent.spawnOrigin.row) - 4}
                    textAnchor="middle"
                    fill="#fca5a5"
                    fontSize="3"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    ⚡ Yeni Qığılcım ({sparkEvent.threshold}s)
                  </text>
                </>
              )}
              <rect
                x={28}
                y={88}
                width={44}
                height={8.5}
                rx={1.8}
                fill="rgba(16, 185, 129, 0.25)"
                stroke="#34d399"
                strokeWidth="0.6"
              />
              <text
                x={50}
                y={93.7}
                textAnchor="middle"
                fill="#a7f3d0"
                fontSize="3.2"
                fontFamily="monospace"
                fontWeight="bold"
              >
                ✓ Sabitləşmə: ≤{scenario.stabilizeMaxBurningCells} ocaq ({scenario.stabilizeHoldSeconds}s)
              </text>
            </g>
          )}

          {/* Top-right Wind Compass inside SVG */}
          <g transform="translate(88, 12)">
            <circle
              cx="0"
              cy="0"
              r="7.5"
              fill="rgba(10, 26, 13, 0.85)"
              stroke="rgba(56, 189, 248, 0.6)"
              strokeWidth="0.6"
            />
            <line
              x1={-windDx * 4}
              y1={-windDy * 4}
              x2={windDx * 4.5}
              y2={windDy * 4.5}
              stroke="#38bdf8"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <circle cx={windDx * 4.5} cy={windDy * 4.5} r="1.2" fill="#38bdf8" />
            <text
              x="0"
              y="11"
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="2.7"
              fontFamily="monospace"
            >
              Külək {scenario.initialParams.windSpeed} km/s
            </text>
          </g>
        </svg>
      </div>

      {/* Live Step Caption */}
      <div className="text-[11px] font-mono text-text-secondary flex flex-wrap items-center justify-between gap-2">
        <span>
          {activeStep === 1 &&
            `1) Mavi dəhlizin 2 ucuna klikləyib (${startPt.col},${startPt.row}) → (${endPt.col},${endPt.row}) xəndək qazın.`}
          {activeStep === 2 &&
            `2) Küləyin (${scenario.initialParams.windDirection}°) alovu apardığı ön cəbhəyə [2] Su vurun.`}
          {activeStep === 3 &&
            (sparkEvent
              ? `3) ${sparkEvent.threshold}-ci saniyədə çıxan yeni qığılcımı söndürün və ${scenario.stabilizeHoldSeconds}s sabit saxlayın.`
              : `3) Qalan ocaqları söndürüb alovu ${scenario.stabilizeHoldSeconds} saniyə sabit saxlayın.`)}
        </span>
      </div>
    </div>
  );
};
