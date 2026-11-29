import * as React from 'react';
import { cn } from '../utils/cn';

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  requiredMark?: boolean;
}

export const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  ({ className, children, requiredMark = false, ...props }, ref) => (
    <label
      ref={ref}
      className={cn(
        'block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]',
        className,
      )}
      {...props}
    >
      {children}
      {requiredMark ? (
        <span className="ml-1 text-[var(--action-destructive)]" aria-hidden="true">
          *
        </span>
      ) : null}
    </label>
  ),
);
Label.displayName = 'Label';
