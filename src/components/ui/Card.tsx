import React from 'react';

// ─── Types ─────────────────────────────────────────────────────
export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  glow?: boolean;
  noPadding?: boolean;
}

// ─── Component ─────────────────────────────────────────────────
export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ glow = false, noPadding = false, className = '', children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={[
          'bg-forest-900 border border-forest-700 rounded-card',
          'transition-all duration-300',
          glow
            ? 'hover:border-fire-600/40 hover:shadow-fire-glow'
            : 'hover:border-forest-500',
          noPadding ? '' : 'p-5',
          className,
        ].join(' ')}
        {...props}
      >
        {children}
      </div>
    );
  }
);

Card.displayName = 'Card';

// ─── Card Header ───────────────────────────────────────────────
export const CardHeader = ({
  className = '',
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={`border-b border-forest-700 pb-3 mb-4 ${className}`}
    {...props}
  >
    {children}
  </div>
);

// ─── Card Title ────────────────────────────────────────────────
export const CardTitle = ({
  className = '',
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) => (
  <h3
    className={`text-heading font-semibold text-text-primary ${className}`}
    {...props}
  >
    {children}
  </h3>
);
