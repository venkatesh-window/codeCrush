import 'reflect-metadata';
import { createHash } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ChallengeLaunchStatus,
  CompetitionParticipantStatus,
  CompetitionStatus,
  CompetitionVerificationPolicy,
  CompetitionVisibility,
  Platform,
  ProfileVisibility,
} from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:5432/codecrush';
  process.env.JWT_ACCESS_SECRET = 'phase8-hardening-access-secret-32chars!';
  process.env.JWT_REFRESH_SECRET = 'phase8-hardening-refresh-secret-32chars';
  process.env.JWT_EXTENSION_ACCESS_SECRET = 'phase8-ext-access-secret-key-min-32chars';
  process.env.JWT_EXTENSION_REFRESH_SECRET = 'phase8-ext-refresh-secret-key-min-32chars';
  process.env.CHALLENGE_LAUNCH_TTL_HOURS = '24';
  process.env.AUTH_RATE_LIMIT_MAX = '100';
  process.env.EMAIL_PROVIDER = 'none';
  process.env.AVATAR_STORAGE_DRIVER = 'local';
  process.env.UPLOAD_DIR = 'uploads/test-phase8-avatars';
});

import { AppModule } from '../app.module';
import { configureApp } from '../app.setup';
import { EnvSchema } from '../config/env.validation';
import { EmailService } from '../email/email.service';
import { MongoService } from '../mongo/mongo.service';
import { PrismaService } from '../prisma/prisma.service';
import { AvatarStorageService } from '../storage/avatar-storage.service';
import { WorkerJobsService } from '../worker/worker-jobs.service';

type StubRow = Record<string, unknown>;

function createPhase8PrismaStub() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;

  let users: StubRow[] = [];
  let sessions: StubRow[] = [];
  let extSessions: StubRow[] = [];
  let extPairingCodes: StubRow[] = [];
  let actionTokens: StubRow[] = [];
  let platformAccounts: StubRow[] = [];
  let levelProgress: StubRow[] = [];
  let completions: StubRow[] = [];
  let xpTransactions: StubRow[] = [];
  let streaks: StubRow[] = [];
  let achievements: StubRow[] = [];
  let userAchievements: StubRow[] = [];
  let friendships: StubRow[] = [];
  let friendRequests: StubRow[] = [];
  let blocks: StubRow[] = [];
  let socialEvents: StubRow[] = [];
  let competitions: StubRow[] = [];
  let competitionProblems: StubRow[] = [];
  let competitionParticipants: StubRow[] = [];
  let competitionAttempts: StubRow[] = [];
  let competitionStandings: StubRow[] = [];
  let challengeLaunches: StubRow[] = [];
  let notifications: StubRow[] = [];
  let leaderboardMeta: StubRow[] = [];
  let leaderboardSnapshots: StubRow[] = [];
  let auditLogs: StubRow[] = [];
  let gamificationConfigRow: StubRow | null = null;
  const advisoryLocks: string[] = [];

  const matches = (row: StubRow, where: StubRow = {}): boolean => {
    for (const [k, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (k === 'OR' && Array.isArray(cond)) {
        if (!cond.some((clause) => matches(row, clause as StubRow))) return false;
        continue;
      }
      const val = row[k];
      if (cond === null) {
        if (val !== null && val !== undefined) return false;
        continue;
      }
      if (typeof cond === 'object' && cond !== null) {
        const c = cond as StubRow;
        if ('not' in c) {
          if (c.not === null && (val === null || val === undefined)) return false;
          if (c.not !== null && val === c.not) return false;
        }
        if ('in' in c && Array.isArray(c.in) && !c.in.includes(val)) return false;
        if ('gt' in c && val instanceof Date && c.gt instanceof Date && !(val > c.gt)) return false;
        if ('gte' in c && val instanceof Date && c.gte instanceof Date && !(val >= c.gte))
          return false;
        if ('lt' in c && val instanceof Date && c.lt instanceof Date && !(val < c.lt)) return false;
        if ('lte' in c && val instanceof Date && c.lte instanceof Date && !(val <= c.lte))
          return false;
        continue;
      }
      if (val !== cond) return false;
    }
    return true;
  };

  const prismaStub: StubRow & {
    $transaction: <T>(fn: (tx: PrismaService) => Promise<T>) => Promise<T>;
    tryWithAdvisoryLock: (key: string, fn: () => Promise<void>) => Promise<{ acquired: boolean }>;
    checkConnection: () => Promise<{ status: 'up'; latencyMs: number }>;
  } = {
    checkConnection: async () => ({ status: 'up', latencyMs: 1 }),
    $transaction: async <T>(fn: (tx: PrismaService) => Promise<T>): Promise<T> =>
      fn(prismaStub as unknown as PrismaService),
    tryWithAdvisoryLock: async (key: string, fn: () => Promise<void>) => {
      advisoryLocks.push(key);
      await fn();
      return { acquired: true };
    },

    level: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === 'level-1' ? { id: 'level-1', levelNumber: 1, worldId: 'world-1' } : null,
      findMany: async () => [{ id: 'level-1', worldId: 'world-1' }],
    },
    world: { findMany: async () => [{ id: 'world-1', startLevel: 1, endLevel: 20 }] },

    user: {
      findUnique: async ({ where }: { where: StubRow }) =>
        users.find((u) =>
          where.id
            ? u.id === where.id
            : where.email
              ? u.email === where.email
              : u.username === where.username,
        ) ?? null,
      findFirst: async ({ where }: { where: StubRow }) =>
        users.find((u) => matches(u, where)) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        users.filter((u) => matches(u, where)),
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = {
          id: nextId('user'),
          emailVerifiedAt: null,
          pendingEmail: null,
          avatarStorageKey: null,
          deletionRequestedAt: null,
          deletedAt: null,
          displayName: null,
          avatarUrl: null,
          bio: null,
          profileVisibility: ProfileVisibility.PUBLIC,
          showOnLeaderboard: true,
          shareActivityFeed: true,
          hiddenActivityTypesJson: [],
          notificationPrefsJson: {},
          isCompetitionSuspended: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        users.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = users.find((u) => u.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },

    userSession: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        sessions.find((s) => s.id === where.id) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        sessions.filter((s) => matches(s, where)),
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = {
          id: (data.id as string | undefined) ?? nextId('sess'),
          userAgent: null,
          ipPrefix: null,
          revokedAt: null,
          lastUsedAt: new Date(),
          createdAt: new Date(),
          ...data,
        };
        sessions.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = sessions.find((s) => s.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }: { where: StubRow; data: StubRow }) => {
        let count = 0;
        for (const s of sessions) {
          if (matches(s, where)) {
            Object.assign(s, data);
            count += 1;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = sessions.length;
        sessions = sessions.filter((s) => !matches(s, where));
        return { count: before - sessions.length };
      },
    },

    extensionSession: {
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = {
          id: nextId('exts'),
          revokedAt: null,
          createdAt: new Date(),
          ...data,
        };
        extSessions.push(row);
        return row;
      },
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        extSessions.filter((s) => matches(s, where)),
      updateMany: async ({ where, data }: { where: StubRow; data: StubRow }) => {
        let count = 0;
        for (const s of extSessions) {
          if (matches(s, where)) {
            Object.assign(s, data);
            count += 1;
          }
        }
        return { count };
      },
    },

    extensionPairingCode: {
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = extPairingCodes.length;
        extPairingCodes = extPairingCodes.filter((c) => !matches(c, where));
        return { count: before - extPairingCodes.length };
      },
    },

    accountActionToken: {
      findUnique: async ({ where }: { where: { tokenHash: string } }) =>
        actionTokens.find((t) => t.tokenHash === where.tokenHash) ?? null,
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = {
          id: nextId('tok'),
          consumedAt: null,
          createdAt: new Date(),
          ...data,
        };
        actionTokens.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = actionTokens.find((t) => t.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }: { where: StubRow; data: StubRow }) => {
        let count = 0;
        for (const t of actionTokens) {
          if (matches(t, where)) {
            Object.assign(t, data);
            count += 1;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = actionTokens.length;
        actionTokens = actionTokens.filter((t) => !matches(t, where));
        return { count: before - actionTokens.length };
      },
    },

    platformAccount: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        platformAccounts.filter((pa) => matches(pa, where)),
      updateMany: async ({ where, data }: { where: StubRow; data: StubRow }) => {
        let count = 0;
        for (const pa of platformAccounts) {
          if (matches(pa, where)) {
            Object.assign(pa, data);
            count += 1;
          }
        }
        return { count };
      },
    },

    userLevelProgress: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        levelProgress.filter((lp) => matches(lp, where)),
      count: async ({ where = {} }: { where?: StubRow } = {}) =>
        levelProgress.filter((lp) => matches(lp, where)).length,
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = { id: nextId('ulp'), ...data };
        levelProgress.push(row);
        return row;
      },
    },

    userProblemCompletion: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        completions.filter((c) => matches(c, where)),
      count: async ({ where = {} }: { where?: StubRow } = {}) =>
        completions.filter((c) => matches(c, where)).length,
    },

    xPTransaction: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        xpTransactions.filter((tx) => matches(tx, where)),
    },

    userStreak: {
      findUnique: async ({ where }: { where: { userId: string } }) =>
        streaks.find((s) => s.userId === where.userId) ?? null,
    },

    achievement: {
      findMany: async () => achievements,
      upsert: async ({ where, create }: { where: { code: string }; create: StubRow }) => {
        const existing = achievements.find((a) => a.code === where.code);
        if (existing) return existing;
        const row: StubRow = { id: nextId('ach'), ...create };
        achievements.push(row);
        return row;
      },
    },

    userAchievement: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        userAchievements.filter((ua) => matches(ua, where)),
    },

    friendship: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        friendships.filter((f) => matches(f, where)),
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = friendships.length;
        friendships = friendships.filter((f) => !matches(f, where));
        return { count: before - friendships.length };
      },
    },
    friendRequest: {
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = friendRequests.length;
        friendRequests = friendRequests.filter((f) => !matches(f, where));
        return { count: before - friendRequests.length };
      },
    },
    userBlock: {
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = blocks.length;
        blocks = blocks.filter((b) => !matches(b, where));
        return { count: before - blocks.length };
      },
    },
    socialActivityEvent: {
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = socialEvents.length;
        socialEvents = socialEvents.filter((e) => !matches(e, where));
        return { count: before - socialEvents.length };
      },
    },

    gamificationConfig: {
      findUnique: async () => gamificationConfigRow,
      upsert: async ({ create }: { create: StubRow }) => {
        if (!gamificationConfigRow) {
          gamificationConfigRow = { ...create, updatedAt: new Date() };
        }
        return gamificationConfigRow;
      },
    },

    challengeLaunch: {
      updateMany: async ({ where, data }: { where: StubRow; data: StubRow }) => {
        let count = 0;
        for (const cl of challengeLaunches) {
          if (matches(cl, where)) {
            Object.assign(cl, data);
            count += 1;
          }
        }
        return { count };
      },
    },

    competition: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const comp = competitions.find((c) => c.id === where.id);
        if (!comp) return null;
        return {
          ...comp,
          problems: competitionProblems.filter((cp) => cp.competitionId === comp.id),
          participants: competitionParticipants
            .filter((p) => p.competitionId === comp.id)
            .map((p) => ({ ...p, user: users.find((u) => u.id === p.userId)! })),
          attempts: competitionAttempts.filter((a) => a.competitionId === comp.id),
          standings: competitionStandings.filter((s) => s.competitionId === comp.id),
        };
      },
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        competitions
          .filter((c) => matches(c, where))
          .map((c) => ({
            ...c,
            participants: competitionParticipants.filter((p) => p.competitionId === c.id),
          })),
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = competitions.find((c) => c.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
    },
    competitionProblem: {
      findMany: async () => competitionProblems,
    },
    competitionParticipant: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        competitionParticipants
          .filter((p) => matches(p, where))
          .map((p) => ({ ...p, competition: competitions.find((c) => c.id === p.competitionId) })),
    },
    competitionAttempt: {
      findMany: async () => competitionAttempts,
    },
    competitionStanding: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        competitionStandings
          .filter((s) => matches(s, where))
          .map((s) => ({ ...s, user: users.find((u) => u.id === s.userId)! })),
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { competitionId_userId: { competitionId: string; userId: string } };
        create: StubRow;
        update: StubRow;
      }) => {
        const existing = competitionStandings.find(
          (s) =>
            s.competitionId === where.competitionId_userId.competitionId &&
            s.userId === where.competitionId_userId.userId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row: StubRow = { id: nextId('cstd'), ...create };
        competitionStandings.push(row);
        return row;
      },
    },

    userNotification: {
      findUnique: async ({ where }: { where: { dedupeKey?: string } }) =>
        notifications.find((n) => n.dedupeKey === where.dedupeKey) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        notifications.filter((n) => matches(n, where)),
      upsert: async ({ where, create }: { where: { dedupeKey: string }; create: StubRow }) => {
        const existing = notifications.find((n) => n.dedupeKey === where.dedupeKey);
        if (existing) return existing;
        const row: StubRow = {
          id: nextId('unot'),
          createdAt: new Date(),
          isRead: false,
          ...create,
        };
        notifications.push(row);
        return row;
      },
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = notifications.length;
        notifications = notifications.filter((n) => !matches(n, where));
        return { count: before - notifications.length };
      },
    },

    leaderboardMeta: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        leaderboardMeta.filter((m) => matches(m, where)),
      updateMany: async ({ data }: { data: StubRow }) => {
        for (const m of leaderboardMeta) Object.assign(m, data);
        return { count: leaderboardMeta.length };
      },
    },
    leaderboardSnapshot: {
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = leaderboardSnapshots.length;
        leaderboardSnapshots = leaderboardSnapshots.filter((s) => !matches(s, where));
        return { count: before - leaderboardSnapshots.length };
      },
    },
    adminAuditLog: {
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = { id: nextId('audit'), createdAt: new Date(), ...data };
        auditLogs.push(row);
        return row;
      },
    },
  };

  return {
    prismaStub,
    reset() {
      seq = 1;
      users = [];
      sessions = [];
      extSessions = [];
      extPairingCodes = [];
      actionTokens = [];
      platformAccounts = [];
      levelProgress = [];
      completions = [];
      xpTransactions = [];
      streaks = [];
      achievements = [];
      userAchievements = [];
      friendships = [];
      friendRequests = [];
      blocks = [];
      socialEvents = [];
      competitions = [];
      competitionProblems = [];
      competitionParticipants = [];
      competitionAttempts = [];
      competitionStandings = [];
      challengeLaunches = [];
      notifications = [];
      leaderboardMeta = [];
      leaderboardSnapshots = [];
      auditLogs = [];
      advisoryLocks.length = 0;
    },
    getUsers: () => users,
    getSessions: () => sessions,
    getExtSessions: () => extSessions,
    getActionTokens: () => actionTokens,
    getAuditLogs: () => auditLogs,
    seedExtensionSession: (userId: string) => {
      extSessions.push({
        id: nextId('exts'),
        userId,
        installationId: 'ext-device-1',
        refreshTokenHash: 'hash',
        expiresAt: new Date(Date.now() + 3600_000),
        revokedAt: null,
        createdAt: new Date(),
      });
    },
    getAdvisoryLocks: () => advisoryLocks,
    seedWorkerScenario: (userId: string) => {
      const now = Date.now();
      challengeLaunches.push({
        id: 'launch-exp',
        userId,
        status: ChallengeLaunchStatus.ACTIVE,
        expiresAt: new Date(now - 60_000),
      });
      competitions.push({
        id: 'comp-soon',
        title: 'Upcoming Rapid Sprint',
        slug: 'upcoming-rapid-sprint',
        status: CompetitionStatus.REGISTRATION_OPEN,
        visibility: CompetitionVisibility.PUBLIC,
        platform: Platform.CODEFORCES,
        verificationPolicy: CompetitionVerificationPolicy.CODEFORCES_VERIFIED,
        publishedAt: new Date(now - 3600_000),
        cancelledAt: null,
        finalizedAt: null,
        registrationOpensAt: new Date(now - 3600_000),
        registrationClosesAt: new Date(now + 1200_000),
        startAt: new Date(now + 15 * 60_000),
        endAt: new Date(now + 90 * 60_000),
        rewardConfig: null,
      });
      competitions.push({
        id: 'comp-ended',
        title: 'Ended Rapid Sprint',
        slug: 'ended-rapid-sprint',
        status: CompetitionStatus.LIVE,
        visibility: CompetitionVisibility.PUBLIC,
        platform: Platform.CODEFORCES,
        verificationPolicy: CompetitionVerificationPolicy.CODEFORCES_VERIFIED,
        publishedAt: new Date(now - 7200_000),
        cancelledAt: null,
        finalizedAt: null,
        registrationOpensAt: new Date(now - 7200_000),
        registrationClosesAt: new Date(now - 3600_000),
        startAt: new Date(now - 3600_000),
        endAt: new Date(now - 60_000),
        scoringConfig: {
          problemWeights: [],
          wrongSubmissionPenaltyMinutes: 10,
          timePenaltyMode: 'ICPC',
          tieBreaker: 'PENALTY_ASC',
        },
        rewardConfig: null,
      });
      competitionParticipants.push({
        id: 'cp-1',
        competitionId: 'comp-soon',
        userId,
        status: CompetitionParticipantStatus.REGISTERED,
      });
    },
    getChallengeLaunches: () => challengeLaunches,
    getNotifications: () => notifications,
    getCompetitions: () => competitions,
  };
}

describe('Phase 8 Production Hardening, Security, Storage, Worker & Privacy Integration', () => {
  const stub = createPhase8PrismaStub();
  let app: INestApplication;
  let emailService: EmailService;
  let workerJobs: WorkerJobsService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(stub.prismaStub)
      .overrideProvider(MongoService)
      .useValue({ checkConnection: async () => ({ status: 'not_configured' }) })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    emailService = moduleRef.get(EmailService);
    workerJobs = moduleRef.get(WorkerJobsService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    stub.reset();
    vi.restoreAllMocks();
  });

  it('validates strict production EnvSchema rules cleanly and fails fast on insecure config', () => {
    const bad = EnvSchema.safeParse({
      NODE_ENV: 'production',
      APP_ENV: 'production',
      JWT_ACCESS_SECRET: 'dev-only-change-me-codecrush-access-secret-key-2026',
      AVATAR_STORAGE_DRIVER: 'local',
      EMAIL_PROVIDER: 'console',
      APP_PUBLIC_URL: 'http://insecure.local',
      DATABASE_URL: 'postgresql://postgres:YOUR_PASSWORD@localhost:5432/codecrush',
    });
    expect(bad.success).toBe(false);

    const good = EnvSchema.safeParse({
      NODE_ENV: 'production',
      APP_ENV: 'production',
      APP_PUBLIC_URL: 'https://codecrush.example',
      API_PUBLIC_URL: 'https://api.codecrush.example',
      CORS_ORIGIN: 'https://codecrush.example',
      DATABASE_URL: 'postgresql://app:real_secret@rds.internal:5432/codecrush?sslmode=require',
      JWT_ACCESS_SECRET: 'prod-access-secret-key-32-chars-minimum-ok',
      JWT_REFRESH_SECRET: 'prod-refresh-secret-key-32-chars-minimum-ok',
      JWT_EXTENSION_ACCESS_SECRET: 'prod-ext-access-secret-key-32-chars-min-ok',
      JWT_EXTENSION_REFRESH_SECRET: 'prod-ext-refresh-secret-key-32-chars-min-ok',
      AVATAR_STORAGE_DRIVER: 's3',
      S3_BUCKET_NAME: 'codecrush-prod-assets',
      EMAIL_PROVIDER: 'ses',
      EMAIL_FROM_ADDRESS: 'no-reply@codecrush.example',
    });
    expect(good.success).toBe(true);

    // Free-tier PaaS (Render + Neon + Vercel) profile: honors injected PORT and explicit ephemeral avatar opt-in.
    const freeTierPaas = EnvSchema.safeParse({
      NODE_ENV: 'production',
      APP_ENV: 'production',
      PORT: '10000',
      APP_PUBLIC_URL: 'https://codecrush.vercel.app',
      API_PUBLIC_URL: 'https://codecrush-api.onrender.com',
      CORS_ORIGIN: 'https://codecrush.vercel.app',
      COOKIE_SAME_SITE: 'none',
      TRUST_PROXY: 'true',
      DATABASE_URL: 'postgresql://user:secret@ep-demo.aws.neon.tech/neondb?sslmode=require',
      JWT_ACCESS_SECRET: 'render-access-secret-key-32-chars-minimum-ok',
      JWT_REFRESH_SECRET: 'render-refresh-secret-key-32-chars-minimum-ok',
      JWT_EXTENSION_ACCESS_SECRET: 'render-ext-access-secret-key-32-chars-min-ok',
      JWT_EXTENSION_REFRESH_SECRET: 'render-ext-refresh-secret-key-32-chars-min-ok',
      AVATAR_STORAGE_DRIVER: 'local',
      ALLOW_EPHEMERAL_AVATAR_STORAGE: 'true',
      EMAIL_PROVIDER: 'none',
      ENABLE_EMBEDDED_WORKER: 'true',
    });
    expect(freeTierPaas.success).toBe(true);
    if (freeTierPaas.success) {
      expect(freeTierPaas.data.PORT).toBe(10000);
      expect(freeTierPaas.data.ALLOW_EPHEMERAL_AVATAR_STORAGE).toBe(true);
      expect(freeTierPaas.data.ENABLE_EMBEDDED_WORKER).toBe(true);
    }

    // Strict production without ALLOW_EPHEMERAL_AVATAR_STORAGE must still fail fast when local storage is selected.
    const strictRejectsLocal = EnvSchema.safeParse({
      NODE_ENV: 'production',
      APP_ENV: 'production',
      APP_PUBLIC_URL: 'https://codecrush.example',
      API_PUBLIC_URL: 'https://api.codecrush.example',
      CORS_ORIGIN: 'https://codecrush.example',
      DATABASE_URL: 'postgresql://app:real_secret@rds.internal:5432/codecrush?sslmode=require',
      JWT_ACCESS_SECRET: 'prod-access-secret-key-32-chars-minimum-ok',
      JWT_REFRESH_SECRET: 'prod-refresh-secret-key-32-chars-minimum-ok',
      JWT_EXTENSION_ACCESS_SECRET: 'prod-ext-access-secret-key-32-chars-min-ok',
      JWT_EXTENSION_REFRESH_SECRET: 'prod-ext-refresh-secret-key-32-chars-min-ok',
      AVATAR_STORAGE_DRIVER: 'local',
      EMAIL_PROVIDER: 'none',
    });
    expect(strictRejectsLocal.success).toBe(false);
  });

  it('emits Helmet security headers and X-Request-Id correlation header, and enforces honest EMAIL_PROVIDER=none status', async () => {
    const healthRes = await request(app.getHttpServer()).get('/api/v1/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');
    expect(healthRes.headers['x-powered-by']).toBeUndefined();
    expect(typeof healthRes.headers['x-request-id']).toBe('string');

    const cap = emailService.getDeliveryCapability();
    expect(cap).toEqual({ configured: false, provider: 'none' });
  });

  it('supports email verification, password reset with session revocation, email change, and session management', async () => {
    const sentEmails: Array<{ to: string; subject: string; textBody: string }> = [];
    vi.spyOn(emailService, 'sendEmail').mockImplementation(async (req) => {
      sentEmails.push(req);
      return { configured: true, sent: true, provider: 'ses' };
    });

    const regRes = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      username: 'hardened_player',
      email: 'hardened@codecrush.example',
      password: 'StrongPassword1',
      confirmPassword: 'StrongPassword1',
    });
    expect(regRes.status).toBe(201);
    const accessToken = regRes.body.accessToken as string;
    const refreshCookie = regRes.headers['set-cookie']?.[0];
    expect(refreshCookie).toBeTruthy();

    // Token stored only as SHA-256 hash; raw token only passed in verification email body.
    expect(sentEmails).toHaveLength(1);
    const verifyMatch = /token=([^&\s]+)/.exec(sentEmails[0]!.textBody);
    const rawVerifyToken = decodeURIComponent(verifyMatch![1]!);
    const expectedHash = createHash('sha256').update(rawVerifyToken).digest('hex');
    expect(stub.getActionTokens().some((t) => t.tokenHash === expectedHash)).toBe(true);

    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email')
      .send({ token: rawVerifyToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verified).toBe(true);

    // Token is single-use.
    const replayVerify = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email')
      .send({ token: rawVerifyToken });
    expect(replayVerify.status).toBe(400);

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.body.emailVerified).toBe(true);

    // Second login creates another session, and user can list and revoke other sessions.
    await request(app.getHttpServer()).post('/api/v1/auth/login').send({
      identifier: 'hardened@codecrush.example',
      password: 'StrongPassword1',
    });

    const sessionsRes = await request(app.getHttpServer())
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body).toHaveLength(2);
    expect(sessionsRes.body.some((s: { isCurrent: boolean }) => s.isCurrent)).toBe(true);

    const revokeOthersRes = await request(app.getHttpServer())
      .post('/api/v1/auth/sessions/revoke-others')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({});
    expect(revokeOthersRes.status).toBe(200);
    expect(revokeOthersRes.body.revokedCount).toBe(1);

    // Anti-enumeration forgot password for unknown vs real accounts returns identical 200 status.
    const unknownForgot = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ identifier: 'nobody_here@codecrush.example' });
    expect(unknownForgot.status).toBe(200);

    stub.seedExtensionSession(regRes.body.user.id as string);

    const realForgot = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ identifier: 'hardened@codecrush.example' });
    expect(realForgot.status).toBe(200);
    const resetEmail = sentEmails.find((e) => e.subject.includes('Reset your CodeCrush password'));
    const resetToken = decodeURIComponent(/token=([^&\s]+)/.exec(resetEmail!.textBody)![1]!);

    const resetRes = await request(app.getHttpServer()).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      password: 'NewStrongPassword2',
      confirmPassword: 'NewStrongPassword2',
    });
    expect(resetRes.status).toBe(200);
    expect(stub.getSessions().every((s) => s.revokedAt !== null)).toBe(true);
    expect(stub.getExtSessions().every((s) => s.revokedAt !== null)).toBe(true);

    // Old password rejected, new password succeeds, and email change works.
    const badLogin = await request(app.getHttpServer()).post('/api/v1/auth/login').send({
      identifier: 'hardened@codecrush.example',
      password: 'StrongPassword1',
    });
    expect(badLogin.status).toBe(401);

    const newLogin = await request(app.getHttpServer()).post('/api/v1/auth/login').send({
      identifier: 'hardened@codecrush.example',
      password: 'NewStrongPassword2',
    });
    expect(newLogin.status).toBe(200);
    const nextToken = newLogin.body.accessToken as string;

    const emailChangeReq = await request(app.getHttpServer())
      .post('/api/v1/auth/email-change/request')
      .set('Authorization', `Bearer ${nextToken}`)
      .send({
        newEmail: 'updated@codecrush.example',
        currentPassword: 'NewStrongPassword2',
      });
    expect(emailChangeReq.status).toBe(200);
    const changeEmailMsg = sentEmails.find((e) =>
      e.subject.includes('Confirm your new CodeCrush email'),
    );
    const changeToken = decodeURIComponent(/token=([^&\s]+)/.exec(changeEmailMsg!.textBody)![1]!);

    const confirmChangeRes = await request(app.getHttpServer())
      .post('/api/v1/auth/email-change/confirm')
      .send({ token: changeToken });
    expect(confirmChangeRes.status).toBe(200);
    expect(stub.getUsers()[0]!.email).toBe('updated@codecrush.example');
    expect(stub.getUsers()[0]!.pendingEmail).toBeNull();
  });

  it('supports data export, controlled self-service account deletion, and S3 avatar storage driver', async () => {
    const reg = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      username: 'privacy_user',
      email: 'privacy@codecrush.example',
      password: 'PrivacyPassword1',
      confirmPassword: 'PrivacyPassword1',
    });
    const token = reg.body.accessToken as string;

    // Upload valid PNG avatar cleanly and verify response headers on serve route.
    const tinyPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const uploadRes = await request(app.getHttpServer())
      .post('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', tinyPng, 'avatar.png');
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.avatarUrl).toMatch(/^\/api\/v1\/users\/avatars\/.+\.png$/);

    const fetchAvatar = await request(app.getHttpServer()).get(uploadRes.body.avatarUrl);
    expect(fetchAvatar.status).toBe(200);
    expect(fetchAvatar.headers['x-content-type-options']).toBe('nosniff');
    expect(fetchAvatar.headers['content-security-policy']).toBe('sandbox');

    // Data export omits passwordHash and sensitive tokens.
    const exportRes = await request(app.getHttpServer())
      .get('/api/v1/users/me/export')
      .set('Authorization', `Bearer ${token}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.profile.username).toBe('privacy_user');
    expect(JSON.stringify(exportRes.body)).not.toContain('passwordHash');

    // Account deletion rejects wrong confirmation text and succeeds when valid.
    const badDelete = await request(app.getHttpServer())
      .post('/api/v1/users/me/delete')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'PrivacyPassword1', confirmationText: 'wrong' });
    expect(badDelete.status).toBe(400);

    const goodDelete = await request(app.getHttpServer())
      .post('/api/v1/users/me/delete')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'PrivacyPassword1', confirmationText: 'DELETE MY ACCOUNT' });
    expect(goodDelete.status).toBe(200);
    expect(stub.getUsers()[0]!.email).toBeNull();
    expect(stub.getUsers()[0]!.deletedAt).not.toBeNull();
    expect(stub.getAuditLogs().some((a) => a.action === 'USER_ACCOUNT_DELETED')).toBe(true);

    // Deleted user access token can no longer access protected endpoints.
    const postDeleteMe = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);
    expect(postDeleteMe.status).toBe(401);

    // S3 driver unit check via mock S3 client.
    const s3Service = new AvatarStorageService({
      get: (key: string) => {
        const vals: Record<string, unknown> = {
          AVATAR_STORAGE_DRIVER: 's3',
          UPLOAD_DIR: 'uploads/avatars',
          S3_BUCKET_NAME: 'codecrush-prod-assets',
          S3_REGION: 'ap-south-1',
          S3_AVATAR_PREFIX: 'avatars',
          S3_PUBLIC_BASE_URL: undefined,
          S3_SIGNED_URL_TTL_SECONDS: 300,
        };
        return vals[key];
      },
    } as never);
    const sendSpy = vi
      .spyOn(
        (s3Service as unknown as { s3Client: { send: (cmd: unknown) => Promise<unknown> } })
          .s3Client,
        'send',
      )
      .mockImplementation(async () => ({
        Body: { transformToByteArray: async () => Uint8Array.from(tinyPng) },
        ContentType: 'image/png',
      }));
    const savedS3 = await s3Service.saveAvatar(tinyPng, 'png');
    expect(savedS3.driver).toBe('s3');
    expect(savedS3.storageKey).toMatch(/^avatars\/.+\.png$/);
    const loadedS3 = await s3Service.loadAvatar(savedS3.filename);
    expect(loadedS3.contentType).toBe('image/png');
    await s3Service.deleteAvatar({ storageKey: savedS3.storageKey, avatarUrl: savedS3.publicUrl });
    expect(sendSpy).toHaveBeenCalledTimes(3);
  });

  it('executes worker maintenance cycles under advisory locks to sweep launches, notify starting contests, and auto-finalize ended contests', async () => {
    const reg = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      username: 'worker_tester',
      email: 'worker@codecrush.example',
      password: 'WorkerPassword1',
      confirmPassword: 'WorkerPassword1',
    });
    const userId = reg.body.user.id as string;
    stub.seedWorkerScenario(userId);

    const summary = await workerJobs.runAllMaintenanceCycles();
    expect(summary.expiredLaunchesUpdated).toBe(1);
    expect(summary.startingSoonNotified).toBe(1);
    expect(summary.competitionsFinalized).toBe(1);
    expect(stub.getAdvisoryLocks()).toEqual([
      'codecrush:worker:leaderboards',
      'codecrush:worker:competitions',
      'codecrush:worker:cleanup',
    ]);
    expect(stub.getChallengeLaunches()[0]!.status).toBe(ChallengeLaunchStatus.EXPIRED);
    expect(stub.getCompetitions().find((c) => c.id === 'comp-ended')!.status).toBe(
      CompetitionStatus.COMPLETED,
    );
    expect(stub.getNotifications()).toHaveLength(1);
  });
});
