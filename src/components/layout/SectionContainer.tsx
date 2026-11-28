import React from 'react';
import type { SectionId } from '@/types';

// ─── Tonal Atmospheric Surfaces (prevents flat uniform black) ──
export type SectionTone = 'deep' | 'moss' | 'smoked' | 'slate' | 'charcoal';

const TONE_CLASSES: Record<SectionTone, string> = {
  deep:     'bg-[#0a1a0d]',
  moss:     'bg-gradient-to-b from-[#0a1a0d] via-[#0e2012] to-[#0a1a0d]',
  smoked:   'bg-gradient-to-b from-[#0a1a0d] via-[#131811] to-[#0c1a0e]',
  slate:    'bg-gradient-to-b from-[#0c1a0e] via-[#102418] to-[#0a1a0d]',
  charcoal: 'bg-gradient-to-b from-[#0a1a0d] via-[#14130f] to-[#0a1a0d]',
};

// ─── Types ─────────────────────────────────────────────────────
export interface SectionContainerProps {
  id?: SectionId | string;
  tone?: SectionTone;
  className?: string;
  innerClassName?: string;
  minHeight?: string;
  withOverlay?: boolean;
  fullBleed?: boolean;
  children: React.ReactNode;
  canvasSlot?: React.ReactNode;
}

// ─── Component ─────────────────────────────────────────────────
export const SectionContainer: React.FC<SectionContainerProps> = ({
  id,
  tone = 'deep',
  className = '',
  innerClassName = '',
  minHeight = '75vh',
  withOverlay = false,
  fullBleed = false,
  children,
  canvasSlot,
}) => {
  return (
    <section
      id={id}
      className={[
        'relative w-full scroll-mt-14 overflow-x-clip',
        TONE_CLASSES[tone],
        withOverlay ? 'bg-section-overlay' : '',
        className,
      ].join(' ')}
      style={{ minHeight }}
    >
      {/* Optional 3D canvas / ambient background slot */}
      {canvasSlot && (
        <div
          className="absolute inset-0 z-0 pointer-events-none"
          aria-hidden="true"
        >
          {canvasSlot}
        </div>
      )}

      {/* Section content */}
      <div
        className={
          fullBleed
            ? `relative z-10 w-full ${innerClassName}`
            : `relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-20 sm:py-28 ${innerClassName}`
        }
      >
        {children}
      </div>
    </section>
  );
};
