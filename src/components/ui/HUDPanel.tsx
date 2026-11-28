import React from 'react';

// ─── Types ─────────────────────────────────────────────────────
type HUDPosition =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'center-left'
  | 'center-right';

export interface HUDPanelProps {
  position?: HUDPosition;
  /** Render positioned inside a relative simulation stage instead of viewport-fixed */
  contained?: boolean;
  title?: string;
  className?: string;
  children: React.ReactNode;
}

// ─── Position Styles ──────────────────────────────────────────
const FIXED_POSITION_STYLES: Record<HUDPosition, string> = {
  'top-left':     'top-20 left-4',
  'top-right':    'top-20 right-4',
  'bottom-left':  'bottom-6 left-4',
  'bottom-right': 'bottom-6 right-4',
  'center-left':  'top-1/2 -translate-y-1/2 left-4',
  'center-right': 'top-1/2 -translate-y-1/2 right-4',
};

const CONTAINED_POSITION_STYLES: Record<HUDPosition, string> = {
  'top-left':     'top-4 left-4',
  'top-right':    'top-4 right-4',
  'bottom-left':  'bottom-4 left-4',
  'bottom-right': 'bottom-4 right-4',
  'center-left':  'top-1/2 -translate-y-1/2 left-4',
  'center-right': 'top-1/2 -translate-y-1/2 right-4',
};

// ─── Component ─────────────────────────────────────────────────
export const HUDPanel: React.FC<HUDPanelProps> = ({
  position = 'top-right',
  contained = false,
  title,
  className = '',
  children,
}) => {
  const posClass = contained
    ? `lg:absolute ${CONTAINED_POSITION_STYLES[position]}`
    : `fixed ${FIXED_POSITION_STYLES[position]}`;

  return (
    <div
      className={[
        'z-20 w-full lg:w-72',
        'bg-[rgba(10,26,13,0.88)] backdrop-blur-hud',
        'border border-[rgba(45,106,79,0.45)] rounded-hud',
        'shadow-hud-panel',
        posClass,
        className,
      ].join(' ')}
      role="complementary"
    >
      {/* Header */}
      {title && (
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[rgba(45,106,79,0.3)]">
          <span className="text-label font-mono text-text-secondary uppercase tracking-widest">
            {title}
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-fire-500 animate-pulse-fire" />
        </div>
      )}

      {/* Content */}
      <div className="p-3.5">{children}</div>
    </div>
  );
};
