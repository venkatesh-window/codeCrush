import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  ProfileVisibility,
  UserRole,
} from '@codecrush/shared';
import { AppRoutes } from './App';
import { useAuthStore } from './features/auth/store/authStore';

function renderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 8 Frontend Security, Privacy Controls, Recovery & Legal Pages', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders lazy legal policy pages, forgot password, and independent footer notice', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 })),
    );

    renderAt('/privacy');
    expect(await screen.findByRole('heading', { name: /Privacy Policy/i })).toBeInTheDocument();
    expect(
      screen.getAllByText(/not affiliated with.*LeetCode or Codeforces/i).length,
    ).toBeGreaterThanOrEqual(1);

    cleanup();
    renderAt('/login');
    expect(await screen.findByRole('link', { name: /Forgot password\?/i })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });

  it('handles forgot-password honest delivery notice and verification page flows', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/v1/auth/forgot-password')) {
          return new Response(
            JSON.stringify({
              accepted: true,
              message:
                'If an active account matches that identifier, password reset instructions have been processed.',
              emailDelivery: {
                configured: false,
                sent: false,
                provider: 'none',
                note: 'Transactional email provider is not configured (EMAIL_PROVIDER=none).',
              },
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAt('/forgot-password');
    expect(
      await screen.findByRole('heading', { name: /Reset Password/i }, { timeout: 3000 }),
    ).toBeInTheDocument();
    const idInput = screen.getByLabelText(/Email or Username/i);
    fireEvent.change(idInput, { target: { value: 'ada@codecrush.example' } });
    fireEvent.click(screen.getByRole('button', { name: /Send Reset Instructions/i }));

    expect(
      await screen.findByText(/Transactional email provider is not configured/i),
    ).toBeInTheDocument();
  });

  it('renders Settings email verification, active sessions, data export, and delete confirmation validation', async () => {
    useAuthStore.getState().setSession({
      accessToken: 'tok-p8',
      user: {
        id: 'user-p8',
        username: 'sec_player',
        email: 'sec@codecrush.example',
        emailVerified: false,
        pendingEmail: null,
        role: UserRole.USER,
        avatar: 'compass-fox',
        avatarUrl: null,
        bio: null,
        totalXP: 100,
        currentLevel: 1,
        completedLevels: 0,
        problemsSolved: 2,
        currentWorldId: 'world-1',
        currentWorldName: 'Beginner Valley',
        progressPercentage: 0,
        streakDays: 1,
        timezone: 'Asia/Kolkata',
        dailyGoalTarget: 1,
        profileVisibility: ProfileVisibility.PUBLIC,
        showOnLeaderboard: true,
        shareActivityFeed: true,
        hiddenActivityTypes: [],
        notificationPrefs: {},
        createdAt: new Date().toISOString(),
      },
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/v1/platforms/accounts')) {
        return new Response(
          JSON.stringify({
            accounts: [],
            leetcode: {
              platform: Platform.LEETCODE,
              username: null,
              connectionStatus: PlatformConnectionStatus.NOT_CONNECTED,
              profileUrl: null,
              displayName: null,
              avatarUrl: null,
              currentRating: null,
              maximumRating: null,
              currentRank: null,
              maximumRank: null,
              contestCount: 0,
              lastOnlineAt: null,
              lastProfileSyncAt: null,
              lastSubmissionSyncAt: null,
              lastSyncStatus: PlatformSyncStatus.NEVER_SYNCED,
              lastErrorMessage: null,
              verifiedAt: null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            codeforces: {
              platform: Platform.CODEFORCES,
              username: null,
              connectionStatus: PlatformConnectionStatus.NOT_CONNECTED,
              profileUrl: null,
              displayName: null,
              avatarUrl: null,
              currentRating: null,
              maximumRating: null,
              currentRank: null,
              maximumRank: null,
              contestCount: 0,
              lastOnlineAt: null,
              lastProfileSyncAt: null,
              lastSubmissionSyncAt: null,
              lastSyncStatus: PlatformSyncStatus.NEVER_SYNCED,
              lastErrorMessage: null,
              verifiedAt: null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/extensions/status')) {
        return new Response(
          JSON.stringify({ paired: false, activeInstallationsCount: 0, installations: [] }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/gamification/daily-goal')) {
        return new Response(
          JSON.stringify({
            target: 1,
            timezone: 'Asia/Kolkata',
            todayCompleted: 0,
            goalCompleted: false,
            streakDays: 1,
            options: [1, 2, 3],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/auth/sessions/revoke-others')) {
        return new Response(JSON.stringify({ revokedCount: 1 }), { status: 200 });
      }
      if (url.includes('/api/v1/auth/sessions')) {
        return new Response(
          JSON.stringify([
            {
              id: 'sess-1',
              createdAt: new Date().toISOString(),
              lastUsedAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 86400_000).toISOString(),
              userAgent: 'Mozilla/5.0 Chrome',
              ipPrefix: '127.0.0.0/24',
              isCurrent: true,
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/users/me/delete')) {
        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/settings');
    expect(
      await screen.findByText(/Security, Verification & Data Privacy/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Unverified$/i)).toBeInTheDocument();
    expect(
      await screen.findByText(/Mozilla\/5\.0 Chrome \(Current\)/i, {}, { timeout: 3000 }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Revoke Other Sessions/i }));
    expect(await screen.findByText(/Revoked 1 other session/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Delete Account/i }));
    const confirmBtn = await screen.findByRole('button', { name: /Confirm Permanent Deletion/i });
    fireEvent.click(confirmBtn);
    expect(await screen.findByText(/^Current password is required$/i)).toBeInTheDocument();

    fireEvent.change(
      screen.getByLabelText(/Current Password/i, { selector: '#delete-account-password' }),
      {
        target: { value: 'ValidPass1' },
      },
    );
    fireEvent.change(screen.getByPlaceholderText('DELETE MY ACCOUNT'), {
      target: { value: 'DELETE MY ACCOUNT' },
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/users/me/delete')),
      ).toBe(true);
    });
  });
});
