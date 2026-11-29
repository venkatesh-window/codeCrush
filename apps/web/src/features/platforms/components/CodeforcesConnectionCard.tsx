import * as React from 'react';
import { ExternalLink, Link2, RefreshCw, Unlink } from 'lucide-react';
import {
  ConnectCodeforcesSchema,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  type PlatformAccountSummary,
} from '@codecrush/shared';
import { Badge, Button, Card, CardContent, Input, Label } from '@codecrush/ui';
import { ApiError } from '@/lib/apiClient';
import { PlatformConnectionBadge } from './PlatformConnectionBadge';
import { PlatformLogo } from './PlatformLogo';

interface CodeforcesConnectionCardProps {
  account: PlatformAccountSummary;
  isConnecting: boolean;
  isSyncing: boolean;
  isDisconnecting: boolean;
  onConnect: (handle: string) => Promise<unknown>;
  onSync: () => Promise<unknown>;
  onDisconnect: () => Promise<unknown>;
}

export function CodeforcesConnectionCard({
  account,
  isConnecting,
  isSyncing,
  isDisconnecting,
  onConnect,
  onSync,
  onDisconnect,
}: CodeforcesConnectionCardProps) {
  const isLinked =
    Boolean(account.platformUsername) &&
    account.connectionStatus !== PlatformConnectionStatus.NOT_CONNECTED &&
    account.connectionStatus !== PlatformConnectionStatus.DISCONNECTED;

  const [isEditing, setIsEditing] = React.useState(!isLinked);
  const [handleInput, setHandleInput] = React.useState(account.platformUsername ?? '');
  const [avatarFailed, setAvatarFailed] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setHandleInput(account.platformUsername ?? '');
    setIsEditing(!isLinked);
    setAvatarFailed(false);
  }, [account.platformUsername, isLinked]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const parsed = ConnectCodeforcesSchema.safeParse({ handle: handleInput });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid Codeforces handle.');
      return;
    }

    try {
      await onConnect(parsed.data.handle);
      setIsEditing(false);
      setStatusMsg(
        'Codeforces public profile synced and linked (verification remains pending until Phase 5).',
      );
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to link Codeforces handle.');
    }
  };

  const handleSync = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSync();
      setStatusMsg('Codeforces public profile and rating history refreshed.');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to refresh Codeforces profile.');
    }
  };

  const handleDisconnect = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onDisconnect();
      setIsEditing(true);
      setStatusMsg('Codeforces handle disconnected cleanly. Existing progression preserved.');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to disconnect Codeforces.');
    }
  };

  const lastSyncLabel = account.lastProfileSyncAt
    ? new Date(account.lastProfileSyncAt).toLocaleString()
    : 'Not synced yet';

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            {isLinked && account.avatarUrl && !avatarFailed ? (
              <img
                src={account.avatarUrl}
                alt={`${account.platformUsername} Codeforces avatar`}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-10 w-10 shrink-0 rounded-[var(--radius-md)] border border-[var(--border-subtle)] object-cover"
              />
            ) : (
              <PlatformLogo platform={Platform.CODEFORCES} />
            )}

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Codeforces Account
                </h3>
                <PlatformConnectionBadge status={account.connectionStatus} />
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {isLinked
                  ? `Handle: ${account.platformUsername}${account.displayName ? ` (${account.displayName})` : ''}. Official Codeforces API confirms public handle existence only.`
                  : 'Verify handle existence and sync public rating and contest history via the official Codeforces API.'}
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
              <span>Open Codeforces Profile</span>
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

        {isLinked ? (
          <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 sm:grid-cols-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Current Rating
              </p>
              <p className="font-display text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
                {account.currentRating ?? 'Unrated'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Maximum Rating
              </p>
              <p className="font-display text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
                {account.maximumRating ?? 'Unrated'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Rank
              </p>
              <p className="truncate text-sm font-bold capitalize text-[var(--text-primary)]">
                {account.currentRank ?? 'Unavailable'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Contests
              </p>
              <p className="font-display text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
                {account.contestCount}
              </p>
            </div>
          </div>
        ) : null}

        {isEditing ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="codeforces-handle-input">Codeforces Handle</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="codeforces-handle-input"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="e.g. tourist"
                  autoComplete="off"
                />
                <Button type="submit" variant="primary" isLoading={isConnecting}>
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  <span>{isLinked ? 'Verify & Update' : 'Connect Codeforces'}</span>
                </Button>
                {isLinked ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setHandleInput(account.platformUsername ?? '');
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
          <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-xs text-[var(--text-secondary)]">
              <div className="flex flex-wrap items-center gap-2">
                <span>Last sync: {lastSyncLabel}</span>
                <Badge
                  variant={
                    account.lastSyncStatus === PlatformSyncStatus.SUCCESS
                      ? 'success'
                      : account.lastSyncStatus === PlatformSyncStatus.NEVER_SYNCED
                        ? 'neutral'
                        : 'warning'
                  }
                >
                  {account.lastSyncStatus}
                </Badge>
              </div>
              {account.lastErrorCategory ? (
                <p className="text-[var(--action-destructive)]">
                  Latest API status: {account.lastErrorCategory}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                isLoading={isSyncing}
                onClick={() => void handleSync()}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sync Profile</span>
              </Button>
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
                Change Handle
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
