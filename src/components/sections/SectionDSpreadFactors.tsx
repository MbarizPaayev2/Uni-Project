'use client';

import React, { useState } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import { WindIcon, AlertTriangleIcon } from '@/components/ui/Icons';
import { SECTION_D_DATA, type SpreadFactorInfo } from '@/data/sections/educationalContent';

export const SectionDSpreadFactors: React.FC = () => {
  const [activeId, setActiveId] = useState<SpreadFactorInfo['id']>('wind');
  const activeFactor =
    SECTION_D_DATA.factors.find((f) => f.id === activeId) ?? SECTION_D_DATA.factors[0];

  return (
    <SectionContainer id="section-d" tone="deep" minHeight="90vh">
      <div className="space-y-14">
        {/* ── Header & Fire Behavior Triad ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-b border-forest-700/50 pb-8 items-end">
          <div className="lg:col-span-7">
            <span className="text-label font-mono uppercase text-fire-400 block mb-2">
              {SECTION_D_DATA.eyebrow}
            </span>
            <h2 className="text-heading font-bold text-text-primary mb-3">
              {SECTION_D_DATA.title}
            </h2>
            <p className="text-body text-text-secondary max-w-2xl">
              {SECTION_D_DATA.subtitle}
            </p>
          </div>

          {/* 3 Heat Transfer Mechanisms Strip */}
          <div className="lg:col-span-5 grid grid-cols-3 gap-3 border-l border-forest-700/50 pl-5">
            {SECTION_D_DATA.heatTransfer.map((h) => (
              <div key={h.name}>
                <span className="text-xs font-mono font-semibold text-fire-400 block mb-1">
                  {h.name}
                </span>
                <p className="text-[11px] text-text-secondary leading-snug">
                  {h.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* ── Operations Matrix Split: 6-Factor Selector Left · Slope/Behavior Diagram Right ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left 7 cols: Factor Matrix + Readout */}
          <div className="lg:col-span-7 space-y-6">
            <div
              className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
              role="tablist"
              aria-label="Yanğın yayılma amilləri"
            >
              {SECTION_D_DATA.factors.map((factor) => {
                const isSelected = factor.id === activeId;
                return (
                  <button
                    key={factor.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveId(factor.id)}
                    className={[
                      'text-left p-3.5 rounded-hud border transition-all duration-200',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500',
                      isSelected
                        ? 'bg-forest-800 border-fire-500/70 text-text-primary'
                        : 'bg-forest-900/60 border-forest-700/50 text-text-secondary hover:border-forest-500',
                    ].join(' ')}
                  >
                    <span className="text-[10px] font-mono text-fire-400 block mb-1">
                      {factor.code} · {factor.categoryAz}
                    </span>
                    <span className="text-sm font-semibold block leading-snug">
                      {factor.nameAz}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Factor Telemetry Panel */}
            <div className="border-t border-b border-forest-700/60 py-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xl font-bold text-text-primary">
                  {activeFactor.nameAz}
                </h3>
                <Badge variant="warning">{activeFactor.categoryAz}</Badge>
              </div>

              <p className="text-base text-fire-400 font-medium">
                {activeFactor.impactSummary}
              </p>

              <p className="text-body text-text-secondary">
                {activeFactor.mechanismAz}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="bg-forest-900/60 border border-forest-700/50 rounded-hud p-3.5">
                  <span className="text-[10px] font-mono uppercase text-text-muted block mb-1">
                    Əməliyyat Qeydi
                  </span>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    {activeFactor.thresholdNote}
                  </p>
                </div>
                <div className="bg-forest-900/60 border border-forest-700/50 rounded-hud p-3.5">
                  <span className="text-[10px] font-mono uppercase text-text-muted block mb-1">
                    Simulyasiya Parametri
                  </span>
                  <p className="text-xs font-mono text-forest-300 leading-relaxed">
                    {activeFactor.simulationParam}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right 5 cols: Topography Convection Schematic & Compound Warning */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-card border border-forest-700/60 bg-forest-900/50 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase text-text-muted">
                  Relyef və Külək Konveksiyası
                </span>
                <WindIcon className="w-4 h-4 text-fire-400" />
              </div>

              <svg
                viewBox="0 0 380 185"
                className="w-full h-auto"
                role="img"
                aria-label="Yoxuşda yuxarı və aşağı yanğın yayılması müqayisəsi"
              >
                {/* Uphill slope profile */}
                <polygon
                  points="20,165 20,150 220,45 360,45 360,165"
                  fill="rgba(30,64,40,0.45)"
                  stroke="#2d6a4f"
                  strokeWidth="1.5"
                />
                {/* Fire origin mid-slope */}
                <circle cx="115" cy="100" r="10" fill="rgba(232,93,4,0.3)" />
                <circle cx="115" cy="100" r="4.5" fill="#e85d04" />
                {/* Heat / Convection Arrow pointing upslope */}
                <path
                  d="M126 94 L205 53"
                  stroke="#faa307"
                  strokeWidth="2.5"
                  strokeDasharray="5 4"
                />
                <polygon points="212,49 199,50 205,60" fill="#faa307" />
                {/* Wind vectors */}
                <path d="M35 65 L95 65" stroke="#52b788" strokeWidth="1.5" />
                <polygon points="101,65 92,61 92,69" fill="#52b788" />
                <text x="34" y="56" fill="#52b788" fontSize="10" fontFamily="monospace">
                  KÜLƏK
                </text>
                <text x="148" y="40" fill="#faa307" fontSize="10" fontFamily="monospace">
                  YOXUŞDA SÜRƏTLİ KONVEKSİYA
                </text>
                <text x="28" y="156" fill="#94a3b8" fontSize="10" fontFamily="monospace">
                  Aşağı (yavaş yayılma)
                </text>
              </svg>

              <div className="space-y-2 text-xs text-text-secondary border-t border-forest-700/50 pt-3">
                <p>
                  <strong className="text-text-primary">Cənuba baxan yamac:</strong>{' '}
                  Daha çox günəş işığı, daha quru yanacaq, yüksək alışma riski.
                </p>
                <p>
                  <strong className="text-text-primary">Dar dərə / kanyon:</strong>{' '}
                  Küləyi sıxaraq &ldquo;baca effekti&rdquo; ilə qəfil sürətlənmə yaradır.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 border border-ember-700/50 bg-ember-700/10 rounded-hud p-4">
              <AlertTriangleIcon className="w-4 h-4 text-fire-400 shrink-0 mt-0.5" />
              <p className="text-xs text-text-primary leading-relaxed">
                {SECTION_D_DATA.compoundWarning}
              </p>
            </div>
          </div>
        </div>
      </div>
    </SectionContainer>
  );
};
