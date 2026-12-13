'use client';

// 20-slide presentation. Arrow keys / space / buttons to navigate, F for full
// screen. Slides are drawn on a 1600x900 canvas scaled to fit; only the slide
// in front and its neighbours are mounted. Their content is in components/deck.

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { TONES } from '@/components/deck/deckKit';
import { SLIDES_A } from '@/components/deck/slidesA';
import { SLIDES_B } from '@/components/deck/slidesB';

const SLIDES = [...SLIDES_A, ...SLIDES_B];
const N = SLIDES.length;

function toggleFull() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen().catch(() => {});
}

export default function TeqdimatPage() {
  const [i, setI] = useState(0);
  const [scale, setScale] = useState(1);
  const [full, setFull] = useState(false);
  const go = useCallback((d: number) => setI((v) => Math.max(0, Math.min(N - 1, v + d))), []);

  // teqdimat#7 opens slide 7
  useEffect(() => {
    const k = Number(window.location.hash.slice(1));
    if (k >= 1 && k <= N) setI(k - 1);
  }, []);

  useEffect(() => {
    const fit = () => {
      const isFull = Boolean(document.fullscreenElement);
      setFull(isFull);
      setScale(Math.min(window.innerWidth / 1600, (window.innerHeight - (isFull ? 0 : 64)) / 900));
    };
    fit();
    window.addEventListener('resize', fit);
    document.addEventListener('fullscreenchange', fit);
    return () => {
      window.removeEventListener('resize', fit);
      document.removeEventListener('fullscreenchange', fit);
    };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(1); }
      if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1); }
      if (e.key === 'Home') setI(0);
      if (e.key === 'End') setI(N - 1);
      if (e.key.toLowerCase() === 'f') toggleFull();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [go]);

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#050d07] text-text-primary">
      <div className={`absolute inset-x-0 top-0 ${full ? 'bottom-0' : 'bottom-16'} flex items-center justify-center`}>
        <div
          className="relative shrink-0 overflow-hidden"
          style={{ width: 1600, height: 900, transform: `scale(${scale})` }}
        >
          {SLIDES.map((s, k) => {
            const tone = TONES[s.tone];
            const front = k === i;
            return (
              <section
                key={s.id}
                data-slide={s.id}
                data-front={front}
                aria-hidden={!front}
                className="absolute inset-0 transition-opacity duration-500"
                style={
                  {
                    opacity: front ? 1 : 0,
                    pointerEvents: front ? 'auto' : 'none',
                    background: tone.bg,
                    color: tone.ink,
                    '--ink': tone.ink,
                    '--soft': tone.soft,
                    '--line': tone.line,
                    '--accent': tone.accent,
                  } as React.CSSProperties
                }
              >
                {Math.abs(k - i) <= 1 && (
                  <>
                    <div className="absolute inset-x-0 top-0 bottom-[40px]">{s.el}</div>
                    <div className="absolute inset-x-0 bottom-0 flex h-[40px] items-center justify-between gap-8 px-[80px] text-[14px] text-[color:var(--soft)]">
                      <span className="truncate">
                        {[s.source && `Mənbə: ${s.source}`, s.photo].filter(Boolean).join('   |   ')}
                      </span>
                      <span className="shrink-0 text-[18px] font-semibold tabular-nums">
                        {k + 1} / {N}
                      </span>
                    </div>
                  </>
                )}
              </section>
            );
          })}
        </div>
      </div>

      {!full && (
        <div className="absolute inset-x-0 bottom-0 flex h-16 items-center justify-center gap-3 px-4">
          <Link
            href="/"
            aria-label="Sayta qayıt"
            className="absolute left-4 rounded-full border border-forest-700/70 px-4 py-2 text-[13px] text-text-secondary hover:text-text-primary"
          >
            ← <span className="hidden sm:inline">Sayta qayıt</span>
          </Link>
          <button
            type="button"
            onClick={() => go(-1)}
            disabled={i === 0}
            className="rounded-full border border-forest-700/70 px-4 py-2 text-sm hover:border-fire-600 disabled:opacity-30"
          >
            ← Əvvəlki
          </button>
          <div className="hidden gap-1.5 lg:flex">
            {SLIDES.map((s, k) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Slayd ${k + 1}`}
                onClick={() => setI(k)}
                className={`h-2 rounded-full transition-all ${k === i ? 'w-6 bg-fire-500' : 'w-2 bg-forest-700 hover:bg-forest-500'}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => go(1)}
            disabled={i === N - 1}
            className="rounded-full bg-fire-600 px-4 py-2 text-sm font-semibold text-white hover:bg-fire-500 disabled:opacity-30"
          >
            Növbəti →
          </button>
          <button
            type="button"
            onClick={toggleFull}
            className="absolute right-4 hidden rounded-full border border-forest-700/70 px-4 py-2 text-[13px] text-text-secondary hover:text-text-primary sm:block"
          >
            Tam ekran (F)
          </button>
        </div>
      )}
    </div>
  );
}
