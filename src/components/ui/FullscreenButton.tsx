'use client';

import React, { useEffect, useState } from 'react';

/** Toggles browser fullscreen for the whole site (also F11-style exit with Esc). */
export const FullscreenButton: React.FC<{ className?: string }> = ({ className }) => {
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    let rafId = 0;
    let timerId = 0;
    const getFsElement = () =>
      document.fullscreenElement ||
      (document as unknown as { webkitFullscreenElement?: Element | null })
        .webkitFullscreenElement;

    const sync = () => {
      setIsFull(Boolean(getFsElement()));
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
      if (timerId) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 200);
    };

    setIsFull(Boolean(getFsElement()));
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
    };
  }, []);

  const toggle = () => {
    const doc = document as unknown as {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      if (document.exitFullscreen) void document.exitFullscreen();
      else doc.webkitExitFullscreen?.();
    } else if (root.requestFullscreen) {
      void root.requestFullscreen();
    } else {
      void root.webkitRequestFullscreen?.();
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      title={isFull ? 'Tam ekrandan çıx' : 'Tam ekran'}
      aria-label={isFull ? 'Tam ekrandan çıx' : 'Tam ekran'}
      data-testid="fullscreen-toggle-btn"
      className={
        className ??
        'px-2 py-1 rounded-hud border border-forest-700/60 text-text-secondary hover:text-text-primary hover:border-forest-500 transition-colors'
      }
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
