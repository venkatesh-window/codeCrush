import { Link } from 'react-router';
import { ExternalLink, Settings } from 'lucide-react';
import { Platform, PlatformConnectionStatus } from '@codecrush/shared';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@codecrush/ui';
import { useCodeforcesRatingQuery, usePlatformAccountsQuery } from '../hooks/usePlatformAccounts';
import { CodeforcesRatingChart } from './CodeforcesRatingChart';
import { PlatformConnectionBadge } from './PlatformConnectionBadge';
import { PlatformLogo } from './PlatformLogo';

export function ProfilePlatformsSection() {
  const accountsQuery = usePlatformAccountsQuery(true);
  const cfAccount = accountsQuery.data?.codeforces;
  const cfConnected = Boolean(
    cfAccount?.platformUsername &&
    cfAccount.connectionStatus !== PlatformConnectionStatus.NOT_CONNECTED &&
    cfAccount.connectionStatus !== PlatformConnectionStatus.DISCONNECTED,
  );
  const ratingQuery = useCodeforcesRatingQuery(cfConnected);

  if (accountsQuery.isLoading) {
    return <Skeleton className="h-48 w-full rounded-[var(--radius-xl)]" />;
  }

  const leetcode = accountsQuery.data?.leetcode;
  const codeforces = accountsQuery.data?.codeforces;

  const lcLinked = Boolean(
    leetcode?.platformUsername &&
    leetcode.connectionStatus !== PlatformConnectionStatus.NOT_CONNECTED &&
    leetcode.connectionStatus !== PlatformConnectionStatus.DISCONNECTED,
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Connected Coding Platforms</CardTitle>
              <CardDescription>
                Manage platform usernames and Codeforces synchronization in Settings.
              </CardDescription>
            </div>
            <Link to="/settings">
              <Button size="sm" variant="outline">
                <Settings className="h-4 w-4" aria-hidden="true" />
                <span>Manage Connections</span>
              </Button>
            </Link>
          </div>
        </CardHeader>

        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
            <div className="flex items-start gap-3">
              <PlatformLogo platform={Platform.LEETCODE} />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                    LeetCode
                  </span>
                  {leetcode ? <PlatformConnectionBadge status={leetcode.connectionStatus} /> : null}
                </div>
                <p className="truncate font-mono-code text-xs text-[var(--text-secondary)]">
                  {lcLinked ? `@${leetcode?.platformUsername}` : 'Not linked yet'}
                </p>
              </div>
            </div>

            {lcLinked && leetcode?.profileUrl ? (
              <a
                href={leetcode.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--status-info)] hover:underline"
              >
                <span>Open LeetCode Profile</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : (
              <span className="text-xs text-[var(--text-muted)]">
                Public ratings unavailable for LeetCode until extension pairing in Phase 5.
              </span>
            )}
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
            <div className="flex items-start gap-3">
              <PlatformLogo platform={Platform.CODEFORCES} />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                    Codeforces
                  </span>
                  {codeforces ? (
                    <PlatformConnectionBadge status={codeforces.connectionStatus} />
                  ) : null}
                </div>
                <p className="truncate font-mono-code text-xs text-[var(--text-secondary)]">
                  {cfConnected ? codeforces?.platformUsername : 'Not linked yet'}
                </p>
              </div>
            </div>

            {cfConnected ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Rating:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {codeforces?.currentRating ?? 'Unrated'}
                  </strong>{' '}
                  | Max:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {codeforces?.maximumRating ?? 'Unrated'}
                  </strong>
                  {codeforces?.currentRank ? ` | ${codeforces.currentRank}` : ''}
                </span>
                {codeforces?.profileUrl ? (
                  <a
                    href={codeforces.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-[var(--status-info)] hover:underline"
                  >
                    <span>Open Codeforces Profile</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            ) : (
              <span className="text-xs text-[var(--text-muted)]">
                Connect your Codeforces handle in Settings to display live profile rank and rating
                history.
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {cfConnected ? (
        <CodeforcesRatingChart
          ratingData={ratingQuery.data}
          isLoading={ratingQuery.isLoading}
          isError={ratingQuery.isError}
        />
      ) : null}
    </div>
  );
}
