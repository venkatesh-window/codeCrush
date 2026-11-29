import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CANONICAL_WORLDS,
  Difficulty,
  ImportBatchStatus,
  ImportRowStatus,
  ImportSourceFormat,
  LevelStatus,
  Platform,
  ProblemSlotState,
  RevisionStatus,
  UserRole,
  computeAllWorldProgress,
  type AdminDashboardStats,
  type AdminLevelDetail,
  type AuthenticatedProgressionResponse,
  type CatalogProblem,
  type ImportValidationSummary,
  type Level,
  type TopicSummary,
  type UserProfile,
} from '@codecrush/shared';
import { AppRoutes } from './App';
import { useAuthStore } from './features/auth/store/authStore';
import { useDemoGameStore } from './features/demo/store/demoGameStore';

function makeProfile(role: UserRole = UserRole.USER): UserProfile {
  return {
    id: role === UserRole.ADMIN ? 'admin-1' : 'user-1',
    username: role === UserRole.ADMIN ? 'codecrush_admin' : 'player_ada',
    email: role === UserRole.ADMIN ? 'admin@codecrush.dev' : 'ada@codecrush.dev',
    role,
    displayName: role === UserRole.ADMIN ? 'Lead Curator' : 'Ada Lovelace',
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
  };
}

function makeCatalogProblems(count = 6): CatalogProblem[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `prob-${idx + 1}`,
    platform: idx % 2 === 0 ? Platform.LEETCODE : Platform.CODEFORCES,
    title: idx === 0 ? 'Two Sum' : idx === 1 ? 'Watermelon' : `Curated Challenge ${idx + 1}`,
    externalProblemKey: idx === 0 ? 'two-sum' : idx === 1 ? '4:A' : `problem-${idx + 1}`,
    problemUrl:
      idx % 2 === 0
        ? `https://leetcode.com/problems/problem-${idx + 1}/`
        : `https://codeforces.com/problemset/problem/${idx + 10}/A`,
    difficulty: idx < 4 ? Difficulty.EASY : Difficulty.MEDIUM,
    topics: [{ id: 'top-1', name: 'Arrays', slug: 'arrays' }],
    platformRating: idx % 2 === 1 ? 800 : null,
    description: null,
    isActive: true,
    assignedLevelsCount: 0,
    assignedLevelNumbers: [],
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
  }));
}

function renderRoutes(initialPath: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 3 Admin Dashboard, Problem Catalog, Level Builder & Public Map Integration', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
    useDemoGameStore.getState().resetDemoProgression();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('blocks non-admin USER role from /admin routes and hides Admin nav link', async () => {
    const userProfile = makeProfile(UserRole.USER);
    useAuthStore.getState().setSession({ accessToken: 'tok-user', user: userProfile });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 })),
    );

    renderRoutes('/admin/dashboard');

    expect(
      await screen.findByRole('heading', { name: /Administrator Access Required/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Admin$/i })).not.toBeInTheDocument();
  });

  it('renders Admin Dashboard metrics and Problem Catalog filter + create flow for ADMIN role', async () => {
    const adminProfile = makeProfile(UserRole.ADMIN);
    useAuthStore.getState().setSession({ accessToken: 'tok-admin', user: adminProfile });

    const topics: TopicSummary[] = [
      { id: 't-arrays', name: 'Arrays', slug: 'arrays', problemCount: 1 },
      { id: 't-math', name: 'Math', slug: 'math', problemCount: 1 },
    ];
    let catalog = makeCatalogProblems(2);
    const stats: AdminDashboardStats = {
      totalProblems: 2,
      activeProblems: 2,
      archivedProblems: 0,
      leetcodeProblems: 1,
      codeforcesProblems: 1,
      totalLevels: 100,
      publishedLevels: 1,
      incompleteLevels: 99,
      draftLevelsWithChanges: 1,
      totalTopics: 2,
      recentAuditLogs: [
        {
          id: 'audit-1',
          actorId: adminProfile.id,
          actorUsername: adminProfile.username,
          action: 'PROBLEM_CREATED',
          entityType: 'PROBLEM',
          entityId: 'prob-1',
          summary: 'Created LEETCODE problem "Two Sum" (two-sum)',
          createdAt: '2026-11-29T01:00:00.000Z',
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        if (href.endsWith('/api/v1/admin/dashboard')) {
          return new Response(JSON.stringify(stats), { status: 200 });
        }
        if (href.includes('/api/v1/admin/topics')) {
          return new Response(JSON.stringify(topics), { status: 200 });
        }
        if (href.includes('/api/v1/admin/problems') && init?.method === 'POST') {
          const created: CatalogProblem = {
            id: 'prob-created',
            platform: Platform.LEETCODE,
            title: 'Valid Parentheses',
            externalProblemKey: 'valid-parentheses',
            problemUrl: 'https://leetcode.com/problems/valid-parentheses/',
            difficulty: Difficulty.EASY,
            topics: [topics[0]!],
            platformRating: null,
            description: null,
            isActive: true,
            assignedLevelsCount: 0,
            assignedLevelNumbers: [],
            createdAt: '2026-11-29T02:00:00.000Z',
            updatedAt: '2026-11-29T02:00:00.000Z',
          };
          catalog = [created, ...catalog];
          return new Response(JSON.stringify(created), { status: 201 });
        }
        if (href.includes('/api/v1/admin/problems')) {
          const parsedUrl = new URL(href, 'http://localhost');
          const pf = parsedUrl.searchParams.get('platform');
          const filtered = pf ? catalog.filter((p) => p.platform === pf) : catalog;
          return new Response(
            JSON.stringify({
              items: filtered,
              total: filtered.length,
              page: 1,
              pageSize: 15,
              totalPages: 1,
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderRoutes('/admin/dashboard');
    expect(await screen.findByText(/Platform Curation Overview/i)).toBeInTheDocument();
    expect(await screen.findByText(/1 \/ 100/i)).toBeInTheDocument();
    expect(screen.getByText(/Created LEETCODE problem/i)).toBeInTheDocument();

    // Navigate via Problem Catalog tab
    fireEvent.click(screen.getByRole('link', { name: /Problem Catalog/i }));
    expect((await screen.findAllByText('Two Sum')).length).toBeGreaterThan(0);

    // Filter by Codeforces
    fireEvent.click(screen.getByRole('radio', { name: 'Codeforces' }));
    expect((await screen.findAllByText('Watermelon')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('radio', { name: 'All Platforms' }));

    // Create new problem via modal
    fireEvent.click(screen.getByRole('button', { name: /Add Problem/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Problem Title/i), {
      target: { value: 'Valid Parentheses' },
    });
    fireEvent.change(within(dialog).getByLabelText(/External Slug/i), {
      target: { value: 'valid-parentheses' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Original Platform URL/i), {
      target: { value: 'https://leetcode.com/problems/valid-parentheses/' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Create Problem/i }));

    expect((await screen.findAllByText('Valid Parentheses')).length).toBeGreaterThan(0);
  });

  it('supports bulk import preview and commit flow in Admin Import Wizard', async () => {
    const adminProfile = makeProfile(UserRole.ADMIN);
    useAuthStore.getState().setSession({ accessToken: 'tok-admin', user: adminProfile });

    const validationResponse: ImportValidationSummary = {
      batchId: 'batch-1',
      fileName: 'sample-problems.csv',
      format: ImportSourceFormat.CSV,
      status: ImportBatchStatus.VALIDATED,
      totalRows: 2,
      validRows: 1,
      invalidRows: 1,
      duplicateRows: 0,
      warningCount: 0,
      previewRows: [
        {
          rowNumber: 1,
          status: ImportRowStatus.VALID,
          raw: {},
          normalized: {
            platform: Platform.LEETCODE,
            title: 'Two Sum',
            externalProblemKey: 'two-sum',
            problemUrl: 'https://leetcode.com/problems/two-sum/',
            difficulty: Difficulty.EASY,
            topics: ['Arrays'],
            platformRating: null,
            description: null,
          },
          errors: [],
          warnings: [],
        },
        {
          rowNumber: 2,
          status: ImportRowStatus.INVALID,
          raw: { title: 'Broken Row', platform: 'CODEFORCES' },
          errors: ['Problem URL must use https://'],
          warnings: [],
        },
      ],
      errors: [
        {
          rowNumber: 2,
          status: ImportRowStatus.INVALID,
          platform: 'CODEFORCES',
          title: 'Broken Row',
          errors: ['Problem URL must use https://'],
          warnings: [],
        },
      ],
      createdAt: '2026-11-29T00:00:00.000Z',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/admin/imports/problems/validate')) {
          return new Response(JSON.stringify(validationResponse), { status: 200 });
        }
        if (href.endsWith('/api/v1/admin/imports/problems/commit')) {
          return new Response(
            JSON.stringify({
              batchId: 'batch-1',
              status: ImportBatchStatus.COMMITTED,
              dryRun: false,
              importedCount: 1,
              skippedCount: 1,
              invalidRows: 1,
              duplicateRows: 0,
              committedAt: '2026-11-29T01:00:00.000Z',
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderRoutes('/admin/problems/import');
    fireEvent.click(await screen.findByRole('button', { name: /Load Sample CSV/i }));
    fireEvent.click(screen.getByRole('button', { name: /Validate & Preview Import/i }));

    expect(
      await screen.findByText(/Validation Preview \(sample-problems\.csv\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Problem URL must use https:\/\//i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Commit 1 Valid Problem/i }));
    expect(await screen.findByText(/Bulk Import Committed to Catalog/i)).toBeInTheDocument();
  });

  it('supports level slot reordering and publishing with 6 active problems', async () => {
    const adminProfile = makeProfile(UserRole.ADMIN);
    useAuthStore.getState().setSession({ accessToken: 'tok-admin', user: adminProfile });

    const sixProblems = makeCatalogProblems(6);
    let currentDetail: AdminLevelDetail = {
      level: {
        id: 'level-1',
        levelNumber: 1,
        worldId: 'world-1',
        worldName: 'Beginner Valley',
        title: 'Pebble Crossing',
        description: null,
        difficulty: Difficulty.EASY,
        focusTopic: 'Arrays',
        xpReward: 200,
        isMilestone: false,
        isPublished: false,
        publishedSlotCount: 0,
        draftSlotCount: 6,
        hasUnpublishedChanges: true,
        publishedRevisionNumber: null,
        draftRevisionNumber: 1,
        updatedAt: '2026-11-29T00:00:00.000Z',
      },
      publishedRevision: null,
      draftRevision: {
        id: 'rev-1',
        levelId: 'level-1',
        revisionNumber: 1,
        status: RevisionStatus.DRAFT,
        title: 'Pebble Crossing',
        description: null,
        difficulty: Difficulty.EASY,
        focusTopic: 'Arrays',
        xpReward: 200,
        isMilestone: false,
        changeNote: null,
        createdAt: '2026-11-29T00:00:00.000Z',
        updatedAt: '2026-11-29T00:00:00.000Z',
        slots: sixProblems.map((problem, idx) => ({
          id: `slot-${idx + 1}`,
          slotOrder: idx + 1,
          problemId: problem.id,
          problem,
        })),
      },
      revisions: [],
      warnings: [],
    };

    let lastSavedProblemIds: string[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        if (href.endsWith('/api/v1/admin/topics')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (href.endsWith('/api/v1/admin/levels/level-1/draft') && init?.method === 'PUT') {
          const payload = JSON.parse(String(init.body)) as { problemIds: string[] };
          lastSavedProblemIds = payload.problemIds;
          return new Response(JSON.stringify(currentDetail), { status: 200 });
        }
        if (href.endsWith('/api/v1/admin/levels/level-1/publish') && init?.method === 'POST') {
          currentDetail = {
            ...currentDetail,
            level: { ...currentDetail.level, isPublished: true, publishedRevisionNumber: 1 },
          };
          return new Response(JSON.stringify(currentDetail), { status: 200 });
        }
        if (href.endsWith('/api/v1/admin/levels/level-1')) {
          return new Response(JSON.stringify(currentDetail), { status: 200 });
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    renderRoutes('/admin/levels/level-1');
    expect(await screen.findByText(/Six Coding Problem Slots \(6\/6\)/i)).toBeInTheDocument();

    // Move Slot 2 ("Watermelon") up into Slot 1
    fireEvent.click(screen.getByRole('button', { name: /Move slot 2 up/i }));

    fireEvent.click(screen.getByRole('button', { name: /Publish Revision/i }));
    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(confirmDialog).getByRole('button', { name: /Confirm & Publish Level/i }),
    );

    await waitFor(() => {
      expect(lastSavedProblemIds[0]).toBe('prob-2');
      expect(lastSavedProblemIds[1]).toBe('prob-1');
    });
  });

  it('displays published Open Problem external links on /map without mutating XP while hiding unpublished drafts', async () => {
    const userProfile = makeProfile(UserRole.USER);
    useAuthStore.getState().setSession({ accessToken: 'tok-user', user: userProfile });

    const level1Published: Level = {
      id: 'level-1',
      levelNumber: 1,
      worldId: 'world-1',
      title: 'Pebble Crossing',
      difficulty: Difficulty.EASY,
      status: LevelStatus.CURRENT,
      isCurrent: true,
      isPublished: true,
      publishedRevisionNumber: 1,
      stars: 0,
      xpReward: 200,
      focusTopic: 'Arrays',
      completedProblemCount: 0,
      problems: makeCatalogProblems(6).map((p, idx) => ({
        id: p.id,
        title: p.title,
        platform: p.platform,
        externalProblemId: p.externalProblemKey,
        externalProblemKey: p.externalProblemKey,
        difficulty: p.difficulty,
        externalUrl: p.problemUrl,
        problemUrl: p.problemUrl,
        order: idx + 1,
        topicTags: ['Arrays'],
        slotState: ProblemSlotState.AVAILABLE,
        isCompleted: false,
      })),
    };

    const level2Draft: Level = {
      id: 'level-2',
      levelNumber: 2,
      worldId: 'world-1',
      title: 'Stream Hoppers',
      difficulty: Difficulty.EASY,
      status: LevelStatus.UNLOCKED,
      isPublished: false,
      stars: 0,
      xpReward: 200,
      problems: [],
    };

    const progression: AuthenticatedProgressionResponse = {
      user: userProfile,
      worlds: [...CANONICAL_WORLDS],
      levels: [level1Published, level2Draft],
      worldSummaries: computeAllWorldProgress([level1Published, level2Draft], CANONICAL_WORLDS),
      totalStarsEarned: 0,
      maxTotalStars: 6,
    };

    const windowOpenSpy = vi.fn(() => ({}) as Window);
    vi.stubGlobal('open', windowOpenSpy);

    let launchRequested = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        const href = String(url);
        if (href.endsWith('/api/v1/progression/me')) {
          return new Response(JSON.stringify(progression), { status: 200 });
        }
        if (href.endsWith('/api/v1/challenges/launches') && init?.method === 'POST') {
          launchRequested = true;
          return new Response(
            JSON.stringify({
              id: 'launch-admin-test-1',
              userId: userProfile.id,
              problemId: level1Published.problems[0]!.id,
              levelId: level1Published.id,
              levelRevisionId: 'rev-1',
              levelNumber: 1,
              platform: level1Published.problems[0]!.platform,
              externalProblemKey: level1Published.problems[0]!.externalProblemKey,
              externalUrl: level1Published.problems[0]!.problemUrl,
              status: 'ACTIVE',
              launchedAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            }),
            { status: 201 },
          );
        }
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }),
    );

    const { container } = renderRoutes('/map');

    await waitFor(() => {
      expect(container.querySelector('[data-level-node="1"]')).toBeInTheDocument();
    });
    fireEvent.click(container.querySelector('[data-level-node="1"]') as HTMLButtonElement);

    const dialog = await screen.findByRole('dialog');
    const openButtons = within(dialog).getAllByRole('button', { name: /Open Problem/i });
    expect(openButtons).toHaveLength(6);
    fireEvent.click(openButtons[0]!);
    await waitFor(() => {
      expect(launchRequested).toBe(true);
      expect(windowOpenSpy).toHaveBeenCalledWith(
        level1Published.problems[0]!.problemUrl,
        '_blank',
        'noopener,noreferrer',
      );
    });
    expect(
      within(dialog).queryByRole('button', { name: /Simulate Solve/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Back to Map/i }));

    // Open Level 2 (unpublished draft) -> displays curation empty state
    fireEvent.click(container.querySelector('[data-level-node="2"]') as HTMLButtonElement);
    const draftDialog = await screen.findByRole('dialog');
    expect(within(draftDialog).getByText(/Level Curation in Progress/i)).toBeInTheDocument();
  });
});
