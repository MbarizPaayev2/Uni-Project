import { useState, useEffect } from 'react';

/**
 * Detects if the viewport is mobile (<768px wide).
 * When true, the 3D simulation is disabled and a static
 * educational fallback is shown instead.
 */
export function useMobileDetect(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const check = () => setIsMobile(window.innerWidth < 768);
    check();

    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return isMobile;
}
