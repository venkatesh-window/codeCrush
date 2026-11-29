import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  LevelStatus,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  UserRole,
} from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:5432/codecrush';
  process.env.JWT_ACCESS_SECRET = 'phase4-integration-access-secret-key-min-32';
  process.env.JWT_REFRESH_SECRET = 'phase4-integration-refresh-secret-key-min-32';
  process.env.JWT_ACCESS_TTL = '15m';
  process.env.JWT_REFRESH_TTL_DAYS = '7';
  process.env.CODEFORCES_MIN_INTERVAL_MS = '25';
  process.env.CODEFORCES_TIMEOUT_MS = '1000';
  process.env.CODEFORCES_RETRY_DELAY_MS = '15';
  process.env.CODEFORCES_RATE_LIMIT_BACKOFF_MS = '30';
  process.env.CODEFORCES_PROFILE_CACHE_TTL_MS = '2700000';
  process.env.CODEFORCES_RATING_CACHE_TTL_MS = '1200000';
  process.env.CODEFORCES_NEGATIVE_CACHE_TTL_MS = '120000';
});

import { AppModule } from '../app.module';
import { configureApp } from '../app.setup';
import type { AppEnv } from '../config/env.validation';
import { MongoService } from '../mongo/mongo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CodeforcesRateLimiterService } from './adapters/codeforces/codeforces-rate-limiter.service';
import {
  mapCodeforcesRatingHistory,
  mapCodeforcesUser,
} from './adapters/codeforces/codeforces.mapper';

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
  createdAt: Date;
  updatedAt: Date;
}

interface StoredCfCache {
  normalizedHandle: string;
  handle: string;
  displayName: string | null;
  avatarUrl: string | null;
  currentRating: number | null;
  maximumRating: number | null;
  currentRank: string | null;
  maximumRank: string | null;
  lastOnlineAt: Date | null;
  contestCount: number;
  ratingHistoryJson: unknown;
  isInvalidHandle: boolean;
  lastErrorCategory: string | null;
  fetchedAt: Date;
  profileExpiresAt: Date;
  ratingExpiresAt: Date | null;
  negativeExpiresAt: Date | null;
  updatedAt: Date;
}

interface StoredLimiter {
  platform: Platform;
  nextAvailableAt: Date;
  lastRequestAt: Date | null;
  totalRequests: number;
  consecutiveErrors: number;
  updatedAt: Date;
}

function createPhase4PrismaStub() {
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
  const platformAccounts: StoredPlatformAccount[] = [];
  const cfCaches: StoredCfCache[] = [];
  const limiters: StoredLimiter[] = [];
  const levelProgress: Array<{
    id: string;
    userId: string;
    levelId: string;
    status: LevelStatus;
    stars: number;
    completedAt: Date | null;
    updatedAt: Date;
  }> = [];
  const problemCompletions: Array<{
    id: string;
    userId: string;
    problemId: string;
    levelRevisionProblemId: string | null;
    verified: boolean;
    verificationMethod?: string | null;
    verificationStatus?: string;
    solvedAt: Date;
  }> = [];

  let seq = 0;
  const nextId = (prefix: string) => `${prefix}-${++seq}`;

  const delegates = {
    reset: () => {
      users.length = 0;
      sessions.length = 0;
      platformAccounts.length = 0;
      cfCaches.length = 0;
      limiters.length = 0;
      levelProgress.length = 0;
      problemCompletions.length = 0;
      seq = 0;
    },
    seedUser: async (input: { username: string; email: string; password: string }) => {
      const now = new Date();
      const passwordHash = await argon2.hash(input.password, {
        type: argon2.argon2id,
        memoryCost: 4096,
        timeCost: 2,
        parallelism: 1,
      });
      const user: StoredUser = {
        id: nextId('user'),
        username: input.username,
        displayName: input.username,
        email: input.email.toLowerCase(),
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
      };
      users.push(user);
      levelProgress.push({
        id: nextId('ulp'),
        userId: user.id,
        levelId: 'level-1',
        status: LevelStatus.COMPLETED,
        stars: 3,
        completedAt: now,
        updatedAt: now,
      });
      problemCompletions.push({
        id: nextId('pc'),
        userId: user.id,
        problemId: 'prob-1',
        levelRevisionProblemId: null,
        verified: true,
        solvedAt: now,
      });
      return user;
    },
    getProgressCountForUser: (userId: string) =>
      levelProgress.filter((row) => row.userId === userId).length,
    getCompletionCountForUser: (userId: string) =>
      problemCompletions.filter((row) => row.userId === userId).length,
    getLimiterState: () => limiters.find((l) => l.platform === Platform.CODEFORCES) ?? null,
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
        users.find((u) => {
          if (where.isDemo !== undefined && u.isDemo !== where.isDemo) return false;
          if (!where.OR) return true;
          return where.OR.some(
            (c) => (c.email && u.email === c.email) || (c.username && u.username === c.username),
          );
        }) ?? null,
    },
    userSession: {
      create: async ({
        data,
      }: {
        data: { id: string; userId: string; refreshTokenHash: string; expiresAt: Date };
      }) => {
        const now = new Date();
        const row = { ...data, createdAt: now, lastUsedAt: now, revokedAt: null };
        sessions.push(row);
        return row;
      },
      findUnique: async ({ where }: { where: { id: string } }) =>
        sessions.find((s) => s.id === where.id) ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = sessions.find((s) => s.id === where.id);
        if (!row) throw new Error('Session not found');
        Object.assign(row, data);
        return row;
      },
    },
    userLevelProgress: {
      count: async ({ where }: { where: { userId: string; status?: LevelStatus } }) =>
        levelProgress.filter(
          (row) => row.userId === where.userId && (!where.status || row.status === where.status),
        ).length,
    },
    userProblemCompletion: {
      count: async ({
        where,
      }: {
        where: { userId: string; verificationStatus?: { not?: string } };
      }) =>
        problemCompletions.filter(
          (row) =>
            row.userId === where.userId &&
            (!where.verificationStatus?.not ||
              (row.verificationStatus ?? 'PLATFORM_VERIFIED') !== where.verificationStatus.not),
        ).length,
    },
    platformAccount: {
      findMany: async ({ where }: { where: { userId: string } }) =>
        platformAccounts.filter((pa) => pa.userId === where.userId),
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
        const now = new Date();
        if (existing) {
          Object.assign(existing, update, { updatedAt: now });
          return existing;
        }
        const created: StoredPlatformAccount = {
          id: nextId('plat'),
          userId: create.userId,
          platform: create.platform,
          platformUsername: create.platformUsername,
          normalizedUsername: create.normalizedUsername,
          connectionStatus: create.connectionStatus ?? PlatformConnectionStatus.LINKED_UNVERIFIED,
          profileUrl: create.profileUrl,
          displayName: create.displayName ?? null,
          avatarUrl: create.avatarUrl ?? null,
          currentRating: create.currentRating ?? null,
          maximumRating: create.maximumRating ?? null,
          currentRank: create.currentRank ?? null,
          maximumRank: create.maximumRank ?? null,
          lastOnlineAt: create.lastOnlineAt ?? null,
          lastProfileSyncAt: create.lastProfileSyncAt ?? null,
          lastSyncStatus: create.lastSyncStatus ?? PlatformSyncStatus.NEVER_SYNCED,
          lastSuccessfulApiAt: create.lastSuccessfulApiAt ?? null,
          lastFailedApiAt: create.lastFailedApiAt ?? null,
          lastErrorCategory: create.lastErrorCategory ?? null,
          lastErrorMessage: create.lastErrorMessage ?? null,
          createdAt: now,
          updatedAt: now,
        };
        platformAccounts.push(created);
        return created;
      },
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
    },
    codeforcesProfileCache: {
      findUnique: async ({ where }: { where: { normalizedHandle: string } }) =>
        cfCaches.find((c) => c.normalizedHandle === where.normalizedHandle) ?? null,
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { normalizedHandle: string };
        create: Partial<StoredCfCache> & {
          normalizedHandle: string;
          handle: string;
          profileExpiresAt: Date;
        };
        update: Partial<StoredCfCache>;
      }) => {
        const existing = cfCaches.find((c) => c.normalizedHandle === where.normalizedHandle);
        const now = new Date();
        if (existing) {
          Object.assign(existing, update, { updatedAt: now });
          return existing;
        }
        const row: StoredCfCache = {
          normalizedHandle: create.normalizedHandle,
          handle: create.handle,
          displayName: create.displayName ?? null,
          avatarUrl: create.avatarUrl ?? null,
          currentRating: create.currentRating ?? null,
          maximumRating: create.maximumRating ?? null,
          currentRank: create.currentRank ?? null,
          maximumRank: create.maximumRank ?? null,
          lastOnlineAt: create.lastOnlineAt ?? null,
          contestCount: create.contestCount ?? 0,
          ratingHistoryJson: create.ratingHistoryJson ?? null,
          isInvalidHandle: create.isInvalidHandle ?? false,
          lastErrorCategory: create.lastErrorCategory ?? null,
          fetchedAt: create.fetchedAt ?? now,
          profileExpiresAt: create.profileExpiresAt,
          ratingExpiresAt: create.ratingExpiresAt ?? null,
          negativeExpiresAt: create.negativeExpiresAt ?? null,
          updatedAt: now,
        };
        cfCaches.push(row);
        return row;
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
        create: Partial<StoredLimiter> & { platform: Platform; nextAvailableAt: Date };
        update: Partial<StoredLimiter>;
      }) => {
        const existing = limiters.find((l) => l.platform === where.platform);
        const now = new Date();
        if (existing) {
          Object.assign(existing, update, { updatedAt: now });
          return existing;
        }
        const row: StoredLimiter = {
          platform: create.platform,
          nextAvailableAt: create.nextAvailableAt,
          lastRequestAt: create.lastRequestAt ?? null,
          totalRequests: create.totalRequests ?? 1,
          consecutiveErrors: create.consecutiveErrors ?? 0,
          updatedAt: now,
        };
        limiters.push(row);
        return row;
      },
    },
  };

  const prismaStub = {
    ...delegates,
    $transaction: async <T>(fn: (tx: typeof delegates) => Promise<T>): Promise<T> => fn(delegates),
  };

  prismaStub.reset();
  return prismaStub;
}

describe('Phase 4 External Platform Integration (Codeforces + LeetCode)', () => {
  let app: INestApplication;
  const prismaStub = createPhase4PrismaStub();

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:5432/codecrush';
    process.env.JWT_ACCESS_SECRET = 'phase4-integration-access-secret-key-min-32';
    process.env.JWT_REFRESH_SECRET = 'phase4-integration-refresh-secret-key-min-32';
    process.env.JWT_ACCESS_TTL = '15m';
    process.env.JWT_REFRESH_TTL_DAYS = '7';
    process.env.CODEFORCES_MIN_INTERVAL_MS = '30';
    process.env.CODEFORCES_TIMEOUT_MS = '1000';
    process.env.CODEFORCES_RETRY_DELAY_MS = '20';
    process.env.CODEFORCES_RATE_LIMIT_BACKOFF_MS = '40';
    process.env.CODEFORCES_PROFILE_CACHE_TTL_MS = '2700000';
    process.env.CODEFORCES_RATING_CACHE_TTL_MS = '1200000';
    process.env.CODEFORCES_NEGATIVE_CACHE_TTL_MS = '120000';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaStub)
      .overrideProvider(MongoService)
      .useValue({ getStatus: () => ({ status: 'not_configured' }) })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    prismaStub.reset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  async function loginUser(email: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: email, password })
      .expect(200);
    return res.body.accessToken as string;
  }

  it('maps Codeforces profile and rating history accurately without fabricating missing values', () => {
    const mapped = mapCodeforcesUser({
      handle: 'tourist',
      firstName: 'Gennady',
      lastName: 'Korotkevich',
      rating: 3800,
      maxRating: 4009,
      rank: 'tourist',
      maxRank: 'tourist',
      titlePhoto: '//userpic.codeforces.org/422/title/avatar.jpg',
      lastOnlineTimeSeconds: 1700000000,
    });

    expect(mapped.displayName).toBe('Gennady Korotkevich');
    expect(mapped.avatarUrl).toBe('https://userpic.codeforces.org/422/title/avatar.jpg');
    expect(mapped.currentRating).toBe(3800);
    expect(mapped.maximumRating).toBe(4009);

    const unrated = mapCodeforcesUser({ handle: 'newbie_dev' });
    expect(unrated.displayName).toBeNull();
    expect(unrated.currentRating).toBeNull();
    expect(unrated.maximumRating).toBeNull();

    const sortedHistory = mapCodeforcesRatingHistory([
      {
        contestId: 2,
        contestName: 'Round 2',
        handle: 'tourist',
        rank: 1,
        ratingUpdateTimeSeconds: 2000,
        oldRating: 1500,
        newRating: 1800,
      },
      {
        contestId: 1,
        contestName: 'Round 1',
        handle: 'tourist',
        rank: 5,
        ratingUpdateTimeSeconds: 1000,
        oldRating: 0,
        newRating: 1500,
      },
    ]);
    expect(sortedHistory.map((h) => h.contestId)).toEqual([1, 2]);
  });

  it('enforces global outbound spacing across concurrent Codeforces API coordinator reservations', async () => {
    const configMock = {
      get: () => 40,
    } as unknown as ConfigService<AppEnv, true>;
    const limiter = new CodeforcesRateLimiterService(
      prismaStub as unknown as PrismaService,
      configMock,
    );

    const start = Date.now();
    const [slot1, slot2, slot3] = await Promise.all([
      limiter.acquireRequestSlot(),
      limiter.acquireRequestSlot(),
      limiter.acquireRequestSlot(),
    ]);

    expect(slot2.scheduledAt.getTime() - slot1.scheduledAt.getTime()).toBeGreaterThanOrEqual(40);
    expect(slot3.scheduledAt.getTime() - slot2.scheduledAt.getTime()).toBeGreaterThanOrEqual(40);
    expect(Date.now() - start).toBeGreaterThanOrEqual(70);
  });

  it('supports LeetCode username validation, LINKED_UNVERIFIED status, update, disconnect, and zero outbound calls', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const user = await prismaStub.seedUser({
      username: 'ada_coder',
      email: 'ada@codecrush.dev',
      password: 'Password123!',
    });
    const token = await loginUser('ada@codecrush.dev', 'Password123!');

    // Rejects invalid format / full URL
    await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/leetcode')
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'https://leetcode.com/u/ada_coder/' })
      .expect(400);

    // Rejects unsupported platform (no GeeksforGeeks)
    await request(app.getHttpServer())
      .delete('/api/v1/platforms/accounts/geeksforgeeks')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);

    // Associates valid LeetCode username -> LINKED_UNVERIFIED, no external HTTP requests made
    const linkRes = await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/leetcode')
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'Ada_Codes' })
      .expect(200);

    expect(linkRes.body.connectionStatus).toBe(PlatformConnectionStatus.LINKED_UNVERIFIED);
    expect(linkRes.body.profileUrl).toBe('https://leetcode.com/u/Ada_Codes/');
    expect(linkRes.body.normalizedUsername).toBe('ada_codes');
    expect(fetchSpy).not.toHaveBeenCalled();

    // Update username -> stays LINKED_UNVERIFIED
    const updateRes = await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/leetcode')
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'Ada_Updated' })
      .expect(200);
    expect(updateRes.body.platformUsername).toBe('Ada_Updated');
    expect(updateRes.body.connectionStatus).toBe(PlatformConnectionStatus.LINKED_UNVERIFIED);

    // Disconnect preserves UserLevelProgress & UserProblemCompletion
    const delRes = await request(app.getHttpServer())
      .delete('/api/v1/platforms/accounts/leetcode')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(delRes.body.connectionStatus).toBe(PlatformConnectionStatus.DISCONNECTED);
    expect(delRes.body.platformUsername).toBeNull();
    expect(prismaStub.getProgressCountForUser(user.id)).toBe(1);
    expect(prismaStub.getCompletionCountForUser(user.id)).toBe(1);
  });

  it('connects Codeforces via official API, caches across users, handles sync & multi-user isolation', async () => {
    await prismaStub.seedUser({
      username: 'user_one',
      email: 'one@codecrush.dev',
      password: 'Password123!',
    });
    await prismaStub.seedUser({
      username: 'user_two',
      email: 'two@codecrush.dev',
      password: 'Password123!',
    });

    const token1 = await loginUser('one@codecrush.dev', 'Password123!');
    const token2 = await loginUser('two@codecrush.dev', 'Password123!');

    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const href = String(url);
      if (href.includes('/user.info')) {
        return new Response(
          JSON.stringify({
            status: 'OK',
            result: [
              {
                handle: 'Tourist',
                firstName: 'Gennady',
                lastName: 'Korotkevich',
                rating: 3750,
                maxRating: 4009,
                rank: 'legendary grandmaster',
                maxRank: 'tourist',
                titlePhoto: '//userpic.codeforces.org/422/title/avatar.jpg',
                lastOnlineTimeSeconds: 1700000100,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (href.includes('/user.rating')) {
        return new Response(
          JSON.stringify({
            status: 'OK',
            result: [
              {
                contestId: 1900,
                contestName: 'Codeforces Round 900',
                handle: 'Tourist',
                rank: 1,
                ratingUpdateTimeSeconds: 1700000000,
                oldRating: 3650,
                newRating: 3750,
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    // User 1 connects "tourist" -> official API queried once for info + once for rating
    const cf1 = await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/codeforces')
      .set('Authorization', `Bearer ${token1}`)
      .send({ handle: 'tourist' })
      .expect(200);

    expect(cf1.body.platformUsername).toBe('Tourist');
    expect(cf1.body.connectionStatus).toBe(PlatformConnectionStatus.LINKED_UNVERIFIED);
    expect(cf1.body.currentRating).toBe(3750);
    expect(cf1.body.contestCount).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // User 2 links the SAME public handle -> allowed & served directly from cache (0 new CF HTTP calls!)
    const cf2 = await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/codeforces')
      .set('Authorization', `Bearer ${token2}`)
      .send({ handle: 'tourist' })
      .expect(200);
    expect(cf2.body.platformUsername).toBe('Tourist');
    expect(cf2.body.connectionStatus).toBe(PlatformConnectionStatus.LINKED_UNVERIFIED);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // User 1 reads rating history -> served from cache without API call
    const ratingRes = await request(app.getHttpServer())
      .get('/api/v1/platforms/accounts/codeforces/rating')
      .set('Authorization', `Bearer ${token1}`)
      .expect(200);
    expect(ratingRes.body.cached).toBe(true);
    expect(ratingRes.body.history).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Force sync hits API cleanly
    await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/codeforces/sync')
      .set('Authorization', `Bearer ${token1}`)
      .expect(200);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    // Disconnecting User 1 does NOT disconnect User 2
    await request(app.getHttpServer())
      .delete('/api/v1/platforms/accounts/codeforces')
      .set('Authorization', `Bearer ${token1}`)
      .expect(200);

    const user2Accounts = await request(app.getHttpServer())
      .get('/api/v1/platforms/accounts')
      .set('Authorization', `Bearer ${token2}`)
      .expect(200);
    expect(user2Accounts.body.codeforces.platformUsername).toBe('Tourist');
    expect(user2Accounts.body.codeforces.connectionStatus).toBe(
      PlatformConnectionStatus.LINKED_UNVERIFIED,
    );
  }, 15000);

  it('handles invalid Codeforces handles without retries (negative cached), API timeouts, 429 rate limits, and auth boundaries', async () => {
    // Unauthenticated rejected cleanly
    await request(app.getHttpServer()).get('/api/v1/platforms/accounts').expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/codeforces')
      .send({ handle: 'tourist' })
      .expect(401);

    await prismaStub.seedUser({
      username: 'ada_coder',
      email: 'ada@codecrush.dev',
      password: 'Password123!',
    });
    const token = await loginUser('ada@codecrush.dev', 'Password123!');

    // Invalid handle: called ONLY once (no retries), stored in negative cache
    const invalidFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            status: 'FAILED',
            comment: 'handles: User with handle no_such_user_xyz not found',
          }),
          { status: 400 },
        ),
    );
    vi.stubGlobal('fetch', invalidFetch);

    await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/codeforces')
      .set('Authorization', `Bearer ${token}`)
      .send({ handle: 'no_such_user_xyz' })
      .expect(400);
    expect(invalidFetch).toHaveBeenCalledTimes(1);

    // Immediate repeat hit uses short negative cache (no upstream API hit!)
    await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/codeforces')
      .set('Authorization', `Bearer ${token}`)
      .send({ handle: 'no_such_user_xyz' })
      .expect(400);
    expect(invalidFetch).toHaveBeenCalledTimes(1);

    // API timeout returns 504 without connecting the handle
    const timeoutFetch = vi.fn(async () => {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    });
    vi.stubGlobal('fetch', timeoutFetch);

    await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/codeforces')
      .set('Authorization', `Bearer ${token}`)
      .send({ handle: 'timeout_handle' })
      .expect(504);

    // Rate limit 429 triggers coordinator backoff and returns 429 cleanly
    const rateLimitFetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ status: 'FAILED', comment: 'Call limit exceeded' }), {
          status: 429,
        }),
    );
    vi.stubGlobal('fetch', rateLimitFetch);

    await request(app.getHttpServer())
      .post('/api/v1/platforms/accounts/codeforces')
      .set('Authorization', `Bearer ${token}`)
      .send({ handle: 'ratelimit_handle' })
      .expect(429);

    const accountsRes = await request(app.getHttpServer())
      .get('/api/v1/platforms/accounts')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(accountsRes.body.codeforces.connectionStatus).toBe(
      PlatformConnectionStatus.NOT_CONNECTED,
    );
  }, 15000);
});
