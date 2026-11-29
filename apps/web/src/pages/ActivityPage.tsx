import * as React from 'react';
import { Calendar, CheckCircle2, Flame, Globe, Target, Trophy } from 'lucide-react';
import {
  COMMON_TIMEZONES,
  DEFAULT_TIMEZONE,
  addCalendarDays,
  type DailyActivityEntry,
} from '@codecrush/shared';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ProgressBar,
  SegmentedControl,
  SelectMenu,
  Skeleton,
  cn,
} from '@codecrush/ui';
import {
  useActivityOverviewQuery,
  useUpdateDailyGoalMutation,
  useUpdateTimezoneMutation,
} from '@/features/gamification/hooks/useGamification';

function heatmapCellClass(count: number): string {
  if (count >= 4) return 'border-emerald-700 bg-emerald-600 text-white';
  if (count >= 2) return 'border-emerald-500 bg-emerald-500/80 text-white';
  if (count >= 1)
    return 'border-emerald-400 bg-emerald-300/70 text-slate-900 dark:bg-emerald-700/60 dark:text-white';
  return 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-muted)]';
}

export function ActivityPage() {
  const activityQuery = useActivityOverviewQuery(90, true);
  const updateGoalMutation = useUpdateDailyGoalMutation();
  const updateTimezoneMutation = useUpdateTimezoneMutation();
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const data = activityQuery.data;
  const streak = data?.streak;
  const dailyGoal = data?.dailyGoal;
  const todayLocalDate = streak?.todayLocalDate ?? dailyGoal?.todayLocalDate ?? '2026-11-29';

  const calendarDays = React.useMemo(() => {
    const map = new Map<string, DailyActivityEntry>();
    for (const entry of data?.calendar ?? []) {
      map.set(entry.activityDate, entry);
    }
    const list: DailyActivityEntry[] = [];
    for (let offset = -29; offset <= 0; offset += 1) {
      const dateStr = addCalendarDays(todayLocalDate, offset);
      list.push(
        map.get(dateStr) ?? {
          activityDate: dateStr,
          completedProblems: 0,
          xpEarned: 0,
          goalTarget: dailyGoal?.target ?? 1,
          goalCompleted: false,
        },
      );
    }
    return list;
  }, [data?.calendar, dailyGoal?.target, todayLocalDate]);

  const activeTimezone = streak?.timezone ?? dailyGoal?.timezone ?? DEFAULT_TIMEZONE;
  const timezoneOptions = React.useMemo(() => {
    const zones = new Set<string>(COMMON_TIMEZONES);
    if (activeTimezone) zones.add(activeTimezone);
    return [...zones].map((tz) => ({ value: tz, label: tz }));
  }, [activeTimezone]);

  if (activityQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6" aria-label="Loading activity">
        <Skeleton className="h-36 w-full rounded-[var(--radius-xl)]" />
        <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      {feedback ? (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)]"
        >
          {feedback}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Current Streak
              </p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {streak?.currentStreak ?? 0} days
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {streak?.isTodayActive ? 'Active today' : 'Solve 1 problem today to extend'}
              </p>
            </div>
            <Flame className="h-9 w-9 text-orange-500" aria-hidden="true" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Longest Streak
              </p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {streak?.longestStreak ?? 0} days
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {streak?.nextMilestoneDays
                  ? `Next milestone: ${streak.nextMilestoneDays}d (+${streak.nextMilestoneBonusXP ?? 0} XP)`
                  : 'All configured streak milestones cleared'}
              </p>
            </div>
            <Trophy className="h-9 w-9 text-amber-500" aria-hidden="true" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Today&apos;s Coding Goal
              </p>
              <Badge variant={dailyGoal?.goalCompleted ? 'success' : 'neutral'}>
                <Target className="h-3 w-3" aria-hidden="true" />
                <span>
                  {dailyGoal?.completedToday ?? 0} / {dailyGoal?.target ?? 1}
                </span>
              </Badge>
            </div>
            <ProgressBar
              value={Math.min(dailyGoal?.completedToday ?? 0, dailyGoal?.target ?? 1)}
              max={dailyGoal?.target ?? 1}
              label="Today's coding goal"
              showValueLabel
              size="md"
              tone={dailyGoal?.goalCompleted ? 'primary' : 'accent'}
            />
            <p className="text-xs text-[var(--text-secondary)]">
              Timezone: {activeTimezone} ({todayLocalDate})
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-[var(--status-info)]" aria-hidden="true" />
            <span>Daily Goal &amp; Timezone Preferences</span>
          </CardTitle>
          <CardDescription>
            Streaks and daily resets follow calendar dates in your selected IANA timezone.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl
            ariaLabel="Select daily coding goal"
            value={String(dailyGoal?.target ?? 1)}
            onChange={(val) => {
              const target = Number(val);
              setFeedback(null);
              updateGoalMutation.mutate(target, {
                onSuccess: () => setFeedback(`Daily coding goal set to ${target} problem(s).`),
              });
            }}
            options={(dailyGoal?.allowedTargets ?? [1, 2, 3, 5]).map((opt) => ({
              value: String(opt),
              label: `${opt} / day`,
            }))}
          />
          <div className="w-full sm:w-64">
            <SelectMenu
              ariaLabel="Select activity timezone"
              value={activeTimezone}
              onChange={(tz) => {
                setFeedback(null);
                updateTimezoneMutation.mutate(tz, {
                  onSuccess: () => setFeedback(`Activity calendar updated to ${tz}.`),
                });
              }}
              options={timezoneOptions}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            <span>30-Day Coding Activity Heatmap</span>
          </CardTitle>
          <CardDescription>
            Local calendar days ending {todayLocalDate} ({activeTimezone}).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            role="grid"
            aria-label="30-day activity heatmap"
            className="grid grid-cols-6 gap-2 sm:grid-cols-10"
          >
            {calendarDays.map((day) => (
              <div
                key={day.activityDate}
                title={`${day.activityDate}: ${day.completedProblems} solved, ${day.xpEarned} XP`}
                aria-label={`${day.activityDate}: ${day.completedProblems} problems solved, ${day.xpEarned} XP earned`}
                className={cn(
                  'flex flex-col items-center justify-center rounded-[var(--radius-md)] border px-2 py-2 text-center transition-colors',
                  heatmapCellClass(day.completedProblems),
                )}
              >
                <span className="font-mono-code text-[10px] font-bold">
                  {day.activityDate.slice(5)}
                </span>
                <span className="mt-0.5 text-xs font-extrabold tabular-nums">
                  {day.completedProblems}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Recent Active Days
            </p>
            {(data?.recentDays.length ?? 0) === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                No completed problems logged yet.
              </p>
            ) : (
              <div className="space-y-2">
                {data?.recentDays.map((day) => (
                  <div
                    key={day.activityDate}
                    className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-2 font-mono-code font-bold text-[var(--text-primary)]">
                      <CheckCircle2
                        className={cn(
                          'h-3.5 w-3.5',
                          day.completedProblems > 0
                            ? 'text-emerald-500'
                            : 'text-[var(--text-muted)]',
                        )}
                        aria-hidden="true"
                      />
                      <span>{day.activityDate}</span>
                    </span>
                    <span className="text-[var(--text-secondary)]">
                      {day.completedProblems} solved | +{day.xpEarned} XP
                      {day.goalCompleted ? ' | Goal Cleared' : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
