import { useState, useEffect } from 'react';

/**
 * Detects the user's prefers-reduced-motion media query preference.
 * When true, all animations should be disabled or minimised.
 * Used to disable GSAP/framer-motion animations and R3F camera
 * fly-in sequences for accessibility compliance.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}
