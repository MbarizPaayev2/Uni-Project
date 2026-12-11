'use client';

import React, { useState } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import { WindIcon, AlertTriangleIcon } from '@/components/ui/Icons';
import { SECTION_D_DATA, type SpreadFactorInfo } from '@/data/sections/educationalContent';
import { SlopeFireDiagram } from './SlopeFireDiagram';

const FACTOR_DIAGRAM_META: Record<
  SpreadFactorInfo['id'],
  { subtitleAz: string; notes: ReadonlyArray<{ lead: string; body: string }> }
> = {
  wind: {
    subtitleAz: 'Külək Sürəti və Qığılcım Daşınması',
    notes: [
      {
        lead: 'Külək dəyişimi:',
        body: 'İstiqamət dəyişdikdə yanğının cinahı bir neçə dəqiqəyə əsas aktiv cəbhəyə çevrilə bilər.',
      },
      {
        lead: 'Közərti sıçraması (spotting):',
        body: 'Güclü axın közərtiləri havaya qaldırıb əsas xətdən öndə yeni ocaqlar yaradır.',
      },
    ],
  },
  temperature: {
    subtitleAz: 'İstilik Radiasiyası və Qabaqcadan Qızma',
    notes: [
      {
        lead: '12:00–16:00 pik istilik:',
        body: 'Yüksək temperatur yanacağı qabaqcadan qızdıraraq alışma astanasını kəskin aşağı salır.',
      },
      {
        lead: 'Torpaq səthi > 50°C:',
        body: 'Şiddətli isti torf və quru xəzəl qatlarında öz-özünə alışma riskini yüksəldir.',
      },
    ],
  },
  humidity: {
    subtitleAz: 'Quru Hava və Rütubət İtkisi (RH)',
    notes: [
      {
        lead: 'RH < 25% kritik hədd:',
        body: 'Ölü xəzəl və quru otlar havaya nəm itirir, bir qığılcımla alışmağa hazır olur.',
      },
      {
        lead: 'RH > 60% ləngimə:',
        body: 'Yüksək rütubətdə buxarlanma istilik udur və yanğının yayılma sürətini azaldır.',
      },
    ],
  },
  vegetation: {
    subtitleAz: 'Yanacaq Sıxlığı və Tac Keçidi',
    notes: [
      {
        lead: 'Nərdivanvari yanacaq:',
        body: 'Sıx kollar və alçaq budaqlar yer üstü alovu ağacların üst tacına daşıyır.',
      },
      {
        lead: 'Yanacaq fasilələri:',
        body: 'Yollar, çaylar və təmiz talalar yanacağın davamlılığını qıraraq cəbhəni zəiflədir.',
      },
    ],
  },
  topography: {
    subtitleAz: 'Yamac Bucağı və Baca Effekti',
    notes: [
      {
        lead: 'Cənuba baxan yamac:',
        body: 'Daha çox günəş işığı, daha quru yanacaq, yüksək alışma riski.',
      },
      {
        lead: 'Dar dərə / kanyon:',
        body: 'Küləyi sıxaraq "baca effekti" ilə qəfil sürətlənmə yaradır.',
      },
    ],
  },
  fmc: {
    subtitleAz: 'Yanacaq Nəmliyi (FMC) və Alışma',
    notes: [
      {
        lead: 'Ölü yanacaq (xəzəl):',
        body: 'Canlı ağaclardan fərqli olaraq rütubətini hava şəraitinə görə saatlar içində itirir.',
      },
      {
        lead: 'FMC < 10% böhran:',
        body: 'Quru budaq və xəzəldə yanma istiliyi buxarlanmaya sərf olunmur — cəbhə sürətlənir.',
      },
    ],
  },
};

const FactorIcon: React.FC<{ id: SpreadFactorInfo['id'] }> = ({ id }) => {
  switch (id) {
    case 'wind':
      return <WindIcon className="w-4 h-4 text-fire-400" />;
    case 'temperature':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-fire-400" aria-hidden="true">
          <path d="M14 14.76V3.5a2 2 0 1 0-4 0v11.26a4 4 0 1 0 4 0Z" />
          <circle cx="12" cy="17.5" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'humidity':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-sky-400" aria-hidden="true">
          <path d="M12 2.7 6.8 9.2a7 7 0 1 0 10.4 0L12 2.7Z" />
          <path d="M9.5 15.5a3 3 0 0 0 3 2.5" />
        </svg>
      );
    case 'vegetation':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-emerald-400" aria-hidden="true">
          <path d="m12 3-5 6h3l-4 6h12l-4-6h3L12 3Z" />
          <path d="M12 15v6" />
        </svg>
      );
    case 'topography':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-amber-400" aria-hidden="true">
          <path d="m3 20 7.5-12 4 6 2.5-3.5L21 20H3Z" />
        </svg>
      );
    case 'fmc':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-amber-300" aria-hidden="true">
          <path d="M12 3c-3 3.5-5 6.3-5 9.5a5 5 0 0 0 10 0C17 9.3 15 6.5 12 3Z" />
          <path d="M12 11v6" />
        </svg>
      );
  }
};

export const SectionDSpreadFactors: React.FC = () => {
  const [activeId, setActiveId] = useState<SpreadFactorInfo['id']>('wind');
  const activeFactor =
    SECTION_D_DATA.factors.find((f) => f.id === activeId) ?? SECTION_D_DATA.factors[0];
  const diagramMeta = FACTOR_DIAGRAM_META[activeFactor.id];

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
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase text-text-muted">
                  {activeFactor.code} · {diagramMeta.subtitleAz}
                </span>
                <FactorIcon id={activeFactor.id} />
              </div>

              <SlopeFireDiagram
                focus={activeId}
                label={`${activeFactor.nameAz}: ${diagramMeta.subtitleAz}`}
              />

              <div className="space-y-2 text-xs text-text-secondary border-t border-forest-700/50 pt-3">
                {diagramMeta.notes.map((note) => (
                  <p key={note.lead}>
                    <strong className="text-text-primary">{note.lead}</strong>{' '}
                    {note.body}
                  </p>
                ))}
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
