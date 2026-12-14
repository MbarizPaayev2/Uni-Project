'use client';

// 25-slide presentation. Arrow keys / space / buttons to navigate, F for full
// screen. Slides are drawn on a 1600x900 canvas scaled to fit; only the slide
// in front and its neighbours are mounted. Their content is in components/deck.
// A slide change burns the old slide away (components/deck/Burn).

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Burn, { BURN_MARGIN, type BurnHandle } from '@/components/deck/Burn';
import { TONES } from '@/components/deck/deckKit';
import { SLIDES_A } from '@/components/deck/slidesA';
import { SLIDES_B } from '@/components/deck/slidesB';

const SLIDES = [...SLIDES_A, ...SLIDES_B];
const N = SLIDES.length;
const BURN_MS = 1250;

function toggleFull() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen().catch(() => {});
}

export default function TeqdimatPage() {
  const [i, setI] = useState(0);
  const [scale, setScale] = useState(1);
  const [full, setFull] = useState(false);
  const [from, setFrom] = useState<number | null>(null); // slide that is burning away
  const at = useRef(0);
  const burn = useRef<BurnHandle | null>(null);
  const stage = useRef<HTMLDivElement>(null);

  const show = useCallback((k: number) => {
    const next = Math.max(0, Math.min(N - 1, k));
    if (next === at.current) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setFrom(still || !burn.current ? null : at.current);
    at.current = next;
    setI(next);
  }, []);
  const go = useCallback((d: number) => show(at.current + d), [show]);

  // run the fire front across; the new slide is uncovered exactly behind it
  useEffect(() => {
    if (from === null) return;
    const fire = burn.current;
    const dir = i > from ? 1 : -1;
    const t0 = performance.now();
    let raf = 0;
    const cut = (f: number) => {
      const rest = `${((1 - Math.max(0, Math.min(1, f))) * 100).toFixed(3)}%`;
      stage.current?.style.setProperty('--cut', dir > 0 ? `inset(0 ${rest} 0 0)` : `inset(0 0 0 ${rest})`);
    };
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / BURN_MS);
      const e = p * p * (3 - 2 * p) * 0.45 + p * 0.55;
      const f = -BURN_MARGIN + e * (1 + 2 * BURN_MARGIN);
      cut(f);
      fire?.draw(f, (now - t0) / 1000 + i * 3.7, dir);
      if (p < 1) raf = requestAnimationFrame(step);
      else setFrom(null);
    };
    cut(0);
    raf = requestAnimationFrame(step);
    const late = window.setTimeout(() => setFrom(null), BURN_MS + 600); // hidden tab: no frames
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(late);
      fire?.clear();
    };
  }, [from, i]);

  // teqdimat#7 opens slide 7
  useEffect(() => {
    const k = Number(window.location.hash.slice(1));
    if (k >= 1 && k <= N) {
      at.current = k - 1;
      setI(k - 1);
    }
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
      if (e.key === 'Home') show(0);
      if (e.key === 'End') show(N - 1);
      if (e.key.toLowerCase() === 'f') toggleFull();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [go, show]);

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#050d07] text-text-primary">
      <div className={`absolute inset-x-0 top-0 ${full ? 'bottom-0' : 'bottom-16'} flex items-center justify-center`}>
        <div
          ref={stage}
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
                className="absolute inset-0 overflow-hidden"
                style={
                  {
                    visibility: front || k === from ? 'visible' : 'hidden',
                    zIndex: front ? 10 : 0,
                    clipPath: front && from !== null ? 'var(--cut)' : undefined,
                    pointerEvents: front ? 'auto' : 'none',
                    background: tone.bg,
                    color: tone.ink,
                    '--ink': tone.ink,
                    '--soft': tone.soft,
                    '--accent': tone.accent,
                  } as React.CSSProperties
                }
              >
                {(Math.abs(k - i) <= 1 || k === from) && s.el}
              </section>
            );
          })}
          <Burn handle={burn} />
          {/* the burning fuse: how much of the talk is left */}
          <div className="absolute inset-x-0 bottom-0 z-30 h-[5px] bg-black/45">
            <div
              className="relative h-full bg-gradient-to-r from-[#5a1500] via-[#d1430a] to-[#ffb648] transition-[width] duration-1000"
              style={{ width: `${((i + 1) / N) * 100}%` }}
            >
              <span className="absolute -right-[3px] top-1/2 h-[11px] w-[11px] -translate-y-1/2 rounded-full bg-[#fff1c4] shadow-[0_0_16px_7px_rgba(255,140,40,0.85)]" />
            </div>
          </div>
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
                onClick={() => show(k)}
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
