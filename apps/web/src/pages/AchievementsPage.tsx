import * as React from 'react';
import { Award, CheckCircle2, Lock, Sparkles, Trophy } from 'lucide-react';
import { AchievementCategory } from '@codecrush/shared';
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
} from '@codecrush/ui';
import { useAchievementsQuery } from '@/features/gamification/hooks/useGamification';

const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  PROBLEMS: 'Problem Solving',
  LEVELS: 'Level Mastery',
  WORLDS: 'World Exploration',
  STREAKS: 'Daily Streaks',
  PLATFORMS: 'Platform Integration',
  XP: 'Experience Milestones',
  MASTERY: 'Grand Mastery',
  COMPETITION: 'Competitions & Tournaments',
};

export function AchievementsPage() {
  const [category, setCategory] = React.useState('');
  const [filterMode, setFilterMode] = React.useState<'all' | 'unlocked' | 'locked'>('all');
  const achievementsQuery = useAchievementsQuery(true);

  if (achievementsQuery.isLoading) {
    return (
      <div
        className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6"
        aria-label="Loading achievements"
      >
        <Skeleton className="h-36 w-full rounded-[var(--radius-xl)]" />
        <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />
      </div>
    );
  }

  const data = achievementsQuery.data;
  const allItems = data?.achievements ?? [];
  const filtered = allItems.filter((item) => {
    if (category && item.category !== category) return false;
    if (filterMode === 'unlocked' && !item.isUnlocked) return false;
    if (filterMode === 'locked' && item.isUnlocked) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Badge variant="accent">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Achievement Catalog</span>
              </Badge>
              <CardTitle className="mt-2 font-display text-2xl sm:text-3xl">
                Milestones &amp; Badges
              </CardTitle>
              <CardDescription>
                Unlocked strictly from verified Codeforces and extension-confirmed LeetCode
                completions.
              </CardDescription>
            </div>
            <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-5 py-3 text-right">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Unlocked
              </p>
              <p className="font-display text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
                {data?.unlockedCount ?? 0} / {data?.totalCount ?? 0}
              </p>
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                +{data?.totalAchievementXP ?? 0} Achievement XP
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl
            ariaLabel="Filter achievements by unlock status"
            value={filterMode}
            onChange={(val) => setFilterMode(val as 'all' | 'unlocked' | 'locked')}
            options={[
              { value: 'all', label: 'All' },
              { value: 'unlocked', label: 'Unlocked' },
              { value: 'locked', label: 'In Progress' },
            ]}
          />
          <div className="w-full sm:w-64">
            <SelectMenu
              ariaLabel="Filter achievements by category"
              value={category}
              onChange={setCategory}
              options={[
                { value: '', label: 'All Categories' },
                ...Object.values(AchievementCategory).map((cat) => ({
                  value: cat,
                  label: CATEGORY_LABELS[cat],
                })),
              ]}
            />
          </div>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            No achievements match these filters.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((ach) => (
            <Card
              key={ach.id}
              className={
                ach.isUnlocked ? 'border-emerald-500/40 bg-[var(--surface-card)]' : 'opacity-90'
              }
            >
              <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
                      {ach.isUnlocked ? (
                        <Award className="h-5 w-5 text-amber-500" aria-hidden="true" />
                      ) : (
                        <Lock className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
                      )}
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <Badge variant="neutral">
                        {CATEGORY_LABELS[ach.category] ?? ach.category}
                      </Badge>
                      {ach.rewardXP > 0 ? (
                        <Badge variant={ach.isUnlocked ? 'success' : 'info'}>
                          +{ach.rewardXP} XP
                        </Badge>
                      ) : null}
                    </div>
                  </div>

                  <div>
                    <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                      {ach.name}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {ach.description}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  <ProgressBar
                    value={ach.progress}
                    max={ach.targetValue}
                    label={`${ach.name} progress`}
                    showValueLabel
                    size="sm"
                    tone={ach.isUnlocked ? 'primary' : 'accent'}
                  />
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    {ach.isUnlocked ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Unlocked{' '}
                          {ach.unlockedAt ? new Date(ach.unlockedAt).toLocaleDateString() : ''}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        <span>Locked</span>
                      </span>
                    )}
                    <span className="font-mono-code text-[var(--text-muted)]">{ach.code}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
