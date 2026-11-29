import * as React from 'react';
import { Link } from 'react-router';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { ForgotPasswordSchema } from '@codecrush/shared';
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
import { forgotPasswordAccount } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';

export function ForgotPasswordPage() {
  const [identifier, setIdentifier] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [deliveryNote, setDeliveryNote] = React.useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setDeliveryNote(null);

    const parsed = ForgotPasswordSchema.safeParse({ identifier });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Enter a valid email or username.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await forgotPasswordAccount(parsed.data);
      setStatusMessage(res.message);
      if (!res.emailDelivery.sent) {
        setDeliveryNote(
          res.emailDelivery.note ??
            'Transactional email is not currently configured on this server.',
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Unable to submit password reset request right now.',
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
            <Mail className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
            <span>Reset Password</span>
          </CardTitle>
          <CardDescription>
            Enter your account email or username to request a single-use expiring password reset
            link.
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

          {statusMessage ? (
            <div
              role="status"
              className="space-y-1.5 rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] p-3.5 text-sm text-[var(--text-primary)]"
            >
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
              {deliveryNote ? (
                <p className="text-xs text-[var(--text-secondary)]">{deliveryNote}</p>
              ) : null}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="forgot-identifier" requiredMark>
                Email or Username
              </Label>
              <Input
                id="forgot-identifier"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="ada@example.com or ada_lovelace"
                autoComplete="username"
              />
            </div>

            <Button type="submit" className="w-full" isLoading={submitting}>
              Send Reset Instructions
            </Button>
          </form>

          <div className="border-t border-[var(--border-subtle)] pt-4 text-center text-xs text-[var(--text-secondary)]">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--action-primary-depth)] hover:underline dark:text-[var(--action-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
