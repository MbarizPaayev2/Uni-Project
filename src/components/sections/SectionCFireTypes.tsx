'use client';

import React, { useState } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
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

              <svg
                viewBox="0 0 640 230"
                className="w-full h-auto"
                role="img"
                aria-label={`Meşə kəsiyi diaqramı: ${activeType.nameAz} vurğulanır`}
              >
                {/* Upper Canopy Band */}
                <rect
                  x="0"
                  y="8"
                  width="640"
                  height="88"
                  rx="4"
                  fill={selectedId === 'crown' ? 'rgba(220,47,2,0.16)' : 'rgba(21,42,24,0.22)'}
                  stroke={selectedId === 'crown' ? '#dc2f02' : 'rgba(45,106,79,0.25)'}
                  strokeWidth={selectedId === 'crown' ? '1.5' : '1'}
                />
                {/* Surface Litter / Shrub Band */}
                <rect
                  x="0"
                  y="102"
                  width="640"
                  height="52"
                  rx="4"
                  fill={selectedId === 'surface' ? 'rgba(250,163,7,0.16)' : 'rgba(15,32,16,0.35)'}
                  stroke={selectedId === 'surface' ? '#faa307' : 'rgba(45,106,79,0.25)'}
                  strokeWidth={selectedId === 'surface' ? '1.5' : '1'}
                />
                {/* Subsurface Peat / Ground Band */}
                <rect
                  x="0"
                  y="160"
                  width="640"
                  height="62"
                  rx="4"
                  fill={selectedId === 'ground' ? 'rgba(96,165,250,0.16)' : 'rgba(12,18,14,0.8)'}
                  stroke={selectedId === 'ground' ? '#60a5fa' : 'rgba(45,106,79,0.25)'}
                  strokeWidth={selectedId === 'ground' ? '1.5' : '1'}
                />

                {/* Minimal Tree Silhouettes Positioned Clear of Stratum Labels */}
                {[315, 410, 505, 595].map((tx, idx) => (
                  <g key={tx}>
                    {/* Roots in Ground Layer */}
                    <path
                      d={`M${tx} 158 L${tx - 16} 195 M${tx} 158 L${tx + 14} 198`}
                      stroke={selectedId === 'ground' ? '#60a5fa' : '#2d6a4f'}
                      strokeWidth="2"
                      opacity="0.7"
                    />
                    {/* Trunk */}
                    <rect
                      x={tx - 4}
                      y="58"
                      width="8"
                      height="100"
                      fill="#3f2e21"
                    />
                    {/* Ladder Fuel Branches */}
                    <path
                      d={`M${tx - 18} 122 L${tx + 18} 116`}
                      stroke={selectedId === 'surface' ? '#faa307' : '#2d6a4f'}
                      strokeWidth="2.5"
                    />
                    {/* Layered Canopy */}
                    <polygon
                      points={`${tx},${20 + (idx % 2) * 6} ${tx - 34},74 ${tx + 34},74`}
                      fill={selectedId === 'crown' ? '#dc2f02' : '#1e4028'}
                      opacity={selectedId === 'crown' ? 0.85 : 0.75}
                    />
                    <polygon
                      points={`${tx},${36 + (idx % 2) * 6} ${tx - 42},92 ${tx + 42},92`}
                      fill={selectedId === 'crown' ? '#e85d04' : '#2d6a4f'}
                      opacity={selectedId === 'crown' ? 0.72 : 0.65}
                    />
                  </g>
                ))}

                {/* Labels inside SVG */}
                <text x="16" y="28" fill="#cbd5e1" fontSize="11" fontFamily="monospace">
                  TAC QATI (Crown)
                </text>
                <text x="16" y="124" fill="#cbd5e1" fontSize="11" fontFamily="monospace">
                  SƏTH QATI (Surface · Kol / Xəzəl)
                </text>
                <text x="16" y="182" fill="#cbd5e1" fontSize="11" fontFamily="monospace">
                  TORPAQ ALTI (Ground / Torf)
                </text>
              </svg>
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
