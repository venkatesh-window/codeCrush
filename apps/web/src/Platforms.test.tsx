import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CANONICAL_WORLDS,
  LevelStatus,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  UserRole,
  computeAllWorldProgress,
  type AuthenticatedProgressionResponse,
  type CodeforcesRatingHistoryResponse,
  type PlatformAccountsResponse,
  type UserProfile,
} from '@codecrush/shared';
import { AppRoutes } from './App';
import { useAuthStore } from './features/auth/store/authStore';

function createPlayerProfile(): UserProfile {
  return {
    id: 'user-ada',
    username: 'ada_lovelace',
    email: 'ada@codecrush.dev',
    role: UserRole.USER,
    displayName: 'Ada Lovelace',
    avatar: 'compass-fox',
    avatarUrl: null,
    bio: null,
    totalXP: 200,
    currentLevel: 2,
    completedLevels: 1,
    problemsSolved: 6,
    currentWorldId: 'world-1',
    currentWorldName: 'Beginner Valley',
    progressPercentage: 1,
    streakDays: 2,
    rankTitle: 'Valley Explorer',
    createdAt: '2026-11-29T00:00:00.000Z',
  };
}

function emptyPlatformAccounts(): PlatformAccountsResponse {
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

function renderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 4 Platform Connections, Profile Cards & Codeforces Rating Visualization', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('connects LeetCode & Codeforces in Settings, surfaces API errors, and disconnects cleanly', async () => {
    const profile = createPlayerProfile();
    useAuthStore.getState().setSession({ accessToken: 'tok-user', user: profile });

    let state = emptyPlatformAccounts();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        const method = init?.method ?? 'GET';

        if (href.endsWith('/api/v1/platforms/accounts') && method === 'GET') {
          return new Response(JSON.stringify(state), { status: 200 });
        }
        if (href.endsWith('/api/v1/platforms/accounts/leetcode') && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as { username: string };
          state = {
            ...state,
            leetcode: {
              ...state.leetcode,
              id: 'plat-lc',
              platformUsername: body.username,
              normalizedUsername: body.username.toLowerCase(),
              connectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
              profileUrl: `https://leetcode.com/u/${body.username}/`,
            },
          };
          return new Response(JSON.stringify(state.leetcode), { status: 200 });
        }
        if (href.endsWith('/api/v1/platforms/accounts/codeforces') && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as { handle: string };
          if (body.handle === 'bad_handle') {
            return new Response(
              JSON.stringify({ message: 'Codeforces handle "bad_handle" does not exist.' }),
              { status: 400 },
            );
          }
          state = {
            ...state,
            codeforces: {
              ...state.codeforces,
              id: 'plat-cf',
              platformUsername: 'Tourist',
              normalizedUsername: 'tourist',
              connectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
              profileUrl: 'https://codeforces.com/profile/Tourist',
              displayName: 'Gennady Korotkevich',
              currentRating: 3750,
              maximumRating: 4009,
              currentRank: 'legendary grandmaster',
              lastProfileSyncAt: '2026-11-29T02:00:00.000Z',
              lastSyncStatus: PlatformSyncStatus.SUCCESS,
              contestCount: 12,
            },
          };
          return new Response(JSON.stringify(state.codeforces), { status: 200 });
        }
        if (href.endsWith('/api/v1/platforms/accounts/LEETCODE') && method === 'DELETE') {
          state = {
            ...state,
            leetcode: {
              ...emptyPlatformAccounts().leetcode,
              connectionStatus: PlatformConnectionStatus.DISCONNECTED,
            },
          };
          return new Response(JSON.stringify(state.leetcode), { status: 200 });
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAt('/settings');

    expect(await screen.findByText(/Platform Connections/i)).toBeInTheDocument();

    // Connect LeetCode
    fireEvent.change(await screen.findByLabelText(/LeetCode Username/i), {
      target: { value: 'ada_codes' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Connect LeetCode/i }));
    expect(await screen.findByText(/Associated username: ada_codes/i)).toBeInTheDocument();

    // Error state on nonexistent Codeforces handle
    const cfInput = screen.getByLabelText(/Codeforces Handle/i);
    fireEvent.change(cfInput, { target: { value: 'bad_handle' } });
    fireEvent.click(screen.getByRole('button', { name: /Connect Codeforces/i }));
    expect(
      await screen.findByText(/Codeforces handle "bad_handle" does not exist\./i),
    ).toBeInTheDocument();

    // Successful Codeforces connect displays real rating and rank
    fireEvent.change(cfInput, { target: { value: 'tourist' } });
    fireEvent.click(screen.getByRole('button', { name: /Connect Codeforces/i }));
    expect(await screen.findByText('3750')).toBeInTheDocument();
    expect(screen.getByText('4009')).toBeInTheDocument();
    expect(screen.getByText('legendary grandmaster')).toBeInTheDocument();

    // Disconnect LeetCode cleanly
    const disconnectButtons = screen.getAllByRole('button', { name: /Disconnect/i });
    fireEvent.click(disconnectButtons[0]!);
    expect(await screen.findByText(/LeetCode username disconnected cleanly/i)).toBeInTheDocument();
  });

  it('displays connected platform cards and Codeforces rating chart on Profile Page', async () => {
    const profile = createPlayerProfile();
    useAuthStore.getState().setSession({ accessToken: 'tok-user', user: profile });

    const progression: AuthenticatedProgressionResponse = {
      user: profile,
      worlds: [...CANONICAL_WORLDS],
      levels: [
        {
          id: 'level-1',
          levelNumber: 1,
          worldId: 'world-1',
          title: 'Pebble Crossing',
          difficulty: 'EASY' as never,
          status: LevelStatus.COMPLETED,
          stars: 3,
          problems: [],
        },
      ],
      worldSummaries: computeAllWorldProgress([], CANONICAL_WORLDS),
      totalStarsEarned: 3,
      maxTotalStars: 300,
    };

    const accounts: PlatformAccountsResponse = {
      accounts: [],
      leetcode: {
        ...emptyPlatformAccounts().leetcode,
        id: 'plat-lc',
        platformUsername: 'ada_codes',
        normalizedUsername: 'ada_codes',
        connectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
        profileUrl: 'https://leetcode.com/u/ada_codes/',
      },
      codeforces: {
        ...emptyPlatformAccounts().codeforces,
        id: 'plat-cf',
        platformUsername: 'tourist',
        normalizedUsername: 'tourist',
        connectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
        profileUrl: 'https://codeforces.com/profile/tourist',
        currentRating: 3750,
        maximumRating: 4009,
        currentRank: 'legendary grandmaster',
        lastProfileSyncAt: '2026-11-29T02:00:00.000Z',
        lastSyncStatus: PlatformSyncStatus.SUCCESS,
        contestCount: 2,
      },
    };

    const ratingHistory: CodeforcesRatingHistoryResponse = {
      handle: 'tourist',
      connectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
      contestCount: 2,
      currentRating: 3750,
      maximumRating: 4009,
      currentRank: 'legendary grandmaster',
      maximumRank: 'tourist',
      lastProfileSyncAt: '2026-11-29T02:00:00.000Z',
      cached: true,
      history: [
        {
          contestId: 100,
          contestName: 'Codeforces Alpha',
          rank: 3,
          oldRating: 3500,
          newRating: 3650,
          ratingUpdateTimeSeconds: 1700000000,
          ratedAt: '2023-11-14T22:13:20.000Z',
        },
        {
          contestId: 101,
          contestName: 'Codeforces Beta',
          rank: 1,
          oldRating: 3650,
          newRating: 3750,
          ratingUpdateTimeSeconds: 1700500000,
          ratedAt: '2023-11-20T17:06:40.000Z',
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/users/me')) {
          return new Response(JSON.stringify(profile), { status: 200 });
        }
        if (href.endsWith('/api/v1/progression/me')) {
          return new Response(JSON.stringify(progression), { status: 200 });
        }
        if (href.endsWith('/api/v1/platforms/accounts')) {
          return new Response(JSON.stringify(accounts), { status: 200 });
        }
        if (href.endsWith('/api/v1/platforms/accounts/codeforces/rating')) {
          return new Response(JSON.stringify(ratingHistory), { status: 200 });
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAt('/profile');

    expect(await screen.findByText('Connected Coding Platforms')).toBeInTheDocument();
    expect(screen.getByText('@ada_codes')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open LeetCode Profile/i })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    expect(
      await screen.findByRole('img', {
        name: /Codeforces rating progression chart with 2 rated contests/i,
      }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText(/Codeforces Beta/i).length).toBeGreaterThan(0);
    });
  });

  it('shows empty contest state when linked Codeforces user has 0 rated contests', async () => {
    const profile = createPlayerProfile();
    useAuthStore.getState().setSession({ accessToken: 'tok-user', user: profile });

    const progression: AuthenticatedProgressionResponse = {
      user: profile,
      worlds: [...CANONICAL_WORLDS],
      levels: [],
      worldSummaries: computeAllWorldProgress([], CANONICAL_WORLDS),
      totalStarsEarned: 0,
      maxTotalStars: 300,
    };

    const accounts: PlatformAccountsResponse = {
      accounts: [],
      leetcode: emptyPlatformAccounts().leetcode,
      codeforces: {
        ...emptyPlatformAccounts().codeforces,
        id: 'plat-cf',
        platformUsername: 'unrated_newbie',
        normalizedUsername: 'unrated_newbie',
        connectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
        profileUrl: 'https://codeforces.com/profile/unrated_newbie',
        lastSyncStatus: PlatformSyncStatus.SUCCESS,
        contestCount: 0,
      },
    };

    const ratingHistory: CodeforcesRatingHistoryResponse = {
      handle: 'unrated_newbie',
      connectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
      contestCount: 0,
      currentRating: null,
      maximumRating: null,
      currentRank: null,
      maximumRank: null,
      lastProfileSyncAt: '2026-11-29T02:00:00.000Z',
      cached: true,
      history: [],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/users/me')) {
          return new Response(JSON.stringify(profile), { status: 200 });
        }
        if (href.endsWith('/api/v1/progression/me')) {
          return new Response(JSON.stringify(progression), { status: 200 });
        }
        if (href.endsWith('/api/v1/platforms/accounts')) {
          return new Response(JSON.stringify(accounts), { status: 200 });
        }
        if (href.endsWith('/api/v1/platforms/accounts/codeforces/rating')) {
          return new Response(JSON.stringify(ratingHistory), { status: 200 });
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAt('/profile');

    expect(await screen.findByText(/No Rated Contest History Found/i)).toBeInTheDocument();
  });
});
