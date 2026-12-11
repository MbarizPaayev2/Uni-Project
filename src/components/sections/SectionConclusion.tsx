'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { SectionId } from '@/types';
import { SectionContainer } from '@/components/layout/SectionContainer';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  ArrowRightIcon,
  PhoneCallIcon,
  RotateCcwIcon,
  ShieldIcon,
  WindIcon,
} from '@/components/ui/Icons';
import { CONCLUSION_DATA, SECTION_J_DATA } from '@/data/sections/educationalContent';

const SEC_J_STORAGE_KEY = 'civil_defense_sec_j_checks_v1';

export interface SectionConclusionProps {
  onNavigate: (id: SectionId) => void;
  onReplayLanding: () => void;
}

const PillarIcon: React.FC<{ code: string }> = ({ code }) => {
  switch (code) {
    case '01':
      return <PhoneCallIcon className="w-4 h-4 text-fire-400" />;
    case '02':
      return <WindIcon className="w-4 h-4 text-emerald-400" />;
    default:
      return <ShieldIcon className="w-4 h-4 text-amber-300" />;
  }
};

export const SectionConclusion: React.FC<SectionConclusionProps> = ({
  onNavigate,
  onReplayLanding,
}) => {
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const readChecks = () => {
      try {
        const raw = window.localStorage.getItem(SEC_J_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            setCheckedMap(parsed as Record<string, boolean>);
            return;
          }
        }
      } catch {
        // Ignore restricted storage
      }
      setCheckedMap({});
    };

    readChecks();
    window.addEventListener('civil-defense:sec-j-checks', readChecks);
    window.addEventListener('storage', readChecks);
    return () => {
      window.removeEventListener('civil-defense:sec-j-checks', readChecks);
      window.removeEventListener('storage', readChecks);
    };
  }, []);

  const prepStats = useMemo(() => {
    const allIds = Object.values(SECTION_J_DATA.phaseChecklists).flatMap((list) =>
      list.items.map((item) => item.id)
    );
    const done = allIds.filter((id) => Boolean(checkedMap[id])).length;
    const total = allIds.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { done, total, pct };
  }, [checkedMap]);

  return (
    <SectionContainer id="conclusion" tone="deep" minHeight="75vh">
      <div className="space-y-10">
        {/* ── 7/5 Top Split: Closing Statement Left · 112 Memory & Quick Launch Card Right ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <span className="text-label font-mono uppercase text-forest-300 block">
              {CONCLUSION_DATA.eyebrow}
            </span>
            <h2 className="text-heading font-bold text-text-primary leading-tight">
              {CONCLUSION_DATA.title}
            </h2>
            <p className="text-lg text-text-secondary leading-relaxed max-w-2xl">
              {CONCLUSION_DATA.lead}
            </p>
          </div>

          <aside className="lg:col-span-5 rounded-card border border-fire-600/40 bg-forest-900/75 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-forest-700/60 pb-3">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded bg-fire-600/20 text-fire-400">
                  <PhoneCallIcon className="w-4 h-4" />
                </span>
                <span className="text-xs font-mono uppercase text-fire-400 font-semibold">
                  112 Yekun Yaddaş Kartı
                </span>
              </div>
              <a
                href="tel:112"
                className="text-xs font-mono font-bold px-2.5 py-0.5 rounded bg-fire-600/20 border border-fire-500/50 text-fire-300 hover:bg-fire-600/35 transition-colors"
              >
                112 Çağrı
              </a>
            </div>

            <p className="text-xs sm:text-sm font-mono text-text-primary">
              Uzaqlaş <span className="text-fire-400">→</span> 112-yə zəng et{' '}
              <span className="text-fire-400">→</span> Rəsmi göstərişə əməl et
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onNavigate('simulation')}
                className="justify-center text-xs"
              >
                3D Simulyasiya
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onNavigate('scenario')}
                className="justify-center text-xs"
              >
                Taktiki Ssenarilər
              </Button>
              <Link
                href="/teqdimat"
                className="inline-flex items-center justify-center rounded-hud border border-forest-600/70 bg-forest-800/70 px-3 py-1.5 text-xs font-medium text-text-primary hover:border-forest-400 hover:bg-forest-800 transition-colors"
              >
                15 Slaydlı Təqdimat
              </Link>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcwIcon className="w-3.5 h-3.5" />}
                onClick={onReplayLanding}
                className="justify-center text-xs"
              >
                Girişi Təkrarla
              </Button>
            </div>
          </aside>
        </div>

        {/* ── Live Readiness Summary Strip ── */}
        <div className="rounded-hud border border-forest-700/60 bg-forest-900/50 px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-mono">
              <span className="uppercase text-forest-300">
                Hazırlıq Xülasəsi · Bölmə J Yoxlama Siyahıları
              </span>
              <span className="text-text-primary tabular-nums">
                {prepStats.done} / {prepStats.total} ({prepStats.pct}%)
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-forest-800 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${prepStats.pct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="ghost" size="sm" onClick={() => onNavigate('section-j')}>
              Bölmə J
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('scenario')}>
              Ssenarilər
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('quiz')}>
              Viktorina
            </Button>
          </div>
        </div>

        {/* ── 3 Interactive Strategic Pillar Cards ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-y border-forest-700/60 py-10">
          {CONCLUSION_DATA.pillars.map((pillar) => (
            <div
              key={pillar.code}
              className="rounded-card border border-forest-700/60 bg-forest-900/50 hover:border-fire-500/60 transition-colors p-5 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-3xl font-mono font-extrabold text-fire-400">
                      {pillar.code}
                    </span>
                    <PillarIcon code={pillar.code} />
                  </div>
                  <Badge variant="safe">{pillar.badgeAz}</Badge>
                </div>
                <h3 className="text-base font-bold text-text-primary">
                  {pillar.title}
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  {pillar.desc}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(pillar.targetSection)}
                className="inline-flex items-center gap-1.5 text-xs font-mono text-forest-300 hover:text-fire-400 transition-colors self-start"
              >
                <span>{pillar.ctaLabel}</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* ── Footer Attribution & Expanded Navigation Hub ── */}
        <footer className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pt-2">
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

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcwIcon className="w-4 h-4" />}
              onClick={onReplayLanding}
            >
              Girişi Təkrarla
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('scenario')}>
              Ssenarilərə Keç
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('quiz')}>
              Viktorinanı Yenidən Keç
            </Button>
            <Link
              href="/teqdimat"
              className="inline-flex items-center justify-center rounded-hud border border-forest-600/70 bg-forest-800/70 px-3 py-1.5 text-xs font-medium text-text-primary hover:border-forest-400 hover:bg-forest-800 transition-colors"
            >
              Təqdimatı Aç (/teqdimat)
            </Link>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('section-a')}>
              Bölmə A-ya Qayıt
            </Button>
          </div>
        </footer>
      </div>
    </SectionContainer>
  );
};
