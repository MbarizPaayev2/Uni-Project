'use client';

// Building blocks for /teqdimat. The canvas is 1600 x 900, read from the back
// of a lecture hall: nothing smaller than 22 px. Credits for the pictures and
// videos are in assets-src/media/SOURCES.md.

import React, { useEffect, useRef } from 'react';
import { Fira_Sans_Extra_Condensed } from 'next/font/google';

const display = Fira_Sans_Extra_Condensed({ subsets: ['latin', 'latin-ext'], weight: ['800'], display: 'swap' });

export const P = '/teqdimat/';
export const A = '/after/';
/** The big condensed face, for text set directly in a slide. */
export const DISPLAY = display.className;

export const TONES = {
  coal: { bg: '#000000', ink: '#fffaf2', soft: '#d6d6cf', accent: '#ff8a34' },
  ash: { bg: '#d9dcda', ink: '#101513', soft: '#333b37', accent: '#c23a04' },
  sky: { bg: '#031019', ink: '#f2fafc', soft: '#c3dae2', accent: '#ff9a3d' },
  leaf: { bg: '#06170f', ink: '#f3faf1', soft: '#cfe0d2', accent: '#c4ee62' },
} as const;

export interface Slide {
  id: string;
  tone: keyof typeof TONES;
  el: React.ReactNode;
}

/** Heavy condensed type: titles and figures. */
export const Title: React.FC<{ children: React.ReactNode; size?: number; className?: string }> = ({
  children,
  size = 88,
  className = '',
}) => (
  <h2 className={`${display.className} leading-[1.0] ${className}`} style={{ fontSize: size }}>
    {children}
  </h2>
);

export const Big: React.FC<{ children: React.ReactNode; size?: number; className?: string; color?: string }> = ({
  children,
  size = 130,
  className = '',
  color = 'var(--accent)',
}) => (
  <div
    className={`${display.className} whitespace-nowrap leading-[0.86] tabular-nums ${className}`}
    style={{ fontSize: size, color }}
  >
    {children}
  </div>
);

export const Text: React.FC<{ children: React.ReactNode; size?: number; className?: string }> = ({
  children,
  size = 26,
  className = '',
}) => (
  <p className={`leading-[1.42] text-[color:var(--soft)] ${className}`} style={{ fontSize: size }}>
    {children}
  </p>
);

export const Hot: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="text-[color:var(--accent)]">{children}</span>
);

export const Ink: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <b className="font-semibold text-[color:var(--ink)]">{children}</b>
);

export const Photo: React.FC<{ src: string; alt: string; pos?: string }> = ({ src, alt, pos = 'center' }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src} alt={alt} className="block h-full min-h-0 w-full object-cover" style={{ objectPosition: pos }} />
);

/** Silent loop that only plays on the slide in front. */
export const Clip: React.FC<{ name: string; alt: string; pos?: string; filter?: string }> = ({
  name,
  alt,
  pos = 'center',
  filter,
}) => {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    const slide = video?.closest('[data-slide]');
    if (!video || !slide) return;
    const sync = () => {
      if (slide.getAttribute('data-front') === 'true') void video.play().catch(() => {});
      else video.pause();
    };
    sync();
    const watch = new MutationObserver(sync);
    watch.observe(slide, { attributes: true, attributeFilter: ['data-front'] });
    return () => watch.disconnect();
  }, []);
  return (
    <video
      ref={ref}
      muted
      loop
      playsInline
      preload="auto"
      poster={`${P}${name}.jpg`}
      aria-label={alt}
      className="block h-full min-h-0 w-full object-cover"
      style={{ objectPosition: pos, filter }}
    >
      <source src={`${P}${name}.mp4`} type="video/mp4" />
    </video>
  );
};

/** Darkening gradient that keeps type readable on top of a film. */
export const Shade: React.FC<{ css: string }> = ({ css }) => (
  <div className="absolute inset-0" style={{ background: css }} aria-hidden />
);

/**
 * Type cut out of burning film. Works only on a pure black slide: the black
 * sheet is multiplied over the film, so just the letters stay open.
 */
export const FireType: React.FC<{ children: string; size: number; width: number; height: number; clip?: string; className?: string }> = ({
  children,
  size,
  width,
  height,
  clip = 'h_embers',
  className = '',
}) => (
  <div className={`relative isolate overflow-hidden outline outline-[6px] -outline-offset-[3px] outline-black ${className}`} style={{ width, height }}>
    <div className="absolute inset-0">
      <Clip name={clip} alt="" filter="brightness(1.9) contrast(1.35) saturate(1.5)" />
    </div>
    <div
      className="absolute inset-0 mix-blend-screen"
      style={{ background: 'linear-gradient(180deg,#d85a06 0%,#c43a04 48%,#8e1d02 100%)' }}
    />
    <div
      className={`${display.className} absolute inset-0 flex items-center whitespace-nowrap bg-black text-white mix-blend-multiply`}
      style={{ fontSize: size, lineHeight: 1 }}
    >
      {children}
    </div>
  </div>
);
