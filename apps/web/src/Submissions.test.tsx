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
    vi.unstubAllEnvs();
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
    expect(screen.getByText('Pending LeetCode Verify')).toBeInTheDocument();
    expect(screen.getByText('Challenge Active')).toBeInTheDocument();
    expect(screen.getByText('Not Started')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm Solved/i })).not.toBeInTheDocument();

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
    fireEvent.click(screen.getByRole('button', { name: /Install Extension \(\.zip\)/i }));
    expect(screen.getByRole('link', { name: /Download Extension \(\.zip\)/i })).toHaveAttribute(
      'href',
      '/downloads/codecrush-companion.zip',
    );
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

  it('verifies LeetCode submissions directly in LevelDetailsModal without Confirm Solved option', async () => {
    const level: Level = {
      id: 'level-1',
      levelNumber: 1,
      worldId: 'world-1',
      title: 'Pebble Path',
      difficulty: Difficulty.EASY,
      status: LevelStatus.CURRENT,
      stars: 0,
      isPublished: true,
      completedProblemCount: 0,
      problems: [
        {
          id: 'p-lc-1',
          title: 'Two Sum',
          platform: Platform.LEETCODE,
          externalProblemId: 'two-sum',
          externalProblemKey: 'two-sum',
          difficulty: Difficulty.EASY,
          externalUrl: 'https://leetcode.com/problems/two-sum/',
          problemUrl: 'https://leetcode.com/problems/two-sum/',
          order: 1,
          slotState: ProblemSlotState.AVAILABLE,
          isCompleted: false,
          challengeState: ProblemChallengeState.CHALLENGE_ACTIVE,
          activeLaunchId: 'launch-lc-web',
        },
      ],
    };

    const onQuickConnectLeetCode = vi.fn(async () => ({}));
    const onSyncLeetCode = vi.fn(async () => ({
      syncedAt: new Date().toISOString(),
      handle: 'ada_codes',
      processedSubmissions: 5,
      matchedCompletions: 1,
      newlyVerifiedAccount: true,
      warnings: [],
    }));

    const { rerender } = render(
      <LevelDetailsModal
        level={level}
        world={CANONICAL_WORLDS[0]}
        open
        isDemoMode={false}
        onOpenChange={() => {}}
        onSimulateSolveProblem={() => {}}
        onSimulateCompleteLevel={() => {}}
        onOpenNextLevel={() => {}}
        hasLinkedLeetCode={false}
        onQuickConnectLeetCode={onQuickConnectLeetCode}
        onSyncLeetCode={onSyncLeetCode}
      />,
    );

    expect(screen.queryByRole('button', { name: /Confirm Solved/i })).not.toBeInTheDocument();

    const lcInput = screen.getByLabelText(/Quick link LeetCode username/i);
    fireEvent.change(lcInput, { target: { value: 'ada_codes' } });
    fireEvent.click(screen.getByRole('button', { name: /Link Username/i }));

    await waitFor(() => {
      expect(onQuickConnectLeetCode).toHaveBeenCalledWith('ada_codes');
    });

    rerender(
      <LevelDetailsModal
        level={level}
        world={CANONICAL_WORLDS[0]}
        open
        isDemoMode={false}
        onOpenChange={() => {}}
        onSimulateSolveProblem={() => {}}
        onSimulateCompleteLevel={() => {}}
        onOpenNextLevel={() => {}}
        hasLinkedLeetCode
        onQuickConnectLeetCode={onQuickConnectLeetCode}
        onSyncLeetCode={onSyncLeetCode}
      />,
    );

    expect(screen.queryByRole('button', { name: /Confirm Solved/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Verify LeetCode/i }));
    expect(
      await screen.findByText(/Verified 1 LeetCode submission for @ada_codes/i),
    ).toBeInTheDocument();
  });

  it('redirects Install Chrome Extension to Chrome Web Store and pairs in 1 click when extension bridge responds', async () => {
    vi.stubEnv(
      'VITE_CHROME_WEB_STORE_URL',
      'https://chromewebstore.google.com/detail/codecrush-companion/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    );
    const profile = createProfile(UserRole.USER);
    useAuthStore.getState().setSession({ accessToken: 'tok-user', user: profile });

    let paired = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        const method = init?.method ?? 'GET';
        if (href.endsWith('/api/v1/platforms/accounts')) {
          return new Response(JSON.stringify(emptyPlatformAccounts()), { status: 200 });
        }
        if (href.endsWith('/api/v1/extensions/status') && method === 'GET') {
          return new Response(
            JSON.stringify({
              connected: paired,
              installationCount: paired ? 1 : 0,
              activeInstallations: paired
                ? [
                    {
                      id: 'ext-auto-1',
                      installationId: 'ext-auto-install',
                      deviceName: 'Chrome Browser',
                      lastUsedAt: '2026-11-30T10:00:00.000Z',
                      expiresAt: '2026-12-30T10:00:00.000Z',
                      createdAt: '2026-11-30T10:00:00.000Z',
                    },
                  ]
                : [],
              linkedLeetCodeUsername: null,
              linkedLeetCodeStatus: PlatformConnectionStatus.NOT_CONNECTED,
            }),
            { status: 200 },
          );
        }
        if (href.endsWith('/api/v1/extensions/pairing-codes') && method === 'POST') {
          return new Response(
            JSON.stringify({
              pairingCode: 'CC-AUTO-1234',
              expiresAt: new Date(Date.now() + 300_000).toISOString(),
              ttlSeconds: 300,
            }),
            { status: 201 },
          );
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    const bridgeListener = (event: MessageEvent) => {
      const msg = event.data as {
        source?: string;
        requestId?: string;
        type?: string;
        pairingCode?: string;
      } | null;
      if (!msg || msg.source !== 'codecrush-web' || !msg.requestId) return;
      if (msg.type === 'CODECRUSH_EXT_PING') {
        window.postMessage(
          {
            source: 'codecrush-ext',
            requestId: msg.requestId,
            ok: true,
            data: { installed: true, paired: false, version: '0.3.0' },
          },
          window.location.origin,
        );
      } else if (msg.type === 'CODECRUSH_EXT_AUTO_PAIR') {
        paired = true;
        window.postMessage(
          {
            source: 'codecrush-ext',
            requestId: msg.requestId,
            ok: true,
            data: { paired: true, username: 'ada_coder' },
          },
          window.location.origin,
        );
      }
    };
    window.addEventListener('message', bridgeListener);

    try {
      renderAt('/settings');

      const installLink = await screen.findByRole('link', { name: /Install Chrome Extension/i });
      expect(installLink).toHaveAttribute(
        'href',
        'https://chromewebstore.google.com/detail/codecrush-companion/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      );
      expect(await screen.findByText(/Extension Installed/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Connect Chrome Extension/i }));
      expect(
        await screen.findByText(/Chrome extension paired automatically in 1 click/i),
      ).toBeInTheDocument();
      expect(await screen.findByText(/Connected \(1\)/i)).toBeInTheDocument();
    } finally {
      window.removeEventListener('message', bridgeListener);
    }
  });

  it('auto-syncs launched LeetCode submissions on /map tab focus and updates user-progression cache live', async () => {
    vi.stubGlobal(
      'open',
      vi.fn(() => ({}) as Window),
    );
    const profile = createProfile(UserRole.USER);
    useAuthStore.getState().setSession({ accessToken: 'tok-lc-sync', user: profile });

    let problemChallengeState: ProblemChallengeState = ProblemChallengeState.NOT_STARTED;
    let problemCompleted = false;
    let syncCallCount = 0;

    const accounts = emptyPlatformAccounts();
    accounts.leetcode = {
      ...accounts.leetcode,
      id: 'pa-lc-1',
      platformUsername: 'VENKATESH-LC01',
      normalizedUsername: 'venkatesh-lc01',
      connectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
      profileUrl: 'https://leetcode.com/u/VENKATESH-LC01/',
    };

    const buildProgression = () => {
      const levels: Level[] = [
        {
          id: 'level-1',
          levelNumber: 1,
          worldId: 'world-1',
          title: 'Pebble Crossing',
          difficulty: Difficulty.EASY,
          status: LevelStatus.CURRENT,
          stars: 0,
          isPublished: true,
          completedProblemCount: problemCompleted ? 1 : 0,
          problems: [
            {
              id: 'prob-max-avg',
              title: 'Maximum Average Subarray I',
              platform: Platform.LEETCODE,
              externalProblemId: 'maximum-average-subarray-i',
              externalProblemKey: 'maximum-average-subarray-i',
              difficulty: Difficulty.EASY,
              externalUrl: 'https://leetcode.com/problems/maximum-average-subarray-i/',
              problemUrl: 'https://leetcode.com/problems/maximum-average-subarray-i/',
              order: 1,
              slotState: problemCompleted ? ProblemSlotState.COMPLETED : ProblemSlotState.AVAILABLE,
              isCompleted: problemCompleted,
              challengeState: problemChallengeState,
              verificationMethod: problemCompleted ? VerificationMethod.LEETCODE_API : null,
              verificationStatus: problemCompleted
                ? CompletionVerificationStatus.PLATFORM_VERIFIED
                : null,
              activeLaunchId:
                problemChallengeState === ProblemChallengeState.CHALLENGE_ACTIVE
                  ? 'launch-1'
                  : null,
            },
          ],
        },
      ];
      return {
        user: {
          ...profile,
          totalXP: problemCompleted ? 30 : 0,
          problemsSolved: problemCompleted ? 1 : 0,
        },
        worlds: CANONICAL_WORLDS,
        levels,
        worldSummaries: CANONICAL_WORLDS.map((w, idx) => ({
          worldId: w.id,
          completedCount: 0,
          totalCount: 20,
          earnedStars: 0,
          maxStars: 60,
          isUnlocked: idx === 0,
          isCompleted: false,
        })),
        totalStarsEarned: 0,
        maxTotalStars: 300,
      };
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        const method = init?.method ?? 'GET';
        if (href.endsWith('/api/v1/progression/me')) {
          return new Response(JSON.stringify(buildProgression()), { status: 200 });
        }
        if (href.endsWith('/api/v1/platforms/accounts')) {
          return new Response(JSON.stringify(accounts), { status: 200 });
        }
        if (href.endsWith('/api/v1/challenges/launches') && method === 'POST') {
          problemChallengeState = ProblemChallengeState.CHALLENGE_ACTIVE;
          return new Response(
            JSON.stringify({
              id: 'launch-1',
              userId: 'user-1',
              problemId: 'prob-max-avg',
              levelId: 'level-1',
              levelRevisionId: 'rev-1',
              levelNumber: 1,
              platform: Platform.LEETCODE,
              externalProblemKey: 'maximum-average-subarray-i',
              externalUrl: 'https://leetcode.com/problems/maximum-average-subarray-i/',
              status: 'ACTIVE',
              launchedAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            }),
            { status: 201 },
          );
        }
        if (href.endsWith('/api/v1/challenges/leetcode/sync') && method === 'POST') {
          syncCallCount += 1;
          problemCompleted = true;
          problemChallengeState = ProblemChallengeState.PLATFORM_VERIFIED;
          return new Response(
            JSON.stringify({
              syncedAt: new Date().toISOString(),
              handle: 'VENKATESH-LC01',
              processedSubmissions: 1,
              matchedCompletions: 1,
              newlyVerifiedAccount: true,
              warnings: [],
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAt('/map');

    const levelBtn = await screen.findByRole('button', { name: /Level 1, Pebble Crossing/i });
    fireEvent.click(levelBtn);

    fireEvent.click(await screen.findByRole('button', { name: /Open Problem/i }));
    expect(await screen.findByText('Challenge Active')).toBeInTheDocument();
    expect(syncCallCount).toBe(0);

    window.dispatchEvent(new Event('focus'));

    await waitFor(() => {
      expect(syncCallCount).toBeGreaterThanOrEqual(1);
    });
    expect(
      await screen.findByText(/Synced 1 new verified submission automatically!/i),
    ).toBeInTheDocument();
    expect(await screen.findByText('Platform Verified')).toBeInTheDocument();
  });

  it('auto-syncs legacy USER_CONFIRMED LeetCode slots on /map load without manual Confirm Solved', async () => {
    const profile = createProfile(UserRole.USER);
    useAuthStore.getState().setSession({ accessToken: 'tok-lc-upgrade', user: profile });

    let upgraded = false;
    let syncCallCount = 0;

    const accounts = emptyPlatformAccounts();
    accounts.leetcode = {
      ...accounts.leetcode,
      id: 'pa-lc-upgrade',
      platformUsername: 'VENKATESH-LC01',
      normalizedUsername: 'venkatesh-lc01',
      connectionStatus: PlatformConnectionStatus.VERIFIED,
      profileUrl: 'https://leetcode.com/u/VENKATESH-LC01/',
    };

    const buildProgression = () => ({
      user: {
        ...profile,
        totalXP: 20,
        problemsSolved: 1,
      },
      worlds: CANONICAL_WORLDS,
      levels: [
        {
          id: 'level-1',
          levelNumber: 1,
          worldId: 'world-1',
          title: 'Pebble Crossing',
          difficulty: Difficulty.EASY,
          status: LevelStatus.CURRENT,
          stars: 0,
          isPublished: true,
          completedProblemCount: 1,
          problems: [
            {
              id: 'prob-rem-dup',
              title: 'Remove Duplicates from Sorted Array',
              platform: Platform.LEETCODE,
              externalProblemId: 'remove-duplicates-from-sorted-array',
              externalProblemKey: 'remove-duplicates-from-sorted-array',
              difficulty: Difficulty.EASY,
              externalUrl: 'https://leetcode.com/problems/remove-duplicates-from-sorted-array/',
              problemUrl: 'https://leetcode.com/problems/remove-duplicates-from-sorted-array/',
              order: 1,
              slotState: ProblemSlotState.COMPLETED,
              isCompleted: true,
              challengeState: upgraded
                ? ProblemChallengeState.PLATFORM_VERIFIED
                : ProblemChallengeState.USER_CONFIRMED,
              verificationMethod: upgraded
                ? VerificationMethod.LEETCODE_API
                : VerificationMethod.LEETCODE_USER_CONFIRMATION,
              verificationStatus: upgraded
                ? CompletionVerificationStatus.PLATFORM_VERIFIED
                : CompletionVerificationStatus.USER_CONFIRMED,
              activeLaunchId: null,
            },
          ],
        },
      ],
      worldSummaries: CANONICAL_WORLDS.map((w, idx) => ({
        worldId: w.id,
        completedCount: 0,
        totalCount: 20,
        earnedStars: 0,
        maxStars: 60,
        isUnlocked: idx === 0,
        isCompleted: false,
      })),
      totalStarsEarned: 0,
      maxTotalStars: 300,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        const method = init?.method ?? 'GET';
        if (href.endsWith('/api/v1/progression/me')) {
          return new Response(JSON.stringify(buildProgression()), { status: 200 });
        }
        if (href.endsWith('/api/v1/platforms/accounts')) {
          return new Response(JSON.stringify(accounts), { status: 200 });
        }
        if (href.endsWith('/api/v1/challenges/leetcode/sync') && method === 'POST') {
          syncCallCount += 1;
          upgraded = true;
          return new Response(
            JSON.stringify({
              syncedAt: new Date().toISOString(),
              handle: 'VENKATESH-LC01',
              processedSubmissions: 2,
              matchedCompletions: 1,
              newlyVerifiedAccount: false,
              warnings: [],
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAt('/map');

    await waitFor(() => {
      expect(syncCallCount).toBe(1);
    });
    expect(
      await screen.findByText(/Synced 1 new verified submission automatically!/i),
    ).toBeInTheDocument();

    const levelBtn = await screen.findByRole('button', { name: /Level 1, Pebble Crossing/i });
    fireEvent.click(levelBtn);

    expect(await screen.findByText('Platform Verified')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm Solved/i })).not.toBeInTheDocument();
  });
});
