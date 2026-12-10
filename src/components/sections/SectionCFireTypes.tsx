'use client';

import React, { useState } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import { ForestStratumDiagram } from './ForestStratumDiagram';
import { SECTION_C_DATA, type FireTypeInfo } from '@/data/sections/educationalContent';

export const SectionCFireTypes: React.FC = () => {
  const [selectedId, setSelectedId] = useState<FireTypeInfo['id']>('surface');
  const activeType =
    SECTION_C_DATA.types.find((t) => t.id === selectedId) ?? SECTION_C_DATA.types[1];

  return (
    <SectionContainer id="section-c" tone="charcoal" minHeight="90vh">
      <div className="space-y-12">
        {/* ── Header ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 border-b border-forest-700/50 pb-6 items-end">
          <div className="lg:col-span-7">
            <span className="text-label font-mono uppercase text-fire-400 block mb-2">
              {SECTION_C_DATA.eyebrow}
            </span>
            <h2 className="text-heading font-bold text-text-primary">
              {SECTION_C_DATA.title}
            </h2>
          </div>
          <p className="lg:col-span-5 text-sm text-text-secondary leading-relaxed">
            {SECTION_C_DATA.subtitle}
          </p>
        </div>

        {/* ── Interactive 3-Stratum Cross-Section Layout ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left: Vertical Stratum Selector (reordered Canopy → Surface → Ground visually, matching elevation!) */}
          <div className="lg:col-span-5 space-y-4">
            <div
              className="flex flex-col-reverse gap-3"
              role="tablist"
              aria-label="Meşə yanğını növləri"
            >
              {SECTION_C_DATA.types.map((fire) => {
                const isSelected = fire.id === selectedId;
                return (
                  <button
                    key={fire.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedId(fire.id)}
                    className={[
                      'w-full text-left p-5 rounded-hud border transition-all duration-300',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500',
                      isSelected
                        ? 'bg-[#1a1814] border-fire-500/60 shadow-forest-card'
                        : 'bg-forest-950/60 border-forest-700/50 hover:border-forest-500/60',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <span
                        className="text-label font-mono uppercase"
                        style={{ color: fire.accentHex }}
                      >
                        Qat {fire.code} · {fire.nameEn}
                      </span>
                      <Badge variant={fire.badgeVariant} dot>
                        {isSelected ? 'Aktiv' : 'Seç'}
                      </Badge>
                    </div>
                    <h3 className="text-lg font-bold text-text-primary">
                      {fire.nameAz}
                    </h3>
                    <p className="text-xs text-text-muted font-mono mt-1">
                      {fire.layerLabel}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Stratified SVG Cross-Section + Comparison Telemetry */}
          <div className="lg:col-span-7 space-y-7">
            {/* Forest Elevation Diagram (SVG) */}
            <div className="rounded-card border border-forest-700/60 bg-[#0d150e] p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <span className="text-[11px] font-mono uppercase text-text-muted">
                  Şaquli Meşə Kəsiyi · İnteraktiv Stratum Müqayisəsi
                </span>
                <span
                  className="text-xs font-mono font-semibold"
                  style={{ color: activeType.accentHex }}
                >
                  {activeType.nameAz}
                </span>
              </div>

              <ForestStratumDiagram
                selected={selectedId}
                label={`Meşə kəsiyi diaqramı: ${activeType.nameAz} vurğulanır`}
              />
            </div>

            {/* Active Fire Type Details */}
            <div className="space-y-6">
              <p className="text-base text-text-primary leading-relaxed">
                {activeType.summary}
              </p>

              {/* Spec Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-forest-700/50 py-4">
                <div>
                  <span className="text-[10px] font-mono uppercase text-text-muted block">
                    Yayılma Sürəti
                  </span>
                  <span className="text-xs font-mono text-text-primary mt-1 block">
                    {activeType.speed}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase text-text-muted block">
                    Görünürlük
                  </span>
                  <span className="text-xs font-mono text-text-primary mt-1 block">
                    {activeType.visibility}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase text-text-muted block">
                    Közərti (Ember)
                  </span>
                  <span className="text-xs font-mono text-text-primary mt-1 block">
                    {activeType.emberRisk}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase text-text-muted block">
                    Söndürmə Çətinliyi
                  </span>
                  <span className="text-xs font-mono text-fire-400 mt-1 block">
                    {activeType.difficulty}
                  </span>
                </div>
              </div>

              <ul className="space-y-2.5 text-sm text-text-secondary">
                {activeType.characteristics.map((c) => (
                  <li key={c} className="flex items-start gap-2.5">
                    <span
                      className="w-1.5 h-1.5 rounded-full mt-2 shrink-0"
                      style={{ backgroundColor: activeType.accentHex }}
                    />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>

              <p className="text-xs font-mono text-forest-300 border-l-2 border-forest-500 pl-3.5">
                Əməliyyat yanaşması: {activeType.suppressionNote}
              </p>
            </div>
          </div>
        </div>

        {/* ── Academic Highlight: Torf Fires (DOCX + PPTX BOTH-SOURCES) ── */}
        <div className="border-t border-forest-700/60 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-3">
            <Badge variant="safe">{SECTION_C_DATA.torfHighlight.tag}</Badge>
            <h3 className="text-lg font-bold text-text-primary">
              {SECTION_C_DATA.torfHighlight.title}
            </h3>
            <p className="text-sm text-text-secondary leading-relaxed">
              {SECTION_C_DATA.torfHighlight.connectionNote}
            </p>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-6">
            {SECTION_C_DATA.torfHighlight.facts.map((fact) => (
              <div
                key={fact.label}
                className="border-l border-forest-700/70 pl-4 space-y-1"
              >
                <span className="text-[11px] font-mono uppercase text-text-muted block">
                  {fact.label}
                </span>
                <span className="text-xl font-mono font-bold text-fire-400 block">
                  {fact.value}
                </span>
                <p className="text-xs text-text-secondary leading-relaxed">
                  {fact.note}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SectionContainer>
  );
};
