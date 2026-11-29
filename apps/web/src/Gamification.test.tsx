import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AchievementCategory,
  CANONICAL_WORLDS,
  DEFAULT_GAMIFICATION_CONFIG,
  LevelStatus,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  ReconciliationDiscrepancyStatus,
  UserRole,
  XPTransactionType,
  computeAllWorldProgress,
  deriveAuthenticatedLevels,
  type AchievementItem,
  type AchievementsResponse,
  type ActivityOverviewResponse,
  type AuthenticatedProgressionResponse,
  type DailyGoalResponse,
  type GamificationConfigSummary,
  type PaginatedResponse,
  type PlatformAccountsResponse,
  type ProgressionDiscrepancyEntry,
  type RewardsSummaryResponse,
  type StreakSummary,
  type UserProfile,
  type UserReconciliationReport,
  type XPTransactionEntry,
} from '@codecrush/shared';
import { AppRoutes } from './App';
import { useAuthStore } from './features/auth/store/authStore';
import { useDemoGameStore } from './features/demo/store/demoGameStore';

function renderAppAt(initialRoute: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function makePlayerProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'user-ada-1',
    username: 'ada_lovelace',
    email: 'ada@codecrush.dev',
    role: UserRole.USER,
    displayName: 'Ada Lovelace',
    avatar: 'compass-fox',
    avatarUrl: null,
    bio: null,
    totalXP: 295,
    currentLevel: 2,
    completedLevels: 1,
    problemsSolved: 8,
    currentWorldId: 'world-1',
    currentWorldName: 'Beginner Valley',
    progressPercentage: 1,
    streakDays: 4,
    timezone: 'Asia/Kolkata',
    dailyGoalTarget: 2,
    gameCompletedAt: null,
    rankTitle: 'Explorer',
    xpTier: {
      totalXP: 295,
      currentTierName: 'Explorer',
      currentTierMinXP: 250,
      nextTierName: 'Challenger',
      nextTierMinXP: 750,
      xpIntoCurrentTier: 45,
      xpNeededForNextTier: 455,
      tierProgressPercent: 9,
    },
    createdAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

function makePlatformAccounts(): PlatformAccountsResponse {
  return {
    accounts: [],
    leetcode: {
      id: null,
      platform: Platform.LEETCODE,
      platformUsername: null,
      normalizedUsername: null,
      connectionStatus: PlatformConnectionStatus.NOT_CONNECTED,
      profileUrl: null,
      displayName: null,
      avatarUrl: null,
      currentRating: null,
      maximumRating: null,
      currentRank: null,
      maximumRank: null,
      lastOnlineAt: null,
      lastProfileSyncAt: null,
      lastSyncStatus: PlatformSyncStatus.NEVER_SYNCED,
      lastSuccessfulApiAt: null,
      lastFailedApiAt: null,
      lastErrorCategory: null,
      lastErrorMessage: null,
      contestCount: 0,
    },
    codeforces: {
      id: null,
      platform: Platform.CODEFORCES,
      platformUsername: null,
      normalizedUsername: null,
      connectionStatus: PlatformConnectionStatus.NOT_CONNECTED,
      profileUrl: null,
      displayName: null,
      avatarUrl: null,
      currentRating: null,
      maximumRating: null,
      currentRank: null,
      maximumRank: null,
      lastOnlineAt: null,
      lastProfileSyncAt: null,
      lastSyncStatus: PlatformSyncStatus.NEVER_SYNCED,
      lastSuccessfulApiAt: null,
      lastFailedApiAt: null,
      lastErrorCategory: null,
      lastErrorMessage: null,
      contestCount: 0,
    },
  };
}

function makeGamificationFixtures(profile: UserProfile) {
  const completedProblemIds = [
    'w1-l1-p1',
    'w1-l1-p2',
    'w1-l1-p3',
    'w1-l1-p4',
    'w1-l1-p5',
    'w1-l1-p6',
    'w1-l2-p1',
    'w1-l2-p2',
  ];

  const levels = deriveAuthenticatedLevels({
    currentLevel: profile.currentLevel,
    levelProgress: [
      { levelId: 'level-1', status: LevelStatus.COMPLETED, stars: 3 },
      { levelId: 'level-2', status: LevelStatus.IN_PROGRESS, stars: 1 },
    ],
    completedProblemIds,
  });

  const streakSummary: StreakSummary = {
    currentStreak: 4,
    longestStreak: 6,
    lastActivityDate: '2026-11-29',
    timezone: profile.timezone ?? 'Asia/Kolkata',
    todayLocalDate: '2026-11-29',
    isTodayActive: true,
    nextMilestoneDays: 7,
    nextMilestoneBonusXP: 40,
  };

  const dailyGoal: DailyGoalResponse = {
    target: profile.dailyGoalTarget ?? 2,
    allowedTargets: [1, 2, 3, 5],
    completedToday: 1,
    goalCompleted: false,
    timezone: profile.timezone ?? 'Asia/Kolkata',
    todayLocalDate: '2026-11-29',
    bonusXP: 5,
  };

  const progression: AuthenticatedProgressionResponse = {
    user: profile,
    worlds: [...CANONICAL_WORLDS],
    levels,
    worldSummaries: computeAllWorldProgress(levels, CANONICAL_WORLDS),
    totalStarsEarned: 4,
    maxTotalStars: 300,
    xpSummary: profile.xpTier,
    streakSummary,
    dailyGoal,
    pendingCelebrations: [
      {
        id: 'notif-1',
        eventKey: 'level-complete:user-ada-1:level-1',
        levelId: 'level-1',
        levelNumber: 1,
        starsEarned: 3,
        xpAwarded: 295,
        levelBonusXP: 25,
        unlockedNextLevelNumber: 2,
        unlockedAchievements: [
          { code: 'FIRST_STEPS', name: 'First Steps', rewardXP: 10 },
          { code: 'LEVEL_EXPLORER', name: 'Level Explorer', rewardXP: 25 },
        ],
        isGameCompleted: false,
        createdAt: '2026-11-29T08:00:00.000Z',
      },
    ],
  };

  const achievements: AchievementItem[] = [
    {
      id: 'ach-1',
      code: 'FIRST_STEPS',
      name: 'First Steps',
      description: 'Complete your first eligible coding problem on CodeCrush.',
      iconKey: 'sparkles',
      category: AchievementCategory.PROBLEMS,
      targetValue: 1,
      progress: 1,
      rewardXP: 10,
      isUnlocked: true,
      unlockedAt: '2026-11-29T07:00:00.000Z',
      revokedAt: null,
      isActive: true,
      displayOrder: 1,
    },
    {
      id: 'ach-2',
      code: 'TEN_SOLVES',
      name: 'Ten Solves',
      description: 'Complete 10 unique coding problems across any level.',
      iconKey: 'target',
      category: AchievementCategory.PROBLEMS,
      targetValue: 10,
      progress: 8,
      rewardXP: 25,
      isUnlocked: false,
      unlockedAt: null,
      revokedAt: null,
      isActive: true,
      displayOrder: 2,
    },
  ];

  const achievementsResponse: AchievementsResponse = {
    achievements,
    unlockedCount: 1,
    totalCount: 2,
    totalAchievementXP: 10,
  };

  const ledgerEntries: XPTransactionEntry[] = [
    {
      id: 'tx-1',
      userId: 'user-ada-1',
      amount: 25,
      transactionType: XPTransactionType.LEVEL_COMPLETION,
      idempotencyKey: 'level-complete:user-ada-1:level-1',
      description: 'Completed Level 1',
      sourceCompletionId: null,
      sourceLevelId: 'level-1',
      sourceAchievementId: null,
      reversedTransactionId: null,
      createdAt: '2026-11-29T08:00:00.000Z',
    },
    {
      id: 'tx-2',
      userId: 'user-ada-1',
      amount: 10,
      transactionType: XPTransactionType.PROBLEM_COMPLETION,
      idempotencyKey: 'problem:user-ada-1:w1-l1-p1',
      description: 'Solved Problem One (EASY)',
      sourceCompletionId: 'comp-1',
      sourceLevelId: 'level-1',
      sourceAchievementId: null,
      reversedTransactionId: null,
      createdAt: '2026-11-29T07:30:00.000Z',
    },
  ];

  const rewardsSummary: RewardsSummaryResponse = {
    totalXP: 295,
    tier: profile.xpTier!,
    breakdown: [
      {
        transactionType: XPTransactionType.PROBLEM_COMPLETION,
        totalAmount: 200,
        transactionCount: 8,
      },
      { transactionType: XPTransactionType.LEVEL_COMPLETION, totalAmount: 25, transactionCount: 1 },
    ],
    recentTransactions: ledgerEntries,
    dailyGoal,
  };

  const recentCalendar = [
    {
      activityDate: '2026-11-29',
      completedProblems: 1,
      xpEarned: 45,
      goalTarget: 2,
      goalCompleted: false,
    },
    {
      activityDate: '2026-11-28',
      completedProblems: 2,
      xpEarned: 60,
      goalTarget: 2,
      goalCompleted: true,
    },
  ];

  const activityOverview: ActivityOverviewResponse = {
    streak: streakSummary,
    dailyGoal,
    calendar: recentCalendar,
    recentDays: recentCalendar,
  };

  return {
    progression,
    streakSummary,
    dailyGoal,
    achievements,
    achievementsResponse,
    ledgerEntries,
    rewardsSummary,
    activityOverview,
  };
}

describe('Phase 6 Frontend Gamification Views & Flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useDemoGameStore.getState().resetDemoProgression();
    useAuthStore.getState().clearSession();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders GameMapPage HUD, Level 2 partial stars, celebration modal with dismiss, Victory banner, and preserves /demo isolation', async () => {
    const profile = makePlayerProfile({
      gameCompletedAt: '2026-11-29T09:00:00.000Z',
    });
    const fixtures = makeGamificationFixtures(profile);
    useAuthStore.getState().setSession({ accessToken: 'tok-p6', user: profile });

    const dismissedCalls: string[] = [];

    const fetchSpy = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const href = String(url);
      if (href.includes('/api/v1/progression/me')) {
        return new Response(JSON.stringify(fixtures.progression), { status: 200 });
      }
      if (
        href.includes('/api/v1/gamification/notifications/notif-1/dismiss') &&
        init?.method === 'POST'
      ) {
        dismissedCalls.push(href);
        return new Response(JSON.stringify({ dismissed: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchSpy);

    renderAppAt('/map');

    // Celebration modal renders automatically from pendingCelebrations
    expect(await screen.findByText(/LEVEL COMPLETED!/i)).toBeInTheDocument();
    expect(screen.getByText(/LEVEL 2 UNLOCKED!/i)).toBeInTheDocument();
    expect(screen.getByText(/First Steps/i)).toBeInTheDocument();

    // Dismiss button triggers server dismiss endpoint
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));
    await waitFor(() => expect(dismissedCalls).toHaveLength(1));

    // Player HUD displays XP, Explorer tier, streak, and today's goal
    expect(screen.getAllByText(/295\s*XP/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Explorer/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/4d/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/1 \/ 2/i).length).toBeGreaterThanOrEqual(1);

    // Victory banner renders when gameCompletedAt is set
    expect(screen.getByText(/Victory! All 100 CodeCrush levels mastered/i)).toBeInTheDocument();

    // Level 1 (completed 3 stars) and Level 2 (current partial 1-star progress) accessible labels
    expect(
      screen.getByRole('button', { name: /Level 1,.*status completed, 3 of 3 stars/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Level 2,.*1 of 3 stars/i })).toBeInTheDocument();

    // /demo must stay isolated without triggering authenticated gamification endpoints
    cleanup();
    const demoFetchCalls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        demoFetchCalls.push(String(url));
        return new Response(JSON.stringify({ worlds: [], levels: [] }), { status: 200 });
      }),
    );
    renderAppAt('/demo');
    await waitFor(() => {
      expect(screen.getAllByText(/Demo Sandbox/i).length).toBeGreaterThanOrEqual(1);
    });
    expect(demoFetchCalls.some((u) => u.includes('/api/v1/gamification'))).toBe(false);
  });

  it('supports ProfilePage gamification tabs and /rewards, /achievements, /activity pages', async () => {
    const profile = makePlayerProfile();
    const fixtures = makeGamificationFixtures(profile);
    useAuthStore.getState().setSession({ accessToken: 'tok-p6', user: profile });

    const requestedUrls: string[] = [];
    const goalUpdates: number[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        requestedUrls.push(href);
        if (href.endsWith('/api/v1/users/me')) {
          return new Response(JSON.stringify(profile), { status: 200 });
        }
        if (href.includes('/api/v1/progression/me')) {
          return new Response(JSON.stringify(fixtures.progression), { status: 200 });
        }
        if (href.includes('/api/v1/gamification/rewards/summary')) {
          return new Response(JSON.stringify(fixtures.rewardsSummary), { status: 200 });
        }
        if (href.includes('/api/v1/gamification/rewards/ledger')) {
          const isLevelFilter = href.includes(
            `transactionType=${XPTransactionType.LEVEL_COMPLETION}`,
          );
          const items = isLevelFilter
            ? fixtures.ledgerEntries.filter(
                (t) => t.transactionType === XPTransactionType.LEVEL_COMPLETION,
              )
            : fixtures.ledgerEntries;
          const res: PaginatedResponse<XPTransactionEntry> = {
            items,
            total: items.length,
            page: 1,
            pageSize: 20,
            totalPages: 1,
          };
          return new Response(JSON.stringify(res), { status: 200 });
        }
        if (href.includes('/api/v1/gamification/achievements')) {
          return new Response(JSON.stringify(fixtures.achievementsResponse), { status: 200 });
        }
        if (href.includes('/api/v1/gamification/activity')) {
          return new Response(JSON.stringify(fixtures.activityOverview), { status: 200 });
        }
        if (href.includes('/api/v1/gamification/daily-goal') && init?.method === 'PATCH') {
          const body = JSON.parse(String(init.body)) as { dailyGoalTarget: number };
          goalUpdates.push(body.dailyGoalTarget);
          return new Response(
            JSON.stringify({ ...fixtures.dailyGoal, target: body.dailyGoalTarget }),
            { status: 200 },
          );
        }
        if (href.includes('/api/v1/gamification/timezone') && init?.method === 'PATCH') {
          return new Response(
            JSON.stringify({ ...fixtures.streakSummary, timezone: 'America/New_York' }),
            { status: 200 },
          );
        }
        if (href.includes('/api/v1/platforms/accounts')) {
          return new Response(JSON.stringify(makePlatformAccounts()), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    // 1. /profile tabs
    renderAppAt('/profile');
    expect(await screen.findByText('ada@codecrush.dev')).toBeInTheDocument();
    expect(screen.getAllByText('4d').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('radio', { name: 'Achievements' }));
    expect(await screen.findByText('First Steps')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Rewards' }));
    expect(await screen.findByText('Completed Level 1')).toBeInTheDocument();

    // 2. /rewards
    cleanup();
    renderAppAt('/rewards');
    expect(await screen.findByText(/Current Experience Tier: Explorer/i)).toBeInTheDocument();
    expect(screen.getByText('Solved Problem One (EASY)')).toBeInTheDocument();

    const filterTrigger = screen.getByRole('combobox', {
      name: /Filter XP transactions by source/i,
    });
    fireEvent.click(filterTrigger);
    fireEvent.click(await screen.findByRole('option', { name: /Level Completion Bonus/i }));
    await waitFor(() =>
      expect(requestedUrls.some((u) => u.includes('transactionType=LEVEL_COMPLETION'))).toBe(true),
    );

    // 3. /achievements
    cleanup();
    renderAppAt('/achievements');
    expect(await screen.findByText('1 / 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'In Progress' }));
    await waitFor(() => {
      expect(screen.queryByText('First Steps')).not.toBeInTheDocument();
      expect(screen.getByText('Ten Solves')).toBeInTheDocument();
    });

    // 4. /activity
    cleanup();
    renderAppAt('/activity');
    expect(await screen.findByText('4 days')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: '3 / day' }));
    await waitFor(() => expect(goalUpdates).toEqual([3]));
    expect(await screen.findByText(/Daily coding goal set to 3 problem/i)).toBeInTheDocument();
  });

  it('updates daily goal in SettingsPage and supports AdminGamificationPage config, error handling, achievements & discrepancy resolution', async () => {
    const playerProfile = makePlayerProfile();
    const adminProfile = makePlayerProfile({
      id: 'user-admin-1',
      username: 'gamemaster',
      email: 'admin@codecrush.dev',
      role: UserRole.ADMIN,
    });
    const fixtures = makeGamificationFixtures(playerProfile);

    let configState: GamificationConfigSummary = {
      ...DEFAULT_GAMIFICATION_CONFIG,
      updatedAt: '2026-11-29T00:00:00.000Z',
    };
    const discrepancies: ProgressionDiscrepancyEntry[] = [
      {
        id: 'disc-1',
        userId: 'user-ada-1',
        username: 'ada_lovelace',
        levelId: 'level-1',
        levelNumber: 1,
        completionId: 'comp-1',
        reason: 'Problem completion rejected after Level 2 already unlocked',
        status: ReconciliationDiscrepancyStatus.OPEN,
        resolvedById: null,
        resolvedAt: null,
        createdAt: '2026-11-29T08:00:00.000Z',
      },
    ];
    const reconciliationReport: UserReconciliationReport = {
      userId: 'user-ada-1',
      username: 'ada_lovelace',
      persistedTotalXP: 295,
      ledgerSumXP: 295,
      discrepancyXP: 0,
      completedProblemsCount: 8,
      completedLevelsCount: 1,
      currentLevel: 2,
      currentStreak: 4,
      longestStreak: 6,
      openDiscrepancies: discrepancies,
    };

    const settingsGoalUpdates: number[] = [];
    let resolvedDiscrepancyId: string | null = null;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        if (href.endsWith('/api/v1/users/me')) {
          const current = useAuthStore.getState().user ?? playerProfile;
          return new Response(JSON.stringify(current), { status: 200 });
        }
        if (href.includes('/api/v1/platforms/accounts')) {
          return new Response(JSON.stringify(makePlatformAccounts()), { status: 200 });
        }
        if (href.includes('/api/v1/extensions/installations')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (href.includes('/api/v1/gamification/daily-goal') && init?.method === 'PATCH') {
          const body = JSON.parse(String(init.body)) as { dailyGoalTarget: number };
          settingsGoalUpdates.push(body.dailyGoalTarget);
          return new Response(
            JSON.stringify({ ...fixtures.dailyGoal, target: body.dailyGoalTarget }),
            { status: 200 },
          );
        }
        if (href.includes('/api/v1/gamification/daily-goal')) {
          return new Response(JSON.stringify(fixtures.dailyGoal), { status: 200 });
        }
        if (href.includes('/api/v1/gamification/streaks')) {
          return new Response(JSON.stringify(fixtures.streakSummary), { status: 200 });
        }
        if (href.includes('/api/v1/admin/gamification/config') && init?.method === 'PATCH') {
          const body = JSON.parse(String(init.body)) as Partial<GamificationConfigSummary>;
          if ((body.easyProblemXP ?? 0) < 0) {
            return new Response(
              JSON.stringify({ message: 'XP rewards must be zero or positive.' }),
              { status: 400 },
            );
          }
          configState = { ...configState, ...body };
          return new Response(JSON.stringify(configState), { status: 200 });
        }
        if (href.includes('/api/v1/admin/gamification/config')) {
          return new Response(JSON.stringify(configState), { status: 200 });
        }
        if (href.includes('/api/v1/admin/gamification/achievements/') && init?.method === 'PATCH') {
          return new Response(JSON.stringify({ ...fixtures.achievements[0], isActive: false }), {
            status: 200,
          });
        }
        if (href.includes('/api/v1/admin/gamification/achievements')) {
          return new Response(JSON.stringify(fixtures.achievements), { status: 200 });
        }
        if (
          href.includes('/api/v1/admin/gamification/discrepancies/') &&
          href.endsWith('/resolve')
        ) {
          resolvedDiscrepancyId = 'disc-1';
          discrepancies.splice(0, discrepancies.length);
          return new Response(
            JSON.stringify({
              id: 'disc-1',
              status: ReconciliationDiscrepancyStatus.RESOLVED,
            }),
            { status: 200 },
          );
        }
        if (href.includes('/api/v1/admin/gamification/discrepancies')) {
          return new Response(JSON.stringify(discrepancies), { status: 200 });
        }
        if (href.includes('/api/v1/admin/gamification/users/')) {
          return new Response(JSON.stringify(reconciliationReport), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    // 1. SettingsPage daily goal
    useAuthStore.getState().setSession({ accessToken: 'tok-user', user: playerProfile });
    renderAppAt('/settings');
    const settingsGoalBtn = await screen.findByRole('radio', { name: '5 / day' });
    fireEvent.click(settingsGoalBtn);
    await waitFor(() => expect(settingsGoalUpdates).toEqual([5]));

    // 2. AdminGamificationPage config validation + save + discrepancy resolution
    cleanup();
    useAuthStore.getState().setSession({ accessToken: 'tok-admin', user: adminProfile });
    renderAppAt('/admin/gamification');

    const easyInput = await screen.findByLabelText(/Easy Problem XP/i);
    fireEvent.change(easyInput, { target: { value: '-10' } });
    fireEvent.submit(easyInput.closest('form')!);
    expect(await screen.findByText(/XP rewards must be zero or positive/i)).toBeInTheDocument();

    fireEvent.change(easyInput, { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Gamification Settings/i }));
    expect(
      await screen.findByText(/Gamification reward rules updated and logged to Admin Audit Logs/i),
    ).toBeInTheDocument();

    // Switch to Discrepancies & Audit tab and resolve open discrepancy
    fireEvent.click(screen.getByRole('radio', { name: 'Discrepancies & Audit' }));
    expect(await screen.findByText(/@ada_lovelace \| Level 1/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mark Resolved/i }));
    await waitFor(() => expect(resolvedDiscrepancyId).toBe('disc-1'));
  });
});
