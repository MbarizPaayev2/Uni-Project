'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { SectionId } from '@/types';
import { Button } from '@/components/ui/Button';
import { ArrowRightIcon } from '@/components/ui/Icons';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { getGsapWithScrollTrigger } from '@/lib/gsap';

export interface LandingSectionProps {
  onNavigate: (id: SectionId) => void;
  replayNonce?: number;
}

export const LandingSection: React.FC<LandingSectionProps> = ({
  onNavigate,
  replayNonce = 0,
}) => {
  const rootRef = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();
  const [introPlaying, setIntroPlaying] = useState(false);
  const [showSkip, setShowSkip] = useState(false);
  const tlRef = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    if (reducedMotion) {
      setIntroPlaying(false);
      setShowSkip(false);
      return;
    }

    const { gsap } = getGsapWithScrollTrigger();
    let skipTimer: ReturnType<typeof setTimeout> | null = null;

    const ctx = gsap.context(() => {
      setIntroPlaying(true);
      setShowSkip(false);

      // Phase 1 Part 4 §11.6: expose skip prompt if entrance is active
      skipTimer = setTimeout(() => setShowSkip(true), 250);

      const tl = gsap.timeline({
        defaults: { ease: 'power2.out' },
        onComplete: () => {
          setIntroPlaying(false);
          setShowSkip(false);
        },
      });
      tlRef.current = tl;

      tl.fromTo(
        '[data-hero-meta]',
        { y: 10, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.35, clearProps: 'transform,opacity' }
      )
        .fromTo(
          '[data-hero-title]',
          { y: 16, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.45, clearProps: 'transform,opacity' },
          '-=0.2'
        )
        .fromTo(
          '[data-hero-sub]',
          { y: 12, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.4, clearProps: 'transform,opacity' },
          '-=0.25'
        )
        .fromTo(
          '[data-hero-cta]',
          { y: 10, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.35, clearProps: 'transform,opacity' },
          '-=0.25'
        );
    }, rootRef);

    return () => {
      if (skipTimer) clearTimeout(skipTimer);
      tlRef.current?.kill();
      tlRef.current = null;
      ctx.revert();
    };
  }, [reducedMotion, replayNonce]);

  const handleSkip = useCallback(() => {
    tlRef.current?.progress(1);
    setIntroPlaying(false);
    setShowSkip(false);
  }, []);

  // Allow Space/Enter skip while intro animates
  useEffect(() => {
    if (!introPlaying) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [introPlaying, handleSkip]);

  return (
    <section
      ref={rootRef}
      id="landing"
      className="relative min-h-[100svh] w-full flex flex-col justify-between pt-20 pb-10 px-4 sm:px-8 lg:px-14 overflow-hidden"
    >
      {/* ── Layered Atmospheric Backdrop over SceneCanvas ── */}
      <div
        className="absolute inset-0 pointer-events-none"
        aria-hidden="true"
      >
        {/* Subtle canopy darkness framing the left editorial space while letting 3D sky breathe */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 60% at 72% 48%, rgba(232,93,4,0.11) 0%, rgba(15,32,16,0.45) 52%, rgba(10,26,13,0.92) 100%)',
          }}
        />
        {/* Bottom seamless fade into Section A */}
        <div
          className="absolute inset-x-0 bottom-0 h-44"
          style={{
            background: 'linear-gradient(to bottom, transparent 0%, #0a1a0d 100%)',
          }}
        />
        {/* Architectural Topographic Contour Overlay (Böyük Qafqaz visual motif) */}
        <svg
          className="absolute right-0 top-10 w-[720px] max-w-[90vw] h-[560px] text-forest-500/20 opacity-70"
          viewBox="0 0 600 480"
          fill="none"
        >
          <path
            d="M70 420C140 340 210 370 290 290C360 220 420 245 530 130"
            stroke="currentColor"
            strokeWidth="1"
          />
          <path
            d="M110 445C175 370 245 395 320 315C385 245 450 265 565 155"
            stroke="currentColor"
            strokeWidth="1"
          />
          <path
            d="M165 460C220 400 280 415 350 345C410 285 475 295 585 190"
            stroke="currentColor"
            strokeWidth="0.9"
          />
          <circle cx="430" cy="215" r="78" stroke="rgba(232,93,4,0.22)" strokeWidth="1" strokeDasharray="4 6" />
          <circle cx="430" cy="215" r="3.5" fill="#e85d04" />
        </svg>
      </div>

      {/* ── Top Coordinates / Operational Meta Strip ── */}
      <div
        data-hero-meta
        className="relative z-10 max-w-7xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 border-b border-forest-700/50 pb-4"
      >
        <div className="flex items-center gap-3">
          <span className="inline-block w-2 h-2 rounded-full bg-fire-500" />
          <span className="text-label font-mono uppercase text-text-secondary">
            Mülki Müdafiə · İnteraktiv Tədris Platforması
          </span>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-mono text-text-muted">
          <span>40.9°N · 47.8°E</span>
          <span className="hidden sm:inline border-l border-forest-700/60 pl-4">
            MEŞƏ MÜHİTİ · SİMULYASİYA MODELİ
          </span>
        </div>
      </div>

      {/* ── Center Asymmetric Editorial Composition ── */}
      <div className="relative z-10 max-w-7xl w-full mx-auto my-auto py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
        <div className="lg:col-span-8">
          <p
            data-hero-meta
            className="text-label font-mono uppercase tracking-[0.14em] text-fire-400 mb-4"
          >
            Fövqəladə Hallar və Ekosistem Təhlükəsizliyi
          </p>

          <h1
            data-hero-title
            className="text-display font-extrabold text-text-primary leading-[1.03] mb-6"
          >
            Meşə Yanğınları{' '}
            <span className="block text-gradient-fire font-bold mt-1">
              ilə Mübarizə
            </span>
          </h1>

          <p
            data-hero-sub
            className="text-lg sm:text-xl text-text-secondary max-w-2xl leading-relaxed mb-9"
          >
            Yanğının meşədə necə yarandığını, hansı amillərlə sürətləndiyini və
            böhran anında mülki müdafiə qərarlarının insan həyatını necə qoruduğunu
            mərhələli şəkildə araşdırın.
          </p>

          <div
            data-hero-cta
            className="flex flex-wrap items-center gap-4"
          >
            <Button
              variant="primary"
              size="lg"
              rightIcon={<ArrowRightIcon className="w-5 h-5" />}
              onClick={() => onNavigate('section-a')}
            >
              Tədrisə Başla
            </Button>
            <Button
              variant="ghost"
              size="lg"
              onClick={() => onNavigate('simulation')}
            >
              3D Simulyasiya Məkanına Keç
            </Button>
          </div>
        </div>

        {/* Minimal Ambient Index Column (Desktop Right) */}
        <div
          data-hero-sub
          className="lg:col-span-4 border-l border-forest-700/60 pl-6 space-y-5"
        >
          <div>
            <span className="text-[11px] font-mono uppercase text-text-muted block mb-1">
              Tədris Marşrutu
            </span>
            <p className="text-sm text-text-secondary">
              5 elmi-praktiki bölmə · 3D mühit · Əməliyyat ssenarisi · 10 suallıq yoxlama
            </p>
          </div>
          <div className="pt-4 border-t border-forest-700/40 flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase text-text-muted">
              Təcili Yardım Xətti
            </span>
            <span className="text-sm font-mono font-semibold text-fire-400">
              FHN · 112
            </span>
          </div>
        </div>
      </div>

      {/* ── Bottom Utility Row (Skip / Scroll Cue) ── */}
      <div className="relative z-10 max-w-7xl w-full mx-auto flex items-center justify-between gap-4 pt-4">
        <div>
          {introPlaying && showSkip ? (
            <button
              type="button"
              onClick={handleSkip}
              className="text-label font-mono uppercase text-text-secondary hover:text-text-primary border border-forest-700/70 rounded-pill px-3.5 py-1.5 transition-colors"
            >
              Girişi Keç (Space)
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('section-a')}
              className="text-label font-mono text-text-muted hover:text-text-secondary transition-colors"
            >
              Bölmələr üzrə davam edin
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onNavigate('section-a')}
          className="flex items-center gap-3 text-label font-mono uppercase text-text-secondary hover:text-fire-400 transition-colors"
          aria-label="Növbəti bölməyə keç"
        >
          <span>Aşağı Sürüşdürün</span>
          <span className="w-px h-7 bg-gradient-to-b from-fire-500 to-transparent" />
        </button>
      </div>
    </section>
  );
};
