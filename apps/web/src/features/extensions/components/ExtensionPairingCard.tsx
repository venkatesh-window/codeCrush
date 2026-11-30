import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Chrome,
  Clock,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  RefreshCw,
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
import {
  extractChromeExtensionId,
  getChromeWebStoreUrl,
  getEdgeAddonsStoreUrl,
  probeExtensionBridge,
  sendAutoPairToExtension,
  type ExtensionBridgePingResult,
} from '../extensionBridge';

interface ExtensionPairingCardProps {
  enabled: boolean;
}

export function ExtensionPairingCard({ enabled }: ExtensionPairingCardProps) {
  const queryClient = useQueryClient();
  const statusQuery = useExtensionStatusQuery(enabled);
  const createCode = useCreateExtensionPairingCodeMutation();
  const revokeAll = useRevokeAllExtensionsMutation();

  const storeUrl = React.useMemo(() => getChromeWebStoreUrl(), []);
  const edgeStoreUrl = React.useMemo(() => getEdgeAddonsStoreUrl(), []);
  const hasKnownExtensionId = React.useMemo(() => Boolean(extractChromeExtensionId()), []);

  const [bridgeState, setBridgeState] = React.useState<ExtensionBridgePingResult>({
    detected: false,
  });
  const [probingBridge, setProbingBridge] = React.useState(false);
  const [autoPairing, setAutoPairing] = React.useState(false);
  const [awaitingStoreReturn, setAwaitingStoreReturn] = React.useState(false);
  const [showStoreSetupHint, setShowStoreSetupHint] = React.useState(false);

  const [generatedCode, setGeneratedCode] = React.useState<ExtensionPairingCodeResponse | null>(
    null,
  );
  const [secondsLeft, setSecondsLeft] = React.useState(0);
  const [copied, setCopied] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const runBridgeProbe = React.useCallback(async () => {
    setProbingBridge(true);
    try {
      const res = await probeExtensionBridge(180);
      setBridgeState(res);
      return res;
    } finally {
      setProbingBridge(false);
    }
  }, []);

  React.useEffect(() => {
    if (!enabled) return;
    void runBridgeProbe();
  }, [enabled, runBridgeProbe]);

  const executeOneClickConnect = React.useCallback(
    async (forceBridgeWait = false) => {
      setErrorMessage(null);
      setStatusMessage(null);
      setCopied(false);

      try {
        const res = await createCode.mutateAsync();
        setGeneratedCode(res);

        const canReachBridge = forceBridgeWait || bridgeState.detected || hasKnownExtensionId;
        if (!canReachBridge) {
          const quickProbe = await probeExtensionBridge(120);
          if (!quickProbe.detected) {
            return;
          }
          setBridgeState(quickProbe);
        }

        setAutoPairing(true);
        const autoRes = await sendAutoPairToExtension({
          pairingCode: res.pairingCode,
          timeoutMs: 2500,
        });

        if (autoRes.ok) {
          setGeneratedCode(null);
          setAwaitingStoreReturn(false);
          setBridgeState((prev) => ({
            ...prev,
            detected: true,
            paired: true,
          }));
          setStatusMessage(
            'Chrome extension paired automatically in 1 click! No code copy needed.',
          );
          await queryClient.invalidateQueries({ queryKey: ['extensions'] });
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to create pairing code.');
      } finally {
        setAutoPairing(false);
      }
    },
    [bridgeState.detected, createCode, hasKnownExtensionId, queryClient],
  );

  React.useEffect(() => {
    if (!enabled || !awaitingStoreReturn) return;

    const handleReturn = () => {
      if (document.visibilityState === 'hidden') return;
      void runBridgeProbe().then((res) => {
        if (res.detected && !res.paired) {
          void executeOneClickConnect(true);
        } else if (res.detected && res.paired) {
          setAwaitingStoreReturn(false);
          setStatusMessage('Chrome extension detected and paired with your CodeCrush account.');
          void queryClient.invalidateQueries({ queryKey: ['extensions'] });
        }
      });
    };

    window.addEventListener('focus', handleReturn);
    document.addEventListener('visibilitychange', handleReturn);
    return () => {
      window.removeEventListener('focus', handleReturn);
      document.removeEventListener('visibilitychange', handleReturn);
    };
  }, [awaitingStoreReturn, enabled, executeOneClickConnect, queryClient, runBridgeProbe]);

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
              CodeCrush Companion (Chrome Extension)
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Sign in to install from Chrome Web Store and pair in one click.
            </p>
          </div>
        </div>
        <Badge variant="neutral">Sign In Required</Badge>
      </div>
    );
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
      setBridgeState((prev) => ({ ...prev, paired: false }));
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
  const pairingBusy = createCode.isPending || autoPairing;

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
                CodeCrush Companion (Chrome Extension)
              </p>
              <Badge variant={connected ? 'success' : bridgeState.detected ? 'info' : 'neutral'}>
                {connected
                  ? `Connected (${data?.installationCount ?? 1})`
                  : bridgeState.detected
                    ? 'Extension Installed'
                    : 'Not Connected'}
              </Badge>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Optional companion: CodeCrush already verifies LeetCode and Codeforces directly on the
              web for free. If you also want the browser popup shortcut, install below and click{' '}
              <strong>Connect Chrome Extension</strong> to auto-pair in 1 click.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {storeUrl || edgeStoreUrl ? (
            <a
              href={storeUrl ?? edgeStoreUrl ?? '#'}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                setErrorMessage(null);
                setAwaitingStoreReturn(true);
                setStatusMessage(
                  storeUrl
                    ? 'Chrome Web Store opened in a new tab. Click "Add to Chrome", then return here to auto-pair.'
                    : 'Microsoft Edge Add-ons Store opened in a new tab. Click "Get", then return here to auto-pair.',
                );
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] shadow-sm transition-colors hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Download className="h-3.5 w-3.5 text-[var(--status-info)]" aria-hidden="true" />
              <span>{storeUrl ? 'Install Chrome Extension' : 'Install Edge Extension'}</span>
              <ExternalLink className="h-3 w-3 opacity-75" aria-hidden="true" />
            </a>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setShowStoreSetupHint((prev) => !prev)}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Install Extension (.zip)</span>
            </Button>
          )}

          {storeUrl && edgeStoreUrl ? (
            <a
              href={edgeStoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span>Edge Store</span>
              <ExternalLink className="h-3 w-3 opacity-75" aria-hidden="true" />
            </a>
          ) : null}

          <Button
            size="sm"
            variant="primary"
            disabled={pairingBusy}
            onClick={() => void executeOneClickConnect(false)}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{pairingBusy ? 'Pairing...' : 'Connect Chrome Extension'}</span>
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

      {showStoreSetupHint && !storeUrl && !edgeStoreUrl ? (
        <div
          role="status"
          className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 text-xs text-[var(--text-primary)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">Free 0-Cost Extension Install (Unpacked .zip)</p>
            <a
              href="/downloads/codecrush-companion.zip"
              download="codecrush-companion.zip"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--action-primary)] px-3 py-1.5 text-xs font-bold text-white hover:opacity-95"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download Extension (.zip)</span>
            </a>
          </div>
          <p className="text-[var(--text-secondary)]">
            Google Chrome blocks 1-click installs outside Chrome Web Store (\$5 one-time fee), while
            Microsoft Edge Add-ons Store (\$0) allows free 1-click store installs when{' '}
            <code className="font-mono-code">VITE_EDGE_ADDONS_URL</code> is set. For free Chrome
            install: download &amp; extract the zip, open{' '}
            <code className="font-mono-code">chrome://extensions</code>, enable Developer Mode,
            click Load unpacked on the extracted folder, then click{' '}
            <strong>Connect Chrome Extension</strong> above to auto-pair in 1 click.
          </p>
        </div>
      ) : null}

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
              <Button
                size="sm"
                variant="secondary"
                disabled={probingBridge || autoPairing}
                onClick={() => void executeOneClickConnect(true)}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${probingBridge || autoPairing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Retry 1-Click Pair</span>
              </Button>
            </div>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            If you just installed the extension from the Chrome Web Store, open the CodeCrush
            Companion popup once and paste this code (or click Retry 1-Click Pair after reloading
            this tab).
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
