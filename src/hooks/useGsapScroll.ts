'use client';

import { useEffect } from 'react';
import { getGsapWithScrollTrigger } from '@/lib/gsap';

/**
 * Registers GSAP ScrollTrigger entrance animations across educational
 * sections while respecting reduced-motion and intro playback state.
 */
export function useGsapScroll(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const bundle = getGsapWithScrollTrigger();
    if (!bundle) return;

    const { gsap, ScrollTrigger } = bundle;
    // Building the triggers and ScrollTrigger.refresh() force a full-page
    // layout. Running that inside the commit where the opening film ends froze
    // that frame, so it is deferred to the browser's next idle period (the
    // landing view needs no scroll triggers in its first moments anyway).
    let ctx: ReturnType<typeof gsap.context> | null = null;
    let cancelled = false;
    const setup = () => {
      if (cancelled) return;
      ctx = gsap.context(() => {
        const targets = gsap.utils.toArray<HTMLElement>(
          'main section[id]:not(#landing):not(#simulation) > div'
        );
        targets.forEach((el) => {
          gsap.fromTo(
            el,
            { opacity: 0.15, y: 26 },
            {
              opacity: 1,
              y: 0,
              duration: 0.7,
              ease: 'power2.out',
              clearProps: 'transform',
              scrollTrigger: {
                trigger: el,
                start: 'top 86%',
                once: true,
              },
            }
          );
        });
      });
      ScrollTrigger.refresh();
    };

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    if (w.requestIdleCallback) idleId = w.requestIdleCallback(setup, { timeout: 1500 });
    else timerId = setTimeout(setup, 300);

    return () => {
      cancelled = true;
      if (idleId !== null) w.cancelIdleCallback?.(idleId);
      if (timerId !== null) clearTimeout(timerId);
      ctx?.revert();
    };
  }, [enabled]);
}
