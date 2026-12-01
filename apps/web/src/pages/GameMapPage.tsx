import * as React from 'react';
import { Link } from 'react-router';
import {
  AlertCircle,
  Crown,
  Flame,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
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
import { WorldSection } from '@/features/map/components/WorldSection';
import {
  useConnectCodeforcesMutation,
  useConnectLeetCodeMutation,
  usePlatformAccountsQuery,
} from '@/features/platforms/hooks/usePlatformAccounts';
import { useSettingsStore } from '@/features/settings/store/settingsStore';
import {
  useConfirmWebLeetCodeMutation,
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
  const confirmWebLeetCodeMutation = useConfirmWebLeetCodeMutation();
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
    let hasActiveCf = pendingLaunchRef.current.cf;
    if (!isDemoMode) {
      for (const lv of levels) {
        for (const p of lv.problems) {
          if (!p.isCompleted && p.challengeState === ProblemChallengeState.CHALLENGE_ACTIVE) {
            if (p.platform === Platform.LEETCODE) hasActiveLc = true;
            else if (p.platform === Platform.CODEFORCES) hasActiveCf = true;
          }
        }
      }
    }
    return { hasActiveLc, hasActiveCf };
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
        hasLinkedLeetCode && (activeLaunchPlatforms.hasActiveLc || pendingLaunchRef.current.lc);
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
    activeLaunchPlatforms.hasActiveLc,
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
        isDemoMode={isDemoMode}
        onJumpToWorld={handleJumpToWorld}
        onJumpToCurrentLevel={handleJumpToCurrentLevel}
      />

      <div className="mx-auto max-w-5xl space-y-6 px-4 pt-6 sm:px-6">
        <div className="space-y-4 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
                  <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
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
                    ? 'Local demo simulation across 100 levels. Click any unlocked node to inspect its 6 coding challenges.'
                    : `Signed in as @${user?.username ?? 'adventurer'}. Progress across all 100 levels persists to your PostgreSQL account.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-44 space-y-1.5">
                <ProgressBar
                  value={user?.completedLevels ?? 0}
                  max={100}
                  label="Campaign Levels"
                  showValueLabel
                  size="sm"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1">
                    <Star
                      className="h-3.5 w-3.5 fill-amber-400 text-amber-500"
                      aria-hidden="true"
                    />
                    <span className="tabular-nums">
                      {totalStarsEarned}/{maxTotalStars} Stars
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Zap className="h-3.5 w-3.5 text-[var(--action-primary)]" aria-hidden="true" />
                    <span className="tabular-nums">{user?.totalXP ?? 0} XP</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Flame className="h-3.5 w-3.5 text-orange-500" aria-hidden="true" />
                    <span className="tabular-nums">
                      {authData.streakSummary?.currentStreak ?? user?.streakDays ?? 0}d
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Trophy className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                    <span className="tabular-nums">Lv. {currentLevelNumber}</span>
                  </span>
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
            </div>
          </div>

          {!isDemoMode && user ? (
            <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-3.5 sm:grid-cols-2">
              {(() => {
                const tier =
                  authData.xpSummary ??
                  (user as UserProfile).xpTier ??
                  computeXPTierProgress(user.totalXP);
                return (
                  <div className="flex flex-col justify-between gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-[var(--text-primary)]">
                        Tier: {tier.currentTierName}
                      </span>
                      <span className="text-[var(--text-secondary)]">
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
                  className="flex flex-col justify-between gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2.5 transition-colors hover:bg-[var(--surface-muted)]"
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
          ((user as UserProfile | null)?.gameCompletedAt || (user?.completedLevels ?? 0) >= 100) ? (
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

      <div className="fixed bottom-20 right-4 z-30 md:bottom-6 md:right-6">
        <Button
          size="md"
          variant="accent"
          onClick={handleJumpToCurrentLevel}
          className="shadow-[var(--shadow-float)]"
        >
          <Target className="h-4 w-4" aria-hidden="true" />
          <span>Lv. {currentLevelNumber}</span>
        </Button>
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
        onConfirmLeetCode={(launchId) => confirmWebLeetCodeMutation.mutateAsync(launchId)}
        onQuickConnectLeetCode={async (username) => {
          const res = await connectLeetCodeMutation.mutateAsync(username);
          if (activeLaunchPlatforms.hasActiveLc || pendingLaunchRef.current.lc) {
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
