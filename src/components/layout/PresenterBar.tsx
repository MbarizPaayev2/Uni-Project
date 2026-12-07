'use client';

import React from 'react';
import type { SectionId } from '@/types';
import { MVP_SECTIONS } from './Navigation';

export interface PresenterBarProps {
  currentSection: SectionId;
  onNavigate: (id: SectionId) => void;
  onReplayIntro: () => void;
  onExit: () => void;
}

export const PresenterBar: React.FC<PresenterBarProps> = ({
  currentSection,
  onNavigate,
  onReplayIntro,
  onExit,
}) => {
  const idx = Math.max(
    0,
    MVP_SECTIONS.findIndex((s) => s.id === currentSection)
  );
  const meta = MVP_SECTIONS[idx] ?? MVP_SECTIONS[0];
  const prev = idx > 0 ? MVP_SECTIONS[idx - 1] : null;
  const next = idx < MVP_SECTIONS.length - 1 ? MVP_SECTIONS[idx + 1] : null;

  return (
    <div
      data-testid="presenter-bar"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-full bg-forest-950/92 border border-amber-500/45 shadow-2xl backdrop-blur-md max-w-[94vw]"
    >
      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-mono uppercase tracking-wider">
        Təqdimatçı · {String(idx + 1).padStart(2, '0')}/{MVP_SECTIONS.length}
      </span>

      <span className="hidden sm:inline text-xs font-medium text-text-primary px-1">
        {meta.labelAz}
      </span>

      <button
        type="button"
        disabled={!prev}
        onClick={() => prev && onNavigate(prev.id)}
        className="px-2.5 py-1 rounded-full text-xs font-mono border border-forest-700/70 text-text-secondary hover:text-text-primary hover:border-forest-500 disabled:opacity-35 transition-colors"
      >
        ← Əvvəlki
      </button>

      <button
        type="button"
        disabled={!next}
        onClick={() => next && onNavigate(next.id)}
        className="px-2.5 py-1 rounded-full text-xs font-mono bg-amber-500/20 border border-amber-400/50 text-amber-200 hover:bg-amber-500/30 disabled:opacity-35 transition-colors"
      >
        Növbəti →
      </button>

      <button
        type="button"
        onClick={onReplayIntro}
        className="hidden sm:inline-flex px-2.5 py-1 rounded-full text-xs font-mono border border-forest-700/70 text-text-secondary hover:text-text-primary transition-colors"
      >
        3D Hekayə
      </button>

      <button
        type="button"
        onClick={onExit}
        className="px-2.5 py-1 rounded-full text-xs font-mono border border-red-500/40 text-red-300 hover:bg-red-500/15 transition-colors"
        aria-label="Təqdimatçı rejimindən çıx"
      >
        Çıxış (Esc)
      </button>
    </div>
  );
};
