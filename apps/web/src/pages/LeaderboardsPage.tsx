import * as React from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Medal,
  Star,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import {
  LeaderboardCategory,
  type LeaderboardEntry,
  type LeaderboardResponse,
} from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SegmentedControl,
  Skeleton,
  cn,
} from '@codecrush/ui';
import { AvatarEmblem } from '@/components/illustrations/AvatarEmblem';
import {
  useFriendsLeaderboardQuery,
  useGlobalLeaderboardQuery,
  useWeeklyLeaderboardQuery,
} from '@/features/social/hooks/useSocial';

type LeaderboardTab = 'global' | 'weekly' | 'friends' | 'problems' | 'stars' | 'streaks';

function tabFromPath(pathname: string): LeaderboardTab {
  if (pathname.endsWith('/weekly')) return 'weekly';
  if (pathname.endsWith('/friends')) return 'friends';
  if (pathname.endsWith('/global')) return 'global';
  return 'global';
}

export function LeaderboardsPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = React.useState<LeaderboardTab>(() =>
    tabFromPath(location.pathname),
  );
  const [page, setPage] = React.useState(1);
  const [weekOffset, setWeekOffset] = React.useState(0);
  const [friendsMetric, setFriendsMetric] = React.useState<'WEEKLY_XP' | 'GLOBAL_XP'>('WEEKLY_XP');
  const [streakMode, setStreakMode] = React.useState<'CURRENT_STREAK' | 'LONGEST_STREAK'>(
    LeaderboardCategory.LONGEST_STREAK,
  );
  const [globalMetric, setGlobalMetric] = React.useState<'GLOBAL_XP' | 'WORLD_COMPLETION'>(
    LeaderboardCategory.GLOBAL_XP,
  );

  React.useEffect(() => {
    const fromRoute = tabFromPath(location.pathname);
    if (
      location.pathname.endsWith('/weekly') ||
      location.pathname.endsWith('/friends') ||
      location.pathname.endsWith('/global')
    ) {
      setActiveTab(fromRoute);
      setPage(1);
    }
  }, [location.pathname]);

  const resolvedGlobalMetric: LeaderboardCategory =
    activeTab === 'problems'
      ? LeaderboardCategory.PROBLEMS_SOLVED
      : activeTab === 'stars'
        ? LeaderboardCategory.STARS
        : activeTab === 'streaks'
          ? streakMode
          : globalMetric;

  const isWeekly = activeTab === 'weekly';
  const isFriends = activeTab === 'friends';
  const isGlobalType = !isWeekly && !isFriends;

  const globalQuery = useGlobalLeaderboardQuery(resolvedGlobalMetric, page, isGlobalType);
  const weeklyQuery = useWeeklyLeaderboardQuery(weekOffset, page, isWeekly);
  const friendsQuery = useFriendsLeaderboardQuery(friendsMetric, page, isFriends);

  const activeQuery = isWeekly ? weeklyQuery : isFriends ? friendsQuery : globalQuery;
  const data: LeaderboardResponse | undefined = activeQuery.data;

  function handleTabChange(nextTab: string) {
    const typed = nextTab as LeaderboardTab;
    setActiveTab(typed);
    setPage(1);
    if (typed === 'weekly') navigate('/leaderboards/weekly');
    else if (typed === 'friends') navigate('/leaderboards/friends');
    else if (typed === 'global') navigate('/leaderboards/global');
    else navigate('/leaderboards');
  }

  const podiumEntries = page === 1 && data ? data.entries.slice(0, 3) : [];
  const tableEntries = data ? data.entries : [];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <Badge variant="accent">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Competitive Rankings</span>
              </Badge>
              <CardTitle className="font-display text-2xl sm:text-3xl">
                CodeCrush Leaderboards
              </CardTitle>
              <CardDescription>
                Verified ledger XP, ISO UTC weekly sprints, stars, streaks, and friend comparisons.
              </CardDescription>
            </div>

            {data?.currentUserRank ? (
              <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Your Position
                </p>
                {data.currentUserRank.isOptedOut ? (
                  <p className="mt-0.5 text-xs font-semibold text-[var(--text-secondary)]">
                    Hidden (Opted out in Settings)
                  </p>
                ) : data.currentUserRank.rank ? (
                  <p className="mt-0.5 font-display text-xl font-extrabold tabular-nums text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
                    Rank #{data.currentUserRank.rank}{' '}
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      of {data.currentUserRank.totalEligible}
                    </span>
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs font-semibold text-[var(--text-secondary)]">
                    No qualifying activity in this window yet
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <SegmentedControl
              ariaLabel="Leaderboard categories"
              value={activeTab}
              onChange={handleTabChange}
              options={[
                { value: 'global', label: 'Global' },
                { value: 'weekly', label: 'Weekly' },
                { value: 'friends', label: 'Friends' },
                { value: 'problems', label: 'Problems Solved' },
                { value: 'stars', label: 'Stars' },
                { value: 'streaks', label: 'Streaks' },
              ]}
            />

            {activeTab === 'global' ? (
              <SegmentedControl
                ariaLabel="Global metric mode"
                value={globalMetric}
                onChange={(v) => {
                  setGlobalMetric(v as 'GLOBAL_XP' | 'WORLD_COMPLETION');
                  setPage(1);
                }}
                options={[
                  { value: LeaderboardCategory.GLOBAL_XP, label: 'All-Time XP' },
                  { value: LeaderboardCategory.WORLD_COMPLETION, label: 'Worlds Cleared' },
                ]}
              />
            ) : null}

            {activeTab === 'streaks' ? (
              <SegmentedControl
                ariaLabel="Streak metric mode"
                value={streakMode}
                onChange={(v) => {
                  setStreakMode(v as 'LONGEST_STREAK' | 'CURRENT_STREAK');
                  setPage(1);
                }}
                options={[
                  { value: LeaderboardCategory.LONGEST_STREAK, label: 'Longest Streak' },
                  { value: LeaderboardCategory.CURRENT_STREAK, label: 'Current Streak' },
                ]}
              />
            ) : null}

            {activeTab === 'friends' ? (
              <SegmentedControl
                ariaLabel="Friends ranking window"
                value={friendsMetric}
                onChange={(v) => {
                  setFriendsMetric(v as 'WEEKLY_XP' | 'GLOBAL_XP');
                  setPage(1);
                }}
                options={[
                  { value: 'WEEKLY_XP', label: 'Weekly XP' },
                  { value: 'GLOBAL_XP', label: 'Total XP' },
                ]}
              />
            ) : null}

            {activeTab === 'weekly' ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{data?.weekKey ?? 'UTC Week'}</span>
                </Badge>
                <SegmentedControl
                  ariaLabel="Select ISO week"
                  value={String(weekOffset)}
                  onChange={(v) => {
                    setWeekOffset(Number(v));
                    setPage(1);
                  }}
                  options={[
                    { value: '0', label: 'Current Week' },
                    { value: '-1', label: 'Last Week' },
                  ]}
                />
              </div>
            ) : null}
          </div>

          {data?.periodStart && data.periodEnd ? (
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              ISO UTC Competition Window: {new Date(data.periodStart).toUTCString()} to{' '}
              {new Date(data.periodEnd).toUTCString()}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {activeQuery.isLoading ? (
        <div className="space-y-4" aria-label="Loading leaderboard">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Skeleton className="h-36 rounded-[var(--radius-xl)]" />
            <Skeleton className="h-36 rounded-[var(--radius-xl)]" />
            <Skeleton className="h-36 rounded-[var(--radius-xl)]" />
          </div>
          <Skeleton className="h-72 rounded-[var(--radius-xl)]" />
        </div>
      ) : activeQuery.isError ? (
        <Card className="p-6 text-sm font-semibold text-[var(--status-error)]">
          Unable to load leaderboard data. Check connectivity and try again.
        </Card>
      ) : !data || tableEntries.length === 0 ? (
        <Card className="p-10 text-center">
          <div className="mx-auto flex max-w-md flex-col items-center gap-3">
            {activeTab === 'friends' ? (
              <Users className="h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
            ) : (
              <Trophy className="h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
            )}
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              No eligible players in this ranking yet
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {activeTab === 'friends'
                ? 'Add accepted friends or earn XP this week to populate your Friends leaderboard.'
                : 'Complete verified Codeforces or confirmed LeetCode challenges to enter this ranking.'}
            </p>
            {activeTab === 'friends' ? (
              <Link to="/friends/search">
                <Button variant="primary" size="sm">
                  Find Friends
                </Button>
              </Link>
            ) : null}
          </div>
        </Card>
      ) : (
        <>
          {podiumEntries.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {podiumEntries.map((entry) => (
                <PodiumCard key={entry.userId} entry={entry} />
              ))}
            </div>
          ) : null}

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Player</th>
                      <th className="px-4 py-3">Score</th>
                      <th className="px-4 py-3 hidden sm:table-cell">Level</th>
                      <th className="px-4 py-3 hidden md:table-cell">Solves</th>
                      <th className="px-4 py-3 hidden lg:table-cell">Highlights</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {tableEntries.map((entry) => (
                      <tr
                        key={entry.userId}
                        className={cn(
                          'transition-colors hover:bg-[var(--surface-elevated)]/60',
                          entry.isCurrentUser && 'bg-[var(--action-primary-tint)]/55',
                        )}
                      >
                        <td className="px-4 py-3 font-display font-extrabold tabular-nums">
                          <div className="flex items-center gap-1.5">
                            <span>#{entry.rank}</span>
                            {entry.rankDelta && entry.rankDelta > 0 ? (
                              <span
                                className="inline-flex items-center text-[11px] font-bold text-emerald-600 dark:text-emerald-400"
                                title={`Up ${entry.rankDelta}`}
                              >
                                <ArrowUp className="h-3 w-3" aria-hidden="true" />
                                {entry.rankDelta}
                              </span>
                            ) : entry.rankDelta && entry.rankDelta < 0 ? (
                              <span
                                className="inline-flex items-center text-[11px] font-bold text-rose-500"
                                title={`Down ${Math.abs(entry.rankDelta)}`}
                              >
                                <ArrowDown className="h-3 w-3" aria-hidden="true" />
                                {Math.abs(entry.rankDelta)}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/players/${encodeURIComponent(entry.username)}`}
                            className="group flex items-center gap-3"
                          >
                            <AvatarEmblem avatarId={entry.avatar} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-bold text-[var(--text-primary)] group-hover:text-[var(--action-primary)]">
                                {entry.displayName ?? `@${entry.username}`}
                                {entry.isCurrentUser ? ' (You)' : ''}
                              </p>
                              <p className="truncate text-xs text-[var(--text-muted)]">
                                @{entry.username} | {entry.tierName}
                              </p>
                            </div>
                          </Link>
                        </td>
                        <td className="px-4 py-3 font-display font-bold tabular-nums text-[var(--text-primary)]">
                          <div>{entry.scoreLabel}</div>
                          {activeTab === 'friends' ? (
                            <p className="text-[11px] font-medium text-[var(--text-muted)]">
                              Total: {entry.totalXP} XP
                            </p>
                          ) : null}
                        </td>
                        <td className="hidden px-4 py-3 sm:table-cell">
                          <Badge variant="neutral">Lv. {entry.currentLevel}</Badge>
                        </td>
                        <td className="hidden px-4 py-3 tabular-nums text-[var(--text-secondary)] md:table-cell">
                          {entry.problemsSolved}
                        </td>
                        <td className="hidden px-4 py-3 lg:table-cell">
                          <div className="flex flex-wrap gap-1">
                            {entry.achievementHighlights.slice(0, 2).map((ach) => (
                              <Badge key={ach.code} variant="info">
                                <Award className="h-3 w-3" aria-hidden="true" />
                                <span>{ach.name}</span>
                              </Badge>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {data.currentUserRank?.entry &&
              !tableEntries.some((e) => e.userId === data.currentUserRank?.entry?.userId) ? (
                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--action-primary-tint)]/40 px-4 py-3 text-xs font-bold">
                  <span>
                    Your Rank #{data.currentUserRank.entry.rank} | @
                    {data.currentUserRank.entry.username}
                  </span>
                  <span className="tabular-nums">{data.currentUserRank.entry.scoreLabel}</span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Page {data.page} of {data.totalPages} ({data.total} players)
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Previous</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function PodiumCard({ entry }: { entry: LeaderboardEntry }) {
  const Icon = entry.rank === 1 ? Crown : entry.rank === 2 ? Medal : Award;
  const accentRing =
    entry.rank === 1
      ? 'border-amber-500/60 bg-[var(--status-warning-bg)]/45'
      : entry.rank === 2
        ? 'border-slate-400/60 bg-[var(--surface-card)]'
        : 'border-orange-500/45 bg-[var(--surface-card)]';

  return (
    <Card className={cn('transition-transform', accentRing)}>
      <CardContent className="flex items-center justify-between gap-3 p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-display text-lg font-extrabold">
            <Icon
              className={cn(
                'h-5 w-5',
                entry.rank === 1
                  ? 'text-amber-500'
                  : entry.rank === 2
                    ? 'text-slate-400'
                    : 'text-orange-500',
              )}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Rank #{entry.rank} | {entry.tierName}
            </p>
            <Link
              to={`/players/${encodeURIComponent(entry.username)}`}
              className="block truncate font-display text-base font-extrabold text-[var(--text-primary)] hover:text-[var(--action-primary)]"
            >
              {entry.displayName ?? `@${entry.username}`}
            </Link>
            <div className="mt-1 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1 font-bold tabular-nums text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
                {entry.scoreLabel}
              </span>
              <span className="inline-flex items-center gap-1">
                <Target className="h-3 w-3" aria-hidden="true" />
                Lv.{entry.currentLevel}
              </span>
              <span className="inline-flex items-center gap-1">
                <Flame className="h-3 w-3 text-orange-500" aria-hidden="true" />
                {entry.currentStreak}d
              </span>
              <span className="inline-flex items-center gap-1">
                <Star className="h-3 w-3 text-amber-500" aria-hidden="true" />
                {entry.totalStars}
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
