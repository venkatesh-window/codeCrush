import * as React from 'react';
import { Link, useNavigate } from 'react-router';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { RegisterSchema } from '@codecrush/shared';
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
import { useRegisterMutation } from '@/features/auth/hooks/useAuth';
import { ApiError } from '@/lib/apiClient';

interface FieldErrors {
  username?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export function SignUpPage() {
  const navigate = useNavigate();
  const registerMutation = useRegisterMutation();

  const [username, setUsername] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const clearFieldError = (field: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setFormError(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (registerMutation.isPending) return;

    setFormError(null);
    setSuccessMessage(null);

    const parsed = RegisterSchema.safeParse({
      username,
      email,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});

    try {
      await registerMutation.mutateAsync(parsed.data);
      setSuccessMessage('Account created. Entering Beginner Valley at Level 1.');
      navigate('/map', { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
      } else {
        setFormError('Unable to create your account right now. Please try again.');
      }
    }
  };

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-14">
      <Card className="lg:col-span-7">
        <CardHeader className="space-y-2 border-b border-[var(--border-subtle)] pb-5">
          <Badge variant="accent" className="w-fit">
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Adventurer Registration</span>
          </Badge>
          <CardTitle className="text-2xl sm:text-3xl">Create Your CodeCrush Account</CardTitle>
          <p className="text-sm text-[var(--text-secondary)]">
            Start your own persistent journey at Level 1 in Beginner Valley.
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

            {successMessage ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] p-3.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-success)]"
                  aria-hidden="true"
                />
                <span>{successMessage}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="register-username" requiredMark>
                Username
              </Label>
              <Input
                id="register-username"
                name="username"
                autoComplete="username"
                placeholder="ada_lovelace"
                value={username}
                hasError={Boolean(fieldErrors.username)}
                onChange={(e) => {
                  setUsername(e.target.value);
                  clearFieldError('username');
                }}
              />
              {fieldErrors.username ? (
                <p className="text-xs font-semibold text-[var(--action-destructive)]">
                  {fieldErrors.username}
                </p>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  3 to 24 characters using letters, numbers, or underscores.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-email" requiredMark>
                Email Address
              </Label>
              <Input
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                hasError={Boolean(fieldErrors.email)}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                }}
              />
              {fieldErrors.email ? (
                <p className="text-xs font-semibold text-[var(--action-destructive)]">
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-password" requiredMark>
                Password
              </Label>
              <PasswordField
                id="register-password"
                name="password"
                autoComplete="new-password"
                placeholder="Create a strong password"
                value={password}
                hasError={Boolean(fieldErrors.password)}
                showStrengthMeter
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
              />
              {fieldErrors.password ? (
                <p className="text-xs font-semibold text-[var(--action-destructive)]">
                  {fieldErrors.password}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="register-confirm-password" requiredMark>
                Confirm Password
              </Label>
              <PasswordField
                id="register-confirm-password"
                name="confirmPassword"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                hasError={Boolean(fieldErrors.confirmPassword)}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  clearFieldError('confirmPassword');
                }}
              />
              {fieldErrors.confirmPassword ? (
                <p className="text-xs font-semibold text-[var(--action-destructive)]">
                  {fieldErrors.confirmPassword}
                </p>
              ) : null}
            </div>

            <Button
              type="submit"
              size="lg"
              variant="primary"
              className="w-full"
              isLoading={registerMutation.isPending}
              loadingText="Creating Account..."
            >
              <span>Create Account &amp; Start Level 1</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>

            <div className="flex flex-col items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-secondary)] sm:flex-row">
              <span>
                Already have an account?{' '}
                <Link
                  to="/login"
                  className="font-bold text-[var(--action-primary-depth)] hover:underline dark:text-[var(--action-primary)]"
                >
                  Sign In
                </Link>
              </span>
              <Link to="/demo" className="font-semibold text-[var(--text-muted)] hover:underline">
                Preview Demo Sandbox
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-gradient-to-br from-emerald-600 to-teal-700 p-6 text-white shadow-[var(--shadow-float)] dark:from-emerald-800 dark:to-teal-950">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] bg-white/20">
              <Compass className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                Starting Milestone
              </p>
              <h2 className="font-display text-xl font-bold">Level 1: Pebble Crossing</h2>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-emerald-50">
            Every registered explorer begins fresh at Level 1 in Beginner Valley with 0 XP and full
            persistent profile tracking in PostgreSQL.
          </p>

          <div className="mt-5 space-y-2.5 rounded-[var(--radius-lg)] border border-white/20 bg-black/15 p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4 text-emerald-200" aria-hidden="true" />
              <span>Argon2id password protection and HttpOnly session rotation</span>
            </div>
            <div className="flex items-center gap-2 font-semibold">
              <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>Independent account map across 100 coding levels</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
