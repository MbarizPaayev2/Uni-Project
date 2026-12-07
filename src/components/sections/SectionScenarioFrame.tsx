'use client';

import React, { useState } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  ArrowRightIcon,
  CompassIcon,
  ShieldIcon,
  WindIcon,
} from '@/components/ui/Icons';
import {
  ScenarioGuideModal,
  type GuideTabId,
} from '@/components/scenarios/ScenarioGuideModal';
import { SCENARIO_DEFINITIONS } from '@/scenarios/definitions';
import type { ScenarioDifficulty } from '@/scenarios/types';
import { useScenarioStore } from '@/store/scenarioStore';

const DIFFICULTY_BADGE: Record<
  ScenarioDifficulty,
  { labelAz: string; variant: 'safe' | 'warning' | 'fire' | 'info' }
> = {
  EASY: { labelAz: 'ASAN', variant: 'safe' },
  MEDIUM: { labelAz: 'ORTA', variant: 'warning' },
  HARD: { labelAz: 'ÇƏTİN', variant: 'fire' },
  EXPERT: { labelAz: 'EKSPERT', variant: 'fire' },
};

export const SectionScenarioFrame: React.FC = () => {
  const selectScenario = useScenarioStore((s) => s.selectScenario);
  const phase = useScenarioStore((s) => s.phase);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideTabId>('overview');

  const openGuide = (tab: GuideTabId) => {
    setGuideTab(tab);
    setGuideOpen(true);
  };

  return (
    <SectionContainer id="scenario" tone="charcoal" minHeight="85vh">
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-forest-700/50 pb-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-label font-mono uppercase tracking-widest text-fire-400">
                Əməliyyat Ssenariləri · Taktiki Müdaxilə
              </span>
              <Badge variant="fire">4 İnteraktiv Missiya</Badge>
            </div>
            <h2 className="text-heading font-bold text-text-primary">
              Fövqəladə Hal Ssenarisini Seçin
            </h2>
            <p className="text-body text-text-secondary">
              Real 3D meşə simulyatoru üzərində qorunan zonaları müdafiə edin, yanğın
              zolaqları qazın, su ehtiyatını idarə edin və dinamik hava dəyişikliklərinə
              cavab verin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#06b6d4]" /> Qorunan Zona
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" /> Kritik Obyekt
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#38bdf8]" /> Müdafiə Zolağı
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openGuide('overview')}
              leftIcon={<CompassIcon className="w-3.5 h-3.5 text-amber-300" />}
              data-testid="open-scenario-guide-btn"
            >
              Addım-addım Bələdçi
            </Button>
          </div>
        </div>

        {/* 4 Distinct Playable Scenarios */}
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-5"
          data-testid="scenario-selection-grid"
        >
          {SCENARIO_DEFINITIONS.map((scenario) => {
            const diff = DIFFICULTY_BADGE[scenario.difficulty];
            const primaryObjectives = scenario.objectives.filter(
              (o) => o.priority === 'PRIMARY'
            );

            return (
              <article
                key={scenario.id}
                data-testid={`scenario-card-${scenario.id}`}
                className="group rounded-card border border-forest-700/60 hover:border-fire-500/60 bg-forest-950/85 p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors shadow-hud-panel"
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-fire-400">
                        {scenario.code}
                      </span>
                      <span className="text-[11px] font-mono text-text-muted">
                        · {scenario.sectorLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-text-muted">
                        {scenario.estimatedDurationLabel}
                      </span>
                      <Badge variant={diff.variant}>{diff.labelAz}</Badge>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-lg sm:text-xl font-bold text-text-primary group-hover:text-fire-300 transition-colors">
                      {scenario.titleAz}
                    </h3>
                    <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                      {scenario.subtitleAz}
                    </p>
                  </div>

                  {/* Conditions strip */}
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono pt-1">
                    <div className="rounded bg-forest-900/60 border border-forest-800 px-2.5 py-1.5">
                      <span className="text-text-muted block text-[9px]">KÜLƏK</span>
                      <span className="text-text-primary inline-flex items-center gap-1 font-semibold">
                        <WindIcon className="w-3 h-3 text-forest-300" />
                        {scenario.initialParams.windSpeed} km/s
                      </span>
                    </div>
                    <div className="rounded bg-forest-900/60 border border-forest-800 px-2.5 py-1.5">
                      <span className="text-text-muted block text-[9px]">TEMP / FMC</span>
                      <span className="text-text-primary font-semibold">
                        {scenario.initialParams.temperature}°C / {scenario.initialParams.fuelMoisture}%
                      </span>
                    </div>
                    <div className="rounded bg-forest-900/60 border border-forest-800 px-2.5 py-1.5">
                      <span className="text-text-muted block text-[9px]">OCAQ</span>
                      <span className="text-fire-300 font-semibold">
                        {scenario.origins.length} mərkəz
                      </span>
                    </div>
                  </div>

                  {/* Primary objective list preview */}
                  <div className="space-y-1 pt-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted flex items-center gap-1">
                      <ShieldIcon className="w-3 h-3 text-forest-300" />
                      Əsas Məqsədlər ({primaryObjectives.length})
                    </span>
                    <ul className="space-y-1">
                      {primaryObjectives.slice(0, 3).map((obj) => (
                        <li
                          key={obj.id}
                          className="text-xs text-text-secondary flex items-center gap-1.5 truncate"
                        >
                          <span className="w-1 h-1 rounded-full bg-fire-400 shrink-0" />
                          <span className="truncate">{obj.titleAz}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-forest-800/80">
                  <span className="text-[11px] font-mono text-text-muted truncate">
                    {scenario.locationAz}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openGuide(scenario.id)}
                      data-testid={`guide-scenario-${scenario.id}`}
                    >
                      Necə etməli?
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={phase !== 'IDLE'}
                      onClick={() => selectScenario(scenario.id)}
                      rightIcon={<ArrowRightIcon className="w-3.5 h-3.5" />}
                      data-testid={`select-scenario-${scenario.id}`}
                    >
                      Ssenariyə Başla
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <ScenarioGuideModal
        open={guideOpen}
        initialTab={guideTab}
        onClose={() => setGuideOpen(false)}
        onStartScenario={(id) => {
          if (phase === 'IDLE') selectScenario(id);
        }}
      />
    </SectionContainer>
  );
};
