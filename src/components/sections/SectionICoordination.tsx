'use client';

import React, { useState } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import { ShieldIcon } from '@/components/ui/Icons';
import { SECTION_I_DATA } from '@/data/sections/educationalContent';

export const SectionICoordination: React.FC = () => {
  const [selectedStep, setSelectedStep] = useState(0);
  const currentStep =
    SECTION_I_DATA.responseChain[selectedStep] ?? SECTION_I_DATA.responseChain[0];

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
              {SECTION_I_DATA.hierarchy.map((node, index) => (
                <li key={node.level} className="relative">
                  <span
                    className={[
                      'absolute -left-[29px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-forest-950',
                      index === 1 ? 'bg-fire-500' : 'bg-forest-300',
                    ].join(' ')}
                  />
                  <span className="text-[11px] font-mono uppercase text-text-muted block">
                    {node.level}
                  </span>
                  <span className="text-sm font-semibold text-text-primary block mt-0.5">
                    {node.body}
                  </span>
                </li>
              ))}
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
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase text-fire-400">
                  Tipik Yanğın Müdaxilə Zənciri (8 Mərhələ)
                </span>
                <span className="text-xs font-mono text-text-muted">
                  Mərhələ {currentStep.step} / 08
                </span>
              </div>

              <div
                className="grid grid-cols-4 sm:grid-cols-8 gap-2"
                role="tablist"
                aria-label="Müdaxilə mərhələləri"
              >
                {SECTION_I_DATA.responseChain.map((item, idx) => {
                  const active = idx === selectedStep;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedStep(idx)}
                      className={[
                        'py-2.5 px-2 rounded-hud border text-center transition-all',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500',
                        active
                          ? 'bg-fire-600/20 border-fire-500 text-fire-400 font-bold'
                          : 'bg-forest-900/50 border-forest-700/50 text-text-muted hover:text-text-primary hover:border-forest-500',
                      ].join(' ')}
                    >
                      <span className="text-xs font-mono block">{item.step}</span>
                    </button>
                  );
                })}
              </div>

              <div className="border-l-2 border-fire-500 bg-forest-950/60 px-5 py-4 rounded-r-hud">
                <h3 className="text-base font-bold text-text-primary mb-1">
                  {currentStep.step}. {currentStep.name}
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  {currentStep.desc}
                </p>
              </div>
            </div>

            {/* Services Role Ledger (Clean Editorial Table — no card walls) */}
            <div className="space-y-3">
              <h3 className="text-xs font-mono uppercase text-text-muted">
                Əməliyyatda İştirak Edən Xidmətlər
              </h3>
              <div className="divide-y divide-forest-700/50 border-y border-forest-700/50">
                {SECTION_I_DATA.services.map((row) => (
                  <div
                    key={row.service}
                    className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-2 text-sm"
                  >
                    <span className="sm:col-span-5 font-semibold text-text-primary">
                      {row.service}
                    </span>
                    <span className="sm:col-span-7 text-text-secondary">
                      {row.role}
                    </span>
                  </div>
                ))}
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
