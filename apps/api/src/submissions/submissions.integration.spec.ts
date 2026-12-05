import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ChallengeLaunchStatus,
  CompletionVerificationStatus,
  Difficulty,
  LevelStatus,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  RevisionStatus,
  UserRole,
  VerificationMethod,
  WorldTheme,
} from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:5432/codecrush';
  process.env.JWT_ACCESS_SECRET = 'phase5-submissions-access-secret-min-32chars';
  process.env.JWT_REFRESH_SECRET = 'phase5-submissions-refresh-secret-min-32chars';
  process.env.JWT_ACCESS_TTL = '15m';
  process.env.JWT_REFRESH_TTL_DAYS = '7';
  process.env.JWT_EXTENSION_ACCESS_SECRET = 'phase5-ext-access-secret-key-min-32chars';
  process.env.JWT_EXTENSION_REFRESH_SECRET = 'phase5-ext-refresh-secret-key-min-32chars';
  process.env.CODEFORCES_MIN_INTERVAL_MS = '15';
  process.env.CODEFORCES_TIMEOUT_MS = '1000';
  process.env.CODEFORCES_RETRY_DELAY_MS = '10';
  process.env.CODEFORCES_RATE_LIMIT_BACKOFF_MS = '20';
  process.env.CODEFORCES_SUBMISSION_PAGE_SIZE = '2';
  process.env.CODEFORCES_SUBMISSION_MAX_PAGES = '5';
  process.env.LEETCODE_MIN_INTERVAL_MS = '5';
  process.env.LEETCODE_TIMEOUT_MS = '1000';
  process.env.CHALLENGE_LAUNCH_TTL_HOURS = '24';
});

import { AppModule } from '../app.module';
import { configureApp } from '../app.setup';
import { MongoService } from '../mongo/mongo.service';
import { PrismaService } from '../prisma/prisma.service';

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
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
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
  topics: Array<{ topic: { id: string; name: string; slug: string } }>;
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
  isMilestone: boolean;
  slots: Array<{ id: string; problemId: string; slotOrder: number; problem: StoredProblem }>;
}

interface StoredPlatformAccount {
  id: string;
  userId: string;
  platform: Platform;
  platformUsername: string;
  normalizedUsername: string;
  connectionStatus: PlatformConnectionStatus;
  profileUrl: string;
  displayName: string | null;
  avatarUrl: string | null;
  currentRating: number | null;
  maximumRating: number | null;
  currentRank: string | null;
  maximumRank: string | null;
  lastOnlineAt: Date | null;
  lastProfileSyncAt: Date | null;
  lastSyncStatus: PlatformSyncStatus;
  lastSuccessfulApiAt: Date | null;
  lastFailedApiAt: Date | null;
  lastErrorCategory: string | null;
  lastErrorMessage: string | null;
  lastProcessedSubmissionId: bigint | null;
  lastSubmissionSyncAt: Date | null;
  verifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredLaunch {
  id: string;
  userId: string;
  problemId: string;
  levelId: string;
  levelRevisionId: string;
  platform: Platform;
  externalProblemKey: string;
  launchedAt: Date;
  expiresAt: Date;
  status: ChallengeLaunchStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredCompletion {
  id: string;
  userId: string;
  problemId: string;
  levelRevisionProblemId: string | null;
  levelId: string | null;
  levelRevisionId: string | null;
  platform: Platform | null;
  platformSubmissionId: string | null;
  challengeLaunchId: string | null;
  verificationMethod: VerificationMethod | null;
  verificationStatus: CompletionVerificationStatus;
  metadataJson: unknown;
  verified: boolean;
  submittedAt: Date | null;
  verifiedAt: Date | null;
  createdAt: Date;
  solvedAt: Date;
  updatedAt: Date;
}

function createPhase5SubmissionsPrismaStub() {
  const users: StoredUser[] = [];
  const sessions: Array<{
    id: string;
    userId: string;
    refreshTokenHash: string;
    expiresAt: Date;
    createdAt: Date;
    lastUsedAt: Date;
    revokedAt: Date | null;
  }> = [];
  const worlds: Array<{
    id: string;
    name: string;
    subtitle: string | null;
    description: string;
    theme: WorldTheme;
    startLevel: number;
    endLevel: number;
    badgeLabel: string | null;
  }> = [];
  const levels: StoredLevel[] = [];
  const problems: StoredProblem[] = [];
  const revisions: StoredRevision[] = [];
  const levelProgress: Array<{
    id: string;
    userId: string;
    levelId: string;
    status: LevelStatus;
    stars: number;
    completedAt: Date | null;
    updatedAt: Date;
  }> = [];
  const platformAccounts: StoredPlatformAccount[] = [];
  const launches: StoredLaunch[] = [];
  const completions: StoredCompletion[] = [];
  const auditLogs: Array<{
    id: string;
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    metadata: unknown;
    createdAt: Date;
  }> = [];
  const limiters: Array<{
    platform: Platform;
    nextAvailableAt: Date;
    lastRequestAt: Date | null;
    totalRequests: number;
    consecutiveErrors: number;
    updatedAt: Date;
  }> = [];
  const xpTransactions: Array<{
    id: string;
    userId: string;
    amount: number;
    transactionType: string;
    idempotencyKey: string;
    sourceCompletionId: string | null;
    sourceLevelId: string | null;
    sourceAchievementId: string | null;
    reversedTransactionId: string | null;
    description: string;
    metadata: unknown;
    createdAt: Date;
  }> = [];
  const streaks: Array<{
    userId: string;
    currentStreak: number;
    longestStreak: number;
    lastActivityDate: string | null;
    timezone: string;
    updatedAt: Date;
  }> = [];
  const dailyActivities: Array<{
    id: string;
    userId: string;
    activityDate: string;
    completedProblems: number;
    xpEarned: number;
    goalTarget: number;
    goalCompleted: boolean;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  const achievements: Array<{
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
  const userAchievements: Array<{
    id: string;
    userId: string;
    achievementId: string;
    progress: number;
    isUnlocked: boolean;
    unlockedAt: Date | null;
    revokedAt: Date | null;
    updatedAt: Date;
  }> = [];
  const rewardNotifications: Array<{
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
  const discrepancies: Array<Record<string, unknown>> = [];
  let gamificationConfigRow: Record<string, unknown> | null = null;

  let seq = 0;
  const nextId = (prefix: string) => `${prefix}-${++seq}`;

  const hydrateLaunch = (row: StoredLaunch) => {
    const level = levels.find((l) => l.id === row.levelId)!;
    const rev = revisions.find((r) => r.id === row.levelRevisionId)!;
    const problem = problems.find((p) => p.id === row.problemId)!;
    return {
      ...row,
      level: {
        ...level,
        world: worlds.find((w) => w.id === level.worldId)!,
      },
      levelRevision: rev,
      problem,
    };
  };

  const hydrateCompletion = (row: StoredCompletion) => {
    const user = users.find((u) => u.id === row.userId)!;
    const problem = problems.find((p) => p.id === row.problemId)!;
    const level = row.levelId ? (levels.find((l) => l.id === row.levelId) ?? null) : null;
    const challengeLaunch = row.challengeLaunchId
      ? (launches.find((l) => l.id === row.challengeLaunchId) ?? null)
      : null;
    return {
      ...row,
      user,
      problem,
      level,
      challengeLaunch,
    };
  };

  const delegates = {
    reset: () => {
      users.length = 0;
      sessions.length = 0;
      worlds.length = 0;
      levels.length = 0;
      problems.length = 0;
      revisions.length = 0;
      levelProgress.length = 0;
      platformAccounts.length = 0;
      launches.length = 0;
      completions.length = 0;
      auditLogs.length = 0;
      limiters.length = 0;
      xpTransactions.length = 0;
      streaks.length = 0;
      dailyActivities.length = 0;
      achievements.length = 0;
      userAchievements.length = 0;
      rewardNotifications.length = 0;
      discrepancies.length = 0;
      gamificationConfigRow = null;
      seq = 0;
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
      findFirst: async ({
        where,
      }: {
        where: { isDemo?: boolean; OR?: Array<{ email?: string; username?: string }> };
      }) => {
        return (
          users.find((u) => {
            if (where.isDemo !== undefined && u.isDemo !== where.isDemo) return false;
            if (!where.OR) return true;
            return where.OR.some(
              (cond) =>
                (cond.email && u.email === cond.email) ||
                (cond.username && u.username === cond.username),
            );
          }) ?? null
        );
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredUser> }) => {
        const u = users.find((item) => item.id === where.id)!;
        Object.assign(u, data, { updatedAt: new Date() });
        return u;
      },
    },
    userSession: {
      create: async ({
        data,
      }: {
        data: { id?: string; userId: string; refreshTokenHash: string; expiresAt: Date };
      }) => {
        const now = new Date();
        const row = {
          id: data.id ?? nextId('sess'),
          userId: data.userId,
          refreshTokenHash: data.refreshTokenHash,
          expiresAt: data.expiresAt,
          createdAt: now,
          lastUsedAt: now,
          revokedAt: null,
        };
        sessions.push(row);
        return row;
      },
      findUnique: async ({ where }: { where: { id: string } }) =>
        sessions.find((s) => s.id === where.id) ?? null,
    },
    world: {
      findMany: async () => [...worlds],
    },
    level: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const lv = levels.find((l) => l.id === where.id);
        if (!lv) return null;
        const pubRev = lv.publishedRevisionId
          ? (revisions.find((r) => r.id === lv.publishedRevisionId) ?? null)
          : null;
        return {
          ...lv,
          publishedRevision: pubRev,
        };
      },
      findMany: async () =>
        levels.map((lv) => ({
          ...lv,
          publishedRevision: lv.publishedRevisionId
            ? (revisions.find((r) => r.id === lv.publishedRevisionId) ?? null)
            : null,
        })),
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
      findMany: async ({ where }: { where: { userId: string } }) =>
        levelProgress.filter((lp) => lp.userId === where.userId),
      count: async ({ where }: { where: { userId: string; status?: LevelStatus } }) =>
        levelProgress.filter(
          (lp) => lp.userId === where.userId && (!where.status || lp.status === where.status),
        ).length,
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof levelProgress)[number]>;
      }) => {
        const row = levelProgress.find((lp) => lp.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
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
          completedAt?: Date | null;
        };
        update: Partial<(typeof levelProgress)[number]>;
      }) => {
        const existing = levelProgress.find(
          (lp) =>
            lp.userId === where.userId_levelId.userId &&
            lp.levelId === where.userId_levelId.levelId,
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const row = {
          id: nextId('ulp'),
          userId: create.userId,
          levelId: create.levelId,
          status: create.status,
          stars: create.stars,
          completedAt: create.completedAt ?? null,
          updatedAt: new Date(),
        };
        levelProgress.push(row);
        return row;
      },
    },
    levelRevisionProblem: {
      findFirst: async ({ where }: { where: { revisionId: string; problemId: string } }) => {
        const rev = revisions.find((r) => r.id === where.revisionId);
        return rev?.slots.find((s) => s.problemId === where.problemId) ?? null;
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
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<StoredPlatformAccount>;
      }) => {
        const row = platformAccounts.find((pa) => pa.id === where.id);
        if (!row) throw new Error('PlatformAccount not found');
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId_platform: { userId: string; platform: Platform } };
        create: Partial<StoredPlatformAccount> & {
          userId: string;
          platform: Platform;
          platformUsername: string;
          normalizedUsername: string;
          profileUrl: string;
        };
        update: Partial<StoredPlatformAccount>;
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
        const now = new Date();
        const created: StoredPlatformAccount = {
          id: nextId('pa'),
          userId: create.userId,
          platform: create.platform,
          platformUsername: create.platformUsername,
          normalizedUsername: create.normalizedUsername,
          connectionStatus: create.connectionStatus ?? PlatformConnectionStatus.LINKED_UNVERIFIED,
          profileUrl: create.profileUrl,
          displayName: create.displayName ?? null,
          avatarUrl: create.avatarUrl ?? null,
          currentRating: null,
          maximumRating: null,
          currentRank: null,
          maximumRank: null,
          lastOnlineAt: null,
          lastProfileSyncAt: null,
          lastSyncStatus: create.lastSyncStatus ?? PlatformSyncStatus.NEVER_SYNCED,
          lastSuccessfulApiAt: null,
          lastFailedApiAt: null,
          lastErrorCategory: null,
          lastErrorMessage: null,
          lastProcessedSubmissionId: null,
          lastSubmissionSyncAt: null,
          verifiedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        platformAccounts.push(created);
        return created;
      },
    },
    platformApiRateLimiter: {
      findUnique: async ({ where }: { where: { platform: Platform } }) =>
        limiters.find((l) => l.platform === where.platform) ?? null,
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { platform: Platform };
        create: Partial<(typeof limiters)[number]> & { platform: Platform };
        update: Partial<(typeof limiters)[number]>;
      }) => {
        const existing = limiters.find((l) => l.platform === where.platform);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const created = {
          platform: create.platform,
          nextAvailableAt: create.nextAvailableAt ?? new Date(),
          lastRequestAt: create.lastRequestAt ?? null,
          totalRequests: create.totalRequests ?? 0,
          consecutiveErrors: create.consecutiveErrors ?? 0,
          updatedAt: new Date(),
        };
        limiters.push(created);
        return created;
      },
    },
    challengeLaunch: {
      create: async ({ data }: { data: Omit<StoredLaunch, 'id' | 'createdAt' | 'updatedAt'> }) => {
        const now = new Date();
        const row: StoredLaunch = {
          ...data,
          id: nextId('launch'),
          createdAt: now,
          updatedAt: now,
        };
        launches.push(row);
        return row;
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        const row = launches.find((l) => l.id === where.id);
        return row ? hydrateLaunch(row) : null;
      },
      findFirst: async ({
        where,
      }: {
        where: {
          userId: string;
          levelId: string;
          levelRevisionId?: string;
          problemId: string;
          status: ChallengeLaunchStatus;
          expiresAt?: { gt?: Date };
        };
      }) => {
        const filtered = launches
          .filter(
            (l) =>
              l.userId === where.userId &&
              l.levelId === where.levelId &&
              (!where.levelRevisionId || l.levelRevisionId === where.levelRevisionId) &&
              l.problemId === where.problemId &&
              l.status === where.status &&
              (!where.expiresAt?.gt || l.expiresAt.getTime() > where.expiresAt.gt.getTime()),
          )
          .sort((a, b) => b.launchedAt.getTime() - a.launchedAt.getTime());
        return filtered[0] ?? null;
      },
      findMany: async ({
        where,
      }: {
        where: {
          userId: string;
          platform?: Platform;
          status?: ChallengeLaunchStatus;
          expiresAt?: { gt?: Date };
        };
      }) => {
        return launches
          .filter(
            (l) =>
              l.userId === where.userId &&
              (!where.platform || l.platform === where.platform) &&
              (!where.status || l.status === where.status) &&
              (!where.expiresAt?.gt || l.expiresAt.getTime() > where.expiresAt.gt.getTime()),
          )
          .sort((a, b) => b.launchedAt.getTime() - a.launchedAt.getTime())
          .map(hydrateLaunch);
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredLaunch> }) => {
        const row = launches.find((l) => l.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: {
          userId?: string;
          levelId?: string;
          problemId?: string;
          platform?: Platform;
          status?: ChallengeLaunchStatus;
          expiresAt?: { lte?: Date };
        };
        data: Partial<StoredLaunch>;
      }) => {
        let count = 0;
        for (const l of launches) {
          if (where.userId && l.userId !== where.userId) continue;
          if (where.levelId && l.levelId !== where.levelId) continue;
          if (where.problemId && l.problemId !== where.problemId) continue;
          if (where.platform && l.platform !== where.platform) continue;
          if (where.status && l.status !== where.status) continue;
          if (where.expiresAt?.lte && l.expiresAt.getTime() > where.expiresAt.lte.getTime())
            continue;
          Object.assign(l, data, { updatedAt: new Date() });
          count += 1;
        }
        return { count };
      },
    },
    userProblemCompletion: {
      create: async ({
        data,
      }: {
        data: Partial<StoredCompletion> & { userId: string; problemId: string };
      }) => {
        const dupUser = completions.find(
          (c) => c.userId === data.userId && c.problemId === data.problemId,
        );
        if (dupUser) throw new Error('Unique constraint violation userId_problemId');
        if (data.platform && data.platformSubmissionId) {
          const dupExt = completions.find(
            (c) =>
              c.platform === data.platform && c.platformSubmissionId === data.platformSubmissionId,
          );
          if (dupExt) throw new Error('Unique constraint violation platform_platformSubmissionId');
        }
        const now = new Date();
        const row: StoredCompletion = {
          id: nextId('comp'),
          userId: data.userId,
          problemId: data.problemId,
          levelRevisionProblemId: data.levelRevisionProblemId ?? null,
          levelId: data.levelId ?? null,
          levelRevisionId: data.levelRevisionId ?? null,
          platform: data.platform ?? null,
          platformSubmissionId: data.platformSubmissionId ?? null,
          challengeLaunchId: data.challengeLaunchId ?? null,
          verificationMethod: data.verificationMethod ?? null,
          verificationStatus:
            data.verificationStatus ?? CompletionVerificationStatus.PLATFORM_VERIFIED,
          metadataJson: data.metadataJson ?? null,
          verified: data.verified ?? false,
          submittedAt: data.submittedAt ?? null,
          verifiedAt: data.verifiedAt ?? null,
          createdAt: now,
          solvedAt: data.solvedAt ?? now,
          updatedAt: now,
        };
        completions.push(row);
        return hydrateCompletion(row);
      },
      findUnique: async ({
        where,
      }: {
        where: {
          id?: string;
          userId_problemId?: { userId: string; problemId: string };
          platform_platformSubmissionId?: { platform: Platform; platformSubmissionId: string };
        };
      }) => {
        let row: StoredCompletion | undefined;
        if (where.id) row = completions.find((c) => c.id === where.id);
        else if (where.userId_problemId) {
          row = completions.find(
            (c) =>
              c.userId === where.userId_problemId!.userId &&
              c.problemId === where.userId_problemId!.problemId,
          );
        } else if (where.platform_platformSubmissionId) {
          row = completions.find(
            (c) =>
              c.platform === where.platform_platformSubmissionId!.platform &&
              c.platformSubmissionId === where.platform_platformSubmissionId!.platformSubmissionId,
          );
        }
        return row ? hydrateCompletion(row) : null;
      },
      findMany: async ({
        where = {},
        skip = 0,
        take,
      }: {
        where?: {
          userId?: string;
          platform?: Platform;
          verificationStatus?:
            CompletionVerificationStatus | { not?: CompletionVerificationStatus };
          verificationMethod?: VerificationMethod;
          OR?: Array<Record<string, unknown>>;
        };
        skip?: number;
        take?: number;
      }) => {
        const filtered = completions
          .filter((c) => {
            if (where.userId && c.userId !== where.userId) return false;
            if (where.platform && c.platform !== where.platform) return false;
            if (typeof where.verificationStatus === 'string') {
              if (c.verificationStatus !== where.verificationStatus) return false;
            } else if (
              where.verificationStatus &&
              typeof where.verificationStatus === 'object' &&
              where.verificationStatus.not
            ) {
              if (c.verificationStatus === where.verificationStatus.not) return false;
            }
            if (where.verificationMethod && c.verificationMethod !== where.verificationMethod) {
              return false;
            }
            if (where.OR && where.OR.length > 0) {
              const hydrated = hydrateCompletion(c);
              const q = String(
                (where.OR[0]?.user as { username?: { contains?: string } })?.username?.contains ??
                  '',
              ).toLowerCase();
              const matchesSearch =
                hydrated.user.username.toLowerCase().includes(q) ||
                hydrated.problem.title.toLowerCase().includes(q) ||
                hydrated.problem.externalProblemKey.toLowerCase().includes(q) ||
                (hydrated.platformSubmissionId ?? '').toLowerCase().includes(q);
              if (!matchesSearch) return false;
            }
            return true;
          })
          .sort((a, b) => b.solvedAt.getTime() - a.solvedAt.getTime())
          .map(hydrateCompletion);

        return take !== undefined ? filtered.slice(skip, skip + take) : filtered.slice(skip);
      },
      count: async ({
        where = {},
      }: {
        where?: {
          userId?: string;
          platform?: Platform;
          verificationStatus?:
            CompletionVerificationStatus | { not?: CompletionVerificationStatus };
          verificationMethod?: VerificationMethod;
        };
      }) => {
        return completions.filter((c) => {
          if (where.userId && c.userId !== where.userId) return false;
          if (where.platform && c.platform !== where.platform) return false;
          if (typeof where.verificationStatus === 'string') {
            return c.verificationStatus === where.verificationStatus;
          }
          if (where.verificationStatus?.not) {
            return c.verificationStatus !== where.verificationStatus.not;
          }
          if (where.verificationMethod && c.verificationMethod !== where.verificationMethod) {
            return false;
          }
          return true;
        }).length;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<StoredCompletion>;
      }) => {
        const row = completions.find((c) => c.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return hydrateCompletion(row);
      },
    },
    adminAuditLog: {
      create: async ({
        data,
      }: {
        data: {
          actorId: string | null;
          action: string;
          entityType: string;
          entityId: string;
          summary: string;
          metadata?: unknown;
        };
      }) => {
        const row = {
          id: nextId('audit'),
          actorId: data.actorId,
          action: data.action,
          entityType: data.entityType,
          entityId: data.entityId,
          summary: data.summary,
          metadata: data.metadata ?? null,
          createdAt: new Date(),
        };
        auditLogs.push(row);
        return row;
      },
      findMany: async () => auditLogs,
      count: async () => auditLogs.length,
    },
    extensionPairingCode: {
      updateMany: async () => ({ count: 0 }),
    },
    extensionSession: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    gamificationConfig: {
      findUnique: async () => gamificationConfigRow,
      upsert: async ({ create }: { create: Record<string, unknown> }) => {
        if (!gamificationConfigRow) {
          gamificationConfigRow = { ...create, createdAt: new Date(), updatedAt: new Date() };
        }
        return gamificationConfigRow;
      },
    },
    xPTransaction: {
      findUnique: async ({ where }: { where: { idempotencyKey: string } }) =>
        xpTransactions.find((t) => t.idempotencyKey === where.idempotencyKey) ?? null,
      findFirst: async ({ where }: { where: { reversedTransactionId?: string } }) =>
        xpTransactions.find((t) => t.reversedTransactionId === where.reversedTransactionId) ?? null,
      findMany: async ({
        where = {},
      }: {
        where?: {
          userId?: string;
          sourceCompletionId?: string;
          transactionType?: string | { not?: string };
        };
      }) =>
        xpTransactions.filter((t) => {
          if (where.userId && t.userId !== where.userId) return false;
          if (where.sourceCompletionId && t.sourceCompletionId !== where.sourceCompletionId)
            return false;
          if (
            typeof where.transactionType === 'object' &&
            where.transactionType?.not &&
            t.transactionType === where.transactionType.not
          )
            return false;
          return true;
        }),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: nextId('xptx'),
          userId: String(data.userId),
          amount: Number(data.amount),
          transactionType: String(data.transactionType),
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
        create: (typeof streaks)[number];
        update: Partial<(typeof streaks)[number]>;
      }) => {
        const existing = streaks.find((s) => s.userId === where.userId);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const row = { ...create, updatedAt: new Date() };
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
        where,
      }: {
        where: { userId: string; completedProblems?: { gt?: number } };
      }) =>
        dailyActivities.filter(
          (d) =>
            d.userId === where.userId &&
            (where.completedProblems?.gt === undefined ||
              d.completedProblems > where.completedProblems.gt),
        ),
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId_activityDate: { userId: string; activityDate: string } };
        create: Partial<(typeof dailyActivities)[number]> & {
          userId: string;
          activityDate: string;
        };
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
        const now = new Date();
        const row = {
          id: nextId('da'),
          userId: create.userId,
          activityDate: create.activityDate,
          completedProblems: create.completedProblems ?? 0,
          xpEarned: create.xpEarned ?? 0,
          goalTarget: create.goalTarget ?? 1,
          goalCompleted: create.goalCompleted ?? false,
          createdAt: now,
          updatedAt: now,
        };
        dailyActivities.push(row);
        return row;
      },
    },
    achievement: {
      findMany: async () => achievements,
      upsert: async ({
        where,
        create,
      }: {
        where: { code: string };
        create: Partial<(typeof achievements)[number]> & { code: string };
      }) => {
        const existing = achievements.find((a) => a.code === where.code);
        if (existing) return existing;
        const now = new Date();
        const row = {
          id: nextId('ach'),
          code: create.code,
          name: String(create.name),
          description: String(create.description),
          iconKey: String(create.iconKey),
          category: String(create.category),
          targetValue: Number(create.targetValue),
          rewardXP: Number(create.rewardXP ?? 0),
          isActive: Boolean(create.isActive ?? true),
          displayOrder: Number(create.displayOrder ?? 0),
          createdAt: now,
          updatedAt: now,
        };
        achievements.push(row);
        return row;
      },
    },
    userAchievement: {
      findMany: async ({ where }: { where: { userId: string } }) =>
        userAchievements.filter((ua) => ua.userId === where.userId),
      create: async ({
        data,
      }: {
        data: Partial<(typeof userAchievements)[number]> & {
          userId: string;
          achievementId: string;
        };
      }) => {
        const row = {
          id: nextId('ua'),
          userId: data.userId,
          achievementId: data.achievementId,
          progress: data.progress ?? 0,
          isUnlocked: data.isUnlocked ?? false,
          unlockedAt: data.unlockedAt ?? null,
          revokedAt: data.revokedAt ?? null,
          updatedAt: new Date(),
        };
        userAchievements.push(row);
        return row;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof userAchievements)[number]>;
      }) => {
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
        create: Partial<(typeof userAchievements)[number]> & {
          userId: string;
          achievementId: string;
        };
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
        const row = {
          id: nextId('ua'),
          userId: create.userId,
          achievementId: create.achievementId,
          progress: create.progress ?? 0,
          isUnlocked: create.isUnlocked ?? false,
          unlockedAt: create.unlockedAt ?? null,
          revokedAt: create.revokedAt ?? null,
          updatedAt: new Date(),
        };
        userAchievements.push(row);
        return row;
      },
    },
    rewardNotification: {
      findUnique: async ({ where }: { where: { eventKey: string } }) =>
        rewardNotifications.find((n) => n.eventKey === where.eventKey) ?? null,
      findMany: async ({ where }: { where: { userId: string; dismissedAt?: null } }) =>
        rewardNotifications.filter((n) => n.userId === where.userId && n.dismissedAt === null),
      create: async ({
        data,
      }: {
        data: Partial<(typeof rewardNotifications)[number]> & { userId: string; eventKey: string };
      }) => {
        const row = {
          id: nextId('rnot'),
          userId: data.userId,
          eventKey: data.eventKey,
          levelId: data.levelId ?? null,
          levelNumber: data.levelNumber ?? null,
          starsEarned: data.starsEarned ?? 0,
          xpAwarded: data.xpAwarded ?? 0,
          levelBonusXP: data.levelBonusXP ?? 0,
          unlockedNextLevelNumber: data.unlockedNextLevelNumber ?? null,
          unlockedAchievementsJson: data.unlockedAchievementsJson ?? null,
          isGameCompleted: Boolean(data.isGameCompleted),
          dismissedAt: null,
          createdAt: new Date(),
        };
        rewardNotifications.push(row);
        return row;
      },
    },
    progressionDiscrepancy: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: nextId('disc'), ...data, createdAt: new Date() };
        discrepancies.push(row);
        return row;
      },
    },
    $queryRaw: async () => [{ '?column?': 1 }],
  };

  return {
    ...delegates,
    __state: {
      users,
      worlds,
      levels,
      problems,
      revisions,
      levelProgress,
      platformAccounts,
      launches,
      completions,
      auditLogs,
    },
    $transaction: async <T>(fn: (tx: typeof delegates) => Promise<T>): Promise<T> => fn(delegates),
  };
}

describe('Phase 5 Challenge Launches, Codeforces Verification Engine & Admin Moderation (HTTP)', () => {
  let app: INestApplication;
  const prismaStub = createPhase5SubmissionsPrismaStub();
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaStub)
      .overrideProvider(MongoService)
      .useValue({ getHealth: async () => ({ status: 'not_configured' }) })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    prismaStub.reset();
    const now = new Date();
    const passwordHash = await argon2.hash('StrongPass1!');

    prismaStub.__state.users.push(
      {
        id: 'user-alice',
        username: 'alice_coder',
        displayName: 'Alice',
        email: 'alice@codecrush.dev',
        passwordHash,
        role: UserRole.USER,
        avatar: 'compass-fox',
        avatarUrl: null,
        bio: null,
        totalXP: 0,
        currentLevel: 1,
        completedLevels: 0,
        streakDays: 0,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'admin-1',
        username: 'admin_chief',
        displayName: 'Admin',
        email: 'admin@codecrush.dev',
        passwordHash,
        role: UserRole.ADMIN,
        avatar: 'compass-fox',
        avatarUrl: null,
        bio: null,
        totalXP: 0,
        currentLevel: 1,
        completedLevels: 0,
        streakDays: 0,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      },
    );

    prismaStub.__state.worlds.push({
      id: 'world-1',
      name: 'Beginner Valley',
      subtitle: 'Basics',
      description: 'World 1',
      theme: WorldTheme.VALLEY,
      startLevel: 1,
      endLevel: 20,
      badgeLabel: null,
    });

    const cfWatermelon: StoredProblem = {
      id: 'prob-cf-4a',
      platform: Platform.CODEFORCES,
      title: 'Watermelon',
      externalProblemKey: '4:A',
      problemUrl: 'https://codeforces.com/problemset/problem/4/A',
      difficulty: Difficulty.EASY,
      platformRating: 800,
      isActive: true,
      topics: [],
    };
    const cfTheatre: StoredProblem = {
      id: 'prob-cf-1a',
      platform: Platform.CODEFORCES,
      title: 'Theatre Square',
      externalProblemKey: '1:A',
      problemUrl: 'https://codeforces.com/problemset/problem/1/A',
      difficulty: Difficulty.EASY,
      platformRating: 1000,
      isActive: true,
      topics: [],
    };
    const lcTwoSum: StoredProblem = {
      id: 'prob-lc-twosum',
      platform: Platform.LEETCODE,
      title: 'Two Sum',
      externalProblemKey: 'two-sum',
      problemUrl: 'https://leetcode.com/problems/two-sum/',
      difficulty: Difficulty.EASY,
      platformRating: null,
      isActive: true,
      topics: [],
    };
    prismaStub.__state.problems.push(cfWatermelon, cfTheatre, lcTwoSum);

    prismaStub.__state.revisions.push(
      {
        id: 'rev-1',
        levelId: 'level-1',
        revisionNumber: 1,
        status: RevisionStatus.PUBLISHED,
        title: 'First Steps',
        description: null,
        difficulty: Difficulty.EASY,
        focusTopic: 'Implementation',
        xpReward: 150,
        isMilestone: false,
        slots: [
          { id: 'slot-1', problemId: 'prob-cf-4a', slotOrder: 1, problem: cfWatermelon },
          { id: 'slot-2', problemId: 'prob-cf-1a', slotOrder: 2, problem: cfTheatre },
          { id: 'slot-3', problemId: 'prob-lc-twosum', slotOrder: 3, problem: lcTwoSum },
        ],
      },
      {
        id: 'rev-2',
        levelId: 'level-2',
        revisionNumber: 1,
        status: RevisionStatus.PUBLISHED,
        title: 'Locked Stage',
        description: null,
        difficulty: Difficulty.EASY,
        focusTopic: 'Greedy',
        xpReward: 200,
        isMilestone: false,
        slots: [{ id: 'slot-4', problemId: 'prob-cf-1a', slotOrder: 1, problem: cfTheatre }],
      },
    );

    prismaStub.__state.levels.push(
      {
        id: 'level-1',
        levelNumber: 1,
        worldId: 'world-1',
        title: 'First Steps',
        description: null,
        difficulty: Difficulty.EASY,
        isMilestone: false,
        xpReward: 150,
        focusTopic: 'Implementation',
        isPublished: true,
        publishedRevisionId: 'rev-1',
        draftRevisionId: null,
      },
      {
        id: 'level-2',
        levelNumber: 2,
        worldId: 'world-1',
        title: 'Locked Stage',
        description: null,
        difficulty: Difficulty.EASY,
        isMilestone: false,
        xpReward: 200,
        focusTopic: 'Greedy',
        isPublished: true,
        publishedRevisionId: 'rev-2',
        draftRevisionId: null,
      },
      {
        id: 'level-3',
        levelNumber: 3,
        worldId: 'world-1',
        title: 'Unpublished Draft Stage',
        description: null,
        difficulty: Difficulty.MEDIUM,
        isMilestone: false,
        xpReward: 200,
        focusTopic: null,
        isPublished: false,
        publishedRevisionId: null,
        draftRevisionId: null,
      },
    );

    prismaStub.__state.levelProgress.push({
      id: 'ulp-alice-1',
      userId: 'user-alice',
      levelId: 'level-1',
      status: LevelStatus.CURRENT,
      stars: 0,
      completedAt: null,
      updatedAt: now,
    });

    prismaStub.__state.platformAccounts.push({
      id: 'pa-alice-cf',
      userId: 'user-alice',
      platform: Platform.CODEFORCES,
      platformUsername: 'alice_cf',
      normalizedUsername: 'alice_cf',
      connectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
      profileUrl: 'https://codeforces.com/profile/alice_cf',
      displayName: 'Alice CF',
      avatarUrl: null,
      currentRating: 1200,
      maximumRating: 1250,
      currentRank: 'pupil',
      maximumRank: 'pupil',
      lastOnlineAt: now,
      lastProfileSyncAt: now,
      lastSyncStatus: PlatformSyncStatus.SUCCESS,
      lastSuccessfulApiAt: now,
      lastFailedApiAt: null,
      lastErrorCategory: null,
      lastErrorMessage: null,
      lastProcessedSubmissionId: null,
      lastSubmissionSyncAt: null,
      verifiedAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: now,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function loginAs(identifier: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier, password: 'StrongPass1!' })
      .expect(200);
    return res.body.accessToken as string;
  }

  function mockCodeforcesFetch(handler: (url: string) => Promise<Response> | Response) {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: string | URL | { url?: string }, init?: RequestInit) => {
        const href =
          typeof input === 'string' || input instanceof URL
            ? String(input)
            : String(input.url ?? '');
        if (href.includes('codeforces.com/api')) {
          return Promise.resolve(handler(href));
        }
        return realFetch(input as string | URL, init);
      }),
    );
  }

  it('enforces level access, creates launches cleanly, and rejects locked or unpublished launches', async () => {
    const token = await loginAs('alice@codecrush.dev');

    // Unauthenticated rejected
    await request(app.getHttpServer())
      .post('/api/v1/challenges/launches')
      .send({ levelId: 'level-1', problemId: 'prob-cf-4a' })
      .expect(401);

    // Locked level rejected
    await request(app.getHttpServer())
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${token}`)
      .send({ levelId: 'level-2', problemId: 'prob-cf-1a' })
      .expect(403);

    // Unpublished level rejected
    await request(app.getHttpServer())
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${token}`)
      .send({ levelId: 'level-3', problemId: 'prob-cf-4a' })
      .expect(400);

    // Valid launch created
    const created = await request(app.getHttpServer())
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${token}`)
      .send({ levelId: 'level-1', problemId: 'prob-cf-4a' })
      .expect(201);

    expect(created.body.status).toBe('ACTIVE');
    expect(created.body.externalProblemKey).toBe('4:A');
    expect(created.body.externalUrl).toBe('https://codeforces.com/problemset/problem/4/A');

    // Progression shows CHALLENGE_ACTIVE cleanly
    const prog = await request(app.getHttpServer())
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const lv1 = prog.body.levels.find((l: { id: string }) => l.id === 'level-1');
    expect(lv1.problems[0].challengeState).toBe('CHALLENGE_ACTIVE');
  });

  it('filters pre-launch, non-OK, wrong-problem, and wrong-handle Codeforces submissions, verifies valid post-launch OK, upgrades ownership, and keeps XP/level unchanged', async () => {
    const token = await loginAs('alice@codecrush.dev');

    const launchRes = await request(app.getHttpServer())
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${token}`)
      .send({ levelId: 'level-1', problemId: 'prob-cf-4a' })
      .expect(201);

    const launchedSec = Math.floor(new Date(launchRes.body.launchedAt).getTime() / 1000);
    const urlsCalled: string[] = [];

    mockCodeforcesFetch((url) => {
      urlsCalled.push(url);
      // Verify includeSources is NEVER sent
      expect(url).not.toContain('includeSources');
      return new Response(
        JSON.stringify({
          status: 'OK',
          result: [
            // 1. Pre-launch OK submission (10 mins earlier -> MUST ignore!)
            {
              id: 1001,
              contestId: 4,
              creationTimeSeconds: launchedSec - 600,
              problem: { contestId: 4, index: 'A', name: 'Watermelon' },
              author: { members: [{ handle: 'alice_cf' }] },
              verdict: 'OK',
            },
            // 2. Post-launch Wrong Answer (MUST ignore & leave launch ACTIVE)
            {
              id: 1002,
              contestId: 4,
              creationTimeSeconds: launchedSec + 5,
              problem: { contestId: 4, index: 'A', name: 'Watermelon' },
              author: { members: [{ handle: 'alice_cf' }] },
              verdict: 'WRONG_ANSWER',
            },
            // 3. Post-launch OK on WRONG problem (4:B)
            {
              id: 1003,
              contestId: 4,
              creationTimeSeconds: launchedSec + 10,
              problem: { contestId: 4, index: 'B', name: 'Before an Exam' },
              author: { members: [{ handle: 'alice_cf' }] },
              verdict: 'OK',
            },
            // 4. Post-launch OK with WRONG handle
            {
              id: 1004,
              contestId: 4,
              creationTimeSeconds: launchedSec + 12,
              problem: { contestId: 4, index: 'A', name: 'Watermelon' },
              author: { members: [{ handle: 'impostor_user' }] },
              verdict: 'OK',
            },
          ],
        }),
        { status: 200 },
      );
    });

    // Sync 1: None match -> 0 completions, launch remains ACTIVE, cursor = 1004
    const sync1 = await request(app.getHttpServer())
      .post('/api/v1/challenges/codeforces/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(200);

    expect(sync1.body.matchedCompletions).toBe(0);
    expect(sync1.body.newlyVerifiedAccount).toBe(false);
    expect(sync1.body.cursorSubmissionId).toBe('1004');
    expect(prismaStub.__state.platformAccounts[0]?.connectionStatus).toBe(
      PlatformConnectionStatus.LINKED_UNVERIFIED,
    );

    // Now Alice submits genuine OK on 4:A (sub 1006, 1005) spanning page size = 2 cleanly
    mockCodeforcesFetch((url) => {
      urlsCalled.push(url);
      if (url.includes('from=1')) {
        return new Response(
          JSON.stringify({
            status: 'OK',
            result: [
              {
                id: 1006,
                contestId: 4,
                creationTimeSeconds: launchedSec + 30,
                problem: { contestId: 4, index: 'A', name: 'Watermelon' },
                author: { members: [{ handle: 'ALICE_CF' }] },
                verdict: 'OK',
                programmingLanguage: 'GNU C++20',
                passedTestCount: 30,
              },
              {
                id: 1005,
                contestId: 4,
                creationTimeSeconds: launchedSec + 25,
                problem: { contestId: 4, index: 'A', name: 'Watermelon' },
                author: { members: [{ handle: 'alice_cf' }] },
                verdict: 'OK',
              },
            ],
          }),
          { status: 200 },
        );
      }
      // Page 2 stops at cursor 1004
      return new Response(
        JSON.stringify({
          status: 'OK',
          result: [
            {
              id: 1004,
              contestId: 4,
              creationTimeSeconds: launchedSec + 12,
              problem: { contestId: 4, index: 'A' },
              author: { members: [{ handle: 'impostor_user' }] },
              verdict: 'OK',
            },
          ],
        }),
        { status: 200 },
      );
    });

    const sync2 = await request(app.getHttpServer())
      .post('/api/v1/challenges/codeforces/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(200);

    // Duplicate OK (1005 & 1006) creates only ONE completion cleanly!
    expect(sync2.body.matchedCompletions).toBe(1);
    expect(sync2.body.newlyVerifiedAccount).toBe(true);
    expect(sync2.body.cursorSubmissionId).toBe('1006');
    expect(sync2.body.pagesFetched).toBe(2);

    // PlatformAccount upgraded LINKED_UNVERIFIED -> VERIFIED preserving original createdAt
    const updatedAccount = prismaStub.__state.platformAccounts[0]!;
    expect(updatedAccount.connectionStatus).toBe(PlatformConnectionStatus.VERIFIED);
    expect(updatedAccount.verifiedAt).not.toBeNull();
    expect(updatedAccount.createdAt.toISOString()).toBe('2026-01-01T00:00:00.000Z');

    // Completion persisted accurately without mutating XP or Level 2
    expect(prismaStub.__state.completions).toHaveLength(1);
    expect(prismaStub.__state.completions[0]?.verificationMethod).toBe(
      VerificationMethod.CODEFORCES_API,
    );
    expect(prismaStub.__state.completions[0]?.verificationStatus).toBe(
      CompletionVerificationStatus.PLATFORM_VERIFIED,
    );
    expect(prismaStub.__state.completions[0]?.verified).toBe(true);
    expect(prismaStub.__state.launches[0]?.status).toBe(ChallengeLaunchStatus.COMPLETED);

    const progAfter = await request(app.getHttpServer())
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(progAfter.body.user.totalXP).toBe(45);
    expect(progAfter.body.user.currentLevel).toBe(1);
    expect(progAfter.body.user.problemsSolved).toBe(1);
    expect(progAfter.body.levels[0].completedProblemCount).toBe(1);
    expect(progAfter.body.levels[0].stars).toBe(0);
    expect(progAfter.body.levels[0].problems[0].challengeState).toBe('PLATFORM_VERIFIED');
    expect(progAfter.body.levels[1].status).toBe('LOCKED');

    // Repeating sync is completely idempotent
    mockCodeforcesFetch(
      () =>
        new Response(
          JSON.stringify({
            status: 'OK',
            result: [
              {
                id: 1006,
                contestId: 4,
                creationTimeSeconds: launchedSec + 30,
                problem: { contestId: 4, index: 'A' },
                verdict: 'OK',
              },
            ],
          }),
          { status: 200 },
        ),
    );
    const sync3 = await request(app.getHttpServer())
      .post('/api/v1/challenges/codeforces/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(200);
    expect(sync3.body.processedSubmissions).toBe(0);
    expect(sync3.body.matchedCompletions).toBe(0);
  });

  it('handles Codeforces API outage without advancing cursor and deduplicates concurrent syncs', async () => {
    const token = await loginAs('alice@codecrush.dev');
    prismaStub.__state.platformAccounts[0]!.lastProcessedSubmissionId = 777n;

    await request(app.getHttpServer())
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${token}`)
      .send({ levelId: 'level-1', problemId: 'prob-cf-4a' })
      .expect(201);

    // Outage returns 503 after retries and preserves cursor 777
    mockCodeforcesFetch(() => new Response('upstream unavailable', { status: 503 }));
    const errRes = await request(app.getHttpServer())
      .post('/api/v1/challenges/codeforces/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(errRes.status).toBe(503);
    expect(prismaStub.__state.platformAccounts[0]?.lastProcessedSubmissionId).toBe(777n);

    // Concurrent sync calls coalesce into a single Codeforces API fetch
    let fetchCount = 0;
    mockCodeforcesFetch(async () => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 40));
      return new Response(JSON.stringify({ status: 'OK', result: [] }), { status: 200 });
    });

    const [a, b] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/challenges/codeforces/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({}),
      request(app.getHttpServer())
        .post('/api/v1/challenges/codeforces/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({}),
    ]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(fetchCount).toBe(1);
  });

  it('ignores submissions against stale unpublished level revisions and supports admin moderation reject + audit log', async () => {
    const userToken = await loginAs('alice@codecrush.dev');
    const adminToken = await loginAs('admin@codecrush.dev');

    const launch = await request(app.getHttpServer())
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ levelId: 'level-1', problemId: 'prob-cf-4a' })
      .expect(201);

    // Admin switches Level 1 published revision away from rev-1 (simulates revision publish)
    prismaStub.__state.levels[0]!.publishedRevisionId = 'rev-superseded';

    const launchedSec = Math.floor(new Date(launch.body.launchedAt).getTime() / 1000);
    mockCodeforcesFetch(
      () =>
        new Response(
          JSON.stringify({
            status: 'OK',
            result: [
              {
                id: 2001,
                contestId: 4,
                creationTimeSeconds: launchedSec + 10,
                problem: { contestId: 4, index: 'A' },
                author: { members: [{ handle: 'alice_cf' }] },
                verdict: 'OK',
              },
            ],
          }),
          { status: 200 },
        ),
    );

    const staleSync = await request(app.getHttpServer())
      .post('/api/v1/challenges/codeforces/sync')
      .set('Authorization', `Bearer ${userToken}`)
      .send({})
      .expect(200);
    expect(staleSync.body.matchedCompletions).toBe(0);

    // Restore publishedRevisionId and complete prob-cf-1a cleanly to test admin moderation
    prismaStub.__state.levels[0]!.publishedRevisionId = 'rev-1';
    prismaStub.__state.completions.push({
      id: 'comp-moderation-1',
      userId: 'user-alice',
      problemId: 'prob-cf-1a',
      levelRevisionProblemId: 'slot-2',
      levelId: 'level-1',
      levelRevisionId: 'rev-1',
      platform: Platform.CODEFORCES,
      platformSubmissionId: '998877',
      challengeLaunchId: null,
      verificationMethod: VerificationMethod.CODEFORCES_API,
      verificationStatus: CompletionVerificationStatus.PLATFORM_VERIFIED,
      metadataJson: {},
      verified: true,
      submittedAt: new Date(),
      verifiedAt: new Date(),
      createdAt: new Date(),
      solvedAt: new Date(),
      updatedAt: new Date(),
    });

    // Non-admin blocked from moderation routes
    await request(app.getHttpServer())
      .get('/api/v1/admin/completions')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);

    // Admin lists and rejects completion
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/admin/completions')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0].platformSubmissionId).toBe('998877');

    const rejectRes = await request(app.getHttpServer())
      .post('/api/v1/admin/completions/comp-moderation-1/reject')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Test moderation rejection audit check' })
      .expect(200);

    expect(rejectRes.body.verificationStatus).toBe('REJECTED');
    expect(prismaStub.__state.auditLogs.some((l) => l.action === 'COMPLETION_REJECTED')).toBe(true);

    // Excluded from progression & user stats once REJECTED!
    const prog = await request(app.getHttpServer())
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
    expect(prog.body.user.problemsSolved).toBe(0);
    expect(prog.body.levels[0].completedProblemCount).toBe(0);
  });

  it('verifies unlocked LeetCode submissions directly via GraphQL, upgrades USER_CONFIRMED rows, and disables manual web confirm', async () => {
    const token = await loginAs('alice@codecrush.dev');
    const aliceUser = prismaStub.__state.users.find((u) => u.id === 'user-alice')!;
    const bob = {
      id: 'user-bob',
      username: 'bob_lc',
      displayName: 'Bob LC',
      email: 'bob_lc@codecrush.dev',
      passwordHash: aliceUser.passwordHash,
      role: UserRole.USER,
      avatar: 'compass-fox',
      avatarUrl: null,
      bio: null,
      totalXP: 0,
      currentLevel: 1,
      completedLevels: 0,
      streakDays: 0,
      isDemo: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const carol = {
      ...bob,
      id: 'user-carol',
      username: 'carol_lc',
      displayName: 'Carol LC',
      email: 'carol_lc@codecrush.dev',
    };
    prismaStub.__state.users.push(bob, carol);
    const bobToken = await loginAs('bob_lc@codecrush.dev');
    const carolToken = await loginAs('carol_lc@codecrush.dev');

    // Add a LeetCode problem only on locked Level 2 to ensure locked levels never auto-verify early.
    const lcLockedProblem: StoredProblem = {
      id: 'prob-lc-locked',
      platform: Platform.LEETCODE,
      title: 'Binary Search',
      externalProblemKey: 'binary-search',
      problemUrl: 'https://leetcode.com/problems/binary-search/',
      difficulty: Difficulty.EASY,
      platformRating: null,
      isActive: true,
      topics: [],
    };
    prismaStub.__state.problems.push(lcLockedProblem);
    const rev2 = prismaStub.__state.revisions.find((r) => r.id === 'rev-2')!;
    rev2.slots.push({
      id: 'slot-5',
      problemId: 'prob-lc-locked',
      slotOrder: 2,
      problem: lcLockedProblem,
    });

    await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/leetcode')
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'alice_lc' })
      .expect(200);

    const launchRes = await request(app.getHttpServer())
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${token}`)
      .send({ levelId: 'level-1', problemId: 'prob-lc-twosum' })
      .expect(201);

    const launchedSec = Math.floor(new Date(launchRes.body.launchedAt).getTime() / 1000);
    let mode:
      | 'locked_only'
      | 'matched_earlier'
      | 'upgrade_user_confirmed'
      | 'direct_unlaunched'
      | 'not_found'
      | 'rate_limited' = 'locked_only';

    vi.stubGlobal(
      'fetch',
      vi.fn((input: string | URL | { url?: string }, init?: RequestInit) => {
        const href =
          typeof input === 'string' || input instanceof URL
            ? String(input)
            : String(input.url ?? '');

        if (href.includes('leetcode.com/graphql')) {
          if ((init?.method ?? 'GET').toUpperCase() === 'GET') {
            return Promise.resolve(
              new Response('', {
                status: 400,
                headers: { 'set-cookie': 'csrftoken=csrf-test-token; Path=/' },
              }),
            );
          }

          const headers = (init?.headers ?? {}) as Record<string, string>;
          expect(headers['x-csrftoken']).toBe('csrf-test-token');
          expect(headers['Cookie']).toContain('csrftoken=csrf-test-token');

          if (mode === 'rate_limited') {
            return Promise.resolve(new Response('Rate limited', { status: 429 }));
          }
          if (mode === 'not_found') {
            return Promise.resolve(
              new Response(JSON.stringify({ data: { matchedUser: null } }), { status: 200 }),
            );
          }

          const submissionList =
            mode === 'locked_only'
              ? [
                  {
                    id: '910000',
                    title: 'Binary Search',
                    titleSlug: 'binary-search',
                    timestamp: String(launchedSec + 5),
                  },
                ]
              : mode === 'matched_earlier'
                ? [
                    {
                      id: '910002',
                      title: 'Two Sum',
                      titleSlug: 'two-sum',
                      timestamp: String(launchedSec - 300),
                    },
                  ]
                : mode === 'upgrade_user_confirmed'
                  ? [
                      {
                        id: '910005',
                        title: 'Two Sum',
                        titleSlug: 'two-sum',
                        timestamp: String(launchedSec + 45),
                      },
                    ]
                  : [
                      {
                        id: '910006',
                        title: 'Two Sum',
                        titleSlug: 'two-sum',
                        timestamp: String(launchedSec + 60),
                      },
                    ];

          return Promise.resolve(
            new Response(
              JSON.stringify({
                data: {
                  matchedUser: {
                    username: 'alice_lc',
                    profile: {
                      realName: 'Alice LC',
                      userAvatar: 'https://assets.leetcode.com/users/alice_lc/avatar.png',
                      ranking: 12000,
                    },
                  },
                  recentAcSubmissionList: submissionList,
                },
              }),
              { status: 200 },
            ),
          );
        }

        return realFetch(input as string | URL, init);
      }),
    );

    // 1. Locked level LeetCode AC is not verified prematurely
    const lockedSync = await request(app.getHttpServer())
      .post('/api/v1/challenges/leetcode/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(200);
    expect(lockedSync.body.matchedCompletions).toBe(0);
    expect(prismaStub.__state.completions).toHaveLength(0);

    // 2. Unlocked Level 1 AC (even solved earlier than launch time) verifies to PLATFORM_VERIFIED
    mode = 'matched_earlier';
    const postSync = await request(app.getHttpServer())
      .post('/api/v1/challenges/leetcode/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(200);

    expect(postSync.body.matchedCompletions).toBe(1);
    expect(postSync.body.newlyVerifiedAccount).toBe(true);
    expect(prismaStub.__state.completions).toHaveLength(1);
    expect(prismaStub.__state.completions[0]?.verificationMethod).toBe(
      VerificationMethod.LEETCODE_API,
    );
    expect(prismaStub.__state.completions[0]?.verificationStatus).toBe(
      CompletionVerificationStatus.PLATFORM_VERIFIED,
    );
    expect(prismaStub.__state.completions[0]?.platformSubmissionId).toBe('910002');
    expect(prismaStub.__state.completions[0]?.verified).toBe(true);
    const aliceLcAccount = prismaStub.__state.platformAccounts.find(
      (pa) => pa.userId === 'user-alice' && pa.platform === Platform.LEETCODE,
    );
    expect(aliceLcAccount?.connectionStatus).toBe(PlatformConnectionStatus.VERIFIED);

    // 3. Anti-replay: another account linking alice_lc cannot claim submission 910002
    await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/leetcode')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ username: 'alice_lc' })
      .expect(200);

    const replaySync = await request(app.getHttpServer())
      .post('/api/v1/challenges/leetcode/sync')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({})
      .expect(200);
    expect(replaySync.body.matchedCompletions).toBe(0);
    expect(replaySync.body.warnings.join(' ')).toMatch(/already linked/i);

    // 4. Rate limit & nonexistent handle errors surface cleanly
    mode = 'rate_limited';
    await request(app.getHttpServer())
      .post('/api/v1/challenges/leetcode/sync')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({})
      .expect(429);

    mode = 'not_found';
    await request(app.getHttpServer())
      .post('/api/v1/challenges/leetcode/sync')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({})
      .expect(400);

    // 5. Manual web confirm endpoint is removed (404), and existing USER_CONFIRMED rows upgrade to PLATFORM_VERIFIED cleanly
    await request(app.getHttpServer())
      .post('/api/v1/challenges/leetcode/confirm')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ launchId: launchRes.body.id })
      .expect(404);

    prismaStub.__state.completions.push({
      id: 'comp-legacy-uc-bob',
      userId: bob.id,
      problemId: 'prob-lc-twosum',
      levelRevisionProblemId: 'slot-3',
      levelId: 'level-1',
      levelRevisionId: 'rev-1',
      platform: Platform.LEETCODE,
      platformSubmissionId: null,
      challengeLaunchId: null,
      verificationMethod: VerificationMethod.LEETCODE_USER_CONFIRMATION,
      verificationStatus: CompletionVerificationStatus.USER_CONFIRMED,
      metadataJson: { source: 'web_honor_system' },
      verified: false,
      submittedAt: new Date(Date.now() - 60_000),
      verifiedAt: null,
      createdAt: new Date(Date.now() - 60_000),
      solvedAt: new Date(Date.now() - 60_000),
      updatedAt: new Date(Date.now() - 60_000),
    });

    mode = 'upgrade_user_confirmed';
    const upgradeSync = await request(app.getHttpServer())
      .post('/api/v1/challenges/leetcode/sync')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({})
      .expect(200);
    expect(upgradeSync.body.matchedCompletions).toBe(1);
    expect(upgradeSync.body.newlyVerifiedAccount).toBe(true);
    const upgradedBob = prismaStub.__state.completions.find((c) => c.id === 'comp-legacy-uc-bob')!;
    expect(upgradedBob.verificationMethod).toBe(VerificationMethod.LEETCODE_API);
    expect(upgradedBob.verificationStatus).toBe(CompletionVerificationStatus.PLATFORM_VERIFIED);
    expect(upgradedBob.platformSubmissionId).toBe('910005');
    expect(upgradedBob.verified).toBe(true);

    // 6. Unlocked problem without any prior ChallengeLaunch verifies directly on sync
    await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/leetcode')
      .set('Authorization', `Bearer ${carolToken}`)
      .send({ username: 'carol_lc' })
      .expect(200);

    mode = 'direct_unlaunched';
    const directSync = await request(app.getHttpServer())
      .post('/api/v1/challenges/leetcode/sync')
      .set('Authorization', `Bearer ${carolToken}`)
      .send({})
      .expect(200);
    expect(directSync.body.matchedCompletions).toBe(1);
    const carolCompletion = prismaStub.__state.completions.find(
      (c) => c.userId === carol.id && c.problemId === 'prob-lc-twosum',
    );
    expect(carolCompletion?.verificationMethod).toBe(VerificationMethod.LEETCODE_API);
    expect(carolCompletion?.verificationStatus).toBe(
      CompletionVerificationStatus.PLATFORM_VERIFIED,
    );
    expect(carolCompletion?.platformSubmissionId).toBe('910006');

    // 7. Repeat LeetCode sync with matched submission stays idempotent without P2002
    mode = 'matched_earlier';
    const repeatSync = await request(app.getHttpServer())
      .post('/api/v1/challenges/leetcode/sync')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(200);
    expect(repeatSync.body.matchedCompletions).toBe(0);
  });
});
