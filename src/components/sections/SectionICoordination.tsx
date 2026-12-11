'use client';

import React, { useState } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import { ShieldIcon } from '@/components/ui/Icons';
import { SECTION_I_DATA } from '@/data/sections/educationalContent';

export const SectionICoordination: React.FC = () => {
  const [selectedStep, setSelectedStep] = useState(0);
  const steps = SECTION_I_DATA.responseChain;
  const currentStep = steps[selectedStep] ?? steps[0];
  const totalSteps = steps.length;
  const progressPct = ((selectedStep + 1) / totalSteps) * 100;

  return (
    <SectionContainer id="section-i" tone="slate" minHeight="90vh">
      <div className="space-y-14">
        {/* ── Header ── */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-forest-700/50 pb-6">
          <div className="max-w-3xl">
            <span className="text-label font-mono uppercase text-forest-300 block mb-2">
              {SECTION_I_DATA.eyebrow}
            </span>
            <h2 className="text-heading font-bold text-text-primary mb-2">
              {SECTION_I_DATA.title}
            </h2>
            <p className="text-body text-text-secondary">
              {SECTION_I_DATA.subtitle}
            </p>
          </div>
          <Badge variant="safe">{SECTION_I_DATA.legalMilestone.tag}</Badge>
        </div>

        {/* ── Split: Azerbaijan Civil Defense Spine Left · Interactive 8-Step Chain Right ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left 5 cols: Azerbaijan MM Command Spine */}
          <div className="lg:col-span-5 space-y-6">
            <div className="flex items-center gap-2.5 text-sm font-mono uppercase text-text-primary">
              <ShieldIcon className="w-4 h-4 text-forest-300" />
              <span>Azərbaycan Mülki Müdafiə İdarəetmə Zənciri</span>
            </div>

            <ol className="relative border-l border-forest-500/60 ml-2 space-y-5 pl-6">
              {SECTION_I_DATA.hierarchy.map((node, index) => {
                const isNodeActive = currentStep.hierarchyIndices.includes(index);
                return (
                  <li key={node.level} className="relative transition-opacity duration-200">
                    <span
                      className={[
                        'absolute -left-[29px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-forest-950 transition-colors duration-200',
                        isNodeActive
                          ? 'bg-fire-500 ring-2 ring-fire-500/35'
                          : index === 1
                          ? 'bg-fire-500/60'
                          : 'bg-forest-300/70',
                      ].join(' ')}
                    />
                    <span
                      className={[
                        'text-[11px] font-mono uppercase block transition-colors duration-200',
                        isNodeActive ? 'text-fire-400' : 'text-text-muted',
                      ].join(' ')}
                    >
                      {node.level}
                    </span>
                    <span className="text-sm font-semibold text-text-primary block mt-0.5">
                      {node.body}
                    </span>
                  </li>
                );
              })}
            </ol>

            {/* Legal Milestones */}
            <div className="pt-4 border-t border-forest-700/50 space-y-2">
              <span className="text-[11px] font-mono uppercase text-text-muted block">
                Hüquqi Baza (DOCX Mühazirə 1)
              </span>
              <ul className="space-y-1.5 text-xs text-text-secondary">
                {SECTION_I_DATA.legalMilestone.facts.map((fact) => (
                  <li key={fact} className="font-mono">
                    {fact}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right 7 cols: 8-Step Response Chain + Services Ledger */}
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono uppercase text-fire-400">
                  Tipik Yanğın Müdaxilə Zənciri (8 Mərhələ)
                </span>
                <span className="text-xs font-mono text-text-muted tabular-nums">
                  Mərhələ {currentStep.step} / 08
                </span>
              </div>

              {/* Thin sequential progress bar */}
              <div className="w-full h-1 rounded-full bg-forest-900 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-fire-500 to-fire-400 transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-2"
                role="tablist"
                aria-label="Müdaxilə mərhələləri"
              >
                {steps.map((item, idx) => {
                  const active = idx === selectedStep;
                  const completed = idx < selectedStep;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedStep(idx)}
                      className={[
                        'py-2 px-2.5 rounded-hud border text-left transition-all',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500',
                        active
                          ? 'bg-fire-600/20 border-fire-500 text-text-primary'
                          : completed
                          ? 'bg-forest-800/70 border-forest-500/60 text-text-secondary hover:border-forest-400'
                          : 'bg-forest-900/50 border-forest-700/50 text-text-muted hover:text-text-primary hover:border-forest-500',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={[
                            'text-[11px] font-mono font-bold',
                            active
                              ? 'text-fire-400'
                              : completed
                              ? 'text-emerald-400'
                              : 'text-text-muted',
                          ].join(' ')}
                        >
                          {item.step}
                        </span>
                        {completed && (
                          <span className="text-[10px] font-mono text-emerald-400" aria-hidden="true">
                            ✓
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-medium block truncate mt-0.5">
                        {item.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="border-l-2 border-fire-500 bg-forest-950/70 px-5 py-4 rounded-r-hud space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-text-primary">
                    {currentStep.step}. {currentStep.name}
                  </h3>
                  <Badge variant={selectedStep >= 5 && selectedStep <= 6 ? 'warning' : 'safe'}>
                    {currentStep.window}
                  </Badge>
                </div>

                <p className="text-sm text-text-secondary leading-relaxed">
                  {currentStep.desc}
                </p>

                <div className="pt-2 border-t border-forest-700/50 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-text-secondary">
                    <span className="font-mono uppercase text-[10px] text-forest-300 mr-1.5">
                      Əsas nəticə:
                    </span>
                    <span className="text-text-primary font-medium">{currentStep.output}</span>
                  </p>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedStep((s) => Math.max(0, s - 1))}
                      disabled={selectedStep === 0}
                      className="px-2.5 py-1 rounded text-[11px] font-mono border border-forest-700/60 bg-forest-900/70 text-text-secondary hover:text-text-primary hover:border-forest-500 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      ← Əvvəlki
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedStep((s) => Math.min(totalSteps - 1, s + 1))}
                      disabled={selectedStep === totalSteps - 1}
                      className="px-2.5 py-1 rounded text-[11px] font-mono border border-forest-700/60 bg-forest-900/70 text-text-secondary hover:text-text-primary hover:border-forest-500 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      Növbəti →
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Services Role Ledger (Dynamically highlights active services for selected step) */}
            <div className="space-y-3">
              <h3 className="text-xs font-mono uppercase text-text-muted">
                Əməliyyatda İştirak Edən Xidmətlər
              </h3>
              <div className="divide-y divide-forest-700/50 border-y border-forest-700/50">
                {SECTION_I_DATA.services.map((row) => {
                  const isActiveService = currentStep.activeServices.includes(row.service);
                  return (
                    <div
                      key={row.service}
                      className={[
                        'py-3 px-2 -mx-2 rounded grid grid-cols-1 sm:grid-cols-12 gap-2 text-sm transition-colors duration-200',
                        isActiveService ? 'bg-fire-600/10' : '',
                      ].join(' ')}
                    >
                      <span className="sm:col-span-5 font-semibold text-text-primary flex items-center gap-2">
                        <span>{row.service}</span>
                        {isActiveService && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono uppercase tracking-wider bg-fire-500/20 border border-fire-500/50 text-fire-400">
                            AKTİV
                          </span>
                        )}
                      </span>
                      <span className="sm:col-span-7 text-text-secondary">
                        {row.role}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-text-muted leading-relaxed pt-1">
                {SECTION_I_DATA.contextClarification}
              </p>
            </div>
          </div>
        </div>
      </div>
    </SectionContainer>
  );
};
