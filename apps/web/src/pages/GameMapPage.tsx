import * as React from 'react';
import { Link } from 'react-router';
import {
  AlertCircle,
  Crown,
  Flame,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  X,
  Zap,
} from 'lucide-react';
import {
  CompletionVerificationStatus,
  LevelStatus,
  Platform,
  PlatformConnectionStatus,
  ProblemChallengeState,
  computeXPTierProgress,
  type Level,
  type UserProfile,
} from '@codecrush/shared';
import { Badge, Button, Card, CardContent, ProgressBar, Skeleton } from '@codecrush/ui';
import { AvatarEmblem } from '@/components/illustrations/AvatarEmblem';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useDemoGameStore } from '@/features/demo/store/demoGameStore';
import {
  useAuthenticatedAdventureData,
  useGameAdventureData,
} from '@/features/game/hooks/useGameData';
import { LevelCompletionCelebrationModal } from '@/features/gamification/components/LevelCompletionCelebrationModal';
import { useDismissNotificationMutation } from '@/features/gamification/hooks/useGamification';
import { LevelDetailsModal } from '@/features/map/components/LevelDetailsModal';
import { WorldNavBar } from '@/features/map/components/WorldNavBar';
import { WorldOverviewStrip } from '@/features/map/components/WorldOverviewStrip';
import { WorldSection } from '@/features/map/components/WorldSection';
import {
  useConnectCodeforcesMutation,
  useConnectLeetCodeMutation,
  usePlatformAccountsQuery,
} from '@/features/platforms/hooks/usePlatformAccounts';
import { useSettingsStore } from '@/features/settings/store/settingsStore';
import {
  useCreateChallengeLaunchMutation,
  useSyncCodeforcesSubmissionsMutation,
  useSyncLeetCodeSubmissionsMutation,
} from '@/features/submissions/hooks/useSubmissions';

interface GameMapPageProps {
  mode?: 'authenticated' | 'demo';
}

export function GameMapPage({ mode = 'authenticated' }: GameMapPageProps) {
  const isDemoMode = mode === 'demo';
  const [authSelectedLevelNumber, setAuthSelectedLevelNumber] = React.useState<number | null>(null);

  const authStoreUser = useAuthStore((state) => state.user);
  const demoData = useGameAdventureData();
  const authData = useAuthenticatedAdventureData(isDemoMode ? null : authSelectedLevelNumber);
  const platformAccountsQuery = usePlatformAccountsQuery(!isDemoMode);
  const createLaunchMutation = useCreateChallengeLaunchMutation();
  const syncCodeforcesMutation = useSyncCodeforcesSubmissionsMutation();
  const syncLeetCodeMutation = useSyncLeetCodeSubmissionsMutation();
  const connectLeetCodeMutation = useConnectLeetCodeMutation();
  const connectCodeforcesMutation = useConnectCodeforcesMutation();
  const dismissNotificationMutation = useDismissNotificationMutation();

  const [autoSyncNotice, setAutoSyncNotice] = React.useState<string | null>(null);
  const [autoSyncWarning, setAutoSyncWarning] = React.useState<string | null>(null);
  const lastAutoSyncAtRef = React.useRef(0);
  const autoSyncBusyRef = React.useRef(false);
  const initialSyncedRef = React.useRef<{ lc: boolean; cf: boolean }>({ lc: false, cf: false });
  const pendingLaunchRef = React.useRef<{ lc: boolean; cf: boolean }>({ lc: false, cf: false });

  const hasLinkedCodeforces = React.useMemo(() => {
    const cf = platformAccountsQuery.data?.codeforces;
    return Boolean(
      cf &&
      cf.platformUsername &&
      cf.connectionStatus !== PlatformConnectionStatus.NOT_CONNECTED &&
      cf.connectionStatus !== PlatformConnectionStatus.DISCONNECTED,
    );
  }, [platformAccountsQuery.data?.codeforces]);

  const hasLinkedLeetCode = React.useMemo(() => {
    const lc = platformAccountsQuery.data?.leetcode;
    return Boolean(
      lc &&
      lc.platformUsername &&
      lc.connectionStatus !== PlatformConnectionStatus.NOT_CONNECTED &&
      lc.connectionStatus !== PlatformConnectionStatus.DISCONNECTED,
    );
  }, [platformAccountsQuery.data?.leetcode]);

  const openDemoModal = useDemoGameStore((state) => state.openLevelModal);
  const closeDemoModal = useDemoGameStore((state) => state.closeLevelModal);
  const solveProblemDemo = useDemoGameStore((state) => state.solveProblemDemo);
  const completeLevelDemo = useDemoGameStore((state) => state.completeLevelDemo);
  const resetDemoProgression = useDemoGameStore((state) => state.resetDemoProgression);
  const lastUnlockedLevelNumber = useDemoGameStore((state) => state.lastUnlockedLevelNumber);
  const clearLastUnlockedBanner = useDemoGameStore((state) => state.clearLastUnlockedBanner);

  const mapDirection = useSettingsStore((state) => state.mapDirection);
  const setMapDirection = useSettingsStore((state) => state.setMapDirection);
  const reducedMotion = useSettingsStore((state) => state.reducedMotion);
  const showLockedHints = useSettingsStore((state) => state.showLockedHints);

  const isLoading = isDemoMode ? demoData.isHydratingMap : authData.isLoading;
  const user = isDemoMode ? demoData.user : (authData.user ?? authStoreUser);
  const worlds = isDemoMode ? demoData.worlds : authData.worlds;
  const levels = isDemoMode ? demoData.levels : authData.levels;
  const worldSummaries = isDemoMode ? demoData.worldSummaries : authData.worldSummaries;
  const selectedLevel = isDemoMode ? demoData.selectedLevel : authData.selectedLevel;
  const totalStarsEarned = isDemoMode ? demoData.totalStarsEarned : authData.totalStarsEarned;
  const maxTotalStars = isDemoMode ? demoData.maxTotalStars : authData.maxTotalStars;

  const [activeWorldId, setActiveWorldId] = React.useState<string>('world-1');
  const worldRefs = React.useRef<Record<string, HTMLElement | null>>({});
  const nodeRefs = React.useRef<Record<number, HTMLButtonElement | null>>({});

  const orderedWorlds = React.useMemo(
    () => (mapDirection === 'bottom-to-top' ? [...worlds].reverse() : [...worlds]),
    [worlds, mapDirection],
  );

  React.useEffect(() => {
    if (isLoading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveWorldId(entry.target.id);
          }
        }
      },
      { rootMargin: '-35% 0px -50% 0px', threshold: 0.05 },
    );

    for (const world of worlds) {
      const el = worldRefs.current[world.id];
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [isLoading, worlds]);

  const handleJumpToWorld = React.useCallback((worldId: string) => {
    const el = worldRefs.current[worldId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveWorldId(worldId);
    }
  }, []);

  const currentLevelNumber = user?.currentLevel ?? 1;

  const handleJumpToCurrentLevel = React.useCallback(() => {
    const el = nodeRefs.current[currentLevelNumber];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => el.focus({ preventScroll: true }), 320);
    }
  }, [currentLevelNumber]);

  const handleArrowMove = React.useCallback((currentNumber: number, direction: 'prev' | 'next') => {
    const delta = direction === 'next' ? 1 : -1;
    const targetNumber = Math.max(1, Math.min(100, currentNumber + delta));
    const targetButton = nodeRefs.current[targetNumber];
    if (targetButton) {
      targetButton.focus();
      targetButton.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  const registerNodeRef = React.useCallback((levelNumber: number, el: HTMLButtonElement | null) => {
    nodeRefs.current[levelNumber] = el;
  }, []);

  const openModalForLevel = React.useCallback(
    (levelNumber: number) => {
      if (isDemoMode) {
        openDemoModal(levelNumber);
      } else {
        setAuthSelectedLevelNumber(levelNumber);
      }
    },
    [isDemoMode, openDemoModal],
  );

  const closeModal = React.useCallback(() => {
    if (isDemoMode) {
      closeDemoModal();
    } else {
      setAuthSelectedLevelNumber(null);
    }
  }, [isDemoMode, closeDemoModal]);

  const selectedWorld = React.useMemo(
    () => worlds.find((w) => w.id === selectedLevel?.worldId),
    [worlds, selectedLevel?.worldId],
  );

  const activeLaunchPlatforms = React.useMemo(() => {
    let hasActiveLc = pendingLaunchRef.current.lc;
    let hasSyncableLc = pendingLaunchRef.current.lc;
    let hasActiveCf = pendingLaunchRef.current.cf;
    if (!isDemoMode) {
      for (const lv of levels) {
        if (lv.status === LevelStatus.LOCKED) continue;
        for (const p of lv.problems) {
          if (p.platform === Platform.LEETCODE) {
            const isPlatformVerified =
              p.verificationStatus === CompletionVerificationStatus.PLATFORM_VERIFIED ||
              p.challengeState === ProblemChallengeState.PLATFORM_VERIFIED;
            const isLegacyUserConfirmed =
              p.verificationStatus === CompletionVerificationStatus.USER_CONFIRMED ||
              p.challengeState === ProblemChallengeState.USER_CONFIRMED;
            if (!isPlatformVerified) {
              hasSyncableLc = true;
            }
            if (
              (!p.isCompleted && p.challengeState === ProblemChallengeState.CHALLENGE_ACTIVE) ||
              isLegacyUserConfirmed
            ) {
              hasActiveLc = true;
            }
          } else if (
            p.platform === Platform.CODEFORCES &&
            !p.isCompleted &&
            p.challengeState === ProblemChallengeState.CHALLENGE_ACTIVE
          ) {
            hasActiveCf = true;
          }
        }
      }
    }
    return { hasActiveLc, hasSyncableLc, hasActiveCf };
  }, [isDemoMode, levels]);

  const syncCodeforcesMutate = syncCodeforcesMutation.mutateAsync;
  const syncLeetCodeMutate = syncLeetCodeMutation.mutateAsync;

  const runAutoSync = React.useCallback(
    (opts: { syncLc: boolean; syncCf: boolean; ignoreCooldown?: boolean }) => {
      if (isDemoMode || !user || autoSyncBusyRef.current) return;
      if (!opts.syncLc && !opts.syncCf) return;

      const nowMs = Date.now();
      if (!opts.ignoreCooldown && nowMs - lastAutoSyncAtRef.current < 12_000) return;

      lastAutoSyncAtRef.current = nowMs;
      autoSyncBusyRef.current = true;

      const tasks: Array<{ platform: Platform; promise: Promise<{ matchedCompletions: number }> }> =
        [];
      if (opts.syncLc) {
        tasks.push({ platform: Platform.LEETCODE, promise: syncLeetCodeMutate() });
      }
      if (opts.syncCf) {
        tasks.push({ platform: Platform.CODEFORCES, promise: syncCodeforcesMutate() });
      }

      void Promise.allSettled(tasks.map((t) => t.promise))
        .then((results) => {
          let totalMatched = 0;
          const failureMessages: string[] = [];

          results.forEach((res, idx) => {
            if (res.status === 'fulfilled') {
              totalMatched += res.value.matchedCompletions;
              if (tasks[idx]?.platform === Platform.LEETCODE) {
                pendingLaunchRef.current.lc = false;
              } else if (tasks[idx]?.platform === Platform.CODEFORCES) {
                pendingLaunchRef.current.cf = false;
              }
            } else {
              const msg =
                res.reason instanceof Error ? res.reason.message : 'Unable to sync right now.';
              failureMessages.push(msg);
            }
          });

          if (totalMatched > 0) {
            setAutoSyncWarning(null);
            setAutoSyncNotice(
              `Synced ${totalMatched} new verified submission${totalMatched === 1 ? '' : 's'} automatically!`,
            );
          } else if (failureMessages.length > 0) {
            setAutoSyncWarning(failureMessages[0] ?? null);
          }
        })
        .finally(() => {
          autoSyncBusyRef.current = false;
        });
    },
    [isDemoMode, syncCodeforcesMutate, syncLeetCodeMutate, user],
  );

  React.useEffect(() => {
    if (isDemoMode || !user || authData.isLoading) return;
    if (levels.length === 0) return;

    const syncLcOnce =
      hasLinkedLeetCode &&
      activeLaunchPlatforms.hasActiveLc &&
      !pendingLaunchRef.current.lc &&
      !initialSyncedRef.current.lc;
    const syncCfOnce =
      hasLinkedCodeforces &&
      activeLaunchPlatforms.hasActiveCf &&
      !pendingLaunchRef.current.cf &&
      !initialSyncedRef.current.cf;

    if (!syncLcOnce && !syncCfOnce) return;
    if (syncLcOnce) initialSyncedRef.current.lc = true;
    if (syncCfOnce) initialSyncedRef.current.cf = true;

    runAutoSync({ syncLc: syncLcOnce, syncCf: syncCfOnce, ignoreCooldown: true });
  }, [
    activeLaunchPlatforms.hasActiveCf,
    activeLaunchPlatforms.hasActiveLc,
    authData.isLoading,
    hasLinkedCodeforces,
    hasLinkedLeetCode,
    isDemoMode,
    levels.length,
    runAutoSync,
    user,
  ]);

  React.useEffect(() => {
    if (isDemoMode || !user) return;
    if (!hasLinkedLeetCode && !hasLinkedCodeforces) return;

    const handleReturn = () => {
      if (document.visibilityState === 'hidden') return;
      const syncLc =
        hasLinkedLeetCode && (activeLaunchPlatforms.hasSyncableLc || pendingLaunchRef.current.lc);
      const syncCf =
        hasLinkedCodeforces && (activeLaunchPlatforms.hasActiveCf || pendingLaunchRef.current.cf);
      runAutoSync({ syncLc, syncCf });
    };

    window.addEventListener('focus', handleReturn);
    document.addEventListener('visibilitychange', handleReturn);
    return () => {
      window.removeEventListener('focus', handleReturn);
      document.removeEventListener('visibilitychange', handleReturn);
    };
  }, [
    activeLaunchPlatforms.hasActiveCf,
    activeLaunchPlatforms.hasSyncableLc,
    hasLinkedCodeforces,
    hasLinkedLeetCode,
    isDemoMode,
    runAutoSync,
    user,
  ]);

  if (!isDemoMode && authData.isError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <AlertCircle className="h-8 w-8 text-[var(--action-destructive)]" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Could Not Load Your Game Progression
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Unable to retrieve your progression data from the backend server.
              </p>
            </div>
            <Button onClick={() => void authData.refetch()}>Retry</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <WorldNavBar
        worlds={worlds}
        summaries={worldSummaries}
        activeWorldId={activeWorldId}
        currentLevelNumber={currentLevelNumber}
        mapDirection={mapDirection}
        onToggleMapDirection={() =>
          setMapDirection(mapDirection === 'top-to-bottom' ? 'bottom-to-top' : 'top-to-bottom')
        }
        onJumpToWorld={handleJumpToWorld}
        onJumpToCurrentLevel={handleJumpToCurrentLevel}
      />

      <div className="mx-auto max-w-6xl space-y-6 px-4 pt-5 sm:px-6">
        <div className="map-grid-surface relative overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)] sm:p-6">
          <svg
            viewBox="0 0 800 220"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full text-[var(--action-primary)]/10 dark:text-[var(--action-primary)]/12"
          >
            <g fill="none" stroke="currentColor" strokeWidth="1.5">
              <ellipse cx="690" cy="40" rx="190" ry="95" />
              <ellipse cx="690" cy="40" rx="135" ry="65" />
              <ellipse cx="690" cy="40" rx="80" ry="36" />
              <path d="M -20 190 Q 190 120 420 185 T 840 160" />
            </g>
          </svg>

          <div className="relative z-10 space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3.5">
                {user ? (
                  <AvatarEmblem
                    avatarId={user.avatar}
                    avatarUrl={(user as UserProfile).avatarUrl ?? null}
                    alt={`${user.username} avatar`}
                    size="md"
                  />
                ) : null}
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                      Coding Adventure Saga Map
                    </h1>
                    <Badge variant={isDemoMode ? 'accent' : 'info'}>
                      {isDemoMode
                        ? 'Demo Sandbox'
                        : (authData.xpSummary?.currentTierName ??
                          (user as UserProfile | null)?.xpTier?.currentTierName ??
                          user?.rankTitle ??
                          'Adventurer')}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] sm:text-sm">
                    {isDemoMode
                      ? 'Interactive expedition sandbox across 5 coding worlds. Select any unlocked waypoint to inspect its 6 challenges.'
                      : `Signed in as @${user?.username ?? 'adventurer'}. Select any unlocked waypoint below to solve and verify problems automatically.`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="grid grid-cols-4 gap-2 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/90 px-3.5 py-2.5 text-center backdrop-blur-xs sm:gap-4">
                  <div>
                    <p className="text-[11px] font-medium text-[var(--text-muted)]">Campaign</p>
                    <p className="font-display text-sm font-bold tabular-nums text-[var(--text-primary)]">
                      {user?.completedLevels ?? 0}/100
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[var(--text-muted)]">Stars</p>
                    <p className="inline-flex items-center gap-1 font-display text-sm font-bold tabular-nums text-[var(--text-primary)]">
                      <Star
                        className="h-3.5 w-3.5 fill-amber-400 text-amber-500"
                        aria-hidden="true"
                      />
                      <span>
                        {totalStarsEarned}/{maxTotalStars}
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[var(--text-muted)]">Score</p>
                    <p className="inline-flex items-center gap-1 font-display text-sm font-bold tabular-nums text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{user?.totalXP ?? 0} XP</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[var(--text-muted)]">Streak</p>
                    <p className="inline-flex items-center gap-1 font-display text-sm font-bold tabular-nums text-[var(--text-primary)]">
                      <Flame className="h-3.5 w-3.5 text-orange-500" aria-hidden="true" />
                      <span>{authData.streakSummary?.currentStreak ?? user?.streakDays ?? 0}d</span>
                    </p>
                  </div>
                </div>

                {isDemoMode ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={resetDemoProgression}
                    title="Reset demo progression back to Level 6"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset Demo</span>
                  </Button>
                ) : null}

                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => openModalForLevel(currentLevelNumber)}
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Play Lv. {currentLevelNumber}</span>
                </Button>
              </div>
            </div>

            {worldSummaries.length > 0 ? (
              <WorldOverviewStrip
                worlds={worlds}
                summaries={worldSummaries}
                activeWorldId={activeWorldId}
                currentLevelNumber={currentLevelNumber}
                onSelectWorld={handleJumpToWorld}
              />
            ) : null}

            {!isDemoMode && user ? (
              <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-3.5 sm:grid-cols-2">
                {(() => {
                  const tier =
                    authData.xpSummary ??
                    (user as UserProfile).xpTier ??
                    computeXPTierProgress(user.totalXP);
                  return (
                    <div className="flex flex-col justify-between gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/90 px-3.5 py-2.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[var(--text-primary)]">
                          Tier: {tier.currentTierName}
                        </span>
                        <span className="text-[var(--text-secondary)] tabular-nums">
                          {tier.nextTierName
                            ? `${tier.xpNeededForNextTier} XP to ${tier.nextTierName}`
                            : 'Max Tier Reached'}
                        </span>
                      </div>
                      <ProgressBar
                        value={tier.tierProgressPercent}
                        max={100}
                        label="XP Tier Progress"
                        size="sm"
                        tone="primary"
                      />
                    </div>
                  );
                })()}

                {authData.dailyGoal ? (
                  <Link
                    to="/activity"
                    className="flex flex-col justify-between gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/90 px-3.5 py-2.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)]"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                        <Target className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                        <span>
                          Today&apos;s goal: {authData.dailyGoal.completedToday} /{' '}
                          {authData.dailyGoal.target} problems completed
                        </span>
                      </span>
                      <Badge variant={authData.dailyGoal.goalCompleted ? 'success' : 'neutral'}>
                        {authData.dailyGoal.goalCompleted ? 'Complete' : 'In Progress'}
                      </Badge>
                    </div>
                    <ProgressBar
                      value={Math.min(authData.dailyGoal.completedToday, authData.dailyGoal.target)}
                      max={authData.dailyGoal.target}
                      label="Daily coding goal progress"
                      size="sm"
                      tone="accent"
                    />
                  </Link>
                ) : null}
              </div>
            ) : null}

            {!isDemoMode &&
            ((user as UserProfile | null)?.gameCompletedAt ||
              (user?.completedLevels ?? 0) >= 100) ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-amber-500/40 bg-[var(--status-warning-bg)] px-4 py-3 text-sm">
                <div className="flex items-center gap-2.5 font-bold text-[var(--text-primary)]">
                  <Crown className="h-5 w-5 text-amber-500" aria-hidden="true" />
                  <span>
                    Victory! All 100 CodeCrush levels mastered. Revisit any node below anytime.
                  </span>
                </div>
                <Link to="/achievements">
                  <Button size="sm" variant="secondary">
                    View Achievements
                  </Button>
                </Link>
              </div>
            ) : null}
          </div>
        </div>

        {autoSyncNotice && !isDemoMode ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-sm"
          >
            <div className="flex items-center gap-2.5 font-semibold text-[var(--text-primary)]">
              <Sparkles className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" />
              <span>{autoSyncNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setAutoSyncNotice(null)}
              aria-label="Dismiss sync notification"
              className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-black/10 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {autoSyncWarning && !isDemoMode ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-amber-500/40 bg-[var(--status-warning-bg)] px-4 py-3 text-sm"
          >
            <div className="flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)] sm:text-sm">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-[var(--status-warning)]"
                aria-hidden="true"
              />
              <span>{autoSyncWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setAutoSyncWarning(null)}
              aria-label="Dismiss sync warning"
              className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-black/10 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {isDemoMode && lastUnlockedLevelNumber ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-sm"
          >
            <div className="flex items-center gap-2.5 font-semibold text-[var(--text-primary)]">
              <Sparkles className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" />
              <span>
                Level {lastUnlockedLevelNumber} unlocked in demo mode. Click it on the path to
                continue.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => openModalForLevel(lastUnlockedLevelNumber)}>
                Open Lv. {lastUnlockedLevelNumber}
              </Button>
              <button
                type="button"
                onClick={clearLastUnlockedBanner}
                aria-label="Dismiss unlock banner"
                className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-black/10 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {isLoading ? (
          <div className="space-y-6" aria-label="Loading adventure map">
            <Skeleton className="h-32 w-full rounded-[var(--radius-xl)]" />
            <div className="space-y-6 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-8">
              <div className="flex justify-center">
                <Skeleton className="h-18 w-18 rounded-full" />
              </div>
              <div className="flex justify-start pl-16">
                <Skeleton className="h-18 w-18 rounded-full" />
              </div>
              <div className="flex justify-end pr-16">
                <Skeleton className="h-18 w-18 rounded-full" />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {orderedWorlds.map((world) => {
              const originalIndex = worlds.findIndex((w) => w.id === world.id);
              const worldLevels = levels.filter((lv) => lv.worldId === world.id);
              const summary = worldSummaries[originalIndex];
              if (!summary) return null;

              return (
                <WorldSection
                  key={world.id}
                  world={world}
                  worldIndex={originalIndex}
                  levels={worldLevels}
                  summary={summary}
                  direction={mapDirection}
                  reducedMotion={reducedMotion}
                  showLockedHints={showLockedHints}
                  onSelectLevel={(lv: Level) => openModalForLevel(lv.levelNumber)}
                  onArrowMove={handleArrowMove}
                  registerNodeRef={registerNodeRef}
                  sectionRef={(el) => {
                    worldRefs.current[world.id] = el;
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      <LevelDetailsModal
        level={selectedLevel}
        world={selectedWorld}
        open={Boolean(selectedLevel)}
        isDemoMode={isDemoMode}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
        onSimulateSolveProblem={solveProblemDemo}
        onSimulateCompleteLevel={(lvNum) => completeLevelDemo(lvNum, 3)}
        onOpenNextLevel={(nextNum) => openModalForLevel(nextNum)}
        onLaunchProblem={async (levelId, problemId) => {
          const targetProblem = levels
            .find((lv) => lv.id === levelId)
            ?.problems.find((p) => p.id === problemId);
          if (targetProblem?.platform === Platform.LEETCODE) {
            pendingLaunchRef.current.lc = true;
            lastAutoSyncAtRef.current = 0;
          } else if (targetProblem?.platform === Platform.CODEFORCES) {
            pendingLaunchRef.current.cf = true;
            lastAutoSyncAtRef.current = 0;
          }
          return createLaunchMutation.mutateAsync({ levelId, problemId });
        }}
        onSyncCodeforces={() => syncCodeforcesMutation.mutateAsync()}
        isSyncingCodeforces={syncCodeforcesMutation.isPending}
        hasLinkedCodeforces={hasLinkedCodeforces}
        onSyncLeetCode={() => syncLeetCodeMutation.mutateAsync()}
        isSyncingLeetCode={syncLeetCodeMutation.isPending}
        hasLinkedLeetCode={hasLinkedLeetCode}
        onQuickConnectLeetCode={async (username) => {
          const res = await connectLeetCodeMutation.mutateAsync(username);
          if (activeLaunchPlatforms.hasSyncableLc || pendingLaunchRef.current.lc) {
            runAutoSync({ syncLc: true, syncCf: false, ignoreCooldown: true });
          }
          return res;
        }}
        onQuickConnectCodeforces={async (handle) => {
          const res = await connectCodeforcesMutation.mutateAsync(handle);
          if (activeLaunchPlatforms.hasActiveCf || pendingLaunchRef.current.cf) {
            runAutoSync({ syncLc: false, syncCf: true, ignoreCooldown: true });
          }
          return res;
        }}
      />

      {!isDemoMode ? (
        <LevelCompletionCelebrationModal
          notification={authData.pendingCelebrations[0] ?? null}
          reducedMotion={reducedMotion}
          onDismiss={(notificationId) => dismissNotificationMutation.mutate(notificationId)}
          onOpenNextLevel={(nextNum, notificationId) => {
            dismissNotificationMutation.mutate(notificationId);
            openModalForLevel(nextNum);
          }}
        />
      ) : null}
    </div>
  );
}
