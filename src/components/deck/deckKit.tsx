'use client';

// Building blocks for /teqdimat. The canvas is 1600 x 900, read from the back
// of a lecture hall: nothing smaller than 21 px except the source line.

import React, { useEffect, useRef } from 'react';

export const P = '/teqdimat/';
export const A = '/after/';

export const TONES = {
  night: { bg: '#0a1a0d', ink: '#f3f6ee', soft: '#bccabf', line: 'rgba(130,190,150,0.28)', accent: '#faa307' },
  moss: { bg: '#143222', ink: '#f3f6ee', soft: '#c4d6c8', line: 'rgba(170,220,185,0.3)', accent: '#ffc857' },
  coal: { bg: '#1a1310', ink: '#f8efe6', soft: '#d2c0b1', line: 'rgba(240,180,130,0.26)', accent: '#ff8a3c' },
  ember: { bg: '#3a1208', ink: '#fff1e3', soft: '#eec7ac', line: 'rgba(255,190,140,0.32)', accent: '#ffb347' },
  water: { bg: '#0a2733', ink: '#eef8fa', soft: '#b5d1d9', line: 'rgba(130,205,225,0.3)', accent: '#6fd0ea' },
  sand: { bg: '#e6dac1', ink: '#23180f', soft: '#56463a', line: 'rgba(70,45,25,0.28)', accent: '#b3400a' },
} as const;

export interface Slide {
  id: string;
  tone: keyof typeof TONES;
  el: React.ReactNode;
  /** Where the facts come from. */
  source?: string;
  /** Who took the pictures. */
  photo?: string;
}

export const Title: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 60 }) => (
  <h2 className="font-bold leading-[1.07] tracking-tight" style={{ fontSize: size }}>
    {children}
  </h2>
);

export const Lead: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <p className={`text-[26px] leading-[1.5] text-[color:var(--soft)] ${className}`}>{children}</p>
);

export const Hot: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="text-[color:var(--accent)]">{children}</span>
);

export const Photo: React.FC<{ src: string; alt: string; pos?: string }> = ({ src, alt, pos = 'center' }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src} alt={alt} className="block h-full min-h-0 w-full object-cover" style={{ objectPosition: pos }} />
);

/** Silent loop that only plays on the slide in front. */
export const Clip: React.FC<{ name: string; alt: string; pos?: string }> = ({ name, alt, pos = 'center' }) => {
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
      style={{ objectPosition: pos }}
    >
      <source src={`${P}${name}.mp4`} type="video/mp4" />
    </video>
  );
};

/** A figure with its meaning beside it, ruled off from the next one. */
export const Figure: React.FC<{ v: string; children: React.ReactNode; size?: number; width?: number }> = ({
  v,
  children,
  size = 64,
  width = 250,
}) => (
  <div className="flex items-center gap-8 border-t border-[color:var(--line)] py-5">
    <div
      className="shrink-0 font-bold leading-none tracking-tight text-[color:var(--accent)] tabular-nums"
      style={{ fontSize: size, width }}
    >
      {v}
    </div>
    <div className="text-[23px] leading-[1.4] text-[color:var(--soft)]">{children}</div>
  </div>
);
