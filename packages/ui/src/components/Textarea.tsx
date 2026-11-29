import * as React from 'react';
import { cn } from '../utils/cn';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, hasError = false, ...props }, ref) => (
    <textarea
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'flex min-h-24 w-full rounded-[var(--radius-md)] border-2 bg-[var(--surface-card)] px-3.5 py-2.5 text-sm font-medium text-[var(--text-primary)]',
        'placeholder:text-[var(--text-muted)] transition-colors resize-y',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--surface-card)]',
        'disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:opacity-60',
        hasError
          ? 'border-[var(--action-destructive)] focus-visible:ring-[var(--action-destructive)]'
          : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus-visible:border-[var(--focus-ring)]',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';
