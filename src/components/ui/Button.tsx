import React from 'react';

// ─── Types ─────────────────────────────────────────────────────
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

// ─── Variant Styles ────────────────────────────────────────────
const VARIANT_STYLES: Record<ButtonVariant, string> = {
  primary:
    'bg-fire-600 text-white border border-fire-600 hover:bg-fire-500 hover:border-fire-500 ' +
    'shadow-fire-glow hover:shadow-fire-glow active:scale-95',
  secondary:
    'bg-forest-800 text-text-primary border border-forest-700 hover:bg-forest-700 ' +
    'hover:border-forest-500 active:scale-95',
  ghost:
    'bg-transparent text-text-secondary border border-forest-700/50 hover:bg-forest-800/60 ' +
    'hover:text-text-primary active:scale-95',
  danger:
    'bg-ember-700 text-white border border-ember-700 hover:bg-red-700 ' +
    'hover:border-red-700 active:scale-95',
};

const SIZE_STYLES: Record<ButtonSize, string> = {
  sm: 'px-3.5 py-1.5 text-label rounded-hud gap-1.5',
  md: 'px-4 py-2 text-sm sm:text-base rounded-hud gap-2',
  lg: 'px-6 py-3.5 text-base sm:text-lg rounded-card gap-2.5',
};

// ─── Component ─────────────────────────────────────────────────
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      leftIcon,
      rightIcon,
      disabled,
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        disabled={isDisabled}
        className={[
          'inline-flex items-center justify-center font-semibold',
          'transition-all duration-200',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500',
          VARIANT_STYLES[variant],
          SIZE_STYLES[size],
          isDisabled ? 'opacity-50 cursor-not-allowed pointer-events-none' : 'cursor-pointer',
          className,
        ].join(' ')}
        {...props}
      >
        {loading && (
          <svg
            className="animate-spin w-4 h-4"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v8z"
            />
          </svg>
        )}
        {!loading && leftIcon && <span aria-hidden="true">{leftIcon}</span>}
        {children}
        {!loading && rightIcon && <span aria-hidden="true">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = 'Button';
