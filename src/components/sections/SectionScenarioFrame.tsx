'use client';

import React from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import { scenario1 } from '@/data/scenarios/scenario1';

const EVALUATION_DIMENSIONS = [
  { key: 'safety', label: 'Təhlükəsizlik', range: '−6 .. +6' },
  { key: 'responseTime', label: 'Cavab Vaxtı', range: '−6 .. +6' },
  { key: 'communication', label: 'Kommunikasiya', range: '−6 .. +6' },
  { key: 'resourceMgmt', label: 'Resurs İdarəsi', range: '−6 .. +6' },
  { key: 'riskAwareness', label: 'Risk Farkındalığı', range: '−6 .. +6' },
];

export const SectionScenarioFrame: React.FC = () => {
  const briefing = scenario1.stages[0];

  return (
    <SectionContainer id="scenario" tone="charcoal" minHeight="75vh">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left 7 cols: Tactical Briefing Frame */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-2 border-b border-forest-700/50 pb-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-label font-mono uppercase text-fire-400">
                Əməliyyat Ssenarisi · UI Bünövrəsi
              </span>
              <Badge variant="muted">İnteraktiv Mühərrik: Phase 6</Badge>
            </div>
            <h2 className="text-heading font-bold text-text-primary">
              {scenario1.title}
            </h2>
            <p className="text-body text-text-secondary">
              {scenario1.description}
            </p>
          </div>

          <div className="rounded-card border border-forest-700/60 bg-forest-950/75 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-forest-700/50 pb-3">
              <span className="text-xs font-mono uppercase text-forest-300">
                Mərhələ 01 · İlkin Əməliyyat Məlumatı
              </span>
              <span className="text-xs font-mono text-fire-400">12:34 · Fiktiv Təlim</span>
            </div>
            <p className="text-sm text-text-secondary whitespace-pre-line leading-relaxed">
              {briefing.text}
            </p>
          </div>
        </div>

        {/* Right 5 cols: Decision Architecture & 5 Evaluation Dimensions */}
        <div className="lg:col-span-5 space-y-6 border-l border-forest-700/50 lg:pl-8">
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase text-text-muted">
              Ssenari Strukturu
            </span>
            <p className="text-sm text-text-secondary leading-relaxed">
              {scenario1.stages.length} mərhələ · 3 kritik qərar nöqtəsi ·
              Çox-ölçülü yekun debrifinq (Phase 6-da tam interaktiv olacaq).
            </p>
          </div>

          <div className="space-y-2.5">
            <span className="text-xs font-mono uppercase text-fire-400 block">
              Qiymətləndirmə Ölçüləri (5 Meyar)
            </span>
            <div className="divide-y divide-forest-700/50 border-y border-forest-700/50">
              {EVALUATION_DIMENSIONS.map((dim) => (
                <div
                  key={dim.key}
                  className="py-2.5 flex items-center justify-between text-sm"
                >
                  <span className="text-text-primary font-medium">{dim.label}</span>
                  <span className="text-xs font-mono text-text-muted">
                    {dim.range}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </SectionContainer>
  );
};
