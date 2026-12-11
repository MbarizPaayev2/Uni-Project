'use client';

import React, { useEffect, useState } from 'react';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Badge } from '@/components/ui/Badge';
import {
  PhoneCallIcon,
  AlertTriangleIcon,
  CheckIcon,
} from '@/components/ui/Icons';
import {
  SECTION_J_DATA,
  type ProtocolPhase,
} from '@/data/sections/educationalContent';

const STORAGE_KEY = 'civil_defense_sec_j_checks_v1';

const PHASE_TAB_ACCENTS: Record<ProtocolPhase['accent'], string> = {
  safe: 'bg-emerald-700 text-white border-emerald-500 font-semibold',
  warning: 'bg-amber-600 text-white border-amber-400 font-semibold',
  fire: 'bg-fire-600 text-white border-fire-500 font-semibold',
};

export const SectionJCivilProtection: React.FC = () => {
  const [activePhase, setActivePhase] = useState<ProtocolPhase['id']>('prep');
  const [showGoBagOverride, setShowGoBagOverride] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          setCheckedItems(parsed as Record<string, boolean>);
        }
      }
    } catch {
      // Ignore storage access errors in restricted browsers
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(checkedItems));
      window.dispatchEvent(new Event('civil-defense:sec-j-checks'));
    } catch {
      // Ignore quota / privacy mode errors
    }
  }, [checkedItems, hydrated]);

  const phase =
    SECTION_J_DATA.phases.find((p) => p.id === activePhase) ??
    SECTION_J_DATA.phases[0];

  const checklistPhaseId: ProtocolPhase['id'] =
    showGoBagOverride && activePhase !== 'prep' ? 'prep' : activePhase;
  const activeChecklist = SECTION_J_DATA.phaseChecklists[checklistPhaseId];

  const completedCount = activeChecklist.items.filter(
    (item) => Boolean(checkedItems[item.id])
  ).length;
  const totalCount = activeChecklist.items.length;
  const allCompleted = totalCount > 0 && completedCount === totalCount;

  const toggleItem = (id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetActiveChecklist = () => {
    setCheckedItems((prev) => {
      const next = { ...prev };
      for (const item of activeChecklist.items) {
        delete next[item.id];
      }
      return next;
    });
  };

  return (
    <SectionContainer id="section-j" tone="smoked" minHeight="95vh">
      <div className="space-y-12">
        {/* ── Header & Urgent 112 Civilian Protocol Rule ── */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-forest-700/50 pb-5">
            <div>
              <span className="text-label font-mono uppercase text-fire-400 block mb-2">
                {SECTION_J_DATA.eyebrow}
              </span>
              <h2 className="text-heading font-bold text-text-primary">
                {SECTION_J_DATA.title}
              </h2>
            </div>
            <Badge variant="fire" dot>
              Təhlükəsizlik Prioriteti
            </Badge>
          </div>

          {/* 112 Focal Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-fire-600/40 bg-[#1a120d] rounded-card px-5 py-4">
            <div className="flex items-start gap-3.5">
              <span className="p-2.5 rounded-hud bg-fire-600/20 text-fire-400 shrink-0">
                <PhoneCallIcon className="w-5 h-5" />
              </span>
              <p className="text-sm sm:text-base text-text-primary leading-relaxed">
                {SECTION_J_DATA.goldenRule}
              </p>
            </div>
            <div className="shrink-0 sm:border-l border-forest-700/60 sm:pl-5 text-left sm:text-right">
              <span className="text-[10px] font-mono uppercase text-text-muted block">
                Fövqəladə Çağrı
              </span>
              <span className="text-2xl font-mono font-extrabold text-fire-400 tracking-wider">
                112
              </span>
            </div>
          </div>
        </div>

        {/* ── 5-Phase Interactive Protocol + Interactive Go-Bag Checklist ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left 7 cols: 5-Phase Tabs & Actionable Protocol */}
          <div className="lg:col-span-7 space-y-6">
            <div
              className="flex flex-wrap gap-2"
              role="tablist"
              aria-label="Mülki müdafiə davranış mərhələləri"
            >
              {SECTION_J_DATA.phases.map((item) => {
                const isActive = item.id === activePhase;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setActivePhase(item.id);
                      setShowGoBagOverride(false);
                    }}
                    className={[
                      'px-3.5 py-2 rounded-hud border text-xs font-mono transition-all',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500',
                      isActive
                        ? PHASE_TAB_ACCENTS[item.accent]
                        : 'bg-forest-900/70 text-text-secondary border-forest-700/60 hover:text-text-primary hover:border-forest-500',
                    ].join(' ')}
                  >
                    {item.code}. {item.label}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-forest-700/60 pt-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xl font-bold text-text-primary">
                  {phase.title}
                </h3>
                <Badge variant={phase.accent} dot>
                  Mərhələ {phase.code}
                </Badge>
              </div>

              <ul className="space-y-3.5">
                {phase.items.map((text) => (
                  <li
                    key={text}
                    className="flex items-start gap-3 text-body text-text-secondary"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-fire-400 mt-2.5 shrink-0" />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>

              {phase.caution && (
                <div className="flex items-start gap-3 border-l-2 border-ember-500 bg-ember-700/15 px-4 py-3.5 rounded-r-hud">
                  <AlertTriangleIcon className="w-4 h-4 text-fire-400 shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm text-text-primary leading-relaxed">
                    {phase.caution}
                  </p>
                </div>
              )}
            </div>

            {/* Prohibited Actions Strip */}
            <div className="pt-5 border-t border-forest-700/50 space-y-3">
              <h4 className="text-xs font-mono uppercase text-ember-500">
                Qadağan Olunan Hərəkətlər
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SECTION_J_DATA.prohibited.map((rule) => (
                  <div
                    key={rule}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-text-secondary border-l border-ember-700/70 pl-3 py-0.5"
                  >
                    <span className="text-ember-500 font-mono font-bold">×</span>
                    <span>{rule}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right 5 cols: Phase-Dynamic Interactive Checklist (with quick Go-Bag toggle) */}
          <div className="lg:col-span-5 rounded-card border border-forest-700/70 bg-forest-950/70 p-5 sm:p-6 space-y-5">
            <div className="space-y-3 border-b border-forest-700/50 pb-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono uppercase text-forest-300 block">
                    {activeChecklist.eyebrow}
                  </span>
                  <h3 className="text-base font-bold text-text-primary">
                    {activeChecklist.title}
                  </h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {completedCount > 0 && (
                    <button
                      type="button"
                      onClick={resetActiveChecklist}
                      className="text-[10px] font-mono uppercase px-2 py-0.5 rounded border border-forest-700/60 text-text-muted hover:text-text-primary hover:border-forest-500 transition-colors"
                    >
                      Sıfırla
                    </button>
                  )}
                  <span
                    className={[
                      'text-xs font-mono tabular-nums',
                      allCompleted ? 'text-emerald-400 font-semibold' : 'text-fire-400',
                    ].join(' ')}
                  >
                    {completedCount} / {totalCount}
                  </span>
                </div>
              </div>

              {activePhase !== 'prep' && (
                <div className="inline-flex rounded-hud border border-forest-700/60 bg-forest-900/70 p-0.5 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setShowGoBagOverride(false)}
                    className={[
                      'px-2.5 py-1 rounded transition-colors',
                      !showGoBagOverride
                        ? 'bg-forest-700 text-white font-semibold'
                        : 'text-text-muted hover:text-text-primary',
                    ].join(' ')}
                  >
                    Cari Mərhələ
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGoBagOverride(true)}
                    className={[
                      'px-2.5 py-1 rounded transition-colors',
                      showGoBagOverride
                        ? 'bg-forest-700 text-white font-semibold'
                        : 'text-text-muted hover:text-text-primary',
                    ].join(' ')}
                  >
                    Təcili Çanta
                  </button>
                </div>
              )}
            </div>

            {/* Progress bar */}
            <div className="w-full h-1.5 rounded-full bg-forest-800 overflow-hidden">
              <div
                className={[
                  'h-full transition-all duration-300',
                  allCompleted ? 'bg-emerald-400' : 'bg-forest-300',
                ].join(' ')}
                style={{
                  width: `${totalCount > 0 ? (completedCount / totalCount) * 100 : 0}%`,
                }}
              />
            </div>

            {allCompleted && (
              <div className="rounded-hud border border-emerald-500/50 bg-emerald-950/50 px-3 py-2 text-xs font-mono text-emerald-300">
                Mərhələ yoxlaması tamamlandı ✓
              </div>
            )}

            <div className="space-y-2.5">
              {activeChecklist.items.map((item) => {
                const checked = Boolean(checkedItems[item.id]);
                return (
                  <label
                    key={item.id}
                    className={[
                      'flex items-start gap-3 p-3 rounded-hud border cursor-pointer transition-colors',
                      'focus-within:ring-2 focus-within:ring-forest-400',
                      checked
                        ? 'bg-forest-800/60 border-forest-500/60 text-text-primary'
                        : 'bg-forest-900/50 border-forest-700/50 text-text-secondary hover:border-forest-500',
                    ].join(' ')}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(item.id)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={[
                        'w-5 h-5 rounded border flex items-center justify-center shrink-0 mt-0.5 transition-colors',
                        checked
                          ? 'bg-forest-500 border-forest-300 text-white'
                          : 'border-forest-700 bg-forest-950',
                      ].join(' ')}
                    >
                      {checked && <CheckIcon className="w-3.5 h-3.5" />}
                    </span>
                    <span className="text-xs sm:text-sm leading-snug select-none">
                      {item.label}
                    </span>
                  </label>
                );
              })}
            </div>

            <p className="text-[11px] font-mono text-text-muted pt-2 border-t border-forest-700/40">
              Mənbələr: {SECTION_J_DATA.sources}
            </p>
          </div>
        </div>
      </div>
    </SectionContainer>
  );
};
