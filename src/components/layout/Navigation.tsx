'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import type { SectionId } from '@/types';
import { BrandEmblem, RotateCcwIcon } from '@/components/ui/Icons';

/** Toggles browser fullscreen for the whole site (also F11-style exit with Esc). */
const FullscreenButton: React.FC = () => {
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    const sync = () => setIsFull(Boolean(document.fullscreenElement));
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  };
  return (
    <button
      type="button"
      onClick={toggle}
      title={isFull ? 'Tam ekrandan çıx' : 'Tam ekran'}
      aria-label={isFull ? 'Tam ekrandan çıx' : 'Tam ekran'}
      data-testid="fullscreen-toggle-btn"
      className="px-2 py-1 rounded-hud border border-forest-700/60 text-text-secondary hover:text-text-primary hover:border-forest-500 transition-colors"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {isFull ? (
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        ) : (
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        )}
      </svg>
    </button>
  );
};

// ─── Section Config (Canonical MVP Order) ──────────────────────
export const MVP_SECTIONS: Array<{
  id: SectionId;
  labelAz: string;
  short: string;
}> = [
  { id: 'landing',    labelAz: 'Giriş',            short: '01' },
  { id: 'section-a',  labelAz: 'Meşə Yanğınları',  short: 'A'  },
  { id: 'section-c',  labelAz: 'Yanğın Növləri',   short: 'C'  },
  { id: 'section-d',  labelAz: 'Yayılma Amilləri', short: 'D'  },
  { id: 'section-i',  labelAz: 'Koordinasiya',     short: 'I'  },
  { id: 'section-j',  labelAz: 'Mülki Müdafiə',    short: 'J'  },
  { id: 'simulation', labelAz: '3D Simulyasiya',   short: 'S'  },
  { id: 'scenario',   labelAz: 'Ssenari',          short: 'Ss' },
  { id: 'quiz',       labelAz: 'Test',             short: 'T'  },
  { id: 'conclusion', labelAz: 'Yekunlar',         short: 'Y'  },
];

// ─── Props ─────────────────────────────────────────────────────
export interface NavigationProps {
  currentSection?: SectionId;
  onSectionChange?: (id: SectionId) => void;
  onReplayLanding?: () => void;
  presenterMode?: boolean;
  onTogglePresenter?: () => void;
}

// ─── Component ─────────────────────────────────────────────────
export const Navigation: React.FC<NavigationProps> = ({
  currentSection = 'landing',
  onSectionChange,
  onReplayLanding,
  presenterMode = false,
  onTogglePresenter,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const currentIdx = Math.max(
    0,
    MVP_SECTIONS.findIndex((s) => s.id === currentSection)
  );
  const currentMeta = MVP_SECTIONS[currentIdx] ?? MVP_SECTIONS[0];

  // Close mobile drawer on Escape key
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <header
      className={[
        'fixed top-0 left-0 right-0 z-50',
        'h-14 flex items-center justify-between px-4 sm:px-6',
        'bg-forest-950/[0.93]',
        'border-b border-forest-700/40',
        'transition-colors duration-300',
      ].join(' ')}
    >
      {/* ── Brand Identity ── */}
      <button
        type="button"
        onClick={() => onSectionChange?.('landing')}
        className="flex items-center gap-2.5 shrink-0 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 rounded-hud py-1 px-1.5 -ml-1.5"
        aria-label="Əsas ekrana qayıt"
      >
        <span className="flex items-center justify-center w-8 h-8 rounded-hud border border-fire-600/40 bg-fire-600/10 text-fire-400 group-hover:border-fire-500/70 transition-colors">
          <BrandEmblem className="w-4 h-4" />
        </span>
        <div className="leading-tight">
          <span className="text-label font-semibold text-text-primary block">
            Meşə Yanğınları
          </span>
          <span className="text-[10px] text-text-muted font-mono uppercase tracking-wider hidden sm:block">
            Mülki Müdafiə
          </span>
        </div>
      </button>

      {/* ── Section Progress Dots (Desktop) ── */}
      <nav
        className="hidden md:flex items-center gap-1.5"
        aria-label="Bölmə naviqasiyası"
      >
        {MVP_SECTIONS.map((section, idx) => {
          const isActive = section.id === currentSection;
          const isPast = idx < currentIdx;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => onSectionChange?.(section.id)}
              title={section.labelAz}
              aria-label={`${section.labelAz} bölməsinə keç`}
              aria-current={isActive ? 'step' : undefined}
              className="group py-2 px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 rounded-full"
            >
              <span
                className={[
                  'block rounded-full transition-all duration-300',
                  isActive
                    ? 'w-7 h-2 bg-fire-500 shadow-fire-glow'
                    : isPast
                    ? 'w-2 h-2 bg-forest-500 group-hover:bg-forest-300'
                    : 'w-2 h-2 bg-forest-700 group-hover:bg-forest-500',
                ].join(' ')}
              />
            </button>
          );
        })}
      </nav>

      {/* ── Active Section Readout & Replay / Emergency Callout ── */}
      <div className="hidden md:flex items-center gap-3 shrink-0">
        <span className="text-label font-mono text-text-secondary truncate max-w-[140px]">
          {currentMeta.labelAz}
        </span>
        <span className="text-[11px] font-mono text-text-muted tabular-nums border-l border-forest-700/60 pl-3">
          {String(currentIdx + 1).padStart(2, '0')} / {MVP_SECTIONS.length}
        </span>
        <Link
          href="/teqdimat"
          title="15 slaydlıq təqdimat"
          className="px-2.5 py-1 rounded-hud border border-fire-600/60 bg-fire-600/15 text-[11px] font-mono text-fire-400 hover:bg-fire-600/25 transition-colors"
        >
          Təqdimat
        </Link>
        <FullscreenButton />
        {onTogglePresenter && (
          <button
            type="button"
            onClick={onTogglePresenter}
            data-testid="presenter-toggle-btn"
            title="Təqdimatçı Rejimi (P)"
            className={[
              'px-2.5 py-1 rounded-hud border text-[11px] font-mono transition-colors',
              presenterMode
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                : 'border-forest-700/60 text-text-secondary hover:text-text-primary hover:border-forest-500',
            ].join(' ')}
          >
            Təqdimatçı
          </button>
        )}
        {onReplayLanding && currentSection !== 'landing' && (
          <button
            type="button"
            onClick={onReplayLanding}
            title="Giriş animasiyasını təkrarla"
            aria-label="Giriş animasiyasını təkrarla"
            className="p-1.5 rounded-hud border border-forest-700/60 text-text-secondary hover:text-text-primary hover:border-forest-500 transition-colors"
          >
            <RotateCcwIcon className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* ── Mobile Trigger (44×44 touch target) ── */}
      <div className="flex items-center gap-2 md:hidden">
        <span className="text-[11px] font-mono text-text-secondary">
          {currentMeta.labelAz}
        </span>
        <button
          type="button"
          className="w-11 h-11 flex flex-col items-center justify-center gap-1.5 rounded-hud hover:bg-forest-800/80 transition-colors"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={menuOpen ? 'Menyunu bağla' : 'Menyunu aç'}
          aria-expanded={menuOpen}
        >
          <span
            className={`w-5 h-0.5 bg-text-primary transition-transform duration-200 ${
              menuOpen ? 'rotate-45 translate-y-2' : ''
            }`}
          />
          <span
            className={`w-5 h-0.5 bg-text-primary transition-opacity duration-200 ${
              menuOpen ? 'opacity-0' : ''
            }`}
          />
          <span
            className={`w-5 h-0.5 bg-text-primary transition-transform duration-200 ${
              menuOpen ? '-rotate-45 -translate-y-2' : ''
            }`}
          />
        </button>
      </div>

      {/* ── Mobile Slide Drawer ── */}
      {menuOpen && (
        <nav
          aria-label="Mobil bölmə menyusu"
          className="absolute top-14 left-0 right-0 max-h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0a1a0d] border-b border-forest-700/70 md:hidden shadow-hud-panel"
        >
          {MVP_SECTIONS.map((section, idx) => {
            const isActive = section.id === currentSection;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => {
                  onSectionChange?.(section.id);
                  setMenuOpen(false);
                }}
                className={[
                  'w-full flex items-center justify-between px-5 py-3.5 text-left text-body',
                  'border-b border-forest-800/70 last:border-b-0',
                  'transition-colors hover:bg-forest-800/60',
                  isActive
                    ? 'text-fire-400 font-semibold bg-forest-900/60'
                    : 'text-text-secondary',
                ].join(' ')}
              >
                <span>{section.labelAz}</span>
                <span className="text-[11px] font-mono text-text-muted">
                  {String(idx + 1).padStart(2, '0')}
                </span>
              </button>
            );
          })}
          <Link
            href="/teqdimat"
            className="w-full flex items-center justify-between px-5 py-3.5 text-left text-body border-t border-forest-700/70 bg-forest-900/40 text-fire-400"
          >
            <span>Təqdimat (15 slayd)</span>
            <span className="text-[11px] font-mono">Aç</span>
          </Link>
          {onTogglePresenter && (
            <button
              type="button"
              onClick={() => {
                onTogglePresenter();
                setMenuOpen(false);
              }}
              className="w-full flex items-center justify-between px-5 py-3.5 text-left text-body border-t border-forest-700/70 bg-forest-900/40 text-amber-300"
            >
              <span>Təqdimatçı Rejimi</span>
              <span className="text-[11px] font-mono">
                {presenterMode ? 'Aktiv' : 'Aç'}
              </span>
            </button>
          )}
        </nav>
      )}
    </header>
  );
};
