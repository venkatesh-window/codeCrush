import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CANONICAL_WORLDS,
  CompletionVerificationStatus,
  Difficulty,
  LevelStatus,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  ProblemChallengeState,
  ProblemSlotState,
  UserRole,
  VerificationMethod,
  type AdminCompletionAuditEntry,
  type ExtensionStatusResponse,
  type Level,
  type PlatformAccountsResponse,
  type UserProfile,
} from '@codecrush/shared';
import { AppRoutes } from './App';
import { useAuthStore } from './features/auth/store/authStore';
import { LevelDetailsModal } from './features/map/components/LevelDetailsModal';
import { PopupApp } from '../../extension/src/popup/PopupApp';
import { detectLeetCodeChallengeFromTabUrl } from '../../extension/src/popup/urlMatcher';

function createMemoryStorage() {
  const store = new Map<string, unknown>();
  return {
    async get(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const k of list) {
        if (store.has(k)) out[k] = store.get(k);
      }
      return out;
    },
    async set(items: Record<string, unknown>) {
      for (const [k, v] of Object.entries(items)) {
        store.set(k, v);
      }
    },
    async remove(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) store.delete(k);
    },
  };
}

function createProfile(role: UserRole = UserRole.USER): UserProfile {
  return {
    id: role === UserRole.ADMIN ? 'admin-1' : 'user-1',
    username: role === UserRole.ADMIN ? 'admin_chief' : 'ada_coder',
    email: role === UserRole.ADMIN ? 'admin@codecrush.dev' : 'ada@codecrush.dev',
    role,
    displayName: 'Ada Coder',
    avatar: 'compass-fox',
    avatarUrl: null,
    bio: null,
    totalXP: 0,
    currentLevel: 1,
    completedLevels: 0,
    problemsSolved: 2,
    currentWorldId: 'world-1',
    currentWorldName: 'Beginner Valley',
    progressPercentage: 0,
    streakDays: 0,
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
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 5 Submission Tracking Web & Chrome Extension UI', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('creates a launch before opening problem URL, displays honest verification badges, and syncs Codeforces submissions in LevelDetailsModal', async () => {
    const events: string[] = [];
    const windowOpenSpy = vi.fn(() => {
      events.push('window.open');
      return {} as Window;
    });
    vi.stubGlobal('open', windowOpenSpy);

    const level: Level = {
      id: 'level-1',
      levelNumber: 1,
      worldId: 'world-1',
      title: 'Pebble Path',
      difficulty: Difficulty.EASY,
      status: LevelStatus.CURRENT,
      stars: 0,
      isPublished: true,
      completedProblemCount: 2,
      problems: [
        {
          id: 'p-1',
          title: 'Watermelon',
          platform: Platform.CODEFORCES,
          externalProblemId: '4:A',
          externalProblemKey: '4:A',
          difficulty: Difficulty.EASY,
          externalUrl: 'https://codeforces.com/problemset/problem/4/A',
          problemUrl: 'https://codeforces.com/problemset/problem/4/A',
          order: 1,
          slotState: ProblemSlotState.COMPLETED,
          isCompleted: true,
          challengeState: ProblemChallengeState.PLATFORM_VERIFIED,
          verificationMethod: VerificationMethod.CODEFORCES_API,
          verificationStatus: CompletionVerificationStatus.PLATFORM_VERIFIED,
        },
        {
          id: 'p-2',
          title: 'Two Sum',
          platform: Platform.LEETCODE,
          externalProblemId: 'two-sum',
          externalProblemKey: 'two-sum',
          difficulty: Difficulty.EASY,
          externalUrl: 'https://leetcode.com/problems/two-sum/',
          problemUrl: 'https://leetcode.com/problems/two-sum/',
          order: 2,
          slotState: ProblemSlotState.COMPLETED,
          isCompleted: true,
          challengeState: ProblemChallengeState.USER_CONFIRMED,
          verificationMethod: VerificationMethod.LEETCODE_USER_CONFIRMATION,
          verificationStatus: CompletionVerificationStatus.USER_CONFIRMED,
        },
        {
          id: 'p-3',
          title: 'Theatre Square',
          platform: Platform.CODEFORCES,
          externalProblemId: '1:A',
          externalProblemKey: '1:A',
          difficulty: Difficulty.EASY,
          externalUrl: 'https://codeforces.com/problemset/problem/1/A',
          problemUrl: 'https://codeforces.com/problemset/problem/1/A',
          order: 3,
          slotState: ProblemSlotState.AVAILABLE,
          isCompleted: false,
          challengeState: ProblemChallengeState.CHALLENGE_ACTIVE,
          activeLaunchId: 'launch-existing',
        },
        {
          id: 'p-4',
          title: 'Valid Parentheses',
          platform: Platform.LEETCODE,
          externalProblemId: 'valid-parentheses',
          externalProblemKey: 'valid-parentheses',
          difficulty: Difficulty.EASY,
          externalUrl: 'https://leetcode.com/problems/valid-parentheses/',
          problemUrl: 'https://leetcode.com/problems/valid-parentheses/',
          order: 4,
          slotState: ProblemSlotState.AVAILABLE,
          isCompleted: false,
          challengeState: ProblemChallengeState.NOT_STARTED,
        },
      ],
    };

    const onLaunchProblem = vi.fn(async (_levelId: string, problemId: string) => {
      events.push(`launch:${problemId}`);
      return {
        id: 'launch-new',
        userId: 'user-1',
        problemId,
        levelId: 'level-1',
        levelRevisionId: 'rev-1',
        levelNumber: 1,
        platform: Platform.LEETCODE,
        externalProblemKey: 'valid-parentheses',
        externalUrl: 'https://leetcode.com/problems/valid-parentheses/',
        status: 'ACTIVE' as never,
        launchedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      };
    });

    const onSyncCodeforces = vi.fn(async () => ({
      syncedAt: new Date().toISOString(),
      handle: 'ada_cf',
      processedSubmissions: 3,
      matchedCompletions: 1,
      newlyVerifiedAccount: true,
      cursorSubmissionId: '999',
      pagesFetched: 1,
      warnings: [],
    }));

    render(
      <LevelDetailsModal
        level={level}
        world={CANONICAL_WORLDS[0]}
        open
        isDemoMode={false}
        onOpenChange={() => {}}
        onSimulateSolveProblem={() => {}}
        onSimulateCompleteLevel={() => {}}
        onOpenNextLevel={() => {}}
        onLaunchProblem={onLaunchProblem}
        onSyncCodeforces={onSyncCodeforces}
      />,
    );

    expect(screen.getByText(/2 \/ 6 Problems Completed/i)).toBeInTheDocument();
    expect(screen.getByText('Platform Verified')).toBeInTheDocument();
    expect(screen.getByText('User Confirmed')).toBeInTheDocument();
    expect(screen.getByText('Challenge Active')).toBeInTheDocument();
    expect(screen.getByText('Not Started')).toBeInTheDocument();

    const openButtons = screen.getAllByRole('button', { name: /Open Problem/i });
    fireEvent.click(openButtons[3]!);

    await waitFor(() => {
      expect(onLaunchProblem).toHaveBeenCalledWith('level-1', 'p-4');
      expect(windowOpenSpy).toHaveBeenCalledWith(
        'https://leetcode.com/problems/valid-parentheses/',
        '_blank',
        'noopener,noreferrer',
      );
    });
    expect(events).toEqual(['launch:p-4', 'window.open']);

    fireEvent.click(screen.getByRole('button', { name: /Check Submission/i }));
    expect(
      await screen.findByText(/Verified 1 Codeforces submission for @ada_cf/i),
    ).toBeInTheDocument();
  });

  it('pairs Chrome extension via Settings and revokes all active installations cleanly', async () => {
    const profile = createProfile(UserRole.USER);
    useAuthStore.getState().setSession({ accessToken: 'tok-user', user: profile });

    let extStatus: ExtensionStatusResponse = {
      connected: true,
      installationCount: 1,
      activeInstallations: [
        {
          id: 'ext-1',
          installationId: 'inst-abcdef123456',
          deviceName: 'Chrome Desktop',
          lastUsedAt: '2026-11-29T04:00:00.000Z',
          expiresAt: '2026-12-29T04:00:00.000Z',
          createdAt: '2026-11-28T04:00:00.000Z',
        },
      ],
      linkedLeetCodeUsername: 'ada_lc',
      linkedLeetCodeStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        const method = init?.method ?? 'GET';

        if (href.endsWith('/api/v1/platforms/accounts')) {
          return new Response(JSON.stringify(emptyPlatformAccounts()), { status: 200 });
        }
        if (href.endsWith('/api/v1/extensions/status') && method === 'GET') {
          return new Response(JSON.stringify(extStatus), { status: 200 });
        }
        if (href.endsWith('/api/v1/extensions/pairing-codes') && method === 'POST') {
          return new Response(
            JSON.stringify({
              pairingCode: 'CC-7K9M-2P4X',
              expiresAt: new Date(Date.now() + 300_000).toISOString(),
              ttlSeconds: 300,
            }),
            { status: 201 },
          );
        }
        if (href.endsWith('/api/v1/extensions/revoke-all') && method === 'POST') {
          extStatus = {
            ...extStatus,
            connected: false,
            installationCount: 0,
            activeInstallations: [],
          };
          return new Response(JSON.stringify({ revokedCount: 1 }), { status: 200 });
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAt('/settings');

    expect(await screen.findByText(/Connected \(1\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Connect Chrome Extension/i }));
    expect(await screen.findByText('CC-7K9M-2P4X')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Revoke All Extensions/i }));
    expect(
      await screen.findByText(/Revoked 1 active Chrome extension session/i),
    ).toBeInTheDocument();
  });

  it('allows admins to audit completions and reject invalid entries in /admin/completions', async () => {
    const admin = createProfile(UserRole.ADMIN);
    useAuthStore.getState().setSession({ accessToken: 'tok-admin', user: admin });

    let items: AdminCompletionAuditEntry[] = [
      {
        id: 'comp-1',
        userId: 'user-1',
        username: 'ada_coder',
        problemId: 'prob-lc-1',
        problemTitle: 'Two Sum',
        externalProblemKey: 'two-sum',
        levelId: 'level-1',
        levelNumber: 1,
        levelRevisionId: 'rev-1',
        platform: Platform.LEETCODE,
        platformSubmissionId: null,
        challengeLaunchId: 'launch-1',
        verificationMethod: VerificationMethod.LEETCODE_USER_CONFIRMATION,
        verificationStatus: CompletionVerificationStatus.USER_CONFIRMED,
        launchedAt: '2026-11-29T04:00:00.000Z',
        submittedAt: '2026-11-29T04:05:00.000Z',
        verifiedAt: null,
        solvedAt: '2026-11-29T04:05:00.000Z',
        metadata: null,
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        const method = init?.method ?? 'GET';
        if (href.includes('/api/v1/admin/completions/comp-1/reject') && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as { reason: string };
          items = [
            {
              ...items[0]!,
              verificationStatus: CompletionVerificationStatus.REJECTED,
              metadata: { rejectionReason: body.reason },
            },
          ];
          return new Response(JSON.stringify(items[0]), { status: 200 });
        }
        if (href.includes('/api/v1/admin/completions') && method === 'GET') {
          return new Response(
            JSON.stringify({ items, total: items.length, page: 1, pageSize: 20, totalPages: 1 }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAt('/admin/completions');

    expect(await screen.findByText(/@ada_coder \| Two Sum \(two-sum\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Reject$/i }));

    const reasonInput = await screen.findByLabelText(/Moderation Reason/i);
    fireEvent.change(reasonInput, { target: { value: 'Verified mistake during audit' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Rejection/i }));

    expect(
      await screen.findByText(/Rejection reason: Verified mistake during audit/i),
    ).toBeInTheDocument();
  });

  it('pairs the MV3 Chrome Extension popup, detects matching active LeetCode challenge URL, and sends confirmation', async () => {
    const match = detectLeetCodeChallengeFromTabUrl('https://evil.com/problems/two-sum/', []);
    expect(match.isHttpsLeetCodeProblem).toBe(false);

    const storage = createMemoryStorage();
    let confirmed = false;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        const method = init?.method ?? 'GET';

        if (href.endsWith('/extensions/pair') && method === 'POST') {
          return new Response(
            JSON.stringify({
              accessToken: 'ext-jwt-1',
              refreshToken: 'ext-ref-1',
              installationId: 'ext-test-inst-1',
              expiresAt: '2026-12-29T00:00:00.000Z',
              user: {
                id: 'user-1',
                username: 'ada_coder',
                displayName: 'Ada Coder',
                leetcodeUsername: 'ada_lc',
                leetcodeConnectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
              },
            }),
            { status: 200 },
          );
        }
        if (href.endsWith('/extensions/status')) {
          return new Response(
            JSON.stringify({
              connected: true,
              installationCount: 1,
              activeInstallations: [],
              linkedLeetCodeUsername: 'ada_lc',
              linkedLeetCodeStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
              user: {
                id: 'user-1',
                username: 'ada_coder',
                displayName: 'Ada Coder',
                leetcodeUsername: 'ada_lc',
                leetcodeConnectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
              },
            }),
            { status: 200 },
          );
        }
        if (href.includes('/extensions/challenges/active')) {
          const challenge = {
            launchId: 'launch-lc-1',
            problemId: 'prob-two-sum',
            problemTitle: 'Two Sum',
            externalProblemKey: 'two-sum',
            problemUrl: 'https://leetcode.com/problems/two-sum/',
            difficulty: Difficulty.EASY,
            levelId: 'level-1',
            levelNumber: 1,
            levelTitle: 'Pebble Path',
            worldId: 'world-1',
            worldName: 'Beginner Valley',
            launchedAt: '2026-11-29T04:00:00.000Z',
            expiresAt: '2026-11-30T04:00:00.000Z',
            status: 'ACTIVE',
            alreadyCompleted: confirmed,
          };
          return new Response(
            JSON.stringify({
              challenges: [challenge],
              matchedSlug: 'two-sum',
              matchingChallenge: challenge,
            }),
            { status: 200 },
          );
        }
        if (href.endsWith('/extensions/challenges/confirm') && method === 'POST') {
          confirmed = true;
          return new Response(
            JSON.stringify({
              id: 'comp-lc-1',
              userId: 'user-1',
              problemId: 'prob-two-sum',
              problemTitle: 'Two Sum',
              externalProblemKey: 'two-sum',
              levelId: 'level-1',
              levelNumber: 1,
              levelRevisionId: 'rev-1',
              platform: Platform.LEETCODE,
              platformSubmissionId: null,
              challengeLaunchId: 'launch-lc-1',
              verificationMethod: VerificationMethod.LEETCODE_USER_CONFIRMATION,
              verificationStatus: CompletionVerificationStatus.USER_CONFIRMED,
              submittedAt: '2026-11-29T04:10:00.000Z',
              verifiedAt: null,
              solvedAt: '2026-11-29T04:10:00.000Z',
            }),
            { status: 200 },
          );
        }
        if (href.endsWith('/extensions/completions/recent')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );

    render(
      <PopupApp
        storage={storage}
        readActiveTabUrl={async () => 'https://leetcode.com/problems/two-sum/description/'}
      />,
    );

    const codeInput = await screen.findByLabelText(/Pairing Code/i);
    fireEvent.change(codeInput, { target: { value: 'CC-7K9M-2P4X' } });
    fireEvent.click(screen.getByRole('button', { name: /Pair Extension/i }));

    expect(await screen.findByRole('button', { name: /I GOT ACCEPTED/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /I GOT ACCEPTED/i }));

    expect(await screen.findByText(/Confirmed \(User Reported\)/i)).toBeInTheDocument();
  });
});
