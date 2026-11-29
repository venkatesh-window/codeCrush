import * as React from 'react';
import { Link, useSearchParams } from 'react-router';
import { AlertCircle, CheckCircle2, MailCheck } from 'lucide-react';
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
import { confirmAccountEmailChange, verifyEmailAccount } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';
  const mode = searchParams.get('mode') === 'email-change' ? 'email-change' : 'verify';

  const [token, setToken] = React.useState(initialToken);
  const [status, setStatus] = React.useState<'idle' | 'verifying' | 'success' | 'error'>('idle');
  const [message, setMessage] = React.useState<string | null>(null);

  const runVerification = React.useCallback(
    async (rawToken: string) => {
      const cleaned = rawToken.trim();
      if (cleaned.length < 16) {
        setStatus('error');
        setMessage('Verification token is missing or invalid.');
        return;
      }

      setStatus('verifying');
      setMessage(null);
      try {
        if (mode === 'email-change') {
          await confirmAccountEmailChange({ token: cleaned });
          setStatus('success');
          setMessage('Your email address has been updated. Please sign in with your new email.');
        } else {
          await verifyEmailAccount({ token: cleaned });
          setStatus('success');
          setMessage('Your email address is now verified.');
        }
      } catch (err) {
        setStatus('error');
        setMessage(
          err instanceof ApiError
            ? err.message
            : 'Verification failed or the token has already expired.',
        );
      }
    },
    [mode],
  );

  React.useEffect(() => {
    if (initialToken.trim().length >= 16) {
      void runVerification(initialToken);
    }
  }, [initialToken, runVerification]);

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <Card>
        <CardHeader className="space-y-2 border-b border-[var(--border-subtle)] pb-5">
          <CardTitle className="flex items-center gap-2 text-2xl">
            <MailCheck className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
            <span>{mode === 'email-change' ? 'Confirm Email Change' : 'Verify Email Address'}</span>
          </CardTitle>
          <CardDescription>
            Single-use token confirmation for your CodeCrush account email.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-6">
          {status === 'error' && message ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-red-500/40 bg-[var(--action-destructive-tint)] p-3 text-sm text-[var(--action-destructive)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{message}</span>
            </div>
          ) : null}

          {status === 'success' && message ? (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-center gap-2 rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] p-3.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" />
                <span>{message}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/map">
                  <Button variant="primary">Open World Map</Button>
                </Link>
                <Link to="/login">
                  <Button variant="outline">Sign In</Button>
                </Link>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runVerification(token);
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="verify-token" requiredMark>
                  Verification Token
                </Label>
                <Input
                  id="verify-token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste single-use verification token"
                />
              </div>
              <Button type="submit" className="w-full" isLoading={status === 'verifying'}>
                Confirm Email
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
