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
  RevisionStatus,
  UserRole,
  VerificationMethod,
  WorldTheme,
} from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:5432/codecrush';
  process.env.JWT_ACCESS_SECRET = 'phase5-ext-web-access-secret-min-32chars';
  process.env.JWT_REFRESH_SECRET = 'phase5-ext-web-refresh-secret-min-32chars';
  process.env.JWT_ACCESS_TTL = '15m';
  process.env.JWT_REFRESH_TTL_DAYS = '7';
  process.env.JWT_EXTENSION_ACCESS_SECRET = 'phase5-extension-only-access-secret-32chars';
  process.env.JWT_EXTENSION_REFRESH_SECRET = 'phase5-extension-only-refresh-secret-32chars';
  process.env.JWT_EXTENSION_ACCESS_TTL = '15m';
  process.env.JWT_EXTENSION_REFRESH_TTL_DAYS = '30';
  process.env.EXTENSION_MAX_INSTALLATIONS = '2';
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

interface StoredExtensionPairingCode {
  id: string;
  userId: string;
  codeHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

interface StoredExtensionSession {
  id: string;
  userId: string;
  installationId: string;
  deviceName: string | null;
  refreshTokenHash: string;
  expiresAt: Date;
  lastUsedAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

function createPhase5ExtensionsPrismaStub() {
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
  const pairingCodes: StoredExtensionPairingCode[] = [];
  const extensionSessions: StoredExtensionSession[] = [];
  const platformAccounts: Array<{
    id: string;
    userId: string;
    platform: Platform;
    platformUsername: string;
    normalizedUsername: string;
    connectionStatus: PlatformConnectionStatus;
    profileUrl: string;
  }> = [];
  const worlds = [
    {
      id: 'world-1',
      name: 'Beginner Valley',
      subtitle: 'Basics',
      description: 'World 1',
      theme: WorldTheme.VALLEY,
      startLevel: 1,
      endLevel: 20,
      badgeLabel: null,
    },
  ];
  const problems = [
    {
      id: 'prob-two-sum',
      platform: Platform.LEETCODE,
      title: 'Two Sum',
      externalProblemKey: 'two-sum',
      problemUrl: 'https://leetcode.com/problems/two-sum/',
      difficulty: Difficulty.EASY,
      platformRating: null,
      isActive: true,
      topics: [],
    },
    {
      id: 'prob-valid-parens',
      platform: Platform.LEETCODE,
      title: 'Valid Parentheses',
      externalProblemKey: 'valid-parentheses',
      problemUrl: 'https://leetcode.com/problems/valid-parentheses/',
      difficulty: Difficulty.EASY,
      platformRating: null,
      isActive: true,
      topics: [],
    },
    {
      id: 'prob-cf-4a',
      platform: Platform.CODEFORCES,
      title: 'Watermelon',
      externalProblemKey: '4:A',
      problemUrl: 'https://codeforces.com/problemset/problem/4/A',
      difficulty: Difficulty.EASY,
      platformRating: 800,
      isActive: true,
      topics: [],
    },
  ];
  const revisions = [
    {
      id: 'rev-1',
      levelId: 'level-1',
      revisionNumber: 1,
      status: RevisionStatus.PUBLISHED,
      title: 'Pebble Path',
      description: null,
      difficulty: Difficulty.EASY,
      focusTopic: 'Hash Table',
      xpReward: 150,
      isMilestone: false,
      slots: [
        { id: 'slot-1', problemId: 'prob-two-sum', slotOrder: 1, problem: problems[0]! },
        { id: 'slot-2', problemId: 'prob-valid-parens', slotOrder: 2, problem: problems[1]! },
        { id: 'slot-3', problemId: 'prob-cf-4a', slotOrder: 3, problem: problems[2]! },
      ],
    },
  ];
  const levels = [
    {
      id: 'level-1',
      levelNumber: 1,
      worldId: 'world-1',
      title: 'Pebble Path',
      description: null,
      difficulty: Difficulty.EASY,
      isMilestone: false,
      xpReward: 150,
      focusTopic: 'Hash Table',
      isPublished: true,
      publishedRevisionId: 'rev-1',
      draftRevisionId: null,
    },
  ];
  const levelProgress: Array<{
    id: string;
    userId: string;
    levelId: string;
    status: LevelStatus;
    stars: number;
    completedAt: Date | null;
    updatedAt: Date;
  }> = [];
  const launches: Array<{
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
  }> = [];
  const completions: Array<{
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
  }> = [];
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

  const hydrateLaunch = (l: (typeof launches)[number]) => ({
    ...l,
    problem: problems.find((p) => p.id === l.problemId)!,
    level: { ...levels[0]!, world: worlds[0]! },
    levelRevision: revisions[0]!,
  });

  const hydrateCompletion = (c: (typeof completions)[number]) => ({
    ...c,
    problem: problems.find((p) => p.id === c.problemId)!,
    level: levels.find((l) => l.id === c.levelId) ?? null,
    user: users.find((u) => u.id === c.userId)!,
  });

  const delegates = {
    reset: () => {
      users.length = 0;
      sessions.length = 0;
      pairingCodes.length = 0;
      extensionSessions.length = 0;
      platformAccounts.length = 0;
      levelProgress.length = 0;
      launches.length = 0;
      completions.length = 0;
      auditLogs.length = 0;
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
      }) =>
        users.find(
          (u) =>
            (where.isDemo === undefined || u.isDemo === where.isDemo) &&
            (!where.OR || where.OR.some((c) => c.email === u.email || c.username === u.username)),
        ) ?? null,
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
          id: data.id ?? nextId('ws'),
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
    },
    world: { findMany: async () => [...worlds] },
    level: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const lv = levels.find((l) => l.id === where.id);
        return lv ? { ...lv, publishedRevision: revisions[0]! } : null;
      },
      findMany: async () => levels.map((lv) => ({ ...lv, publishedRevision: revisions[0]! })),
    },
    userLevelProgress: {
      findUnique: async ({
        where,
      }: {
        where: { userId_levelId: { userId: string; levelId: string } };
      }) =>
        levelProgress.find(
          (r) =>
            r.userId === where.userId_levelId.userId && r.levelId === where.userId_levelId.levelId,
        ) ?? null,
      findMany: async ({ where }: { where: { userId: string } }) =>
        levelProgress.filter((r) => r.userId === where.userId),
      count: async ({ where }: { where: { userId: string; status?: LevelStatus } }) =>
        levelProgress.filter(
          (r) => r.userId === where.userId && (!where.status || r.status === where.status),
        ).length,
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof levelProgress)[number]>;
      }) => {
        const row = levelProgress.find((r) => r.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId_levelId: { userId: string; levelId: string } };
        create: { userId: string; levelId: string; status: LevelStatus; stars: number };
        update: Partial<(typeof levelProgress)[number]>;
      }) => {
        const existing = levelProgress.find(
          (r) =>
            r.userId === where.userId_levelId.userId && r.levelId === where.userId_levelId.levelId,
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
          completedAt: null,
          updatedAt: new Date(),
        };
        levelProgress.push(row);
        return row;
      },
    },
    levelRevisionProblem: {
      findFirst: async ({ where }: { where: { revisionId: string; problemId: string } }) =>
        revisions[0]?.slots.find(
          (s) => revisions[0]!.id === where.revisionId && s.problemId === where.problemId,
        ) ?? null,
    },
    platformAccount: {
      findUnique: async ({
        where,
      }: {
        where: { userId_platform?: { userId: string; platform: Platform } };
      }) =>
        where.userId_platform
          ? (platformAccounts.find(
              (pa) =>
                pa.userId === where.userId_platform!.userId &&
                pa.platform === where.userId_platform!.platform,
            ) ?? null)
          : null,
    },
    extensionPairingCode: {
      create: async ({ data }: { data: { userId: string; codeHash: string; expiresAt: Date } }) => {
        const row: StoredExtensionPairingCode = {
          id: nextId('epc'),
          userId: data.userId,
          codeHash: data.codeHash,
          expiresAt: data.expiresAt,
          consumedAt: null,
          createdAt: new Date(),
        };
        pairingCodes.push(row);
        return row;
      },
      findUnique: async ({ where }: { where: { codeHash: string } }) => {
        const row = pairingCodes.find((p) => p.codeHash === where.codeHash);
        if (!row) return null;
        return {
          ...row,
          user: users.find((u) => u.id === row.userId) ?? null,
        };
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id?: string; userId?: string; consumedAt?: null; expiresAt?: { gt?: Date } };
        data: { consumedAt: Date };
      }) => {
        let count = 0;
        for (const p of pairingCodes) {
          if (where.id && p.id !== where.id) continue;
          if (where.userId && p.userId !== where.userId) continue;
          if (where.consumedAt === null && p.consumedAt !== null) continue;
          if (where.expiresAt?.gt && p.expiresAt.getTime() <= where.expiresAt.gt.getTime())
            continue;
          p.consumedAt = data.consumedAt;
          count += 1;
        }
        return { count };
      },
    },
    extensionSession: {
      create: async ({
        data,
      }: {
        data: {
          id?: string;
          userId: string;
          installationId: string;
          deviceName?: string | null;
          refreshTokenHash: string;
          expiresAt: Date;
          lastUsedAt?: Date;
        };
      }) => {
        const now = new Date();
        const row: StoredExtensionSession = {
          id: data.id ?? nextId('extsess'),
          userId: data.userId,
          installationId: data.installationId,
          deviceName: data.deviceName ?? null,
          refreshTokenHash: data.refreshTokenHash,
          expiresAt: data.expiresAt,
          lastUsedAt: data.lastUsedAt ?? now,
          revokedAt: null,
          createdAt: now,
        };
        extensionSessions.push(row);
        return row;
      },
      findUnique: async ({
        where,
      }: {
        where: {
          id?: string;
          userId_installationId?: { userId: string; installationId: string };
        };
      }) => {
        let row: StoredExtensionSession | undefined;
        if (where.id) row = extensionSessions.find((s) => s.id === where.id);
        else if (where.userId_installationId) {
          row = extensionSessions.find(
            (s) =>
              s.userId === where.userId_installationId!.userId &&
              s.installationId === where.userId_installationId!.installationId,
          );
        }
        if (!row) return null;
        return { ...row, user: users.find((u) => u.id === row.userId) ?? null };
      },
      findMany: async ({
        where,
      }: {
        where: { userId: string; revokedAt?: null; expiresAt?: { gt?: Date } };
      }) =>
        extensionSessions.filter(
          (s) =>
            s.userId === where.userId &&
            (where.revokedAt === null ? s.revokedAt === null : true) &&
            (!where.expiresAt?.gt || s.expiresAt.getTime() > where.expiresAt.gt.getTime()),
        ),
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<StoredExtensionSession>;
      }) => {
        const row = extensionSessions.find((s) => s.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { userId?: string; installationId?: string; revokedAt?: null };
        data: { revokedAt: Date };
      }) => {
        let count = 0;
        for (const s of extensionSessions) {
          if (where.userId && s.userId !== where.userId) continue;
          if (where.installationId && s.installationId !== where.installationId) continue;
          if (where.revokedAt === null && s.revokedAt !== null) continue;
          s.revokedAt = data.revokedAt;
          count += 1;
        }
        return { count };
      },
    },
    challengeLaunch: {
      create: async ({
        data,
      }: {
        data: Omit<(typeof launches)[number], 'id' | 'createdAt' | 'updatedAt'>;
      }) => {
        const now = new Date();
        const row = { ...data, id: nextId('launch'), createdAt: now, updatedAt: now };
        launches.push(row);
        return row;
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
      }) =>
        launches.find(
          (l) =>
            l.userId === where.userId &&
            l.levelId === where.levelId &&
            (!where.levelRevisionId || l.levelRevisionId === where.levelRevisionId) &&
            l.problemId === where.problemId &&
            l.status === where.status &&
            (!where.expiresAt?.gt || l.expiresAt.getTime() > where.expiresAt.gt.getTime()),
        ) ?? null,
      findUnique: async ({ where }: { where: { id: string } }) => {
        const row = launches.find((l) => l.id === where.id);
        return row ? hydrateLaunch(row) : null;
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
      }) =>
        launches
          .filter(
            (l) =>
              l.userId === where.userId &&
              (!where.platform || l.platform === where.platform) &&
              (!where.status || l.status === where.status) &&
              (!where.expiresAt?.gt || l.expiresAt.getTime() > where.expiresAt.gt.getTime()),
          )
          .map(hydrateLaunch),
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof launches)[number]>;
      }) => {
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
        data: Partial<(typeof launches)[number]>;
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
          Object.assign(l, data);
          count += 1;
        }
        return { count };
      },
    },
    userProblemCompletion: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const now = new Date();
        const row = {
          id: nextId('comp'),
          userId: String(data.userId),
          problemId: String(data.problemId),
          levelRevisionProblemId: (data.levelRevisionProblemId as string | null) ?? null,
          levelId: (data.levelId as string | null) ?? null,
          levelRevisionId: (data.levelRevisionId as string | null) ?? null,
          platform: (data.platform as Platform | null) ?? null,
          platformSubmissionId: (data.platformSubmissionId as string | null) ?? null,
          challengeLaunchId: (data.challengeLaunchId as string | null) ?? null,
          verificationMethod: (data.verificationMethod as VerificationMethod | null) ?? null,
          verificationStatus:
            (data.verificationStatus as CompletionVerificationStatus) ??
            CompletionVerificationStatus.USER_CONFIRMED,
          metadataJson: data.metadataJson ?? null,
          verified: Boolean(data.verified),
          submittedAt: (data.submittedAt as Date | null) ?? null,
          verifiedAt: (data.verifiedAt as Date | null) ?? null,
          createdAt: now,
          solvedAt: (data.solvedAt as Date) ?? now,
          updatedAt: now,
        };
        completions.push(row);
        return hydrateCompletion(row);
      },
      findUnique: async ({
        where,
      }: {
        where: { id?: string; userId_problemId?: { userId: string; problemId: string } };
      }) => {
        let row;
        if (where.id) row = completions.find((c) => c.id === where.id);
        else if (where.userId_problemId) {
          row = completions.find(
            (c) =>
              c.userId === where.userId_problemId!.userId &&
              c.problemId === where.userId_problemId!.problemId,
          );
        }
        return row ? hydrateCompletion(row) : null;
      },
      findMany: async ({
        where = {},
        take,
      }: {
        where?: {
          userId?: string;
          platform?: Platform;
          verificationStatus?: { not?: CompletionVerificationStatus };
        };
        take?: number;
      }) => {
        const list = completions
          .filter((c) => {
            if (where.userId && c.userId !== where.userId) return false;
            if (where.platform && c.platform !== where.platform) return false;
            if (
              where.verificationStatus?.not &&
              c.verificationStatus === where.verificationStatus.not
            ) {
              return false;
            }
            return true;
          })
          .map(hydrateCompletion);
        return take !== undefined ? list.slice(0, take) : list;
      },
      count: async ({
        where = {},
      }: {
        where?: { userId?: string; verificationStatus?: { not?: CompletionVerificationStatus } };
      }) =>
        completions.filter(
          (c) =>
            (!where.userId || c.userId === where.userId) &&
            (!where.verificationStatus?.not ||
              c.verificationStatus !== where.verificationStatus.not),
        ).length,
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof completions)[number]>;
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
      pairingCodes,
      extensionSessions,
      platformAccounts,
      levelProgress,
      launches,
      completions,
      auditLogs,
    },
    $transaction: async <T>(fn: (tx: typeof delegates) => Promise<T>): Promise<T> => fn(delegates),
  };
}

describe('Phase 5 Chrome Extension Pairing, Rotation, Confirmation & Revocation (HTTP)', () => {
  let app: INestApplication;
  const prismaStub = createPhase5ExtensionsPrismaStub();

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
        id: 'user-ada',
        username: 'ada_lovelace',
        displayName: 'Ada',
        email: 'ada@codecrush.dev',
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
        id: 'user-bob',
        username: 'bob_builder',
        displayName: 'Bob',
        email: 'bob@codecrush.dev',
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
    );

    prismaStub.__state.levelProgress.push({
      id: 'ulp-ada-1',
      userId: 'user-ada',
      levelId: 'level-1',
      status: LevelStatus.CURRENT,
      stars: 0,
      completedAt: null,
      updatedAt: now,
    });

    prismaStub.__state.platformAccounts.push({
      id: 'pa-ada-lc',
      userId: 'user-ada',
      platform: Platform.LEETCODE,
      platformUsername: 'ada_lc',
      normalizedUsername: 'ada_lc',
      connectionStatus: PlatformConnectionStatus.LINKED_UNVERIFIED,
      profileUrl: 'https://leetcode.com/u/ada_lc/',
    });
  });

  async function loginAs(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: email, password: 'StrongPass1!' })
      .expect(200);
    return res.body.accessToken as string;
  }

  it('generates hashed single-use pairing code, pairs device, enforces max installations, rotates refresh token, and blocks token reuse', async () => {
    const webToken = await loginAs('ada@codecrush.dev');

    const codeRes = await request(app.getHttpServer())
      .post('/api/v1/extensions/pairing-codes')
      .set('Authorization', `Bearer ${webToken}`)
      .send({})
      .expect(201);

    const plaintextCode = codeRes.body.pairingCode as string;
    expect(plaintextCode).toMatch(/^CC-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(prismaStub.__state.pairingCodes[0]?.codeHash).not.toBe(plaintextCode);

    // Invalid pairing code rejected
    await request(app.getHttpServer())
      .post('/api/v1/extensions/pair')
      .send({ pairingCode: 'CC-XXXX-9999', installationId: 'ext-install-001' })
      .expect(401);

    // Pair installation 1
    const paired1 = await request(app.getHttpServer())
      .post('/api/v1/extensions/pair')
      .send({
        pairingCode: plaintextCode,
        installationId: 'ext-install-001',
        deviceName: 'Work Laptop Chrome',
      })
      .expect(200);

    expect(paired1.body.accessToken).toBeTruthy();
    expect(paired1.body.refreshToken).toBeTruthy();
    expect(paired1.body.user.username).toBe('ada_lovelace');
    expect(paired1.body.user.leetcodeUsername).toBe('ada_lc');

    // Replaying single-use pairing code fails immediately
    await request(app.getHttpServer())
      .post('/api/v1/extensions/pair')
      .send({ pairingCode: plaintextCode, installationId: 'ext-install-002' })
      .expect(401);

    // Expired pairing code fails
    const code2 = await request(app.getHttpServer())
      .post('/api/v1/extensions/pairing-codes')
      .set('Authorization', `Bearer ${webToken}`)
      .send({})
      .expect(201);
    prismaStub.__state.pairingCodes[1]!.expiresAt = new Date(Date.now() - 10_000);
    await request(app.getHttpServer())
      .post('/api/v1/extensions/pair')
      .send({ pairingCode: code2.body.pairingCode, installationId: 'ext-install-002' })
      .expect(401);

    // Pair installation 2 cleanly, then installation 3 hits EXTENSION_MAX_INSTALLATIONS = 2
    const code3 = await request(app.getHttpServer())
      .post('/api/v1/extensions/pairing-codes')
      .set('Authorization', `Bearer ${webToken}`)
      .send({})
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/extensions/pair')
      .send({ pairingCode: code3.body.pairingCode, installationId: 'ext-install-002' })
      .expect(200);

    const code4 = await request(app.getHttpServer())
      .post('/api/v1/extensions/pairing-codes')
      .set('Authorization', `Bearer ${webToken}`)
      .send({})
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/extensions/pair')
      .send({ pairingCode: code4.body.pairingCode, installationId: 'ext-install-003' })
      .expect(403);

    // Refresh token rotation + reuse defense
    const refreshed = await request(app.getHttpServer())
      .post('/api/v1/extensions/refresh')
      .send({
        refreshToken: paired1.body.refreshToken,
        installationId: 'ext-install-001',
      })
      .expect(200);

    expect(refreshed.body.refreshToken).not.toBe(paired1.body.refreshToken);

    // Reusing old refresh token triggers security revocation on user's extension sessions
    await request(app.getHttpServer())
      .post('/api/v1/extensions/refresh')
      .send({
        refreshToken: paired1.body.refreshToken,
        installationId: 'ext-install-001',
      })
      .expect(401);
  });

  it('validates active LeetCode URLs, isolates launches across users, records USER_CONFIRMED idempotently, and handles CORS + revoke-all', async () => {
    const adaWebToken = await loginAs('ada@codecrush.dev');
    const bobWebToken = await loginAs('bob@codecrush.dev');

    const codeRes = await request(app.getHttpServer())
      .post('/api/v1/extensions/pairing-codes')
      .set('Authorization', `Bearer ${adaWebToken}`)
      .send({})
      .expect(201);

    const paired = await request(app.getHttpServer())
      .post('/api/v1/extensions/pair')
      .send({
        pairingCode: codeRes.body.pairingCode,
        installationId: 'ext-ada-chrome-1',
      })
      .expect(200);
    const extToken = paired.body.accessToken as string;

    // Web token must NOT access extension-only endpoints; extension token works on status + extension endpoints
    await request(app.getHttpServer())
      .get('/api/v1/extensions/challenges/active')
      .set('Authorization', `Bearer ${adaWebToken}`)
      .expect(401);

    // CORS allows chrome-extension origin on extension token route WITHOUT credentials, rejects on /auth/me
    const extOrigin = 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const corsOk = await request(app.getHttpServer())
      .get('/api/v1/extensions/status')
      .set('Origin', extOrigin)
      .set('Authorization', `Bearer ${extToken}`)
      .expect(200);
    expect(corsOk.headers['access-control-allow-origin']).toBe(extOrigin);
    expect(corsOk.headers['access-control-allow-credentials']).toBeUndefined();

    const corsBlocked = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Origin', extOrigin)
      .set('Authorization', `Bearer ${adaWebToken}`)
      .expect(200);
    expect(corsBlocked.headers['access-control-allow-origin']).toBeUndefined();

    // Ada launches Two Sum on Level 1
    const adaLaunch = await request(app.getHttpServer())
      .post('/api/v1/challenges/launches')
      .set('Authorization', `Bearer ${adaWebToken}`)
      .send({ levelId: 'level-1', problemId: 'prob-two-sum' })
      .expect(201);

    // Active challenge query matches active LeetCode tab URL
    const activeMatch = await request(app.getHttpServer())
      .get('/api/v1/extensions/challenges/active')
      .query({ tabUrl: 'https://leetcode.com/problems/two-sum/description/' })
      .set('Authorization', `Bearer ${extToken}`)
      .expect(200);
    expect(activeMatch.body.matchedSlug).toBe('two-sum');
    expect(activeMatch.body.matchingChallenge.launchId).toBe(adaLaunch.body.id);

    // Non-HTTPS or wrong host or wrong slug confirm fails strictly
    await request(app.getHttpServer())
      .post('/api/v1/extensions/challenges/confirm')
      .set('Authorization', `Bearer ${extToken}`)
      .send({
        launchId: adaLaunch.body.id,
        externalProblemKey: 'two-sum',
        tabUrl: 'http://leetcode.com/problems/two-sum/',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/extensions/challenges/confirm')
      .set('Authorization', `Bearer ${extToken}`)
      .send({
        launchId: adaLaunch.body.id,
        externalProblemKey: 'two-sum',
        tabUrl: 'https://evil.example/problems/two-sum/',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/extensions/challenges/confirm')
      .set('Authorization', `Bearer ${extToken}`)
      .send({
        launchId: adaLaunch.body.id,
        externalProblemKey: 'valid-parentheses',
        tabUrl: 'https://leetcode.com/problems/valid-parentheses/',
      })
      .expect(400);

    // Bob's extension cannot confirm Ada's challenge launch (403 Forbidden)
    const bobCode = await request(app.getHttpServer())
      .post('/api/v1/extensions/pairing-codes')
      .set('Authorization', `Bearer ${bobWebToken}`)
      .send({})
      .expect(201);
    const bobPaired = await request(app.getHttpServer())
      .post('/api/v1/extensions/pair')
      .send({ pairingCode: bobCode.body.pairingCode, installationId: 'ext-bob-chrome-1' })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/extensions/challenges/confirm')
      .set('Authorization', `Bearer ${bobPaired.body.accessToken}`)
      .send({
        launchId: adaLaunch.body.id,
        externalProblemKey: 'two-sum',
        tabUrl: 'https://leetcode.com/problems/two-sum/',
      })
      .expect(403);

    // Valid confirm persists USER_CONFIRMED + LEETCODE_USER_CONFIRMATION + verified=false
    const confirm1 = await request(app.getHttpServer())
      .post('/api/v1/extensions/challenges/confirm')
      .set('Authorization', `Bearer ${extToken}`)
      .send({
        launchId: adaLaunch.body.id,
        externalProblemKey: 'two-sum',
        tabUrl: 'https://leetcode.com/problems/two-sum/submissions/99/',
      })
      .expect(200);

    expect(confirm1.body.verificationMethod).toBe('LEETCODE_USER_CONFIRMATION');
    expect(confirm1.body.verificationStatus).toBe('USER_CONFIRMED');
    expect(prismaStub.__state.completions[0]?.verified).toBe(false);

    // Duplicate click is idempotent without duplicate rows
    const confirm2 = await request(app.getHttpServer())
      .post('/api/v1/extensions/challenges/confirm')
      .set('Authorization', `Bearer ${extToken}`)
      .send({
        launchId: adaLaunch.body.id,
        externalProblemKey: 'two-sum',
        tabUrl: 'https://leetcode.com/problems/two-sum/',
      })
      .expect(200);
    expect(confirm2.body.id).toBe(confirm1.body.id);
    expect(prismaStub.__state.completions).toHaveLength(1);

    // Progression shows USER_CONFIRMED cleanly and leaves XP / currentLevel untouched
    const prog = await request(app.getHttpServer())
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${adaWebToken}`)
      .expect(200);
    expect(prog.body.user.totalXP).toBe(45);
    expect(prog.body.user.currentLevel).toBe(1);
    expect(prog.body.levels[0].problems[0].challengeState).toBe('USER_CONFIRMED');

    // Revoke All immediately invalidates active extension access tokens
    await request(app.getHttpServer())
      .post('/api/v1/extensions/revoke-all')
      .set('Authorization', `Bearer ${adaWebToken}`)
      .send({})
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/extensions/challenges/active')
      .set('Authorization', `Bearer ${extToken}`)
      .expect(401);
  });
});
