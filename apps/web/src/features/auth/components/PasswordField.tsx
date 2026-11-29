import * as React from 'react';
import { Check, Circle, Eye, EyeOff } from 'lucide-react';
import { evaluatePasswordStrength } from '@codecrush/shared';
import { Input, cn } from '@codecrush/ui';

interface PasswordFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  value: string;
  hasError?: boolean;
  showStrengthMeter?: boolean;
}

export function PasswordField({
  id,
  value,
  hasError = false,
  showStrengthMeter = false,
  className,
  ...props
}: PasswordFieldProps) {
  const [visible, setVisible] = React.useState(false);
  const strength = React.useMemo(() => evaluatePasswordStrength(value), [value]);

  const barColors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-emerald-500'] as const;

  return (
    <div className="space-y-2">
      <div className="relative">
        <Input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          hasError={hasError}
          className={cn('pr-11', className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className={cn(
            'absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)]',
            'text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] cursor-pointer',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
          )}
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {showStrengthMeter ? (
        <div className="space-y-2 pt-0.5">
          <div className="flex items-center justify-between gap-2">
            <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => {
                const active = strength.score > idx;
                const activeColor = barColors[Math.max(0, strength.score - 1)] ?? 'bg-emerald-500';
                return (
                  <span
                    key={idx}
                    className={cn(
                      'h-1.5 rounded-full transition-colors',
                      active ? activeColor : 'bg-[var(--surface-muted)]',
                    )}
                  />
                );
              })}
            </div>
            <span className="text-[11px] font-bold text-[var(--text-secondary)]">
              {strength.label}
            </span>
          </div>

          <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
            {[
              { ok: strength.checks.minLength, text: '8+ characters' },
              { ok: strength.checks.hasUpper, text: 'Uppercase letter' },
              { ok: strength.checks.hasLower, text: 'Lowercase letter' },
              { ok: strength.checks.hasNumber, text: 'At least 1 number' },
            ].map((rule) => (
              <li
                key={rule.text}
                className={cn(
                  'inline-flex items-center gap-1.5 font-medium',
                  rule.ok ? 'text-[var(--status-success)]' : 'text-[var(--text-muted)]',
                )}
              >
                {rule.ok ? (
                  <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span>{rule.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
