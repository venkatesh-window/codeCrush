import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CompetitionStatus,
  CompetitionVerificationPolicy,
  CompetitionVisibility,
  CompletionVerificationStatus,
  Difficulty,
  FriendRequestStatus,
  LeaderboardCategory,
  ModerationReportStatus,
  Platform,
  ProfileVisibility,
  TournamentStatus,
  UserNotificationType,
  UserRole,
  type CompetitionDetail,
  type CompetitionLeaderboardResponse,
  type CompetitionSummary,
  type FriendEntry,
  type FriendRequestEntry,
  type LeaderboardResponse,
  type ModerationReportEntry,
  type NotificationsResponse,
  type PlayerSearchResult,
  type TournamentDetail,
  type UserProfile,
} from '@codecrush/shared';
import { AppRoutes } from './App';
import { useAuthStore } from './features/auth/store/authStore';
import { useDemoGameStore } from './features/demo/store/demoGameStore';

function renderAppAt(initialRoute: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'u-alice',
    username: 'alice_cf',
    email: 'alice@codecrush.dev',
    role: UserRole.USER,
    displayName: 'Alice Explorer',
    avatar: 'compass-fox',
    avatarUrl: null,
    bio: null,
    totalXP: 450,
    currentLevel: 3,
    completedLevels: 2,
    problemsSolved: 14,
    currentWorldId: 'world-1',
    currentWorldName: 'Beginner Valley',
    progressPercentage: 2,
    streakDays: 5,
    rankTitle: 'Explorer',
    profileVisibility: ProfileVisibility.PUBLIC,
    showOnLeaderboard: true,
    shareActivityFeed: true,
    hiddenActivityTypes: [],
    createdAt: '2026-11-28T00:00:00.000Z',
    ...overrides,
  };
}

describe('Phase 7 Frontend Social, Leaderboards, Competitions & Tournaments UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useDemoGameStore.getState().resetDemoProgression();
    useAuthStore.getState().clearSession();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('supports Leaderboards Global/Weekly/Friends tabs, podium display, and Friends search/request workflow', async () => {
    const user = makeUser();
    useAuthStore.getState().setSession({ accessToken: 'tok-7', user });

    const globalBoard: LeaderboardResponse = {
      category: LeaderboardCategory.GLOBAL_XP,
      periodStart: null,
      periodEnd: null,
      weekKey: null,
      lastComputedAt: '2026-11-29T12:00:00.000Z',
      page: 1,
      pageSize: 20,
      total: 2,
      totalPages: 1,
      entries: [
        {
          rank: 1,
          previousRank: 2,
          rankDelta: 1,
          userId: 'u-alice',
          username: 'alice_cf',
          displayName: 'Alice Explorer',
          avatar: 'compass-fox',
          avatarUrl: null,
          score: 450,
          scoreLabel: '450 XP',
          totalXP: 450,
          currentLevel: 3,
          completedLevels: 2,
          problemsSolved: 14,
          totalStars: 6,
          currentStreak: 5,
          longestStreak: 5,
          tierName: 'Explorer',
          achievementHighlights: [],
          isCurrentUser: true,
        },
        {
          rank: 2,
          previousRank: 1,
          rankDelta: -1,
          userId: 'u-bob',
          username: 'bob_dev',
          displayName: 'Bob Builder',
          avatar: 'star-owl',
          avatarUrl: null,
          score: 300,
          scoreLabel: '300 XP',
          totalXP: 300,
          currentLevel: 2,
          completedLevels: 1,
          problemsSolved: 8,
          totalStars: 3,
          currentStreak: 2,
          longestStreak: 4,
          tierName: 'Explorer',
          achievementHighlights: [],
          isCurrentUser: false,
        },
      ],
      currentUserRank: {
        category: LeaderboardCategory.GLOBAL_XP,
        rank: 1,
        score: 450,
        totalEligible: 2,
        isOptedOut: false,
        entry: null,
      },
    };

    const weeklyBoard: LeaderboardResponse = {
      ...globalBoard,
      category: LeaderboardCategory.WEEKLY_XP,
      weekKey: '2026-W48',
      periodStart: '2026-11-23T00:00:00.000Z',
      periodEnd: '2026-11-29T23:59:59.999Z',
    };

    const friendsBoard: LeaderboardResponse = {
      ...globalBoard,
      category: LeaderboardCategory.FRIENDS,
    };

    const searchResults: PlayerSearchResult[] = [
      {
        userId: 'u-bob',
        username: 'bob_dev',
        displayName: 'Bob Builder',
        avatar: 'star-owl',
        avatarUrl: null,
        currentLevel: 2,
        totalXP: 300,
        tierName: 'Explorer',
        profileVisibility: ProfileVisibility.PUBLIC,
        relationship: 'NONE',
        friendRequestId: null,
      },
    ];
    const incoming: FriendRequestEntry[] = [
      {
        id: 'fr-in-1',
        status: FriendRequestStatus.PENDING,
        direction: 'INCOMING',
        user: {
          userId: 'u-dana',
          username: 'dana_algo',
          displayName: 'Dana Algo',
          avatar: 'gem-badger',
          avatarUrl: null,
          currentLevel: 4,
          tierName: 'Challenger',
        },
        createdAt: '2026-11-29T10:00:00.000Z',
        respondedAt: null,
      },
    ];

    let sentFriendReqTo: string | null = null;
    let acceptedReqId: string | null = null;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        if (href.includes('/api/v1/leaderboards/global')) {
          return new Response(JSON.stringify(globalBoard), { status: 200 });
        }
        if (href.includes('/api/v1/leaderboards/weekly')) {
          return new Response(JSON.stringify(weeklyBoard), { status: 200 });
        }
        if (href.includes('/api/v1/leaderboards/friends')) {
          return new Response(JSON.stringify(friendsBoard), { status: 200 });
        }
        if (href.includes('/api/v1/social/friends/requests/incoming')) {
          return new Response(JSON.stringify(incoming), { status: 200 });
        }
        if (href.includes('/api/v1/social/friends/requests/outgoing')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (href.includes('/api/v1/social/friends/requests/') && href.endsWith('/accept')) {
          acceptedReqId = 'fr-in-1';
          const createdFriend: FriendEntry = {
            friendshipId: 'f-1',
            userId: 'u-dana',
            username: 'dana_algo',
            displayName: 'Dana Algo',
            avatar: 'gem-badger',
            avatarUrl: null,
            currentLevel: 4,
            totalXP: 800,
            tierName: 'Challenger',
            currentStreak: 6,
            profileVisibility: ProfileVisibility.PUBLIC,
            connectedSince: '2026-11-29T12:00:00.000Z',
          };
          return new Response(JSON.stringify(createdFriend), { status: 200 });
        }
        if (href.includes('/api/v1/social/friends/requests') && init?.method === 'POST') {
          sentFriendReqTo = JSON.parse(String(init.body)).targetUserId;
          return new Response(JSON.stringify({ id: 'fr-out-1' }), { status: 201 });
        }
        if (href.includes('/api/v1/social/friends')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (href.includes('/api/v1/social/users/search')) {
          return new Response(JSON.stringify({ items: searchResults, total: 1 }), { status: 200 });
        }
        if (href.includes('/api/v1/notifications/unread-count')) {
          return new Response(JSON.stringify({ unreadCount: 2 }), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    renderAppAt('/leaderboards');
    expect(await screen.findByText(/CodeCrush Leaderboards/i)).toBeInTheDocument();
    expect(await screen.findByText(/^Rank #1$/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Alice Explorer/i).length).toBeGreaterThanOrEqual(1);

    // Switch to Weekly tab
    fireEvent.click(screen.getByRole('radio', { name: 'Weekly' }));
    expect(await screen.findByText(/2026-W48/i)).toBeInTheDocument();

    // Friends Search -> Send request
    cleanup();
    renderAppAt('/friends/search');
    const searchBox = await screen.findByPlaceholderText(/Search username/i);
    fireEvent.change(searchBox, { target: { value: 'bob' } });
    expect(await screen.findByText(/Bob Builder/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add Friend/i }));
    await waitFor(() => expect(sentFriendReqTo).toBe('u-bob'));

    // Friends Incoming -> Accept
    fireEvent.click(screen.getByRole('radio', { name: /Requests \(1\)/i }));
    expect(await screen.findByText('Dana Algo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Accept$/i }));
    await waitFor(() => expect(acceptedReqId).toBe('fr-in-1'));
  });

  it('renders Competitions registration, countdown, LeetCode HONOR SYSTEM warning, Standings, Tournaments & Notifications', async () => {
    const user = makeUser();
    useAuthStore.getState().setSession({ accessToken: 'tok-7', user });

    const now = Date.now();
    const lcSummary: CompetitionSummary = {
      id: 'comp-lc-1',
      title: 'Weekly Honor Sprint',
      slug: 'weekly-honor-sprint',
      description: 'Self-reported LeetCode competition',
      status: CompetitionStatus.LIVE,
      visibility: CompetitionVisibility.PUBLIC,
      startAt: new Date(now - 10 * 60_000).toISOString(),
      endAt: new Date(now + 110 * 60_000).toISOString(),
      registrationOpensAt: new Date(now - 60 * 60_000).toISOString(),
      registrationClosesAt: new Date(now + 60 * 60_000).toISOString(),
      durationMinutes: 120,
      maxParticipants: 100,
      participantCount: 12,
      problemCount: 1,
      platform: Platform.LEETCODE,
      verificationPolicy: CompetitionVerificationPolicy.LEETCODE_HONOR_SYSTEM,
      scoringConfig: { wrongSubmissionPenaltyMinutes: 10, timePenaltyMode: 'ICPC' },
      rewardConfig: null,
      tournamentId: null,
      roundNumber: null,
      roundName: null,
      advanceCount: null,
      isRegistered: true,
      myParticipantStatus: null,
      serverNow: new Date(now).toISOString(),
    };

    const lcDetail: CompetitionDetail = {
      ...lcSummary,
      problems: [
        {
          id: 'cp-1',
          problemId: 'lc-p1',
          position: 1,
          title: 'Two Sum Honor',
          externalProblemKey: 'two-sum',
          problemUrl: 'https://leetcode.com/problems/two-sum/',
          platform: Platform.LEETCODE,
          difficulty: Difficulty.EASY,
          points: 100,
          penaltyMinutes: 0,
          myStatus: null,
          myAttemptsCount: 0,
          myPointsAwarded: 0,
        },
      ],
      myStanding: null,
      myAttempts: [],
      publishedAt: new Date(now - 60 * 60_000).toISOString(),
      cancelledAt: null,
      finalizedAt: null,
      cancelReason: null,
    };

    const standingsRes: CompetitionLeaderboardResponse = {
      competitionId: 'comp-lc-1',
      slug: 'weekly-honor-sprint',
      status: CompetitionStatus.LIVE,
      verificationPolicy: CompetitionVerificationPolicy.LEETCODE_HONOR_SYSTEM,
      serverNow: new Date(now).toISOString(),
      entries: [
        {
          rank: 1,
          userId: 'u-alice',
          username: 'alice_cf',
          displayName: 'Alice Explorer',
          avatar: 'compass-fox',
          solvedCount: 1,
          totalPoints: 100,
          totalPenalty: 10,
          lastAcceptedAt: new Date(now - 60_000).toISOString(),
          verificationCategory: CompletionVerificationStatus.USER_CONFIRMED,
          verificationLabel: 'Honor System (Self-Reported)',
          isDisqualified: false,
          disqualifyReason: null,
          isCurrentUser: true,
        },
      ],
      unrankedEntries: [],
      page: 1,
      pageSize: 25,
      total: 1,
      totalPages: 1,
    };

    const tournamentDetail: TournamentDetail = {
      id: 'tourn-1',
      title: 'Monthly CodeCrush Championship',
      slug: 'monthly-championship',
      description: 'Three-round tournament',
      status: TournamentStatus.LIVE,
      visibility: CompetitionVisibility.PUBLIC,
      platform: Platform.CODEFORCES,
      verificationPolicy: CompetitionVerificationPolicy.CODEFORCES_VERIFIED,
      roundsCount: 2,
      championUsername: 'alice_cf',
      createdAt: new Date(now).toISOString(),
      publishedAt: new Date(now).toISOString(),
      finalizedAt: null,
      advancementRule: null,
      rewardConfig: null,
      rounds: [
        {
          id: 'r1',
          title: 'Qualifier Round',
          slug: 'qualifier',
          roundNumber: 1,
          roundName: 'Qualifier',
          status: CompetitionStatus.COMPLETED,
          startAt: new Date(now - 86400_000).toISOString(),
          endAt: new Date(now - 79200_000).toISOString(),
          advanceCount: 10,
          participantCount: 40,
          isQualifiedForUser: true,
        },
      ],
    };

    const notifsRes: NotificationsResponse = {
      unreadCount: 1,
      total: 1,
      page: 1,
      pageSize: 20,
      totalPages: 1,
      items: [
        {
          id: 'n-1',
          type: UserNotificationType.FRIEND_REQUEST_RECEIVED,
          title: 'New Friend Request',
          message: '@bob_dev sent you a friend request.',
          payload: null,
          isRead: false,
          createdAt: new Date(now).toISOString(),
          readAt: null,
        },
      ],
    };

    let markedAllRead = false;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        if (href.endsWith('/api/v1/competitions')) {
          return new Response(JSON.stringify([lcSummary]), { status: 200 });
        }
        if (href.includes('/api/v1/competitions/weekly-honor-sprint')) {
          return new Response(JSON.stringify(lcDetail), { status: 200 });
        }
        if (href.includes('/api/v1/competitions/comp-lc-1/standings')) {
          return new Response(JSON.stringify(standingsRes), { status: 200 });
        }
        if (href.includes('/api/v1/competitions/comp-lc-1/results')) {
          return new Response(
            JSON.stringify({
              competition: lcSummary,
              totalParticipants: 12,
              verifiedSubmissionsCount: 0,
              selfReportedSubmissionsCount: 1,
              podium: standingsRes.entries,
              myStanding: standingsRes.entries[0],
              standings: standingsRes.entries,
              rewardsAwardedCount: 0,
            }),
            { status: 200 },
          );
        }
        if (href.includes('/api/v1/tournaments/monthly-championship')) {
          return new Response(JSON.stringify(tournamentDetail), { status: 200 });
        }
        if (href.includes('/api/v1/tournaments/tourn-1/standings')) {
          return new Response(JSON.stringify(standingsRes), { status: 200 });
        }
        if (href.includes('/api/v1/notifications/read-all') && init?.method === 'POST') {
          markedAllRead = true;
          return new Response(JSON.stringify({ updatedCount: 1 }), { status: 200 });
        }
        if (href.includes('/api/v1/notifications/unread-count')) {
          return new Response(JSON.stringify({ unreadCount: 1 }), { status: 200 });
        }
        if (href.includes('/api/v1/notifications')) {
          return new Response(JSON.stringify(notifsRes), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    renderAppAt('/competitions/weekly-honor-sprint');
    expect(await screen.findByText('Weekly Honor Sprint')).toBeInTheDocument();
    expect(screen.getByText(/HONOR SYSTEM: LeetCode contest completions/i)).toBeInTheDocument();
    expect(screen.getByText(/Server Time Remaining/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Live Standings' }));
    expect(await screen.findByText(/Honor System \(Self-Reported\)/i)).toBeInTheDocument();

    // Tournament route
    cleanup();
    renderAppAt('/tournaments/monthly-championship');
    expect(await screen.findByText('Monthly CodeCrush Championship')).toBeInTheDocument();
    expect(await screen.findByText('Qualified')).toBeInTheDocument();

    // Notifications route
    cleanup();
    renderAppAt('/notifications');
    expect(await screen.findByText('@bob_dev sent you a friend request.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mark All Read/i }));
    await waitFor(() => expect(markedAllRead).toBe(true));
  });

  it('supports Admin moderation report resolution and leaderboard snapshot rebuild on /admin/social', async () => {
    const admin = makeUser({ id: 'u-admin', role: UserRole.ADMIN, username: 'admin_chief' });
    useAuthStore.getState().setSession({ accessToken: 'tok-admin', user: admin });

    const reports: ModerationReportEntry[] = [
      {
        id: 'rep-1',
        reporterUsername: 'alice_cf',
        reportedUserId: 'u-bob',
        reportedUsername: 'bob_dev',
        reportedProfileVisibility: ProfileVisibility.PUBLIC,
        isCompetitionSuspended: false,
        competitionId: null,
        category: 'CONDUCT',
        reason: 'Suspicious contest attempts',
        status: ModerationReportStatus.OPEN,
        resolutionNote: null,
        createdAt: '2026-11-29T10:00:00.000Z',
        reviewedAt: null,
      },
    ];

    let resolvedReportId: string | null = null;
    let rebuiltLeaderboards = false;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url);
        if (href.includes('/api/v1/admin/social/reports/rep-1/resolve')) {
          resolvedReportId = 'rep-1';
          return new Response(
            JSON.stringify({ ...reports[0], status: ModerationReportStatus.RESOLVED }),
            { status: 200 },
          );
        }
        if (href.includes('/api/v1/admin/social/reports')) {
          return new Response(JSON.stringify(reports), { status: 200 });
        }
        if (href.includes('/api/v1/admin/leaderboards/rebuild')) {
          rebuiltLeaderboards = true;
          return new Response(
            JSON.stringify({
              rebuilt: [{ snapshotKey: 'GLOBAL_XP', totalEligiblePlayers: 2, lastComputedAt: '' }],
            }),
            { status: 200 },
          );
        }
        if (href.includes('/api/v1/notifications/unread-count')) {
          return new Response(JSON.stringify({ unreadCount: 0 }), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    renderAppAt('/admin/social');
    expect(await screen.findByText('@bob_dev')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Hide Public Profile & Resolve/i }));
    await waitFor(() => expect(resolvedReportId).toBe('rep-1'));

    fireEvent.click(screen.getByRole('button', { name: /Rebuild Leaderboard Snapshots/i }));
    await waitFor(() => expect(rebuiltLeaderboards).toBe(true));
  });
});
