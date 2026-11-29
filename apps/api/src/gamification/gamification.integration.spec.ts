import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  CompletionVerificationStatus,
  Difficulty,
  LevelStatus,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  ReconciliationDiscrepancyStatus,
  RevisionStatus,
  UserRole,
  VerificationMethod,
  WorldTheme,
  XPTransactionType,
} from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:5432/codecrush';
  process.env.JWT_ACCESS_SECRET = 'phase6-gamification-access-secret-32chars';
  process.env.JWT_REFRESH_SECRET = 'phase6-gamification-refresh-secret-32chars';
  process.env.JWT_ACCESS_TTL = '15m';
  process.env.JWT_REFRESH_TTL_DAYS = '7';
  process.env.JWT_EXTENSION_ACCESS_SECRET = 'phase6-ext-access-secret-key-min-32chars';
  process.env.JWT_EXTENSION_REFRESH_SECRET = 'phase6-ext-refresh-secret-key-min-32chars';
  process.env.CHALLENGE_LAUNCH_TTL_HOURS = '24';
});

import { AppModule } from '../app.module';
import { configureApp } from '../app.setup';
import { MongoService } from '../mongo/mongo.service';
import { PrismaService } from '../prisma/prisma.service';
import { GamificationEventHandler } from './events/gamification-event.handler';
import { GamificationService } from './gamification.service';

interface StoredUser {
  id: string;
  username: string;
  displayName: string | null;
  email: string | null;
  passwordHash: string | null;
  role: UserRole;
  avatar: string;
  avatarUrl: string | null;
  bio: string | null;
  totalXP: number;
  currentLevel: number;
  completedLevels: number;
  streakDays: number;
  timezone: string;
  dailyGoalTarget: number;
  gameCompletedAt: Date | null;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredProblem {
  id: string;
  platform: Platform;
  title: string;
  externalProblemKey: string;
  problemUrl: string;
  difficulty: Difficulty;
  platformRating: number | null;
  isActive: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredRevisionSlot {
  id: string;
  revisionId: string;
  problemId: string;
  slotOrder: number;
}

interface StoredRevision {
  id: string;
  levelId: string;
  revisionNumber: number;
  status: RevisionStatus;
  title: string;
  description: string | null;
  difficulty: Difficulty;
  focusTopic: string | null;
  xpReward: number;
  changeNote: string | null;
  createdById: string | null;
  publishedById: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  slots: StoredRevisionSlot[];
}

interface StoredLevel {
  id: string;
  levelNumber: number;
  worldId: string;
  title: string;
  description: string | null;
  difficulty: Difficulty;
  isMilestone: boolean;
  xpReward: number;
  focusTopic: string | null;
  isPublished: boolean;
  publishedRevisionId: string | null;
  draftRevisionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function createGamificationPrismaStub() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;

  const worlds = Array.from({ length: 5 }, (_, idx) => {
    const num = idx + 1;
    const themes = [
      WorldTheme.VALLEY,
      WorldTheme.MOUNTAINS,
      WorldTheme.FOREST,
      WorldTheme.KINGDOM,
      WorldTheme.CASTLE,
    ];
    return {
      id: `world-${num}`,
      name: `World ${num}`,
      description: `World ${num} description`,
      theme: themes[idx]!,
      startLevel: idx * 20 + 1,
      endLevel: (idx + 1) * 20,
      createdAt: new Date('2026-11-01T00:00:00.000Z'),
    };
  });

  let users: StoredUser[] = [];
  let problems: StoredProblem[] = [];
  let revisions: StoredRevision[] = [];
  let levels: StoredLevel[] = [];
  let levelProgress: Array<{
    id: string;
    userId: string;
    levelId: string;
    status: LevelStatus;
    stars: number;
    completedAt: Date | null;
  }> = [];
  let launches: Array<Record<string, unknown>> = [];
  let completions: Array<Record<string, unknown>> = [];
  let platformAccounts: Array<Record<string, unknown>> = [];
  let gamificationConfigRow: Record<string, unknown> | null = null;
  let xpTransactions: Array<{
    id: string;
    userId: string;
    amount: number;
    transactionType: XPTransactionType;
    idempotencyKey: string;
    sourceCompletionId: string | null;
    sourceLevelId: string | null;
    sourceAchievementId: string | null;
    reversedTransactionId: string | null;
    description: string;
    metadata: unknown;
    createdAt: Date;
  }> = [];
  let streaks: Array<{
    id: string;
    userId: string;
    currentStreak: number;
    longestStreak: number;
    lastActiveDate: string | null;
    streakStartDate: string | null;
    updatedAt: Date;
  }> = [];
  let dailyActivities: Array<{
    id: string;
    userId: string;
    activityDate: string;
    completedProblems: number;
    xpEarned: number;
    goalTarget: number;
    goalCompleted: boolean;
    timezone: string;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  let achievements: Array<{
    id: string;
    code: string;
    name: string;
    description: string;
    iconKey: string;
    category: string;
    targetValue: number;
    rewardXP: number;
    isActive: boolean;
    displayOrder: number;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  let userAchievements: Array<{
    id: string;
    userId: string;
    achievementId: string;
    progressValue: number;
    unlockedAt: Date | null;
    updatedAt: Date;
  }> = [];
  let rewardNotifications: Array<{
    id: string;
    userId: string;
    eventKey: string;
    levelId: string | null;
    levelNumber: number | null;
    starsEarned: number;
    xpAwarded: number;
    levelBonusXP: number;
    unlockedNextLevelNumber: number | null;
    unlockedAchievementsJson: unknown;
    isGameCompleted: boolean;
    dismissedAt: Date | null;
    createdAt: Date;
  }> = [];
  let discrepancies: Array<{
    id: string;
    userId: string;
    levelId: string;
    completionId: string | null;
    reason: string;
    detailsJson: unknown;
    status: ReconciliationDiscrepancyStatus;
    resolvedById: string | null;
    resolvedAt: Date | null;
    resolutionNote: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  let sessions: Array<Record<string, unknown>> = [];
  let extInstallations: Array<Record<string, unknown>> = [];
  let extSessions: Array<Record<string, unknown>> = [];
  let auditLogs: Array<Record<string, unknown>> = [];
  let limiters: Array<Record<string, unknown>> = [];

  const hydrateRevision = (rev: StoredRevision) => ({
    ...rev,
    createdBy: rev.createdById ? (users.find((u) => u.id === rev.createdById) ?? null) : null,
    slots: [...rev.slots]
      .sort((a, b) => a.slotOrder - b.slotOrder)
      .map((slot) => ({
        ...slot,
        problem: {
          ...problems.find((p) => p.id === slot.problemId)!,
          topics: [],
        },
      })),
  });

  const hydrateLevel = (lv: StoredLevel) => {
    const publishedRevision = lv.publishedRevisionId
      ? (revisions.find((r) => r.id === lv.publishedRevisionId) ?? null)
      : null;
    const draftRevision = lv.draftRevisionId
      ? (revisions.find((r) => r.id === lv.draftRevisionId) ?? null)
      : null;
    const levelRevs = revisions
      .filter((r) => r.levelId === lv.id)
      .sort((a, b) => b.revisionNumber - a.revisionNumber)
      .map(hydrateRevision);
    return {
      ...lv,
      world: worlds.find((w) => w.id === lv.worldId)!,
      publishedRevision: publishedRevision ? hydrateRevision(publishedRevision) : null,
      draftRevision: draftRevision ? hydrateRevision(draftRevision) : null,
      revisions: levelRevs,
    };
  };

  const hydrateLaunch = (row: Record<string, unknown>) => {
    const lv = levels.find((l) => l.id === row.levelId)!;
    const rev = revisions.find((r) => r.id === row.levelRevisionId)!;
    const prob = problems.find((p) => p.id === row.problemId)!;
    return {
      ...row,
      problem: prob,
      level: {
        ...lv,
        world: worlds.find((w) => w.id === lv.worldId)!,
      },
      levelRevision: hydrateRevision(rev),
    };
  };

  const hydrateCompletion = (row: Record<string, unknown>) => {
    const user = users.find((u) => u.id === row.userId)!;
    const problem = problems.find((p) => p.id === row.problemId)!;
    const level = row.levelId ? (levels.find((l) => l.id === row.levelId) ?? null) : null;
    return {
      ...row,
      user,
      problem,
      level: level ? hydrateLevel(level) : null,
      challengeLaunch: row.challengeLaunchId
        ? (launches.find((l) => l.id === row.challengeLaunchId) ?? null)
        : null,
      reviewedBy: row.reviewedById ? (users.find((u) => u.id === row.reviewedById) ?? null) : null,
    };
  };

  const matchesWhereStringOrOp = (val: unknown, filter: unknown): boolean => {
    if (filter === undefined) return true;
    if (filter && typeof filter === 'object') {
      const f = filter as { in?: unknown[]; not?: unknown; gt?: number };
      if (Array.isArray(f.in)) return f.in.includes(val);
      if (f.not !== undefined) return val !== f.not;
      if (f.gt !== undefined) return Number(val) > f.gt;
    }
    return val === filter;
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const prismaStub: Record<string, any> & {
    $transaction: <T>(fn: (tx: PrismaService) => Promise<T>) => Promise<T>;
  } = {
    $transaction: async <T>(fn: (tx: PrismaService) => Promise<T>): Promise<T> =>
      fn(prismaStub as unknown as PrismaService),
    world: {
      findMany: async () => [...worlds].sort((a, b) => a.startLevel - b.startLevel),
    },
    user: {
      findUnique: async ({
        where,
      }: {
        where: { id?: string; email?: string; username?: string };
      }) => {
        if (where.id) return users.find((u) => u.id === where.id) ?? null;
        if (where.email) return users.find((u) => u.email === where.email) ?? null;
        if (where.username) return users.find((u) => u.username === where.username) ?? null;
        return null;
      },
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        users.find((u) => {
          if (where.OR && Array.isArray(where.OR)) {
            return where.OR.some(
              (clause: { email?: string; username?: string }) =>
                (clause.email && u.email === clause.email) ||
                (clause.username && u.username === clause.username),
            );
          }
          return true;
        }) ?? null,
      create: async ({ data }: { data: Partial<StoredUser> & { username: string } }) => {
        const created: StoredUser = {
          id: data.id ?? nextId('user'),
          username: data.username,
          displayName: data.displayName ?? null,
          email: data.email ?? null,
          passwordHash: data.passwordHash ?? null,
          role: data.role ?? UserRole.USER,
          avatar: data.avatar ?? 'compass-fox',
          avatarUrl: data.avatarUrl ?? null,
          bio: data.bio ?? null,
          totalXP: data.totalXP ?? 0,
          currentLevel: data.currentLevel ?? 1,
          completedLevels: data.completedLevels ?? 0,
          streakDays: data.streakDays ?? 0,
          timezone: data.timezone ?? 'Asia/Kolkata',
          dailyGoalTarget: data.dailyGoalTarget ?? 1,
          gameCompletedAt: data.gameCompletedAt ?? null,
          isDemo: data.isDemo ?? false,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        users.push(created);
        return created;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const user = users.find((u) => u.id === where.id)!;
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object' && 'increment' in v) {
            (user as unknown as Record<string, number>)[k] =
              Number((user as unknown as Record<string, unknown>)[k] ?? 0) +
              Number((v as { increment: number }).increment);
          } else if (v !== undefined) {
            (user as unknown as Record<string, unknown>)[k] = v;
          }
        }
        user.updatedAt = new Date();
        return user;
      },
    },
    userSession: {
      findMany: async ({ where }: { where: { userId?: string } }) =>
        sessions.filter((s) => !where.userId || s.userId === where.userId),
      findUnique: async ({ where }: { where: { id: string } }) =>
        sessions.find((s) => s.id === where.id) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: (data.id as string) ?? nextId('sess'), ...data, createdAt: new Date() };
        sessions.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = sessions.find((s) => s.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
      updateMany: async () => ({ count: 0 }),
    },
    problem: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const row = problems.find((p) => p.id === where.id);
        return row ? { ...row, topics: [] } : null;
      },
      findMany: async ({ where }: { where?: { id?: { in?: string[] } } } = {}) =>
        problems
          .filter((p) => !where?.id?.in || where.id.in.includes(p.id))
          .map((p) => ({ ...p, topics: [] })),
    },
    level: {
      findUnique: async ({ where }: { where: { id?: string; levelNumber?: number } }) => {
        const lv = where.id
          ? levels.find((l) => l.id === where.id)
          : levels.find((l) => l.levelNumber === where.levelNumber);
        return lv ? hydrateLevel(lv) : null;
      },
      findFirst: async ({ where }: { where: { id?: string; levelNumber?: number } }) => {
        const lv = where.id
          ? levels.find((l) => l.id === where.id)
          : levels.find((l) => l.levelNumber === where.levelNumber);
        return lv ? hydrateLevel(lv) : null;
      },
      findMany: async () =>
        [...levels].sort((a, b) => a.levelNumber - b.levelNumber).map(hydrateLevel),
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredLevel> }) => {
        const lv = levels.find((l) => l.id === where.id)!;
        Object.assign(lv, data, { updatedAt: new Date() });
        return hydrateLevel(lv);
      },
    },
    levelRevision: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const rev = revisions.find((r) => r.id === where.id);
        return rev ? hydrateRevision(rev) : null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const created: StoredRevision = {
          id: nextId('rev'),
          levelId: String(data.levelId),
          revisionNumber: Number(data.revisionNumber),
          status: data.status as RevisionStatus,
          title: String(data.title),
          description: (data.description as string | null) ?? null,
          difficulty: data.difficulty as Difficulty,
          focusTopic: (data.focusTopic as string | null) ?? null,
          xpReward: Number(data.xpReward),
          changeNote: (data.changeNote as string | null) ?? null,
          createdById: (data.createdById as string | null) ?? null,
          publishedById: null,
          publishedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          slots: [],
        };
        revisions.push(created);
        return hydrateRevision(created);
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const rev = revisions.find((r) => r.id === where.id)!;
        Object.assign(rev, data, { updatedAt: new Date() });
        return hydrateRevision(rev);
      },
    },
    levelRevisionProblem: {
      findFirst: async ({ where }: { where: { revisionId: string; problemId: string } }) => {
        const rev = revisions.find((r) => r.id === where.revisionId);
        return rev?.slots.find((s) => s.problemId === where.problemId) ?? null;
      },
      findMany: async ({
        where = {},
      }: {
        where?: { problemId?: { in?: string[] }; revision?: Record<string, unknown> };
      }) => {
        const matches: Array<Record<string, unknown>> = [];
        for (const rev of revisions) {
          const lv = levels.find((l) => l.id === rev.levelId);
          for (const slot of rev.slots) {
            if (where.problemId?.in && !where.problemId.in.includes(slot.problemId)) continue;
            if (
              where.revision &&
              lv &&
              lv.publishedRevisionId !== rev.id &&
              rev.status !== RevisionStatus.DRAFT
            ) {
              continue;
            }
            matches.push({
              ...slot,
              revision: { ...rev, level: lv },
            });
          }
        }
        return matches;
      },
      deleteMany: async ({ where }: { where: { revisionId: string } }) => {
        const rev = revisions.find((r) => r.id === where.revisionId);
        if (!rev) return { count: 0 };
        const count = rev.slots.length;
        rev.slots = [];
        return { count };
      },
      createMany: async ({
        data,
      }: {
        data: Array<{ revisionId: string; problemId: string; slotOrder: number }>;
      }) => {
        for (const item of data) {
          const rev = revisions.find((r) => r.id === item.revisionId);
          rev?.slots.push({
            id: nextId('slot'),
            revisionId: item.revisionId,
            problemId: item.problemId,
            slotOrder: item.slotOrder,
          });
        }
        return { count: data.length };
      },
    },
    userLevelProgress: {
      findUnique: async ({
        where,
      }: {
        where: { userId_levelId: { userId: string; levelId: string } };
      }) =>
        levelProgress.find(
          (lp) =>
            lp.userId === where.userId_levelId.userId &&
            lp.levelId === where.userId_levelId.levelId,
        ) ?? null,
      findMany: async ({
        where = {},
      }: {
        where?: { userId?: string; levelId?: string; status?: unknown };
      }) =>
        levelProgress.filter((lp) => {
          if (where.userId && lp.userId !== where.userId) return false;
          if (where.levelId && lp.levelId !== where.levelId) return false;
          if (!matchesWhereStringOrOp(lp.status, where.status)) return false;
          return true;
        }),
      count: async ({ where = {} }: { where?: { userId?: string; status?: unknown } }) =>
        levelProgress.filter((lp) => {
          if (where.userId && lp.userId !== where.userId) return false;
          if (!matchesWhereStringOrOp(lp.status, where.status)) return false;
          return true;
        }).length,
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId_levelId: { userId: string; levelId: string } };
        create: {
          userId: string;
          levelId: string;
          status: LevelStatus;
          stars: number;
          completedAt: Date | null;
        };
        update: Partial<{ status: LevelStatus; stars: number; completedAt: Date | null }>;
      }) => {
        const existing = levelProgress.find(
          (lp) =>
            lp.userId === where.userId_levelId.userId &&
            lp.levelId === where.userId_levelId.levelId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row = { id: nextId('ulp'), ...create };
        levelProgress.push(row);
        return row;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<{ status: LevelStatus; stars: number; completedAt: Date | null }>;
      }) => {
        const row = levelProgress.find((lp) => lp.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
    },
    platformAccount: {
      findUnique: async ({
        where,
      }: {
        where: { id?: string; userId_platform?: { userId: string; platform: Platform } };
      }) => {
        if (where.id) return platformAccounts.find((pa) => pa.id === where.id) ?? null;
        if (where.userId_platform) {
          return (
            platformAccounts.find(
              (pa) =>
                pa.userId === where.userId_platform!.userId &&
                pa.platform === where.userId_platform!.platform,
            ) ?? null
          );
        }
        return null;
      },
      findMany: async ({ where }: { where: { userId: string } }) =>
        platformAccounts.filter((pa) => pa.userId === where.userId),
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId_platform: { userId: string; platform: Platform } };
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const existing = platformAccounts.find(
          (pa) =>
            pa.userId === where.userId_platform.userId &&
            pa.platform === where.userId_platform.platform,
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const row = { id: nextId('pa'), ...create, createdAt: new Date(), updatedAt: new Date() };
        platformAccounts.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = platformAccounts.find((pa) => pa.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },
    externalRateLimitState: {
      findUnique: async ({ where }: { where: { platform: Platform } }) =>
        limiters.find((l) => l.platform === where.platform) ?? null,
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { platform: Platform };
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const existing = limiters.find((l) => l.platform === where.platform);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row = { ...create };
        limiters.push(row);
        return row;
      },
    },
    challengeLaunch: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const found = launches.find((l) => {
          if (where.userId && l.userId !== where.userId) return false;
          if (where.problemId && l.problemId !== where.problemId) return false;
          if (where.levelId && l.levelId !== where.levelId) return false;
          if (where.status && l.status !== where.status) return false;
          return true;
        });
        return found ? hydrateLaunch(found) : null;
      },
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        launches
          .filter((l) => {
            if (where.userId && l.userId !== where.userId) return false;
            if (where.status && l.status !== where.status) return false;
            return true;
          })
          .map(hydrateLaunch),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: nextId('launch'),
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        launches.push(row);
        return hydrateLaunch(row);
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = launches.find((l) => l.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return hydrateLaunch(row);
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        let count = 0;
        for (const row of launches) {
          if (where.userId && row.userId !== where.userId) continue;
          if (where.status && row.status !== where.status) continue;
          Object.assign(row, data);
          count += 1;
        }
        return { count };
      },
    },
    userProblemCompletion: {
      findUnique: async ({
        where,
      }: {
        where: {
          id?: string;
          userId_problemId?: { userId: string; problemId: string };
          platform_externalSubmissionId?: { platform: Platform; externalSubmissionId: string };
        };
      }) => {
        let found: Record<string, unknown> | undefined;
        if (where.id) found = completions.find((c) => c.id === where.id);
        else if (where.userId_problemId) {
          found = completions.find(
            (c) =>
              c.userId === where.userId_problemId!.userId &&
              c.problemId === where.userId_problemId!.problemId,
          );
        } else if (where.platform_externalSubmissionId) {
          found = completions.find(
            (c) =>
              c.platform === where.platform_externalSubmissionId!.platform &&
              c.externalSubmissionId === where.platform_externalSubmissionId!.externalSubmissionId,
          );
        }
        return found ? hydrateCompletion(found) : null;
      },
      findMany: async ({ where = {} }: { where?: Record<string, unknown> }) =>
        completions
          .filter((c) => {
            if (where.userId && c.userId !== where.userId) return false;
            if (!matchesWhereStringOrOp(c.verificationStatus, where.verificationStatus))
              return false;
            if (where.platform && c.platform !== where.platform) return false;
            return true;
          })
          .map(hydrateCompletion),
      count: async ({ where = {} }: { where?: Record<string, unknown> }) =>
        completions.filter((c) => {
          if (where.userId && c.userId !== where.userId) return false;
          if (!matchesWhereStringOrOp(c.verificationStatus, where.verificationStatus)) return false;
          return true;
        }).length,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: nextId('comp'),
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        completions.push(row);
        return hydrateCompletion(row);
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = completions.find((c) => c.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return hydrateCompletion(row);
      },
    },
    gamificationConfig: {
      findUnique: async () => gamificationConfigRow,
      upsert: async ({ create }: { create: Record<string, unknown> }) => {
        if (!gamificationConfigRow) {
          gamificationConfigRow = {
            ...create,
            updatedById: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
        }
        return gamificationConfigRow;
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        gamificationConfigRow = {
          ...(gamificationConfigRow ?? {}),
          ...data,
          updatedAt: new Date(),
        };
        return gamificationConfigRow;
      },
    },
    xPTransaction: {
      findUnique: async ({ where }: { where: { idempotencyKey: string } }) =>
        xpTransactions.find((t) => t.idempotencyKey === where.idempotencyKey) ?? null,
      findFirst: async ({ where }: { where: { reversedTransactionId?: string } }) =>
        xpTransactions.find((t) => t.reversedTransactionId === where.reversedTransactionId) ?? null,
      count: async ({ where = {} }: { where?: Record<string, unknown> }) =>
        xpTransactions.filter((t) => {
          if (where.userId && t.userId !== where.userId) return false;
          if (!matchesWhereStringOrOp(t.transactionType, where.transactionType)) return false;
          return true;
        }).length,
      findMany: async ({
        where = {},
        orderBy,
        skip,
        take,
      }: {
        where?: Record<string, unknown>;
        orderBy?: { createdAt?: 'asc' | 'desc' };
        skip?: number;
        take?: number;
      }) => {
        let filtered = xpTransactions.filter((t) => {
          if (where.userId && t.userId !== where.userId) return false;
          if (where.sourceCompletionId && t.sourceCompletionId !== where.sourceCompletionId)
            return false;
          if (!matchesWhereStringOrOp(t.transactionType, where.transactionType)) return false;
          return true;
        });
        if (orderBy?.createdAt === 'desc') {
          filtered = [...filtered].reverse();
        }
        const sliced =
          typeof skip === 'number' || typeof take === 'number'
            ? filtered.slice(skip ?? 0, (skip ?? 0) + (take ?? filtered.length))
            : filtered;
        return sliced.map((row) => ({
          ...row,
          sourceLevel: row.sourceLevelId
            ? (levels.find((l) => l.id === row.sourceLevelId) ?? null)
            : null,
          sourceAchievement: row.sourceAchievementId
            ? (achievements.find((a) => a.id === row.sourceAchievementId) ?? null)
            : null,
        }));
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: nextId('xptx'),
          userId: String(data.userId),
          amount: Number(data.amount),
          transactionType: data.transactionType as XPTransactionType,
          idempotencyKey: String(data.idempotencyKey),
          sourceCompletionId: (data.sourceCompletionId as string | null) ?? null,
          sourceLevelId: (data.sourceLevelId as string | null) ?? null,
          sourceAchievementId: (data.sourceAchievementId as string | null) ?? null,
          reversedTransactionId: (data.reversedTransactionId as string | null) ?? null,
          description: String(data.description),
          metadata: data.metadata ?? null,
          createdAt: new Date(),
        };
        xpTransactions.push(row);
        return row;
      },
    },
    userStreak: {
      findUnique: async ({ where }: { where: { userId: string } }) =>
        streaks.find((s) => s.userId === where.userId) ?? null,
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId: string };
        create: {
          userId: string;
          currentStreak: number;
          longestStreak: number;
          lastActiveDate: string | null;
          streakStartDate: string | null;
        };
        update: Partial<(typeof streaks)[number]>;
      }) => {
        const existing = streaks.find((s) => s.userId === where.userId);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const row = { id: nextId('str'), ...create, updatedAt: new Date() };
        streaks.push(row);
        return row;
      },
    },
    dailyActivity: {
      findUnique: async ({
        where,
      }: {
        where: { userId_activityDate: { userId: string; activityDate: string } };
      }) =>
        dailyActivities.find(
          (d) =>
            d.userId === where.userId_activityDate.userId &&
            d.activityDate === where.userId_activityDate.activityDate,
        ) ?? null,
      findMany: async ({
        where = {},
      }: {
        where?: { userId?: string; completedProblems?: { gt?: number } };
      }) =>
        dailyActivities
          .filter((d) => {
            if (where.userId && d.userId !== where.userId) return false;
            if (!matchesWhereStringOrOp(d.completedProblems, where.completedProblems)) return false;
            return true;
          })
          .sort((a, b) => a.activityDate.localeCompare(b.activityDate)),
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId_activityDate: { userId: string; activityDate: string } };
        create: Omit<(typeof dailyActivities)[number], 'id' | 'createdAt' | 'updatedAt'>;
        update: Partial<(typeof dailyActivities)[number]>;
      }) => {
        const existing = dailyActivities.find(
          (d) =>
            d.userId === where.userId_activityDate.userId &&
            d.activityDate === where.userId_activityDate.activityDate,
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const row = {
          id: nextId('day'),
          ...create,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        dailyActivities.push(row);
        return row;
      },
    },
    achievement: {
      findMany: async () => [...achievements].sort((a, b) => a.displayOrder - b.displayOrder),
      findUnique: async ({ where }: { where: { id?: string; code?: string } }) =>
        (where.id
          ? achievements.find((a) => a.id === where.id)
          : achievements.find((a) => a.code === where.code)) ?? null,
      upsert: async ({
        where,
        create,
      }: {
        where: { code: string };
        create: Omit<(typeof achievements)[number], 'id' | 'createdAt' | 'updatedAt'>;
      }) => {
        const existing = achievements.find((a) => a.code === where.code);
        if (existing) return existing;
        const row = {
          id: nextId('ach'),
          ...create,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        achievements.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = achievements.find((a) => a.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },
    userAchievement: {
      findMany: async ({ where }: { where: { userId: string } }) =>
        userAchievements
          .filter((ua) => ua.userId === where.userId)
          .map((ua) => ({
            ...ua,
            achievement: achievements.find((a) => a.id === ua.achievementId)!,
          })),
      create: async ({
        data,
      }: {
        data: {
          userId: string;
          achievementId: string;
          progressValue: number;
          unlockedAt: Date | null;
        };
      }) => {
        const row = { id: nextId('uach'), ...data, updatedAt: new Date() };
        userAchievements.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = userAchievements.find((ua) => ua.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId_achievementId: { userId: string; achievementId: string } };
        create: Omit<(typeof userAchievements)[number], 'id' | 'updatedAt'>;
        update: Partial<(typeof userAchievements)[number]>;
      }) => {
        const existing = userAchievements.find(
          (ua) =>
            ua.userId === where.userId_achievementId.userId &&
            ua.achievementId === where.userId_achievementId.achievementId,
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const row = { id: nextId('uach'), ...create, updatedAt: new Date() };
        userAchievements.push(row);
        return row;
      },
    },
    rewardNotification: {
      findUnique: async ({ where }: { where: { id?: string; eventKey?: string } }) =>
        (where.id
          ? rewardNotifications.find((n) => n.id === where.id)
          : rewardNotifications.find((n) => n.eventKey === where.eventKey)) ?? null,
      findMany: async ({
        where = {},
      }: {
        where?: { userId?: string; dismissedAt?: Date | null };
      }) =>
        rewardNotifications.filter((n) => {
          if (where.userId && n.userId !== where.userId) return false;
          if (where.dismissedAt === null && n.dismissedAt !== null) return false;
          return true;
        }),
      create: async ({
        data,
      }: {
        data: Omit<(typeof rewardNotifications)[number], 'id' | 'dismissedAt' | 'createdAt'>;
      }) => {
        const row = {
          id: nextId('notif'),
          ...data,
          dismissedAt: null,
          createdAt: new Date(),
        };
        rewardNotifications.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = rewardNotifications.find((n) => n.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
    },
    progressionDiscrepancy: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const row = discrepancies.find((d) => d.id === where.id);
        if (!row) return null;
        return {
          ...row,
          user: users.find((u) => u.id === row.userId)!,
          level: levels.find((l) => l.id === row.levelId) ?? null,
        };
      },
      findMany: async ({
        where = {},
      }: {
        where?: { status?: ReconciliationDiscrepancyStatus; userId?: string };
      }) =>
        discrepancies
          .filter((d) => {
            if (where.status && d.status !== where.status) return false;
            if (where.userId && d.userId !== where.userId) return false;
            return true;
          })
          .map((row) => ({
            ...row,
            user: users.find((u) => u.id === row.userId)!,
            level: levels.find((l) => l.id === row.levelId) ?? null,
          })),
      create: async ({
        data,
      }: {
        data: {
          userId: string;
          levelId: string;
          completionId?: string | null;
          reason: string;
          detailsJson?: unknown;
          status: ReconciliationDiscrepancyStatus;
        };
      }) => {
        const row = {
          id: nextId('disc'),
          userId: data.userId,
          levelId: data.levelId,
          completionId: data.completionId ?? null,
          reason: data.reason,
          detailsJson: data.detailsJson ?? null,
          status: data.status,
          resolvedById: null,
          resolvedAt: null,
          resolutionNote: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        discrepancies.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = discrepancies.find((d) => d.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return {
          ...row,
          user: users.find((u) => u.id === row.userId)!,
          level: levels.find((l) => l.id === row.levelId) ?? null,
        };
      },
    },
    adminAuditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: nextId('aud'), ...data, createdAt: new Date() };
        auditLogs.push(row);
        return row;
      },
      findMany: async () => auditLogs,
      count: async () => auditLogs.length,
    },
    extensionInstallation: {
      findMany: async () => extInstallations,
      updateMany: async () => ({ count: 0 }),
    },
    extensionPairingCode: {
      updateMany: async () => ({ count: 0 }),
    },
    extensionSession: {
      findMany: async () => extSessions,
      updateMany: async () => ({ count: 0 }),
    },
  };

  return {
    prismaStub,
    getUsers: () => users,
    getXpTransactions: () => xpTransactions,
    getAuditLogs: () => auditLogs,
    seed: async () => {
      seq = 1;
      gamificationConfigRow = null;
      xpTransactions = [];
      streaks = [];
      dailyActivities = [];
      achievements = [];
      userAchievements = [];
      rewardNotifications = [];
      discrepancies = [];
      launches = [];
      completions = [];
      platformAccounts = [];
      sessions = [];
      extInstallations = [];
      extSessions = [];
      auditLogs = [];
      limiters = [];
      levelProgress = [];
      problems = [];
      revisions = [];
      levels = [];

      const passwordHash = await argon2.hash('Phase6Pass!2026');
      users = [
        {
          id: 'user-player-1',
          username: 'player_one',
          displayName: 'Player One',
          email: 'player1@codecrush.dev',
          passwordHash,
          role: UserRole.USER,
          avatar: 'compass-fox',
          avatarUrl: null,
          bio: null,
          totalXP: 0,
          currentLevel: 1,
          completedLevels: 0,
          streakDays: 0,
          timezone: 'Asia/Kolkata',
          dailyGoalTarget: 1,
          gameCompletedAt: null,
          isDemo: false,
          createdAt: new Date('2026-11-01T00:00:00.000Z'),
          updatedAt: new Date('2026-11-01T00:00:00.000Z'),
        },
        {
          id: 'user-admin-1',
          username: 'gamemaster',
          displayName: 'Game Master',
          email: 'admin@codecrush.dev',
          passwordHash,
          role: UserRole.ADMIN,
          avatar: 'star-owl',
          avatarUrl: null,
          bio: null,
          totalXP: 0,
          currentLevel: 1,
          completedLevels: 0,
          streakDays: 0,
          timezone: 'UTC',
          dailyGoalTarget: 1,
          gameCompletedAt: null,
          isDemo: false,
          createdAt: new Date('2026-11-01T00:00:00.000Z'),
          updatedAt: new Date('2026-11-01T00:00:00.000Z'),
        },
      ];

      // Create 18 problems covering Level 1 (6), Level 2 (6), and Level 100 (6), plus 1 extra for draft swap.
      const makeProblem = (
        id: string,
        platform: Platform,
        key: string,
        title: string,
        difficulty: Difficulty,
      ): StoredProblem => ({
        id,
        platform,
        title,
        externalProblemKey: key,
        problemUrl:
          platform === Platform.LEETCODE
            ? `https://leetcode.com/problems/${key}/`
            : `https://codeforces.com/problemset/problem/1/${key.replace('1', '')}`,
        difficulty,
        platformRating: platform === Platform.CODEFORCES ? 1000 : null,
        isActive: true,
        isArchived: false,
        createdAt: new Date('2026-11-01T00:00:00.000Z'),
        updatedAt: new Date('2026-11-01T00:00:00.000Z'),
      });

      problems = [
        // Level 1: Easy x2, Medium x2, Hard x2 across Codeforces & LeetCode
        makeProblem('prob-1', Platform.CODEFORCES, '100A', 'CF Easy Alpha', Difficulty.EASY),
        makeProblem('prob-2', Platform.CODEFORCES, '100B', 'CF Medium Beta', Difficulty.MEDIUM),
        makeProblem('prob-3', Platform.LEETCODE, 'two-sum-l1', 'LC Hard Gamma', Difficulty.HARD),
        makeProblem('prob-4', Platform.CODEFORCES, '100D', 'CF Easy Delta', Difficulty.EASY),
        makeProblem('prob-5', Platform.CODEFORCES, '100E', 'CF Medium Epsilon', Difficulty.MEDIUM),
        makeProblem('prob-6', Platform.CODEFORCES, '100F', 'CF Easy Zeta', Difficulty.EASY),
        // Level 2
        makeProblem('prob-7', Platform.CODEFORCES, '200A', 'L2 CF One', Difficulty.EASY),
        makeProblem('prob-8', Platform.CODEFORCES, '200B', 'L2 CF Two', Difficulty.MEDIUM),
        makeProblem('prob-9', Platform.CODEFORCES, '200C', 'L2 CF Three', Difficulty.MEDIUM),
        makeProblem('prob-10', Platform.CODEFORCES, '200D', 'L2 CF Four', Difficulty.HARD),
        makeProblem('prob-11', Platform.CODEFORCES, '200E', 'L2 CF Five', Difficulty.EASY),
        makeProblem('prob-12', Platform.CODEFORCES, '200F', 'L2 CF Six', Difficulty.EASY),
        // Replacement problem for v2 publish
        makeProblem(
          'prob-19',
          Platform.CODEFORCES,
          '299Z',
          'L2 Replacement Problem',
          Difficulty.HARD,
        ),
        // Level 100
        makeProblem('prob-13', Platform.CODEFORCES, '1000A', 'L100 One', Difficulty.HARD),
        makeProblem('prob-14', Platform.CODEFORCES, '1000B', 'L100 Two', Difficulty.HARD),
        makeProblem('prob-15', Platform.CODEFORCES, '1000C', 'L100 Three', Difficulty.MEDIUM),
        makeProblem('prob-16', Platform.CODEFORCES, '1000D', 'L100 Four', Difficulty.MEDIUM),
        makeProblem('prob-17', Platform.CODEFORCES, '1000E', 'L100 Five', Difficulty.EASY),
        makeProblem('prob-18', Platform.CODEFORCES, '1000F', 'L100 Six', Difficulty.EASY),
      ];

      // Create all 100 levels; publish Level 1, Level 2, Level 100.
      for (let num = 1; num <= 100; num++) {
        const worldIdx = Math.floor((num - 1) / 20);
        const levelId = `level-${num}`;
        let publishedRevisionId: string | null = null;

        if (num === 1 || num === 2 || num === 100) {
          const revId = `rev-l${num}-1`;
          const probOffset = num === 1 ? 0 : num === 2 ? 6 : 13;
          const slots: StoredRevisionSlot[] = Array.from({ length: 6 }, (_, i) => ({
            id: nextId('slot'),
            revisionId: revId,
            problemId: problems[probOffset + i]!.id,
            slotOrder: i + 1,
          }));
          revisions.push({
            id: revId,
            levelId,
            revisionNumber: 1,
            status: RevisionStatus.PUBLISHED,
            title: `Level ${num}`,
            description: `Challenge set ${num}`,
            difficulty: num === 100 ? Difficulty.HARD : Difficulty.EASY,
            focusTopic: 'Arrays',
            xpReward: 100,
            changeNote: 'Initial publish',
            createdById: 'user-admin-1',
            publishedById: 'user-admin-1',
            publishedAt: new Date('2026-11-01T00:00:00.000Z'),
            createdAt: new Date('2026-11-01T00:00:00.000Z'),
            updatedAt: new Date('2026-11-01T00:00:00.000Z'),
            slots,
          });
          publishedRevisionId = revId;
        }

        levels.push({
          id: levelId,
          levelNumber: num,
          worldId: worlds[worldIdx]!.id,
          title: `Level ${num}`,
          description: `Stage ${num}`,
          difficulty: num === 100 ? Difficulty.HARD : Difficulty.EASY,
          isMilestone: num % 20 === 0,
          xpReward: 100,
          focusTopic: 'Arrays',
          isPublished: publishedRevisionId !== null,
          publishedRevisionId,
          draftRevisionId: null,
          createdAt: new Date('2026-11-01T00:00:00.000Z'),
          updatedAt: new Date('2026-11-01T00:00:00.000Z'),
        });
      }

      levelProgress = [
        {
          id: nextId('ulp'),
          userId: 'user-player-1',
          levelId: 'level-1',
          status: LevelStatus.CURRENT,
          stars: 0,
          completedAt: null,
        },
      ];

      platformAccounts = [
        {
          id: 'pa-cf-1',
          userId: 'user-player-1',
          platform: Platform.CODEFORCES,
          username: 'player_cf',
          normalizedUsername: 'player_cf',
          status: PlatformConnectionStatus.VERIFIED,
          syncStatus: PlatformSyncStatus.SUCCESS,
          linkedAt: new Date('2026-11-01T00:00:00.000Z'),
          verifiedAt: new Date('2026-11-01T00:00:00.000Z'),
          lastSyncedAt: new Date('2026-11-01T00:00:00.000Z'),
        },
        {
          id: 'pa-lc-1',
          userId: 'user-player-1',
          platform: Platform.LEETCODE,
          username: 'player_lc',
          normalizedUsername: 'player_lc',
          status: PlatformConnectionStatus.VERIFIED,
          syncStatus: PlatformSyncStatus.SUCCESS,
          linkedAt: new Date('2026-11-01T00:00:00.000Z'),
          verifiedAt: new Date('2026-11-01T00:00:00.000Z'),
          lastSyncedAt: null,
        },
      ];
    },
    seedDirectCompletion: async (input: {
      userId: string;
      problemId: string;
      levelId: string | null;
      levelRevisionId: string | null;
      platform: Platform;
      solvedAt: Date;
      verificationMethod?: VerificationMethod;
      verificationStatus?: CompletionVerificationStatus;
      externalSubmissionId?: string | null;
    }) => {
      const row = {
        id: nextId('comp'),
        userId: input.userId,
        problemId: input.problemId,
        levelId: input.levelId,
        levelRevisionId: input.levelRevisionId,
        challengeLaunchId: null,
        platform: input.platform,
        verificationMethod: input.verificationMethod ?? VerificationMethod.CODEFORCES_API,
        verificationStatus:
          input.verificationStatus ?? CompletionVerificationStatus.PLATFORM_VERIFIED,
        externalSubmissionId: input.externalSubmissionId ?? `ext-${seq}`,
        externalVerdict: 'OK',
        externalProblemKey:
          problems.find((p) => p.id === input.problemId)?.externalProblemKey ?? 'key',
        solvedAt: input.solvedAt,
        reviewedById: null,
        reviewedAt: null,
        rejectionReason: null,
      };
      completions.push(row);
      return row;
    },
    seedCompletedMiddleLevels: async (userId: string) => {
      const now = new Date('2026-11-11T08:00:00.000Z');
      for (let num = 2; num <= 99; num += 1) {
        const levelId = `level-${num}`;
        const lv = levels.find((l) => l.id === levelId)!;
        if (!lv.publishedRevisionId) {
          const revId = `rev-l${num}-1`;
          const slots: StoredRevisionSlot[] = [];
          for (let s = 1; s <= 6; s += 1) {
            const probId = `prob-m-${num}-${s}`;
            problems.push({
              id: probId,
              platform: Platform.CODEFORCES,
              title: `Middle L${num} P${s}`,
              externalProblemKey: `M${num}${s}`,
              problemUrl: `https://codeforces.com/problemset/problem/${num}/A`,
              difficulty: Difficulty.EASY,
              platformRating: 900,
              isActive: true,
              isArchived: false,
              createdAt: now,
              updatedAt: now,
            });
            slots.push({
              id: nextId('slot'),
              revisionId: revId,
              problemId: probId,
              slotOrder: s,
            });
          }
          revisions.push({
            id: revId,
            levelId,
            revisionNumber: 1,
            status: RevisionStatus.PUBLISHED,
            title: `Level ${num}`,
            description: `Stage ${num}`,
            difficulty: Difficulty.EASY,
            focusTopic: 'Arrays',
            xpReward: 100,
            changeNote: 'Seed publish',
            createdById: 'user-admin-1',
            publishedById: 'user-admin-1',
            publishedAt: now,
            createdAt: now,
            updatedAt: now,
            slots,
          });
          lv.isPublished = true;
          lv.publishedRevisionId = revId;
        }
        const activeRev = revisions.find((r) => r.id === lv.publishedRevisionId)!;
        for (const slot of activeRev.slots) {
          if (!completions.some((c) => c.userId === userId && c.problemId === slot.problemId)) {
            completions.push({
              id: nextId('comp'),
              userId,
              problemId: slot.problemId,
              levelId,
              levelRevisionId: activeRev.id,
              challengeLaunchId: null,
              platform: Platform.CODEFORCES,
              verificationMethod: VerificationMethod.CODEFORCES_API,
              verificationStatus: CompletionVerificationStatus.PLATFORM_VERIFIED,
              externalSubmissionId: `ext-mid-${num}-${slot.slotOrder}`,
              externalVerdict: 'OK',
              externalProblemKey: `M${num}${slot.slotOrder}`,
              solvedAt: now,
              reviewedById: null,
              reviewedAt: null,
              rejectionReason: null,
            });
          }
        }
      }
    },
  };
}

describe('Phase 6 Gamification Engine & Integration', () => {
  const store = createGamificationPrismaStub();
  let app: INestApplication;
  let eventHandler: GamificationEventHandler;
  let gamificationService: GamificationService;
  let playerToken = '';
  let adminToken = '';

  const loginAs = async (email: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: email, password: 'Phase6Pass!2026' })
      .expect(200);
    return String(res.body.accessToken);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(store.prismaStub)
      .overrideProvider(MongoService)
      .useValue({ getStatus: async () => 'disconnected' })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    eventHandler = app.get(GamificationEventHandler);
    gamificationService = app.get(GamificationService);
  });

  beforeEach(async () => {
    await store.seed();
    playerToken = await loginAs('player1@codecrush.dev');
    adminToken = await loginAs('admin@codecrush.dev');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('awards difficulty XP, enforces idempotent ledger & non-negative invariant, unlocks Level 2 at 6/6, and completes Level 100', async () => {
    const agent = request(app.getHttpServer());

    // Cannot launch Level 2 while Level 2 is still LOCKED
    await agent
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${playerToken}`)
      .send({ levelId: 'level-2', problemId: 'prob-7' })
      .expect(403);

    // Problem 1: EASY (+10 XP) on Codeforces + daily-first (+5) + daily-goal (+5) + FIRST_STEPS (+10) + CODEFORCES_CHALLENGER (+15) = 45
    const comp1 = await store.seedDirectCompletion({
      userId: 'user-player-1',
      problemId: 'prob-1',
      levelId: 'level-1',
      levelRevisionId: 'rev-l1-1',
      platform: Platform.CODEFORCES,
      solvedAt: new Date('2026-11-10T10:00:00.000Z'),
    });
    const out1 = await store.prismaStub.$transaction((tx) =>
      eventHandler.handleEligibleCompletionInTx(
        tx as never,
        comp1.id,
        new Date('2026-11-10T10:00:00.000Z'),
      ),
    );
    expect(out1.processed).toBe(true);
    expect(out1.xpAwarded).toBe(45);

    // Duplicate event replay for comp1 must award 0 extra XP
    const replay1 = await store.prismaStub.$transaction((tx) =>
      eventHandler.handleEligibleCompletionInTx(
        tx as never,
        comp1.id,
        new Date('2026-11-10T10:01:00.000Z'),
      ),
    );
    expect(replay1.xpAwarded).toBe(0);

    // Manual deduction below 0 must fail cleanly
    await agent
      .post('/api/v1/admin/gamification/adjust-xp')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 'user-player-1', amount: -500, reason: 'Invalid negative deduction test' })
      .expect(400);

    // Problem 2: MEDIUM (+20 XP) => 2/6 => 1 star
    const comp2 = await store.seedDirectCompletion({
      userId: 'user-player-1',
      problemId: 'prob-2',
      levelId: 'level-1',
      levelRevisionId: 'rev-l1-1',
      platform: Platform.CODEFORCES,
      solvedAt: new Date('2026-11-10T10:05:00.000Z'),
    });
    await store.prismaStub.$transaction((tx) =>
      eventHandler.handleEligibleCompletionInTx(
        tx as never,
        comp2.id,
        new Date('2026-11-10T10:05:00.000Z'),
      ),
    );

    let progRes = await agent
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    let lv1 = progRes.body.levels.find((l: { id: string }) => l.id === 'level-1');
    expect(lv1.stars).toBe(1);
    expect(lv1.status).toBe(LevelStatus.IN_PROGRESS);

    // Problem 3: HARD (+30 XP) on LeetCode (USER_CONFIRMED) => 3/6 => still 1 star; unlocks LEETCODE_ADVENTURER & PLATFORM_EXPLORER
    const comp3 = await store.seedDirectCompletion({
      userId: 'user-player-1',
      problemId: 'prob-3',
      levelId: 'level-1',
      levelRevisionId: 'rev-l1-1',
      platform: Platform.LEETCODE,
      verificationMethod: VerificationMethod.LEETCODE_USER_CONFIRMATION,
      verificationStatus: CompletionVerificationStatus.USER_CONFIRMED,
      externalSubmissionId: null,
      solvedAt: new Date('2026-11-10T10:10:00.000Z'),
    });
    await store.prismaStub.$transaction((tx) =>
      eventHandler.handleEligibleCompletionInTx(
        tx as never,
        comp3.id,
        new Date('2026-11-10T10:10:00.000Z'),
      ),
    );

    // Problem 4 (4/6 => 2 stars) & Problem 5 (5/6 => 2 stars)
    for (const pid of ['prob-4', 'prob-5']) {
      const c = await store.seedDirectCompletion({
        userId: 'user-player-1',
        problemId: pid,
        levelId: 'level-1',
        levelRevisionId: 'rev-l1-1',
        platform: Platform.CODEFORCES,
        solvedAt: new Date('2026-11-10T10:15:00.000Z'),
      });
      await store.prismaStub.$transaction((tx) =>
        eventHandler.handleEligibleCompletionInTx(
          tx as never,
          c.id,
          new Date('2026-11-10T10:15:00.000Z'),
        ),
      );
    }

    progRes = await agent
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    lv1 = progRes.body.levels.find((l: { id: string }) => l.id === 'level-1');
    expect(lv1.stars).toBe(2);
    expect(lv1.status).toBe(LevelStatus.IN_PROGRESS);

    // Still blocked from launching Level 2 at 5/6
    await agent
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${playerToken}`)
      .send({ levelId: 'level-2', problemId: 'prob-7' })
      .expect(403);

    // Problem 6 completes Level 1 (6/6 -> 3 stars, +25 level bonus, unlocks Level 2, creates celebration)
    const comp6 = await store.seedDirectCompletion({
      userId: 'user-player-1',
      problemId: 'prob-6',
      levelId: 'level-1',
      levelRevisionId: 'rev-l1-1',
      platform: Platform.CODEFORCES,
      solvedAt: new Date('2026-11-10T10:20:00.000Z'),
    });
    const out6 = await store.prismaStub.$transaction((tx) =>
      eventHandler.handleEligibleCompletionInTx(
        tx as never,
        comp6.id,
        new Date('2026-11-10T10:20:00.000Z'),
      ),
    );
    expect(out6.completedLevelsCount).toBe(1);
    expect(out6.currentLevel).toBe(2);
    expect(out6.unlockedLevelNumbers).toContain(2);

    progRes = await agent
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    lv1 = progRes.body.levels.find((l: { id: string }) => l.id === 'level-1');
    const lv2 = progRes.body.levels.find((l: { id: string }) => l.id === 'level-2');
    expect(lv1.status).toBe(LevelStatus.COMPLETED);
    expect(lv1.stars).toBe(3);
    expect([LevelStatus.CURRENT, LevelStatus.UNLOCKED]).toContain(lv2.status);
    expect(progRes.body.pendingCelebrations).toHaveLength(1);
    expect(progRes.body.pendingCelebrations[0].levelNumber).toBe(1);

    // Launching Level 2 now succeeds
    await agent
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${playerToken}`)
      .send({ levelId: 'level-2', problemId: 'prob-7' })
      .expect(201);

    // Dismissing the notification clears pendingCelebrations
    const notifId = progRes.body.pendingCelebrations[0].id;
    await agent
      .post(`/api/v1/gamification/notifications/${notifId}/dismiss`)
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);

    const afterDismiss = await agent
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    expect(afterDismiss.body.pendingCelebrations).toHaveLength(0);

    // Ledger balance invariant: SUM(XPTransaction.amount) === User.totalXP
    const ledgerSum = store
      .getXpTransactions()
      .filter((t) => t.userId === 'user-player-1')
      .reduce((acc, t) => acc + t.amount, 0);
    const storedPlayer = store.getUsers().find((u) => u.id === 'user-player-1')!;
    expect(ledgerSum).toBe(storedPlayer.totalXP);
    expect(storedPlayer.totalXP).toBeGreaterThan(0);

    // Complete middle levels 2..99 and Level 100 -> verify gameCompletedAt + WORLD_CHAMPION + GAME_CONQUEROR (+500 XP)
    await store.seedCompletedMiddleLevels('user-player-1');
    for (const pid of ['prob-13', 'prob-14', 'prob-15', 'prob-16', 'prob-17', 'prob-18']) {
      const c = await store.seedDirectCompletion({
        userId: 'user-player-1',
        problemId: pid,
        levelId: 'level-100',
        levelRevisionId: 'rev-l100-1',
        platform: Platform.CODEFORCES,
        solvedAt: new Date('2026-11-11T10:00:00.000Z'),
      });
      await store.prismaStub.$transaction((tx) =>
        eventHandler.handleEligibleCompletionInTx(
          tx as never,
          c.id,
          new Date('2026-11-11T10:00:00.000Z'),
        ),
      );
    }
    const post100 = await agent
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    expect(post100.body.user.gameCompletedAt).not.toBeNull();
    expect(
      post100.body.pendingCelebrations.some(
        (n: { levelNumber: number; isGameCompleted: boolean }) =>
          n.levelNumber === 100 && n.isGameCompleted === true,
      ),
    ).toBe(true);
    for (const code of ['PLATFORM_EXPLORER', 'WORLD_CHAMPION', 'GAME_CONQUEROR']) {
      const achRes = await agent
        .get(`/api/v1/gamification/achievements/${code}`)
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(200);
      expect(achRes.body.isUnlocked).toBe(true);
    }
  }, 15000);

  it('tracks timezone calendar boundaries, DST transitions, single daily streak increment, and 3-day milestone bonus', async () => {
    const agent = request(app.getHttpServer());

    await agent
      .patch('/api/v1/gamification/timezone')
      .set('Authorization', `Bearer ${playerToken}`)
      .send({ timezone: 'Asia/Kolkata' })
      .expect(200);

    // Solve 1: 2026-11-01 23:50 IST (18:20 UTC) -> 2026-11-01
    const cDay1 = await store.seedDirectCompletion({
      userId: 'user-player-1',
      problemId: 'prob-1',
      levelId: 'level-1',
      levelRevisionId: 'rev-l1-1',
      platform: Platform.CODEFORCES,
      solvedAt: new Date('2026-11-01T18:20:00.000Z'),
    });
    await store.prismaStub.$transaction((tx) =>
      eventHandler.handleEligibleCompletionInTx(
        tx as never,
        cDay1.id,
        new Date('2026-11-01T18:20:00.000Z'),
      ),
    );

    // Solve 2: 2026-11-02 00:10 IST (2026-11-01T18:40Z) -> consecutive day 2026-11-02
    const cDay2 = await store.seedDirectCompletion({
      userId: 'user-player-1',
      problemId: 'prob-2',
      levelId: 'level-1',
      levelRevisionId: 'rev-l1-1',
      platform: Platform.CODEFORCES,
      solvedAt: new Date('2026-11-01T18:40:00.000Z'),
    });
    await store.prismaStub.$transaction((tx) =>
      eventHandler.handleEligibleCompletionInTx(
        tx as never,
        cDay2.id,
        new Date('2026-11-01T18:40:00.000Z'),
      ),
    );

    // Solve 3: still 2026-11-02 in IST -> same day must NOT bump streak beyond 2
    const cSameDay = await store.seedDirectCompletion({
      userId: 'user-player-1',
      problemId: 'prob-4',
      levelId: 'level-1',
      levelRevisionId: 'rev-l1-1',
      platform: Platform.CODEFORCES,
      solvedAt: new Date('2026-11-02T10:00:00.000Z'),
    });
    const outSameDay = await store.prismaStub.$transaction((tx) =>
      eventHandler.handleEligibleCompletionInTx(
        tx as never,
        cSameDay.id,
        new Date('2026-11-02T10:00:00.000Z'),
      ),
    );
    expect(outSameDay.currentStreak).toBe(2);

    // Solve 4: 2026-11-03 IST -> streak 3 unlocks +15 XP streak-milestone:...:3 once
    const cDay3 = await store.seedDirectCompletion({
      userId: 'user-player-1',
      problemId: 'prob-5',
      levelId: 'level-1',
      levelRevisionId: 'rev-l1-1',
      platform: Platform.CODEFORCES,
      solvedAt: new Date('2026-11-03T10:00:00.000Z'),
    });
    const outDay3 = await store.prismaStub.$transaction((tx) =>
      eventHandler.handleEligibleCompletionInTx(
        tx as never,
        cDay3.id,
        new Date('2026-11-03T10:00:00.000Z'),
      ),
    );
    expect(outDay3.currentStreak).toBe(3);

    const milestoneTxs = store
      .getXpTransactions()
      .filter((t) => t.idempotencyKey === 'streak-milestone:user-player-1:3');
    expect(milestoneTxs).toHaveLength(1);
    expect(milestoneTxs[0]?.amount).toBe(15);

    // Switching timezone to America/New_York across DST recomputes active dates cleanly
    const tzRes = await agent
      .patch('/api/v1/gamification/timezone')
      .set('Authorization', `Bearer ${playerToken}`)
      .send({ timezone: 'America/New_York' })
      .expect(200);
    expect(tzRes.body.timezone).toBe('America/New_York');
    expect(tzRes.body.longestStreak).toBeGreaterThanOrEqual(2);
  });

  it('recalculates IN_PROGRESS level stars on revision publish and logs + resolves discrepancies cleanly on admin rejection', async () => {
    const agent = request(app.getHttpServer());

    // Complete Level 1 (all 6 problems) so Level 2 unlocks
    for (const pid of ['prob-1', 'prob-2', 'prob-3', 'prob-4', 'prob-5', 'prob-6']) {
      const c = await store.seedDirectCompletion({
        userId: 'user-player-1',
        problemId: pid,
        levelId: 'level-1',
        levelRevisionId: 'rev-l1-1',
        platform: pid === 'prob-3' ? Platform.LEETCODE : Platform.CODEFORCES,
        verificationMethod:
          pid === 'prob-3'
            ? VerificationMethod.LEETCODE_USER_CONFIRMATION
            : VerificationMethod.CODEFORCES_API,
        verificationStatus:
          pid === 'prob-3'
            ? CompletionVerificationStatus.USER_CONFIRMED
            : CompletionVerificationStatus.PLATFORM_VERIFIED,
        solvedAt: new Date('2026-11-12T10:00:00.000Z'),
      });
      await store.prismaStub.$transaction((tx) =>
        eventHandler.handleEligibleCompletionInTx(
          tx as never,
          c.id,
          new Date('2026-11-12T10:00:00.000Z'),
        ),
      );
    }

    // Complete 2 problems in Level 2 (2/6 -> 1 star, IN_PROGRESS)
    for (const pid of ['prob-7', 'prob-8']) {
      const c = await store.seedDirectCompletion({
        userId: 'user-player-1',
        problemId: pid,
        levelId: 'level-2',
        levelRevisionId: 'rev-l2-1',
        platform: Platform.CODEFORCES,
        solvedAt: new Date('2026-11-12T11:00:00.000Z'),
      });
      await store.prismaStub.$transaction((tx) =>
        eventHandler.handleEligibleCompletionInTx(
          tx as never,
          c.id,
          new Date('2026-11-12T11:00:00.000Z'),
        ),
      );
    }

    const beforePublish = await agent
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    const l2Before = beforePublish.body.levels.find((l: { id: string }) => l.id === 'level-2');
    expect(l2Before.stars).toBe(1);
    const xpBeforePublish = beforePublish.body.user.totalXP;

    // Admin saves draft v2 replacing prob-7 with prob-19 and publishes Level 2
    await agent
      .put('/api/v1/admin/levels/level-2/draft')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Level 2 v2',
        difficulty: Difficulty.EASY,
        problemIds: ['prob-19', 'prob-8', 'prob-9', 'prob-10', 'prob-11', 'prob-12'],
      })
      .expect(200);

    await agent
      .post('/api/v1/admin/levels/level-2/publish')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ changeNote: 'Swap slot 1 problem', confirmWarnings: true })
      .expect(200);

    const afterPublish = await agent
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    const l2After = afterPublish.body.levels.find((l: { id: string }) => l.id === 'level-2');
    const l1After = afterPublish.body.levels.find((l: { id: string }) => l.id === 'level-1');
    expect(l2After.stars).toBe(0); // dropped from 2/6 to 1/6
    expect(l1After.status).toBe(LevelStatus.COMPLETED);
    expect(afterPublish.body.user.totalXP).toBe(xpBeforePublish);

    // Admin rejects Level 1's prob-3 completion (after Level 2 already has completions) -> REVERSAL + discrepancy
    const prob3Completion = (
      (await store.prismaStub.userProblemCompletion.findMany({
        where: { userId: 'user-player-1' },
      })) as Array<{ id: string; problemId: string }>
    ).find((c) => c.problemId === 'prob-3')!;

    await agent
      .post(`/api/v1/admin/completions/${prob3Completion.id}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Moderation verification failure test' })
      .expect(200);

    const reversals = store
      .getXpTransactions()
      .filter((t) => t.transactionType === XPTransactionType.REVERSAL);
    expect(reversals.length).toBeGreaterThanOrEqual(2); // Problem XP + Level/Platform Explorer reversals

    const ledgerBalance = store.getXpTransactions().reduce((acc, t) => acc + t.amount, 0);
    const updatedUser = store.getUsers().find((u) => u.id === 'user-player-1')!;
    expect(updatedUser.totalXP).toBe(ledgerBalance);
    expect(updatedUser.totalXP).toBeGreaterThanOrEqual(0);

    const discRes = await agent
      .get('/api/v1/admin/gamification/discrepancies')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(discRes.body.length).toBeGreaterThanOrEqual(1);

    const discId = discRes.body[0].id;
    const resolvedRes = await agent
      .post(`/api/v1/admin/gamification/discrepancies/${discId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ resolutionNote: 'Reviewed downstream progression and accepted state.' })
      .expect(200);
    expect(resolvedRes.body.status).toBe(ReconciliationDiscrepancyStatus.RESOLVED);
  });

  it('validates admin gamification config, protects admin routes, supports achievement updates, and reconciles user accounts', async () => {
    const agent = request(app.getHttpServer());

    // Non-admin receives 403 on admin endpoints
    await agent
      .get('/api/v1/admin/gamification/config')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(403);

    const currentCfg = await agent
      .get('/api/v1/admin/gamification/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Reject negative XP values
    await agent
      .patch('/api/v1/admin/gamification/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...currentCfg.body, easyProblemXP: -5 })
      .expect(400);

    // Reject duplicate minXP thresholds
    await agent
      .patch('/api/v1/admin/gamification/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...currentCfg.body,
        xpTiers: [
          { name: 'Zero', minXP: 0, badgeKey: 'seed' },
          { name: 'Dup', minXP: 0, badgeKey: 'dup' },
        ],
      })
      .expect(400);

    // Valid config update creates audit entry
    const updatedCfg = await agent
      .patch('/api/v1/admin/gamification/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...currentCfg.body, easyProblemXP: 15 })
      .expect(200);
    expect(updatedCfg.body.easyProblemXP).toBe(15);
    expect(store.getAuditLogs().some((a) => a.action === 'GAMIFICATION_CONFIG_UPDATED')).toBe(true);

    // Toggle achievement metadata
    const achsRes = await agent
      .get('/api/v1/admin/gamification/achievements')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const targetAch = achsRes.body[0];
    const updatedAch = await agent
      .patch(`/api/v1/admin/gamification/achievements/${targetAch.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rewardXP: 35, isActive: true })
      .expect(200);
    expect(updatedAch.body.rewardXP).toBe(35);

    // User daily goal + ledger summary endpoints
    const goalRes = await agent
      .patch('/api/v1/gamification/daily-goal')
      .set('Authorization', `Bearer ${playerToken}`)
      .send({ dailyGoalTarget: 3 })
      .expect(200);
    expect(goalRes.body.target).toBe(3);

    // Reconciliation endpoint returns clean match
    const reconReport = await gamificationService.reconcileUserAccount(
      'user-admin-1',
      'user-player-1',
    );
    expect(reconReport.discrepancyXP).toBe(0);
    expect(reconReport.persistedTotalXP).toBe(reconReport.ledgerSumXP);
  });
});
