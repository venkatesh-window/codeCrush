import * as React from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AlertCircle, ArrowRight, Compass, LogIn, Sparkles } from 'lucide-react';
import { LoginSchema } from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@codecrush/ui';
import { PasswordField } from '@/features/auth/components/PasswordField';
import { useLoginMutation } from '@/features/auth/hooks/useAuth';
import { ApiError } from '@/lib/apiClient';

interface LocationState {
  from?: {
    pathname?: string;
  };
}

export function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const loginMutation = useLoginMutation();

  const state = location.state as LocationState | null;
  const redirectTarget =
    state?.from?.pathname && state.from.pathname !== '/login' && state.from.pathname !== '/register'
      ? state.from.pathname
      : '/map';

  const [identifier, setIdentifier] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [fieldErrors, setFieldErrors] = React.useState<{ identifier?: string; password?: string }>(
    {},
  );
  const [formError, setFormError] = React.useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loginMutation.isPending) return;

    setFormError(null);
    const parsed = LoginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      const nextErrors: { identifier?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as 'identifier' | 'password' | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    try {
      await loginMutation.mutateAsync(parsed.data);
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
      } else {
        setFormError('Unable to sign in right now. Please check your connection and try again.');
      }
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-16">
      <Card className="lg:col-span-7">
        <CardHeader className="space-y-2 border-b border-[var(--border-subtle)] pb-5">
          <Badge variant="info" className="w-fit">
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Adventurer Sign In</span>
          </Badge>
          <CardTitle className="text-2xl sm:text-3xl">Resume Your Coding Adventure</CardTitle>
          <p className="text-sm text-[var(--text-secondary)]">
            Sign in with your email address or username to load your persistent map and profile.
          </p>
        </CardHeader>

        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-red-500/40 bg-[var(--action-destructive-tint)] p-3.5 text-sm font-medium text-[var(--action-destructive)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="login-identifier" requiredMark>
                Email or Username
              </Label>
              <Input
                id="login-identifier"
                name="identifier"
                autoComplete="username"
                placeholder="ada@example.com or ada_lovelace"
                value={identifier}
                hasError={Boolean(fieldErrors.identifier)}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
                  setFormError(null);
                }}
              />
              {fieldErrors.identifier ? (
                <p className="text-xs font-semibold text-[var(--action-destructive)]">
                  {fieldErrors.identifier}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password" requiredMark>
                Password
              </Label>
              <PasswordField
                id="login-password"
                name="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                hasError={Boolean(fieldErrors.password)}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  setFormError(null);
                }}
              />
              {fieldErrors.password ? (
                <p className="text-xs font-semibold text-[var(--action-destructive)]">
                  {fieldErrors.password}
                </p>
              ) : null}
              <div className="flex justify-end">
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-[var(--action-primary-depth)] hover:underline dark:text-[var(--action-primary)]"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              variant="primary"
              className="w-full"
              isLoading={loginMutation.isPending}
              loadingText="Signing In..."
            >
              <span>Sign In to Game Map</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>

            <div className="flex flex-col items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-secondary)] sm:flex-row">
              <span>
                New to CodeCrush?{' '}
                <Link
                  to="/register"
                  className="font-bold text-[var(--action-primary-depth)] hover:underline dark:text-[var(--action-primary)]"
                >
                  Create an Account
                </Link>
              </span>
              <Link to="/demo" className="font-semibold text-[var(--text-muted)] hover:underline">
                Try Demo Map Instead
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--action-accent-tint)] text-[var(--action-accent-depth)] dark:text-[var(--action-accent)]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Isolated Demo Sandbox
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Want to explore Levels 1-5 completed without signing in?
              </p>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            Demo mode runs locally in your browser and never modifies any real CodeCrush user
            account.
          </p>

          <Link to="/demo" className="mt-4 block">
            <Button variant="secondary" className="w-full">
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Launch Demo Map</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
