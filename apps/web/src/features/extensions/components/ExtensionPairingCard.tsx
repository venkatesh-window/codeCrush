import * as React from 'react';
import {
  CheckCircle2,
  Chrome,
  Clock,
  Copy,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { ExtensionPairingCodeResponse } from '@codecrush/shared';
import { Badge, Button, Skeleton } from '@codecrush/ui';
import {
  useCreateExtensionPairingCodeMutation,
  useExtensionStatusQuery,
  useRevokeAllExtensionsMutation,
} from '@/features/submissions/hooks/useSubmissions';

interface ExtensionPairingCardProps {
  enabled: boolean;
}

export function ExtensionPairingCard({ enabled }: ExtensionPairingCardProps) {
  const statusQuery = useExtensionStatusQuery(enabled);
  const createCode = useCreateExtensionPairingCodeMutation();
  const revokeAll = useRevokeAllExtensionsMutation();

  const [generatedCode, setGeneratedCode] = React.useState<ExtensionPairingCodeResponse | null>(
    null,
  );
  const [secondsLeft, setSecondsLeft] = React.useState(0);
  const [copied, setCopied] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!generatedCode) {
      setSecondsLeft(0);
      return;
    }

    const updateTimer = () => {
      const remaining = Math.max(
        0,
        Math.ceil((new Date(generatedCode.expiresAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timer);
  }, [generatedCode]);

  if (!enabled) {
    return (
      <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
        <div className="flex items-center gap-2.5">
          <Chrome className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              Browser Extension Companion (MV3)
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Sign in to a CodeCrush account to generate pairing codes for LeetCode confirmation.
            </p>
          </div>
        </div>
        <Badge variant="neutral">Sign In Required</Badge>
      </div>
    );
  }

  async function handleGenerateCode() {
    setErrorMessage(null);
    setStatusMessage(null);
    setCopied(false);
    try {
      const res = await createCode.mutateAsync();
      setGeneratedCode(res);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to create pairing code.');
    }
  }

  async function handleCopyCode() {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode.pairingCode);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function handleRevokeAll() {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const result = await revokeAll.mutateAsync();
      setGeneratedCode(null);
      setStatusMessage(
        result.revokedCount > 0
          ? `Revoked ${result.revokedCount} active Chrome extension session(s).`
          : 'No active extension sessions needed revocation.',
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to revoke extensions.');
    }
  }

  const data = statusQuery.data;
  const connected = data?.connected ?? false;

  return (
    <div className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-info)]"
            aria-hidden="true"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                CodeCrush Companion (Chrome Extension MV3)
              </p>
              <Badge variant={connected ? 'success' : 'neutral'}>
                {connected ? `Connected (${data?.installationCount ?? 1})` : 'Not Connected'}
              </Badge>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Pair the Chrome extension with a short-lived one-time code to confirm solved LeetCode
              challenges without sharing browser cookies or scraping LeetCode pages.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="primary"
            disabled={createCode.isPending}
            onClick={() => void handleGenerateCode()}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{createCode.isPending ? 'Generating...' : 'Connect Chrome Extension'}</span>
          </Button>
          {connected ? (
            <Button
              size="sm"
              variant="outline"
              disabled={revokeAll.isPending}
              onClick={() => void handleRevokeAll()}
            >
              <Trash2 className="h-3.5 w-3.5 text-[var(--action-destructive)]" aria-hidden="true" />
              <span>{revokeAll.isPending ? 'Revoking...' : 'Revoke All Extensions'}</span>
            </Button>
          ) : null}
        </div>
      </div>

      {statusMessage ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-[var(--status-success)]"
            aria-hidden="true"
          />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[var(--radius-md)] border border-rose-500/40 bg-[var(--status-error-bg)] px-3 py-2 text-xs text-[var(--status-error)]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {generatedCode ? (
        <div className="space-y-2 rounded-[var(--radius-md)] border border-amber-500/40 bg-[var(--surface-card)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                One-Time Pairing Code
              </p>
              <p className="font-mono-code mt-0.5 text-lg font-extrabold tracking-widest text-[var(--text-primary)]">
                {generatedCode.pairingCode}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={secondsLeft > 0 ? 'warning' : 'destructive'}>
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>{secondsLeft > 0 ? `${secondsLeft}s remaining` : 'Expired'}</span>
              </Badge>
              <Button size="sm" variant="outline" onClick={() => void handleCopyCode()}>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copied ? 'Copied' : 'Copy Code'}</span>
              </Button>
            </div>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Open the CodeCrush Companion popup in Chrome and paste this single-use code within 5
            minutes.
          </p>
        </div>
      ) : null}

      {statusQuery.isLoading ? (
        <Skeleton className="h-14 w-full rounded-[var(--radius-md)]" />
      ) : Array.isArray(data?.activeInstallations) && data.activeInstallations.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
            Paired Browser Installations
          </p>
          <ul className="space-y-1.5">
            {data.activeInstallations.map((inst) => (
              <li
                key={inst.id}
                className="flex flex-col justify-between gap-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs sm:flex-row sm:items-center"
              >
                <div>
                  <span className="font-bold text-[var(--text-primary)]">
                    {inst.deviceName || 'Chrome Browser'}
                  </span>
                  <span className="ml-2 font-mono-code text-[var(--text-muted)]">
                    {inst.installationId.slice(0, 14)}
                  </span>
                </div>
                <span className="text-[var(--text-secondary)]">
                  Last active: {new Date(inst.lastUsedAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
