'use client';

import { useState, useEffect, useCallback } from 'react';
import type { SectionId } from '@/types';
import { useReducedMotion } from './useReducedMotion';

/**
 * Tracks the currently active section via IntersectionObserver (zero scroll-event overhead)
 * comparing visible pixel height in the focal viewport band so tall sections are never
 * outscored by short adjacent sections.
 */
export function useActiveSection(sectionIds: readonly SectionId[]) {
  const [activeSection, setActiveSection] = useState<SectionId>(sectionIds[0] ?? 'landing');
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const visibleHeightMap = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleHeightMap.set(
            entry.target.id,
            entry.isIntersecting ? entry.intersectionRect.height : 0
          );
        }

        let bestId: SectionId | null = null;
        let bestHeight = 0;

        for (const id of sectionIds) {
          const h = visibleHeightMap.get(id) ?? 0;
          if (h > bestHeight) {
            bestHeight = h;
            bestId = id;
          }
        }

        if (bestId) {
          setActiveSection(bestId);
        }
      },
      {
        rootMargin: '-12% 0px -45% 0px',
        threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
      }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [sectionIds]);

  const scrollToSection = useCallback(
    (id: SectionId) => {
      if (typeof document === 'undefined') return;
      const target = document.getElementById(id);
      if (!target) return;

      target.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
      setActiveSection(id);
    },
    [reducedMotion]
  );

  return { activeSection, scrollToSection };
}
