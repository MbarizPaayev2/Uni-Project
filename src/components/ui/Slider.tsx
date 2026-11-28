'use client';

import React, { useId } from 'react';

// ─── Types ─────────────────────────────────────────────────────
export interface SliderProps {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  formatValue?: (val: number) => string;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
}

// ─── Component ─────────────────────────────────────────────────
export const Slider: React.FC<SliderProps> = ({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  formatValue,
  onChange,
  disabled = false,
  className = '',
}) => {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const displayValue = formatValue ? formatValue(value) : `${value}${unit}`;
  const rawPercent = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const percent = Math.max(0, Math.min(100, rawPercent));

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {/* Label + Value row */}
      <div className="flex items-center justify-between">
        <label
          htmlFor={inputId}
          className="text-label text-text-secondary font-medium select-none"
        >
          {label}
        </label>
        <span className="text-label font-mono text-fire-400 tabular-nums">
          {displayValue}
        </span>
      </div>

      {/* Track */}
      <div className="relative">
        <input
          id={inputId}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className={[
            'w-full h-1.5 rounded-full appearance-none cursor-pointer',
            'bg-forest-700',
            // Webkit thumb
            '[&::-webkit-slider-thumb]:appearance-none',
            '[&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4',
            '[&::-webkit-slider-thumb]:rounded-full',
            '[&::-webkit-slider-thumb]:bg-fire-600',
            '[&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-fire-400',
            '[&::-webkit-slider-thumb]:shadow-fire-glow',
            '[&::-webkit-slider-thumb]:transition-transform',
            '[&::-webkit-slider-thumb]:hover:scale-110',
            // Firefox thumb
            '[&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4',
            '[&::-moz-range-thumb]:rounded-full',
            '[&::-moz-range-thumb]:bg-fire-600',
            '[&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-fire-400',
            '[&::-moz-range-thumb]:cursor-pointer',
            disabled ? 'opacity-50 cursor-not-allowed' : '',
          ].join(' ')}
          style={{
            background: `linear-gradient(to right, #e85d04 0%, #e85d04 ${percent}%, #1e4028 ${percent}%, #1e4028 100%)`,
          }}
        />
      </div>

      {/* Min / Max labels */}
      <div className="flex justify-between">
        <span className="text-[10px] text-text-muted font-mono">
          {min}{unit}
        </span>
        <span className="text-[10px] text-text-muted font-mono">
          {max}{unit}
        </span>
      </div>
    </div>
  );
};
