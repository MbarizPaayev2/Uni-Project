'use client';

import React, { useEffect } from 'react';
import {
  CINEMATIC_TOTAL_DURATION,
  useCinematicStore,
} from '@/store/cinematicStore';
import { evaluateCinematicStory } from '@/r3f/cinematic/timeline';

const SCENE_CHAPTERS: Record<
  number,
  { code: string; labelAz: string; labelEn?: string }
> = {
  1: { code: '01', labelAz: 'Meşə Sükutu', labelEn: 'The Calm Before the Fire' },
  2: { code: '02', labelAz: 'Ailə Pikniki', labelEn: 'A Perfect Day' },
  3: { code: '03', labelAz: 'Unudulmuş Ocaq', labelEn: 'The Forgotten Fire' },
  4: { code: '04', labelAz: 'İlk Qığılcım', labelEn: 'The First Spark' },
  5: { code: '05', labelAz: 'Meşə Yanır', labelEn: 'The Forest Is Burning' },
  6: { code: '06', labelAz: 'Xilasetmə Müdaxiləsi', labelEn: 'Emergency Response' },
  7: { code: '07', labelAz: 'Nəticə', labelEn: 'The Aftermath' },
  8: { code: '08', labelAz: '', labelEn: 'THE LAST EMBER' },
};

export const CinematicIntroOverlay: React.FC = () => {
  const status = useCinematicStore((s) => s.status);
  // PERF: elapsedSec changes every frame; quantize so this DOM overlay
  // re-renders ~15x/s instead of 60-144x/s.
  const elapsedSec = useCinematicStore((s) => Math.round(s.elapsedSec * 15) / 15);
  const isMuted = useCinematicStore((s) => s.isMuted);
  const volume = useCinematicStore((s) => s.volume);
  const skipIntro = useCinematicStore((s) => s.skipIntro);
  const toggleMute = useCinematicStore((s) => s.toggleMute);
  const setVolume = useCinematicStore((s) => s.setVolume);

  // Support deterministic scrub inspection via custom event during active playback
  useEffect(() => {
    if (status !== 'PLAYING') return;
    const onSeek = (ev: Event) => {
      const sec = (ev as CustomEvent<number>).detail;
      if (typeof sec === 'number' && Number.isFinite(sec)) {
        const store = useCinematicStore.getState();
        if (sec >= CINEMATIC_TOTAL_DURATION) {
          store.completeIntro();
        } else {
          store.setElapsedSec(sec);
        }
      }
    };
    window.addEventListener('cinematic:seek', onSeek);
    return () => window.removeEventListener('cinematic:seek', onSeek);
  }, [status]);

  // Allow keyboard Escape or Spacebar to skip intro cleanly anytime
  useEffect(() => {
    if (status !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        skipIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, skipIntro]);

  if (status !== 'PLAYING') return null;

  const story = evaluateCinematicStory(elapsedSec);
  const chapter = SCENE_CHAPTERS[story.sceneNumber];
  const progressPct = Math.min(
    100,
    Math.max(0, (elapsedSec / CINEMATIC_TOTAL_DURATION) * 100)
  );

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between overflow-hidden"
      data-testid="cinematic-intro-overlay"
    >
      {/* Act 8 Fade-to-Black Curtain */}
      {story.fadeToBlackT > 0.01 && (
        <div
          className="absolute inset-0 bg-black pointer-events-none transition-opacity duration-200"
          style={{ opacity: story.fadeToBlackT * (1 - story.handoverFadeOut * 0.85) }}
          data-testid="cinematic-fade-curtain"
        />
      )}

      {/* Subtle cinema letterbox vignette */}
      <div
        className="relative z-10 w-full h-24 shrink-0 px-5 sm:px-8 pt-5 flex items-start justify-between"
        style={{
          background:
            'linear-gradient(to bottom, rgba(7,15,9,0.55) 0%, transparent 100%)',
        }}
      >
        <div
          className="flex items-center gap-2.5 text-[11px] font-mono tracking-wider uppercase text-text-secondary/85"
          data-testid="cinematic-chapter-badge"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-fire-500 animate-pulse" />
          <span className="text-fire-400 font-semibold">{chapter.code}</span>
          {chapter.labelAz && (
            <>
              <span>·</span>
              <span>{chapter.labelAz}</span>
            </>
          )}
          {chapter.labelEn && (
            <>
              <span>·</span>
              <span lang="en">{chapter.labelEn}</span>
            </>
          )}
        </div>

        <span className="text-[11px] font-mono text-text-muted tabular-nums">
          {Math.floor(elapsedSec)}s / {Math.floor(CINEMATIC_TOTAL_DURATION)}s
        </span>
      </div>

      {/* Act 1 Title Card OR Act 8 Editorial Closing Message */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-6 text-center">
        {story.titleOpacity > 0.02 && (
          <div
            style={{ opacity: story.titleOpacity }}
            className="space-y-2 drop-shadow-[0_6px_30px_rgba(0,0,0,0.9)]"
            data-testid="cinematic-title-card"
          >
            <p
              lang="en"
              className="text-xs sm:text-sm font-mono uppercase tracking-[0.42em] text-amber-300/90"
            >
              Civil Defense Documentary
            </p>
            <h2 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-[0.18em] text-white">
              THE LAST EMBER
            </h2>
          </div>
        )}

        {(story.messageLine1Opacity > 0.02 || story.messageLine2Opacity > 0.02) && (
          <div className="max-w-3xl space-y-6 drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]">
            <div
              style={{ opacity: story.messageLine1Opacity }}
              className="space-y-1.5 transition-opacity duration-300"
            >
              <h2 className="text-3xl sm:text-5xl font-bold tracking-wider text-white leading-tight uppercase">
                ONE SMALL SPARK.
                <br />
                A FOREST LOST.
              </h2>
              <p className="text-xs sm:text-sm font-mono text-amber-200/85 pt-1">
                Bir kiçik qığılcım. İtirilmiş bir meşə.
              </p>
            </div>

            <div
              style={{ opacity: story.messageLine2Opacity }}
              className="space-y-1.5 transition-opacity duration-300"
            >
              <p className="text-lg sm:text-2xl font-semibold tracking-[0.2em] text-emerald-300 uppercase">
                PREVENT FOREST FIRES.
              </p>
              <p className="text-sm sm:text-base font-medium text-white/90 tracking-wide">
                Protect nature. Protect life.
              </p>
              <p className="text-xs font-mono text-text-secondary">
                Meşə yanğınlarının qarşısını alın. Təbiəti qoruyun. Həyatı qoruyun.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Minimal Corner Utility Controls & Hairline Progress */}
      <div
        className="relative z-10 w-full shrink-0 flex flex-col justify-end"
        style={{
          background:
            'linear-gradient(to top, rgba(7,15,9,0.58) 0%, transparent 100%)',
        }}
      >
        <div className="px-4 sm:px-8 pb-4 pt-6 flex flex-wrap items-center justify-end gap-2.5 pointer-events-auto">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono bg-[rgba(10,26,13,0.75)] border border-forest-600/60 text-text-secondary backdrop-blur-sm">
            <span className="sr-only">Səs səviyyəsi</span>
            <span>Səs</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              data-testid="cinematic-volume-slider"
              aria-label="Səs səviyyəsi"
              className="w-16 sm:w-20 accent-fire-500 cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={toggleMute}
            data-testid="cinematic-mute-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono bg-[rgba(10,26,13,0.75)] hover:bg-[rgba(15,38,19,0.92)] border border-forest-600/60 text-text-secondary hover:text-text-primary backdrop-blur-sm transition-colors"
            aria-label={isMuted ? 'Səsi aç' : 'Səsi bağla'}
          >
            {isMuted ? (
              <>
                <span className="w-2 h-2 rounded-full bg-text-muted" />
                Səsi Aç
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                Səs Açıqdır
              </>
            )}
          </button>

          <button
            type="button"
            onClick={skipIntro}
            data-testid="cinematic-skip-btn"
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider bg-[rgba(10,26,13,0.82)] hover:bg-fire-600/90 border border-forest-500/70 hover:border-fire-500 text-text-primary hover:text-white backdrop-blur-sm transition-colors"
          >
            Girişi Keç (<span lang="en">Skip</span>) →
          </button>
        </div>

        <div className="w-full h-0.5 bg-forest-950/80">
          <div
            className="h-full bg-fire-500 transition-[width] duration-150 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
