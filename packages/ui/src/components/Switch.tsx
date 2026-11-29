import * as React from 'react';
import { cn } from '../utils/cn';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  id,
}: SwitchProps) {
  const generatedId = React.useId();
  const switchId = id ?? generatedId;

  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <label htmlFor={switchId} className="min-w-0 cursor-pointer select-none space-y-0.5">
        <span className="block text-sm font-semibold text-[var(--text-primary)]">{label}</span>
        {description ? (
          <span className="block text-xs text-[var(--text-secondary)]">{description}</span>
        ) : null}
      </label>
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 p-0.5 transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-card)]',
          'disabled:cursor-not-allowed disabled:opacity-50',
          checked
            ? 'border-[var(--action-primary-depth)] bg-[var(--action-primary)]'
            : 'border-[var(--border-strong)] bg-[var(--surface-muted)]',
        )}
      >
        <span
          className={cn(
            'pointer-events-none block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-150',
            checked ? 'translate-x-5' : 'translate-x-0',
          )}
        />
      </button>
    </div>
  );
}
