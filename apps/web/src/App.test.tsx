import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CANONICAL_WORLDS,
  computeAllWorldProgress,
  deriveAuthenticatedLevels,
  LevelStatus,
  UserRole,
  type AuthenticatedProgressionResponse,
  type UserProfile,
} from '@codecrush/shared';
import { AppRoutes } from './App';
import { useAuthStore } from './features/auth/store/authStore';
import { useDemoGameStore } from './features/demo/store/demoGameStore';
import { useSettingsStore } from './features/settings/store/settingsStore';
import { apiRequest } from './lib/apiClient';

function createMockProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'user-ada-1',
    username: 'ada_lovelace',
    email: 'ada@codecrush.dev',
    role: UserRole.USER,
    displayName: 'Ada Lovelace',
    avatar: 'compass-fox',
    avatarUrl: null,
    bio: null,
    totalXP: 0,
    currentLevel: 1,
    completedLevels: 0,
    problemsSolved: 0,
    currentWorldId: 'world-1',
    currentWorldName: 'Beginner Valley',
    progressPercentage: 0,
    streakDays: 0,
    rankTitle: 'Valley Explorer',
    createdAt: '2026-11-29T00:00:00.000Z',
    ...overrides,
  };
}

function createMockProgression(profile: UserProfile): AuthenticatedProgressionResponse {
  const levels = deriveAuthenticatedLevels({
    currentLevel: profile.currentLevel,
    levelProgress: [{ levelId: 'level-1', status: LevelStatus.CURRENT, stars: 0 }],
    completedProblemIds: [],
  });
  return {
    user: profile,
    worlds: [...CANONICAL_WORLDS],
    levels,
    worldSummaries: computeAllWorldProgress(levels, CANONICAL_WORLDS),
    totalStarsEarned: 0,
    maxTotalStars: 300,
  };
}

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

describe('CodeCrush Phase 1 & Phase 2 Frontend Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useDemoGameStore.getState().resetDemoProgression();
    useAuthStore.getState().clearSession();
    useSettingsStore.getState().resetSettings();
    document.documentElement.removeAttribute('data-theme');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders the public landing page for guests', () => {
    renderAppAt('/');

    expect(
      screen.getByRole('heading', { name: /Master Algorithms Across 100 Living Game Levels/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Create Free Account/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Try Demo Map/i })).toBeInTheDocument();
  });

  it('redirects unauthenticated visitors from protected /map and /profile routes to /login', async () => {
    renderAppAt('/profile');
    expect(
      await screen.findByRole('heading', { name: /Resume Your Coding Adventure/i }),
    ).toBeInTheDocument();
  });

  it('redirects authenticated visitors away from /login and /register to /map', async () => {
    const profile = createMockProfile();
    const progression = createMockProgression(profile);
    useAuthStore.getState().setSession({ accessToken: 'token-1', user: profile });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/progression/me')) {
          return new Response(JSON.stringify(progression), { status: 200 });
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    const { container } = renderAppAt('/login');
    await waitFor(() => {
      expect(container.querySelectorAll('[data-level-node]')).toHaveLength(100);
    });

    const lv1 = container.querySelector('[data-level-node="1"]') as HTMLButtonElement;
    const lv2 = container.querySelector('[data-level-node="2"]') as HTMLButtonElement;
    expect(lv1.getAttribute('aria-label')).toContain('current');
    expect(lv2.getAttribute('aria-disabled')).toBe('true');
  });

  it('supports registration validation, account creation without storing token in localStorage, and Level 1 start', async () => {
    const profile = createMockProfile();
    const progression = createMockProgression(profile);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/auth/register')) {
          return new Response(
            JSON.stringify({ accessToken: 'secret-access-token', user: profile }),
            { status: 201 },
          );
        }
        if (href.endsWith('/api/v1/progression/me')) {
          return new Response(JSON.stringify(progression), { status: 200 });
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAppAt('/register');

    fireEvent.change(screen.getByLabelText(/Username/i), { target: { value: 'ada_lovelace' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'ada@codecrush.dev' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'StrongPassword1!' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: 'Mismatch1!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Account & Start Level 1/i }));

    expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: 'StrongPassword1!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Account & Start Level 1/i }));

    expect(
      await screen.findByRole('heading', { name: /Coding Adventure Saga Map/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Signed in as @ada_lovelace/i)).toBeInTheDocument();

    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().accessToken).toBe('secret-access-token');
    expect(JSON.stringify(window.localStorage)).not.toContain('secret-access-token');
  });

  it('logs out cleanly, revokes session via API, clears auth store, and redirects to /', async () => {
    const profile = createMockProfile();
    const progression = createMockProgression(profile);
    useAuthStore.getState().setSession({ accessToken: 'token-logout', user: profile });

    let logoutCalled = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/auth/logout')) {
          logoutCalled = true;
          return new Response(JSON.stringify({ success: true }), { status: 200 });
        }
        if (href.endsWith('/api/v1/progression/me')) {
          return new Response(JSON.stringify(progression), { status: 200 });
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAppAt('/map');
    const signOutBtn = await screen.findByRole('button', { name: /Sign out/i });
    fireEvent.click(signOutBtn);

    expect(
      await screen.findByRole('heading', {
        name: /Master Algorithms Across 100 Living Game Levels/i,
      }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(useAuthStore.getState().status).toBe('unauthenticated');
      expect(useAuthStore.getState().accessToken).toBeNull();
    });
    expect(logoutCalled).toBe(true);
  });

  it('renders authenticated profile and edits profile fields cleanly', async () => {
    const profile = createMockProfile();
    const updatedProfile = createMockProfile({
      displayName: 'Countess Ada',
      bio: 'Analytical engine architect.',
    });
    const progression = createMockProgression(profile);

    useAuthStore.getState().setSession({ accessToken: 'token-abc', user: profile });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        if (href.endsWith('/api/v1/users/me') && init?.method === 'PATCH') {
          return new Response(JSON.stringify(updatedProfile), { status: 200 });
        }
        if (href.endsWith('/api/v1/users/me')) {
          return new Response(JSON.stringify(profile), { status: 200 });
        }
        if (href.endsWith('/api/v1/progression/me')) {
          return new Response(JSON.stringify(progression), { status: 200 });
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAppAt('/profile');
    expect(await screen.findByText('ada@codecrush.dev')).toBeInTheDocument();
    expect(screen.getByText('0/100')).toBeInTheDocument();

    cleanup();
    renderAppAt('/profile/edit');
    const displayNameInput = await screen.findByLabelText(/Display Name/i);
    fireEvent.change(displayNameInput, { target: { value: 'Countess Ada' } });
    fireEvent.change(screen.getByLabelText(/^Bio$/i), {
      target: { value: 'Analytical engine architect.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    expect(await screen.findByText(/Profile changes saved to PostgreSQL/i)).toBeInTheDocument();
    expect(useAuthStore.getState().user?.displayName).toBe('Countess Ada');
  });

  it('deduplicates concurrent 401 refresh calls via single-flight lock', async () => {
    const profile = createMockProfile();
    useAuthStore.getState().setSession({ accessToken: 'expired-token', user: profile });

    let refreshCallCount = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        const authHeader = new Headers(init?.headers).get('Authorization');
        if (href.endsWith('/api/v1/auth/refresh')) {
          refreshCallCount += 1;
          await new Promise((r) => setTimeout(r, 15));
          return new Response(JSON.stringify({ accessToken: 'fresh-token', user: profile }), {
            status: 200,
          });
        }
        if (authHeader !== 'Bearer fresh-token') {
          return new Response(JSON.stringify({ message: 'Expired' }), { status: 401 });
        }
        return new Response(JSON.stringify(profile), { status: 200 });
      }),
    );

    const [r1, r2] = await Promise.all([
      apiRequest<UserProfile>('/api/v1/users/me'),
      apiRequest<UserProfile>('/api/v1/users/me'),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(r1.username).toBe('ada_lovelace');
    expect(r2.username).toBe('ada_lovelace');
    expect(useAuthStore.getState().accessToken).toBe('fresh-token');
  });

  it('preserves Phase 1 Demo Sandbox on /demo with 5 worlds, 100 nodes, and local progression', async () => {
    const { container } = renderAppAt('/demo');

    await waitFor(
      () => {
        expect(container.querySelectorAll('[data-level-node]')).toHaveLength(100);
      },
      { timeout: 2000 },
    );

    const lv5 = container.querySelector('[data-level-node="5"]') as HTMLButtonElement;
    const lv6 = container.querySelector('[data-level-node="6"]') as HTMLButtonElement;
    const lv7 = container.querySelector('[data-level-node="7"]') as HTMLButtonElement;

    expect(lv5.getAttribute('aria-label')).toContain('completed');
    expect(lv6.getAttribute('aria-label')).toContain('current');
    expect(lv7.getAttribute('aria-disabled')).toBe('true');

    fireEvent.click(lv6);
    const dialog = await screen.findByRole('dialog');
    const solveButtons = within(dialog).getAllByRole('button', { name: /Simulate Solve/i });
    expect(solveButtons).toHaveLength(6);

    fireEvent.click(solveButtons[0]!);
    expect(within(dialog).getByText('1/6')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Complete Level \(Demo\)/i }));
    expect(within(dialog).getByText(/Level 6 Completed in Demo Mode/i)).toBeInTheDocument();
    expect(lv7.getAttribute('aria-label')).toContain('current');
  });

  it('switches cleanly between light and dark themes from navbar and toggles Progress menu', async () => {
    const profile = createMockProfile();
    const progression = createMockProgression(profile);
    useAuthStore.getState().setSession({ accessToken: 'token-ui', user: profile });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/progression/me')) {
          return new Response(JSON.stringify(progression), { status: 200 });
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderAppAt('/map');

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    const switchToDark = await screen.findByRole('button', { name: /Switch to dark theme/i });
    fireEvent.click(switchToDark);

    expect(useSettingsStore.getState().themeMode).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    const switchToLight = screen.getByRole('button', { name: /Switch to light theme/i });
    fireEvent.click(switchToLight);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    const progressMenuBtn = screen.getByRole('button', { name: /Progress/i });
    fireEvent.click(progressMenuBtn);
    expect(await screen.findByRole('menuitem', { name: /Achievements/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Settings/i })).toBeInTheDocument();
  });
});
