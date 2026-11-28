import React from 'react';

// ─── Types ─────────────────────────────────────────────────────
type BadgeVariant = 'fire' | 'safe' | 'warning' | 'muted' | 'info';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

// ─── Variant Styles ────────────────────────────────────────────
const VARIANT_STYLES: Record<BadgeVariant, string> = {
  fire:    'bg-ember-700/30 border-ember-700/60 text-fire-400',
  safe:    'bg-forest-700/40 border-forest-500/60 text-forest-300',
  warning: 'bg-fire-600/20 border-fire-400/50 text-fire-400',
  muted:   'bg-forest-800/60 border-forest-700/40 text-text-muted',
  info:    'bg-forest-500/20 border-forest-500/40 text-forest-300',
};

const DOT_STYLES: Record<BadgeVariant, string> = {
  fire:    'bg-ember-700',
  safe:    'bg-forest-300',
  warning: 'bg-fire-400',
  muted:   'bg-text-muted',
  info:    'bg-forest-300',
};

// ─── Component ─────────────────────────────────────────────────
export const Badge: React.FC<BadgeProps> = ({
  variant = 'muted',
  dot = false,
  className = '',
  children,
  ...props
}) => {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 px-2.5 py-0.5',
        'rounded-pill border text-label font-mono',
        VARIANT_STYLES[variant],
        className,
      ].join(' ')}
      {...props}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full ${DOT_STYLES[variant]}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
};
