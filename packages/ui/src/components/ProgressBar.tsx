import * as React from 'react';
import { cn } from '../utils/cn';

export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  showValueLabel?: boolean;
  tone?: 'primary' | 'accent' | 'info';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ProgressBar({
  value,
  max = 100,
  label,
  showValueLabel = false,
  tone = 'primary',
  size = 'md',
  className,
}: ProgressBarProps) {
  const safeMax = max <= 0 ? 100 : max;
  const clamped = Math.max(0, Math.min(value, safeMax));
  const percent = Math.round((clamped / safeMax) * 100);

  const heightClass = size === 'sm' ? 'h-2' : size === 'lg' ? 'h-4' : 'h-3';
  const fillColor =
    tone === 'accent'
      ? 'bg-[var(--action-accent)]'
      : tone === 'info'
        ? 'bg-[var(--status-info)]'
        : 'bg-[var(--action-primary)]';

  return (
    <div className={cn('w-full space-y-1.5', className)}>
      {(label || showValueLabel) && (
        <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
          <span>{label}</span>
          {showValueLabel ? (
            <span className="tabular-nums text-[var(--text-primary)]">
              {clamped}/{safeMax}
            </span>
          ) : null}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label ?? 'Progress'}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        className={cn(
          'w-full overflow-hidden rounded-[var(--radius-pill)] bg-[var(--surface-muted)]',
          heightClass,
        )}
      >
        <div
          className={cn(
            'h-full rounded-[var(--radius-pill)] transition-all duration-300 ease-out',
            fillColor,
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
