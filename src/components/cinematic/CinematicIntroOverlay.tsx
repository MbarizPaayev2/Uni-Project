'use client';

import React, { useEffect } from 'react';
import { FilmScrubber } from '@/components/cinematic/FilmScrubber';
import { FullscreenButton } from '@/components/ui/FullscreenButton';
import {
  CINEMATIC_TOTAL_DURATION,
  useCinematicStore,
} from '@/store/cinematicStore';
import { useForestInitStore } from '@/store/forestInitStore';
import { filmToStory } from '@/r3f/cinematic/filmClock';
import { evaluateCinematicStory } from '@/r3f/cinematic/timeline';
import { getActiveNarrationCue } from '@/r3f/cinematic/narrationScript';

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

const chapterAt = (filmSec: number) => {
  const c = SCENE_CHAPTERS[evaluateCinematicStory(filmToStory(filmSec)).sceneNumber];
  return c ? c.labelAz || 'Son' : '';
};

export const CinematicIntroOverlay: React.FC = () => {
  const status = useCinematicStore((s) => s.status);
  // PERF: elapsedSec changes every frame; quantize so this DOM overlay
  // re-renders ~15x/s instead of 60-144x/s.
  const elapsedSec = useCinematicStore((s) => Math.round(s.elapsedSec * 15) / 15);
  const isBuffering = useCinematicStore((s) => s.isBuffering);
  const isMuted = useCinematicStore((s) => s.isMuted);
  const volume = useCinematicStore((s) => s.volume);
  const skipIntro = useCinematicStore((s) => s.skipIntro);
  const toggleMute = useCinematicStore((s) => s.toggleMute);
  const setVolume = useCinematicStore((s) => s.setVolume);
  const forestPhase = useForestInitStore((s) => s.phase);
  const forestProgress = useForestInitStore((s) => s.progressPct);
  const forestStage = useForestInitStore((s) => s.stageLabelAz);
  const forestError = useForestInitStore((s) => s.error);
  const retryForest = useForestInitStore((s) => s.retry);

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

  const story = evaluateCinematicStory(filmToStory(elapsedSec));
  const activeCue = getActiveNarrationCue(elapsedSec);
  const showNarrationCaption = Boolean(activeCue) && story.fadeToBlackT < 0.72;
  const chapter = SCENE_CHAPTERS[story.sceneNumber];

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between overflow-hidden"
      data-testid="cinematic-intro-overlay"
    >
      {/* Act 8 Fade-to-Black Curtain */}
      {story.fadeToBlackT > 0.01 && (
        <div
          className="absolute inset-0 bg-black pointer-events-none transition-opacity duration-200"
          style={{ opacity: story.fadeToBlackT * 0.6 * (1 - story.handoverFadeOut * 0.85) }}
          data-testid="cinematic-fade-curtain"
        />
      )}

      {/* Widescreen frame, opening again when the film hands over to the site */}
      {(['top', 'bottom'] as const).map((edge) => (
        <div
          key={edge}
          aria-hidden
          className={`absolute inset-x-0 ${edge === 'top' ? 'top-0 origin-top' : 'bottom-0 origin-bottom'} bg-black pointer-events-none`}
          style={{
            height: 'clamp(0px, calc((100vh - 100vw / 2.2) / 2), 10vh)',
            transform: `scaleY(${Math.min(1, elapsedSec / 1.5) * (1 - story.handoverFadeOut)})`,
          }}
        />
      ))}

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

      {/* Act 1 Title Card OR Non-Blocking Forest Readiness Pill OR Act 8 Closing Message */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center gap-4">
        {forestPhase !== 'ready' && (
          <div
            data-testid="forest-loading-pill"
            className="pointer-events-auto rounded-card border border-forest-600/70 bg-[rgba(10,26,13,0.88)] backdrop-blur-md px-5 py-3 shadow-hud-panel max-w-sm w-full space-y-2"
          >
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-emerald-300 font-semibold">
                {forestPhase === 'error' ? 'Yükləmə xətası' : forestStage}
              </span>
              <span className="text-text-secondary tabular-nums">{forestProgress}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-forest-950 overflow-hidden">
              <div
                className={`h-full transition-[width] duration-150 ${
                  forestPhase === 'error' ? 'bg-red-500' : 'bg-emerald-400'
                }`}
                style={{ width: `${forestProgress}%` }}
              />
            </div>
            {forestPhase === 'error' && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] font-mono text-red-300 truncate">
                  {forestError ?? 'Bilinməyən xəta'}
                </span>
                <button
                  type="button"
                  onClick={retryForest}
                  className="px-2.5 py-1 rounded text-[10px] font-mono bg-fire-600 text-white hover:bg-fire-500 shrink-0"
                >
                  Yenidən cəhd et
                </button>
              </div>
            )}
          </div>
        )}

        {forestPhase === 'ready' && isBuffering && (
          <div
            role="status"
            data-testid="cinematic-buffering"
            className="flex items-center gap-3 rounded-full border border-forest-600/70 bg-[rgba(10,26,13,0.88)] px-5 py-2.5 text-sm text-white"
          >
            <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-fire-400 animate-spin" />
            Səhnə hazırlanır…
          </div>
        )}

        {forestPhase === 'ready' && story.titleOpacity > 0.02 && (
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
              <p className="text-[10px] font-mono text-text-muted pt-2">
                Musiqi: Scott Buckley · scottbuckley.com.au · CC BY 4.0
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
        {showNarrationCaption && activeCue && (
          <div className="px-4 sm:px-8 pb-2 flex justify-center">
            <div
              data-testid="cinematic-narration-caption"
              className="max-w-2xl rounded-2xl px-5 py-3 text-center bg-transparent border-none shadow-none transition-all duration-300"
            >
              {activeCue.speaker === 'dispatcher' && (
                <div className="mb-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-[10px] font-mono uppercase tracking-[0.18em] text-amber-300 [text-shadow:0_1px_6px_rgba(0,0,0,0.95)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  <span>RADİO 112 · DAĞ MƏNTƏQƏSİ</span>
                </div>
              )}
              <p className="text-sm sm:text-base font-medium leading-relaxed text-white tracking-wide [text-shadow:0_2px_10px_rgba(0,0,0,0.95),0_1px_3px_rgba(0,0,0,0.95)]">
                {activeCue.textAz}
              </p>
            </div>
          </div>
        )}

        <div className="px-4 sm:px-8 pb-1 pt-6 flex flex-wrap items-center justify-end gap-2.5 pointer-events-auto">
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
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-mono border backdrop-blur-sm transition-colors ${
              isMuted
                ? 'bg-fire-600 hover:bg-fire-500 border-fire-400 text-white shadow-[0_0_18px_rgba(232,93,4,0.55)]'
                : 'bg-[rgba(10,26,13,0.75)] hover:bg-[rgba(15,38,19,0.92)] border-forest-600/60 text-text-secondary hover:text-text-primary'
            }`}
            aria-label={isMuted ? 'Səsi aç' : 'Səsi bağla'}
          >
            {isMuted ? (
              <>
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                Musiqi və Səsi Aç
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                Səs Açıqdır
              </>
            )}
          </button>

          <FullscreenButton className="inline-flex items-center px-3 py-2 rounded-full bg-[rgba(10,26,13,0.82)] hover:bg-forest-700/90 border border-forest-500/70 text-text-primary backdrop-blur-sm transition-colors" />
          <button
            type="button"
            onClick={skipIntro}
            data-testid="cinematic-skip-btn"
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider bg-[rgba(10,26,13,0.82)] hover:bg-fire-600/90 border border-forest-500/70 hover:border-fire-500 text-text-primary hover:text-white backdrop-blur-sm transition-colors"
          >
            Girişi Keç (<span lang="en">Skip</span>) →
          </button>
        </div>

        <FilmScrubber elapsedSec={elapsedSec} chapterAt={chapterAt} />
      </div>
    </div>
  );
};
