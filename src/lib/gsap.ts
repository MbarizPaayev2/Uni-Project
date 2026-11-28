import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

let registered = false;

/**
 * Registers GSAP ScrollTrigger safely in browser environments only.
 * Prevents SSR crashes during Next.js static prerendering.
 */
export function getGsapWithScrollTrigger() {
  if (typeof window !== 'undefined' && !registered) {
    gsap.registerPlugin(ScrollTrigger);
    registered = true;
  }
  return { gsap, ScrollTrigger };
}
