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
    const ctx = gsap.context(() => {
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
    return () => ctx.revert();
  }, [enabled]);
}
