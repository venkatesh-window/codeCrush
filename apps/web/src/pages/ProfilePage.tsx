import * as React from 'react';
import { Link } from 'react-router';
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  Compass,
  Edit3,
  Flame,
  Lock,
  Mail,
  Map as MapIcon,
  Star,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  LevelStatus,
  Platform,
  computeXPTierProgress,
  type ProblemCompletionSummary,
} from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ProgressBar,
  SegmentedControl,
  Skeleton,
  StarRating,
} from '@codecrush/ui';
import { AvatarEmblem } from '@/components/illustrations/AvatarEmblem';
import { useProfileQuery, useProgressionQuery } from '@/features/auth/hooks/useAuth';
import {
  useAchievementsQuery,
  useActivityOverviewQuery,
  useRewardsSummaryQuery,
} from '@/features/gamification/hooks/useGamification';
import { ProfilePlatformsSection } from '@/features/platforms/components/ProfilePlatformsSection';
import { fetchUserProblemCompletions } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';

type ProfileTab = 'overview' | 'achievements' | 'activity' | 'rewards';

export function ProfilePage() {
  const [activeTab, setActiveTab] = React.useState<ProfileTab>('overview');
  const profileQuery = useProfileQuery();
  const progressionQuery = useProgressionQuery();
  const achievementsQuery = useAchievementsQuery(Boolean(profileQuery.data));
  const activityQuery = useActivityOverviewQuery(90, Boolean(profileQuery.data));
  const rewardsQuery = useRewardsSummaryQuery(Boolean(profileQuery.data));
  const completionsQuery = useQuery<ProblemCompletionSummary[]>({
    queryKey: ['challenges', 'completions'],
    queryFn: fetchUserProblemCompletions,
    enabled: Boolean(profileQuery.data),
  });

  if (profileQuery.isLoading || progressionQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6" aria-label="Loading profile">
        <Skeleton className="h-44 w-full rounded-[var(--radius-xl)]" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-64 rounded-[var(--radius-xl)] lg:col-span-5" />
          <Skeleton className="h-64 rounded-[var(--radius-xl)] lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <AlertCircle className="h-8 w-8 text-[var(--action-destructive)]" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Could Not Load Profile
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Your profile data could not be retrieved from the API right now.
              </p>
            </div>
            <Button onClick={() => void profileQuery.refetch()}>Try Again</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const profile = profileQuery.data;
  const progression = progressionQuery.data;
  const worlds = progression?.worlds ?? [];
  const worldSummaries = progression?.worldSummaries ?? [];
  const levels = progression?.levels ?? [];
  const totalStarsEarned = progression?.totalStarsEarned ?? 0;
  const maxTotalStars = progression?.maxTotalStars ?? 300;
  const xpTier =
    rewardsQuery.data?.tier ??
    progression?.xpSummary ??
    profile.xpTier ??
    computeXPTierProgress(profile.totalXP);

  const streakData = activityQuery.data?.streak ?? progression?.streakSummary;
  const currentStreak = streakData?.currentStreak ?? profile.streakDays ?? 0;
  const longestStreak = streakData?.longestStreak ?? currentStreak;

  const achievementsData = achievementsQuery.data;
  const achievementsList = Array.isArray(achievementsData?.achievements)
    ? achievementsData.achievements
    : [];
  const unlockedCount = achievementsData?.unlockedCount ?? 0;
  const totalAchievements = achievementsData?.totalCount ?? achievementsList.length;

  const completionRows = Array.isArray(completionsQuery.data) ? completionsQuery.data : [];
  const codeforcesCount = completionRows.filter((c) => c.platform === Platform.CODEFORCES).length;
  const leetcodeCount = completionRows.filter((c) => c.platform === Platform.LEETCODE).length;
  const totalPlatformCount = codeforcesCount + leetcodeCount;

  const completedLevels = levels.filter((lv) => lv.status === LevelStatus.COMPLETED);
  const memberSince = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(profile.createdAt));

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 px-6 py-6 text-white dark:from-emerald-800 dark:to-teal-900">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <AvatarEmblem
                avatarId={profile.avatar}
                avatarUrl={profile.avatarUrl}
                alt={`${profile.username} avatar`}
                size="lg"
              />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold sm:text-3xl">
                    {profile.displayName ?? profile.username}
                  </h1>
                  <Badge className="border-white/30 bg-white/15 text-white">
                    {xpTier.currentTierName}
                  </Badge>
                </div>
                <p className="font-mono-code text-xs text-emerald-100 sm:text-sm">
                  @{profile.username} | {profile.currentWorldName}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link to="/profile/edit">
                <Button variant="secondary">
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  <span>Edit Profile</span>
                </Button>
              </Link>
              <Link to="/map">
                <Button variant="accent">
                  <MapIcon className="h-4 w-4" aria-hidden="true" />
                  <span>Resume Level {profile.currentLevel}</span>
                </Button>
              </Link>
            </div>
          </div>
        </div>

        <CardContent className="grid grid-cols-2 gap-4 pt-6 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
            <p className="text-xs font-semibold text-[var(--text-muted)]">Total XP</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
              {profile.totalXP}
            </p>
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              {xpTier.nextTierName
                ? `${xpTier.xpNeededForNextTier} to ${xpTier.nextTierName}`
                : xpTier.currentTierName}
            </p>
          </div>
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
            <p className="text-xs font-semibold text-[var(--text-muted)]">Current Level</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              Lv. {profile.currentLevel}
            </p>
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              <span>{profile.completedLevels}/100</span> completed
            </p>
          </div>
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
            <p className="text-xs font-semibold text-[var(--text-muted)]">Problems Solved</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {profile.problemsSolved}
            </p>
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              CF {codeforcesCount} | LC {leetcodeCount}
            </p>
          </div>
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
            <p className="text-xs font-semibold text-[var(--text-muted)]">Earned Stars</p>
            <p className="mt-1 flex items-center gap-1.5 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              <Star className="h-5 w-5 fill-amber-400 text-amber-500" aria-hidden="true" />
              <span>
                {totalStarsEarned}/{maxTotalStars}
              </span>
            </p>
          </div>
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
            <p className="text-xs font-semibold text-[var(--text-muted)]">Coding Streak</p>
            <p className="mt-1 flex items-center gap-1.5 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              <Flame className="h-5 w-5 text-orange-500" aria-hidden="true" />
              <span>{currentStreak}d</span>
            </p>
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              Best: {longestStreak}d | Badges: {unlockedCount}/{totalAchievements}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          ariaLabel="Profile sections"
          value={activeTab}
          onChange={(val) => setActiveTab(val as ProfileTab)}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'achievements', label: 'Achievements' },
            { value: 'activity', label: 'Activity' },
            { value: 'rewards', label: 'Rewards' },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Link to="/achievements">
            <Button size="sm" variant="outline">
              All Achievements
            </Button>
          </Link>
          <Link to="/activity">
            <Button size="sm" variant="outline">
              Full Activity Heatmap
            </Button>
          </Link>
          <Link to="/rewards">
            <Button size="sm" variant="outline">
              Full XP Ledger
            </Button>
          </Link>
        </div>
      </div>

      {activeTab === 'overview' ? (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Compass className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
                  <span>Account &amp; Platform Mix</span>
                </CardTitle>
                <CardDescription>Stored in PostgreSQL for your personal account.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 text-sm">
                  <div className="flex items-center gap-2.5">
                    <Mail
                      className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Email
                      </p>
                      <p className="truncate font-semibold text-[var(--text-primary)]">
                        {profile.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 border-t border-[var(--border-subtle)] pt-3">
                    <Calendar
                      className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Account Created
                      </p>
                      <p className="font-semibold text-[var(--text-primary)]">{memberSince}</p>
                    </div>
                  </div>

                  <div className="border-t border-[var(--border-subtle)] pt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Bio
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {profile.bio && profile.bio.trim().length > 0
                        ? profile.bio
                        : 'No bio added yet. Visit Edit Profile to introduce yourself.'}
                    </p>
                  </div>

                  <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-[var(--text-primary)]">
                        Platform Distribution ({totalPlatformCount} solved)
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        CF {codeforcesCount} | LC {leetcodeCount}
                      </span>
                    </div>
                    <ProgressBar
                      value={codeforcesCount}
                      max={Math.max(1, totalPlatformCount)}
                      label="Codeforces share of verified completions"
                      size="sm"
                      tone="info"
                    />
                  </div>
                </div>

                <Link to="/profile/edit" className="block">
                  <Button variant="outline" className="w-full">
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                    <span>Update Profile or Avatar</span>
                  </Button>
                </Link>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                  <span>World Mastery</span>
                </CardTitle>
                <CardDescription>
                  Live progression breakdown across all five coding biomes.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {worlds.map((world, idx) => {
                  const summary = worldSummaries[idx];
                  if (!summary) return null;
                  return (
                    <div
                      key={world.id}
                      className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {!summary.isUnlocked ? (
                            <Lock
                              className="h-3.5 w-3.5 text-[var(--text-muted)]"
                              aria-hidden="true"
                            />
                          ) : null}
                          <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                            World {idx + 1}: {world.name}
                          </span>
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                          {summary.earnedStars}/{summary.maxStars} stars
                        </span>
                      </div>
                      <ProgressBar
                        value={summary.completedCount}
                        max={summary.totalCount}
                        label={`${world.name} completion`}
                        showValueLabel
                        size="sm"
                        tone={summary.isUnlocked ? 'primary' : 'info'}
                      />
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          <ProfilePlatformsSection />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                <span>Completed Levels Log</span>
              </CardTitle>
              <CardDescription>
                Verified stage completions recorded on your account.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {completedLevels.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] p-8 text-center">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    No completed levels recorded yet
                  </p>
                  <p className="max-w-md text-xs text-[var(--text-secondary)]">
                    Your journey starts at Level 1 in Beginner Valley. Solve all 6 assigned problems
                    in a level to unlock the next stage.
                  </p>
                  <Link to="/map">
                    <Button size="sm">Open World Map</Button>
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {completedLevels.map((lv) => (
                    <div
                      key={lv.id}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                          Level {lv.levelNumber}
                        </p>
                        <p className="truncate font-display text-sm font-bold text-[var(--text-primary)]">
                          {lv.title}
                        </p>
                        <StarRating stars={lv.stars} size="sm" className="mt-1" />
                      </div>
                      <Link to="/map">
                        <Button size="sm" variant="outline">
                          View Map
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {activeTab === 'achievements' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-500" aria-hidden="true" />
              <span>
                Achievements ({unlockedCount}/{totalAchievements})
              </span>
            </CardTitle>
            <CardDescription>Earned from verified problem completions and streaks.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {achievementsList.slice(0, 8).map((ach) => (
              <div
                key={ach.id}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold text-[var(--text-primary)]">
                      {ach.name}
                    </span>
                    <Badge variant={ach.isUnlocked ? 'success' : 'neutral'}>
                      {ach.isUnlocked ? 'Unlocked' : `${ach.progress}/${ach.targetValue}`}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{ach.description}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'activity' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-orange-500" aria-hidden="true" />
              <span>Recent Daily Activity ({streakData?.timezone ?? 'Asia/Kolkata'})</span>
            </CardTitle>
            <CardDescription>
              Current streak: {currentStreak} day(s) | Longest streak: {longestStreak} day(s)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {(activityQuery.data?.recentDays ?? []).length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No recorded daily coding activity yet. Solve an assigned problem to start a streak.
              </p>
            ) : (
              activityQuery.data?.recentDays.map((day) => (
                <div
                  key={day.activityDate}
                  className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs"
                >
                  <span className="font-mono-code font-bold text-[var(--text-primary)]">
                    {day.activityDate}
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    {day.completedProblems} solved | +{day.xpEarned} XP
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'rewards' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
              <span>XP Ledger &amp; Tier</span>
            </CardTitle>
            <CardDescription>
              Tier: {xpTier.currentTierName} ({profile.totalXP} total XP)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {(rewardsQuery.data?.recentTransactions ?? []).length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">No XP transactions yet.</p>
            ) : (
              rewardsQuery.data?.recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{tx.description}</p>
                    <p className="text-[var(--text-muted)]">{tx.transactionType}</p>
                  </div>
                  <Badge variant={tx.amount >= 0 ? 'success' : 'destructive'}>
                    {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} XP
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
