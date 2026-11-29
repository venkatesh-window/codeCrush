import * as React from 'react';
import { Award, Coins, History, Sparkles, TrendingUp, Zap } from 'lucide-react';
import { XPTransactionType } from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ProgressBar,
  SelectMenu,
  Skeleton,
} from '@codecrush/ui';
import {
  useRewardsLedgerQuery,
  useRewardsSummaryQuery,
} from '@/features/gamification/hooks/useGamification';

const TX_TYPE_LABELS: Record<XPTransactionType, string> = {
  PROBLEM_COMPLETION: 'Problem Completion',
  LEVEL_COMPLETION: 'Level Completion Bonus',
  DAILY_ACTIVITY: 'Daily Goal & First Solve',
  STREAK_MILESTONE: 'Streak Milestone',
  ACHIEVEMENT_REWARD: 'Achievement Reward',
  COMPETITION_REWARD: 'Competition Reward',
  ADMIN_ADJUSTMENT: 'Admin Adjustment',
  REVERSAL: 'Moderation Reversal',
};

export function RewardsPage() {
  const [transactionType, setTransactionType] = React.useState('');
  const [page, setPage] = React.useState(1);

  const summaryQuery = useRewardsSummaryQuery(true);
  const ledgerQuery = useRewardsLedgerQuery(
    {
      page,
      pageSize: 20,
      transactionType: transactionType || undefined,
    },
    true,
  );

  if (summaryQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6" aria-label="Loading rewards">
        <Skeleton className="h-40 w-full rounded-[var(--radius-xl)]" />
        <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />
      </div>
    );
  }

  const summary = summaryQuery.data;
  const tier = summary?.tier;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Badge variant="info">
                <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ledger-Backed Rewards</span>
              </Badge>
              <CardTitle className="mt-2 font-display text-2xl sm:text-3xl">
                XP &amp; Tier Progression
              </CardTitle>
              <CardDescription>
                Every point earned or reversed is recorded in an immutable transaction ledger.
              </CardDescription>
            </div>
            <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-5 py-3 text-right">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Total Balance
              </p>
              <p className="font-display text-3xl font-extrabold tabular-nums text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
                {summary?.totalXP ?? 0} XP
              </p>
            </div>
          </div>
        </CardHeader>
        {tier ? (
          <CardContent className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                <Sparkles className="h-4 w-4 text-amber-500" aria-hidden="true" />
                <span>Current Experience Tier: {tier.currentTierName}</span>
              </span>
              <span className="text-[var(--text-secondary)]">
                {tier.nextTierName
                  ? `${tier.xpNeededForNextTier} XP needed for ${tier.nextTierName} (${tier.nextTierMinXP} XP)`
                  : 'Highest tier achieved'}
              </span>
            </div>
            <ProgressBar
              value={tier.tierProgressPercent}
              max={100}
              label="Progress within current XP tier"
              showValueLabel
              size="md"
              tone="primary"
            />
          </CardContent>
        ) : null}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            <span>XP Earned By Source</span>
          </CardTitle>
          <CardDescription>Cumulative totals grouped by transaction category.</CardDescription>
        </CardHeader>
        <CardContent>
          {(summary?.breakdown.length ?? 0) === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              Complete an eligible problem on Codeforces or LeetCode to start earning XP.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {summary?.breakdown.map((entry) => (
                <div
                  key={entry.transactionType}
                  className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5"
                >
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    {TX_TYPE_LABELS[entry.transactionType] ?? entry.transactionType}
                  </p>
                  <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-[var(--text-primary)]">
                    {entry.totalAmount >= 0 ? `+${entry.totalAmount}` : entry.totalAmount} XP
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {entry.transactionCount} transaction{entry.transactionCount === 1 ? '' : 's'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5 text-[var(--status-info)]" aria-hidden="true" />
                <span>XP Transaction History</span>
              </CardTitle>
              <CardDescription>Append-only audit history of your XP rewards.</CardDescription>
            </div>
            <div className="w-full sm:w-64">
              <SelectMenu
                ariaLabel="Filter XP transactions by source"
                value={transactionType}
                onChange={(val) => {
                  setTransactionType(val);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'All Reward Sources' },
                  ...Object.values(XPTransactionType).map((type) => ({
                    value: type,
                    label: TX_TYPE_LABELS[type],
                  })),
                ]}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {ledgerQuery.isLoading ? (
            <Skeleton className="h-32 w-full rounded-[var(--radius-lg)]" />
          ) : (ledgerQuery.data?.items.length ?? 0) === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No XP transactions match this filter.
            </p>
          ) : (
            ledgerQuery.data?.items.map((tx) => (
              <div
                key={tx.id}
                className="flex flex-col justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral">
                      {TX_TYPE_LABELS[tx.transactionType] ?? tx.transactionType}
                    </Badge>
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {tx.description}
                    </span>
                  </div>
                  <p className="font-mono-code text-[11px] text-[var(--text-muted)]">
                    {new Date(tx.createdAt).toLocaleString()}
                  </p>
                </div>
                <Badge variant={tx.amount >= 0 ? 'success' : 'destructive'}>
                  <Zap className="h-3 w-3" aria-hidden="true" />
                  <span>{tx.amount >= 0 ? `+${tx.amount}` : tx.amount} XP</span>
                </Badge>
              </div>
            ))
          )}

          {ledgerQuery.data && ledgerQuery.data.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-3 text-sm">
              <span className="text-[var(--text-secondary)]">
                Page {ledgerQuery.data.page} of {ledgerQuery.data.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= ledgerQuery.data.totalPages}
                  onClick={() => setPage((p) => Math.min(ledgerQuery.data?.totalPages ?? p, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

// Keep Award symbol cleanly available if extended later.
void Award;
