'use client';

// The line under the film: drag it, click on it or use the arrow keys to go anywhere.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CINEMATIC_TOTAL_DURATION } from '@/store/cinematicStore';

/** Dragging to the very end would close the film, so it stops just before. */
const LAST = CINEMATIC_TOTAL_DURATION - 2;
/** The fire has to be worked out again after every jump; no need to do that for each pixel. */
const SEEK_EVERY_MS = 160;
const STEP_SEC = 5;

const clamp = (sec: number) => Math.max(0, Math.min(LAST, sec));
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const seek = (sec: number) => window.dispatchEvent(new CustomEvent('cinematic:seek', { detail: clamp(sec) }));

interface FilmScrubberProps {
  elapsedSec: number;
  /** Name of the chapter playing at that second. */
  chapterAt: (filmSec: number) => string;
}

export const FilmScrubber: React.FC<FilmScrubberProps> = ({ elapsedSec, chapterAt }) => {
  const track = useRef<HTMLDivElement>(null);
  const now = useRef(elapsedSec);
  now.current = elapsedSec;
  const [drag, setDrag] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const wanted = useRef<number | null>(null);
  const lastSent = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const chapters = useMemo(() => {
    const starts: number[] = [];
    let name = chapterAt(0);
    for (let s = 1; s < CINEMATIC_TOTAL_DURATION; s += 0.5) {
      const next = chapterAt(s);
      if (next !== name) starts.push(s);
      name = next;
    }
    return starts;
  }, [chapterAt]);

  const send = useCallback(() => {
    timer.current = null;
    if (wanted.current === null) return;
    lastSent.current = performance.now();
    seek(wanted.current);
    wanted.current = null;
  }, []);

  const goTo = useCallback(
    (sec: number, atOnce: boolean) => {
      wanted.current = sec;
      const wait = SEEK_EVERY_MS - (performance.now() - lastSent.current);
      if (atOnce || wait <= 0) {
        if (timer.current) clearTimeout(timer.current);
        send();
      } else if (!timer.current) {
        timer.current = setTimeout(send, wait);
      }
    },
    [send]
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      // The volume slider has its own use for the arrows
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      seek(now.current + (e.key === 'ArrowRight' ? STEP_SEC : -STEP_SEC));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const secAt = (clientX: number) => {
    const r = track.current?.getBoundingClientRect();
    return r && r.width > 0 ? clamp(((clientX - r.left) / r.width) * CINEMATIC_TOTAL_DURATION) : 0;
  };

  const shown = drag ?? elapsedSec;
  const pct = (sec: number) => `${Math.min(100, Math.max(0, (sec / CINEMATIC_TOTAL_DURATION) * 100))}%`;
  const label = drag ?? hover;
  const active = label !== null;

  return (
    <div
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label="Filmdə yer seçin"
      aria-valuemin={0}
      aria-valuemax={Math.floor(LAST)}
      aria-valuenow={Math.floor(shown)}
      aria-valuetext={`${clock(shown)}, ${chapterAt(shown)}`}
      data-testid="cinematic-scrubber"
      className="relative w-full h-7 pointer-events-auto cursor-pointer select-none touch-none outline-none group"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const sec = secAt(e.clientX);
        setDrag(sec);
        goTo(sec, true);
      }}
      onPointerMove={(e) => {
        const sec = secAt(e.clientX);
        if (drag !== null) {
          setDrag(sec);
          goTo(sec, false);
        } else if (e.pointerType === 'mouse') setHover(sec);
      }}
      onPointerUp={(e) => {
        if (drag === null) return;
        goTo(secAt(e.clientX), true);
        setDrag(null);
        setHover(null);
      }}
      onPointerCancel={() => setDrag(null)}
      onPointerLeave={() => setHover(null)}
    >
      {label !== null && (
        <div
          className="absolute bottom-full mb-1 -translate-x-1/2 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-mono text-white bg-[rgba(10,26,13,0.92)] border border-forest-600/60 pointer-events-none"
          style={{ left: `clamp(6.5rem, ${pct(label)}, calc(100% - 6.5rem))` }}
        >
          <span className="tabular-nums text-fire-400">{clock(label)}</span> {chapterAt(label)}
        </div>
      )}
      <div
        className={`absolute inset-x-0 bottom-2 transition-[height] duration-150 bg-white/25 ${active ? 'h-1.5' : 'h-1 group-focus-visible:h-1.5'}`}
      >
        <div className="h-full bg-fire-500" style={{ width: pct(shown) }} />
        {chapters.map((s) => (
          <span key={s} className="absolute inset-y-0 w-0.5 bg-black/70" style={{ left: pct(s) }} />
        ))}
        <span
          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fire-500 border-2 border-white shadow-[0_1px_6px_rgba(0,0,0,0.6)] transition-[width,height] duration-150 group-focus-visible:ring-2 group-focus-visible:ring-white ${
            active ? 'w-[18px] h-[18px]' : 'w-3.5 h-3.5'
          }`}
          style={{ left: `clamp(9px, ${pct(shown)}, calc(100% - 9px))` }}
        />
      </div>
    </div>
  );
};
