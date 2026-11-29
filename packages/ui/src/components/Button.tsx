import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '../utils/cn';

const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 font-semibold select-none whitespace-nowrap',
    'rounded-[var(--radius-md)] transition-all duration-150 cursor-pointer',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-page)]',
    'disabled:pointer-events-none disabled:opacity-50',
  ].join(' '),
  {
    variants: {
      variant: {
        primary: [
          'bg-[var(--action-primary)] text-white border border-[var(--action-primary-depth)]',
          'border-b-4 border-b-[var(--action-primary-depth)]',
          'hover:bg-[var(--action-primary-hover)]',
          'active:translate-y-[2px] active:border-b-2',
        ].join(' '),
        accent: [
          'bg-[var(--action-accent)] text-white border border-[var(--action-accent-depth)]',
          'border-b-4 border-b-[var(--action-accent-depth)]',
          'hover:bg-[var(--action-accent-hover)]',
          'active:translate-y-[2px] active:border-b-2',
        ].join(' '),
        secondary: [
          'bg-[var(--action-secondary)] text-[var(--text-primary)] border border-[var(--border-strong)]',
          'border-b-4 border-b-[var(--action-secondary-depth)]',
          'hover:bg-[var(--action-secondary-hover)]',
          'active:translate-y-[2px] active:border-b-2',
        ].join(' '),
        outline: [
          'bg-transparent text-[var(--text-primary)] border-2 border-[var(--border-strong)]',
          'hover:bg-[var(--surface-elevated)]',
          'active:scale-[0.98]',
        ].join(' '),
        ghost: [
          'bg-transparent text-[var(--text-secondary)] border border-transparent',
          'hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]',
          'active:scale-[0.98]',
        ].join(' '),
        destructive: [
          'bg-[var(--action-destructive)] text-white border border-[var(--action-destructive-depth)]',
          'border-b-4 border-b-[var(--action-destructive-depth)]',
          'hover:bg-[var(--action-destructive-hover)]',
          'active:translate-y-[2px] active:border-b-2',
        ].join(' '),
      },
      size: {
        sm: 'min-h-9 px-3.5 py-1.5 text-sm',
        md: 'min-h-11 px-5 py-2.5 text-sm',
        lg: 'min-h-12 px-6 py-3 text-base',
        icon: 'h-10 w-10 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
  loadingText?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      isLoading = false,
      loadingText,
      disabled,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{loadingText ?? children}</span>
          </>
        ) : (
          children
        )}
      </button>
    );
  },
);

Button.displayName = 'Button';
