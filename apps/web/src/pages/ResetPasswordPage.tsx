import * as React from 'react';
import { Link, useSearchParams } from 'react-router';
import { AlertCircle, CheckCircle2, KeyRound } from 'lucide-react';
import { ResetPasswordSchema } from '@codecrush/shared';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@codecrush/ui';
import { PasswordField } from '@/features/auth/components/PasswordField';
import { resetPasswordAccount } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';

  const [token, setToken] = React.useState(initialToken);
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [completed, setCompleted] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setErrorMessage(null);

    const parsed = ResetPasswordSchema.safeParse({ token, password, confirmPassword });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Please review the form inputs.');
      return;
    }

    setSubmitting(true);
    try {
      await resetPasswordAccount(parsed.data);
      setCompleted(true);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Unable to reset password. Request a new reset link if needed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <Card>
        <CardHeader className="space-y-2 border-b border-[var(--border-subtle)] pb-5">
          <CardTitle className="flex items-center gap-2 text-2xl">
            <KeyRound className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
            <span>Choose a New Password</span>
          </CardTitle>
          <CardDescription>
            Completing a reset invalidates active sessions across web browsers and extensions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-6">
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-red-500/40 bg-[var(--action-destructive-tint)] p-3 text-sm text-[var(--action-destructive)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {completed ? (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-center gap-2 rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] p-3.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" />
                <span>Your password was updated and prior sessions were revoked.</span>
              </div>
              <Link to="/login" className="block">
                <Button className="w-full">Continue to Sign In</Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {!initialToken ? (
                <div className="space-y-1.5">
                  <Label htmlFor="reset-token" requiredMark>
                    Reset Token
                  </Label>
                  <Input
                    id="reset-token"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="Paste your reset token"
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="reset-password" requiredMark>
                  New Password
                </Label>
                <PasswordField
                  id="reset-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="At least 8 chars with uppercase and number"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reset-confirm" requiredMark>
                  Confirm New Password
                </Label>
                <PasswordField
                  id="reset-confirm"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Re-enter your new password"
                />
              </div>

              <Button type="submit" className="w-full" isLoading={submitting}>
                Update Password
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
