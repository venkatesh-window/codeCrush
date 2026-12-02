import * as React from 'react';
import { ExternalLink, Link2, ShieldCheck, Unlink } from 'lucide-react';
import {
  ConnectLeetCodeSchema,
  Platform,
  PlatformConnectionStatus,
  type PlatformAccountSummary,
} from '@codecrush/shared';
import { Button, Card, CardContent, Input, Label } from '@codecrush/ui';
import { ApiError } from '@/lib/apiClient';
import { PlatformConnectionBadge } from './PlatformConnectionBadge';
import { PlatformLogo } from './PlatformLogo';

interface LeetCodeConnectionCardProps {
  account: PlatformAccountSummary;
  isConnecting: boolean;
  isDisconnecting: boolean;
  onConnect: (username: string) => Promise<unknown>;
  onDisconnect: () => Promise<unknown>;
}

export function LeetCodeConnectionCard({
  account,
  isConnecting,
  isDisconnecting,
  onConnect,
  onDisconnect,
}: LeetCodeConnectionCardProps) {
  const isLinked =
    Boolean(account.platformUsername) &&
    account.connectionStatus !== PlatformConnectionStatus.NOT_CONNECTED &&
    account.connectionStatus !== PlatformConnectionStatus.DISCONNECTED;

  const [isEditing, setIsEditing] = React.useState(!isLinked);
  const [usernameInput, setUsernameInput] = React.useState(account.platformUsername ?? '');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setUsernameInput(account.platformUsername ?? '');
    setIsEditing(!isLinked);
  }, [account.platformUsername, isLinked]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const parsed = ConnectLeetCodeSchema.safeParse({ username: usernameInput });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid LeetCode username.');
      return;
    }

    try {
      await onConnect(parsed.data.username);
      setIsEditing(false);
      setStatusMsg(
        'LeetCode username linked. Open problems from any level, solve on LeetCode, and CodeCrush will verify Accepted submissions automatically, with no extension needed.',
      );
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to link LeetCode username.');
    }
  };

  const handleDisconnect = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onDisconnect();
      setIsEditing(true);
      setStatusMsg('LeetCode username disconnected cleanly. Existing level history preserved.');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to disconnect LeetCode.');
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <PlatformLogo platform={Platform.LEETCODE} />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  LeetCode Account
                </h3>
                <PlatformConnectionBadge status={account.connectionStatus} />
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {isLinked
                  ? `Associated username: ${account.platformUsername}. Used for automatic LeetCode submission verification directly from CodeCrush.`
                  : 'Enter your public LeetCode username for automatic submission verification with zero browser extensions, cookies, or passwords.'}
              </p>
            </div>
          </div>

          {isLinked && account.profileUrl ? (
            <a
              href={account.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
            >
              <span>Open LeetCode Profile</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-red-500/40 bg-[var(--action-destructive-tint)] px-3.5 py-2.5 text-xs font-semibold text-[var(--action-destructive)]"
          >
            {errorMsg}
          </div>
        ) : null}

        {statusMsg ? (
          <div
            role="status"
            className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)]"
          >
            {statusMsg}
          </div>
        ) : null}

        {isEditing ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="leetcode-username-input">LeetCode Username</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="leetcode-username-input"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="e.g. ada_codes"
                  autoComplete="off"
                />
                <Button type="submit" variant="primary" isLoading={isConnecting}>
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  <span>{isLinked ? 'Save Username' : 'Connect LeetCode'}</span>
                </Button>
                {isLinked ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setUsernameInput(account.platformUsername ?? '');
                      setIsEditing(false);
                      setErrorMsg(null);
                    }}
                  >
                    Cancel
                  </Button>
                ) : null}
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-3">
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--status-warning)]" aria-hidden="true" />
              <span>
                No passwords or browser cookies stored. Accepted solves are checked via public
                LeetCode submissions without installing any extension.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setStatusMsg(null);
                  setErrorMsg(null);
                  setIsEditing(true);
                }}
              >
                Update Username
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                isLoading={isDisconnecting}
                onClick={() => void handleDisconnect()}
              >
                <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Disconnect</span>
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
