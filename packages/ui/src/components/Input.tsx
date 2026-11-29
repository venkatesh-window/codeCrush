import * as React from 'react';
import { cn } from '../utils/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', hasError = false, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        aria-invalid={hasError || undefined}
        className={cn(
          'flex min-h-11 w-full rounded-[var(--radius-md)] border-2 bg-[var(--surface-card)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)]',
          'placeholder:text-[var(--text-muted)] transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--surface-card)]',
          'disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:opacity-60',
          hasError
            ? 'border-[var(--action-destructive)] focus-visible:ring-[var(--action-destructive)]'
            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus-visible:border-[var(--focus-ring)]',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';
