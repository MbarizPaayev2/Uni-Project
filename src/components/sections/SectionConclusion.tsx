'use client';

import React from 'react';
import type { SectionId } from '@/types';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { RotateCcwIcon } from '@/components/ui/Icons';
import { CONCLUSION_DATA } from '@/data/sections/educationalContent';

export interface SectionConclusionProps {
  onNavigate: (id: SectionId) => void;
  onReplayLanding: () => void;
}

export const SectionConclusion: React.FC<SectionConclusionProps> = ({
  onNavigate,
  onReplayLanding,
}) => {
  return (
    <SectionContainer id="conclusion" tone="deep" minHeight="75vh">
      <div className="space-y-14">
        {/* ── Closing Statement ── */}
        <div className="max-w-3xl space-y-4">
          <span className="text-label font-mono uppercase text-forest-300 block">
            {CONCLUSION_DATA.eyebrow}
          </span>
          <h2 className="text-heading font-bold text-text-primary leading-tight">
            {CONCLUSION_DATA.title}
          </h2>
          <p className="text-lg text-text-secondary leading-relaxed">
            {CONCLUSION_DATA.lead}
          </p>
        </div>

        {/* ── 3 Strategic Pillars (Oversized Numbering Composition) ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 border-y border-forest-700/60 py-10">
          {CONCLUSION_DATA.pillars.map((pillar) => (
            <div key={pillar.code} className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-3xl font-mono font-extrabold text-fire-400">
                  {pillar.code}
                </span>
                <Badge variant="safe">{pillar.sourceTag}</Badge>
              </div>
              <h3 className="text-base font-bold text-text-primary">
                {pillar.title}
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                {pillar.desc}
              </p>
            </div>
          ))}
        </div>

        {/* ── Footer Attribution & Actions ── */}
        <footer className="flex flex-col md:flex-row md:items-end justify-between gap-8 pt-2">
          <div className="space-y-2 max-w-2xl">
            <span className="text-[11px] font-mono uppercase text-text-muted block">
              Elmi və Akademik Mənbə Baza
            </span>
            <ul className="space-y-1 text-xs text-text-secondary font-mono">
              {CONCLUSION_DATA.sourceAttribution.map((src) => (
                <li key={src}>{src}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcwIcon className="w-4 h-4" />}
              onClick={onReplayLanding}
            >
              Girişi Təkrarla
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('section-a')}
            >
              Bölmə A-ya Qayıt
            </Button>
          </div>
        </footer>
      </div>
    </SectionContainer>
  );
};
