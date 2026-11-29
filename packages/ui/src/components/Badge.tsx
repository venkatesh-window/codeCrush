import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-xs font-semibold tracking-wide',
  {
    variants: {
      variant: {
        neutral:
          'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]',
        success: 'border-emerald-500/30 bg-[var(--status-success-bg)] text-[var(--status-success)]',
        warning: 'border-amber-500/30 bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
        info: 'border-sky-500/30 bg-[var(--status-info-bg)] text-[var(--status-info)]',
        destructive:
          'border-red-500/30 bg-[var(--action-destructive-tint)] text-[var(--action-destructive)]',
        accent:
          'border-orange-500/30 bg-[var(--action-accent-tint)] text-[var(--action-accent-depth)] dark:text-[var(--action-accent)]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
