import 'reflect-metadata';
import { rmSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { LevelStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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

interface StoredSession {
  id: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  lastUsedAt: Date;
  revokedAt: Date | null;
}

interface StoredLevelProgress {
  id: string;
  userId: string;
  levelId: string;
  status: LevelStatus;
  stars: number;
  completedAt: Date | null;
  updatedAt: Date;
}

interface StoredProblemCompletion {
  id: string;
  userId: string;
  problemId: string;
  verified: boolean;
  verificationMethod?: string | null;
  verificationStatus?: string;
  solvedAt: Date;
}

function createStatefulPrismaStub() {
  const users: StoredUser[] = [];
  const sessions: StoredSession[] = [];
  const levelProgress: StoredLevelProgress[] = [];
  const problemCompletions: StoredProblemCompletion[] = [];
  let seq = 0;
  const nextId = (prefix: string) => `${prefix}-${++seq}`;

  const delegates = {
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
                (cond.email !== undefined && u.email === cond.email) ||
                (cond.username !== undefined && u.username === cond.username),
            );
          }) ?? null
        );
      },
      create: async ({ data }: { data: Partial<StoredUser> & { username: string } }) => {
        const now = new Date();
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
          isDemo: data.isDemo ?? false,
          createdAt: now,
          updatedAt: now,
        };
        users.push(created);
        return created;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredUser> }) => {
        const target = users.find((u) => u.id === where.id);
        if (!target) throw new Error('User not found');
        Object.assign(target, data, { updatedAt: new Date() });
        return target;
      },
    },
    userSession: {
      create: async ({
        data,
      }: {
        data: { id: string; userId: string; refreshTokenHash: string; expiresAt: Date };
      }) => {
        const now = new Date();
        const row: StoredSession = {
          id: data.id,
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
      findUnique: async ({ where }: { where: { id: string } }) => {
        return sessions.find((s) => s.id === where.id) ?? null;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredSession> }) => {
        const row = sessions.find((s) => s.id === where.id);
        if (!row) throw new Error('Session not found');
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id?: string; userId?: string; revokedAt?: null };
        data: { revokedAt: Date };
      }) => {
        let count = 0;
        for (const s of sessions) {
          if (where.id && s.id !== where.id) continue;
          if (where.userId && s.userId !== where.userId) continue;
          if (where.revokedAt === null && s.revokedAt !== null) continue;
          s.revokedAt = data.revokedAt;
          count += 1;
        }
        return { count };
      },
    },
    level: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        if (where.id === 'level-1') {
          return { id: 'level-1', levelNumber: 1 };
        }
        return null;
      },
      findMany: async () => [],
    },
    world: {
      findMany: async () => [],
    },
    userLevelProgress: {
      create: async ({
        data,
      }: {
        data: { userId: string; levelId: string; status: LevelStatus; stars: number };
      }) => {
        const row: StoredLevelProgress = {
          id: nextId('ulp'),
          userId: data.userId,
          levelId: data.levelId,
          status: data.status,
          stars: data.stars,
          completedAt: null,
          updatedAt: new Date(),
        };
        levelProgress.push(row);
        return row;
      },
      findMany: async ({ where }: { where: { userId: string } }) => {
        return levelProgress.filter((r) => r.userId === where.userId);
      },
      count: async ({ where }: { where: { userId: string; status?: LevelStatus } }) => {
        return levelProgress.filter(
          (r) => r.userId === where.userId && (!where.status || r.status === where.status),
        ).length;
      },
    },
    userProblemCompletion: {
      findMany: async ({
        where,
      }: {
        where: { userId: string; verificationStatus?: { not?: string } };
      }) => {
        return problemCompletions.filter(
          (r) =>
            r.userId === where.userId &&
            (!where.verificationStatus?.not ||
              (r.verificationStatus ?? 'PLATFORM_VERIFIED') !== where.verificationStatus.not),
        );
      },
      count: async ({
        where,
      }: {
        where: { userId: string; verificationStatus?: { not?: string } };
      }) => {
        return problemCompletions.filter(
          (r) =>
            r.userId === where.userId &&
            (!where.verificationStatus?.not ||
              (r.verificationStatus ?? 'PLATFORM_VERIFIED') !== where.verificationStatus.not),
        ).length;
      },
    },
    challengeLaunch: {
      findMany: async () => [],
    },
    gamificationConfig: {
      findUnique: async () => ({
        id: 'default',
        easyProblemXP: 10,
        mediumProblemXP: 20,
        hardProblemXP: 30,
        levelCompletionBonusXP: 25,
        dailyFirstCompletionXP: 5,
        dailyGoalBonusXP: 5,
        dailyGoalOptionsJson: [1, 2, 3, 5],
        streakMilestonesJson: [
          { days: 3, bonusXP: 15, achievementCode: 'STREAK_STARTER' },
          { days: 7, bonusXP: 40, achievementCode: 'WEEK_WARRIOR' },
          { days: 30, bonusXP: 150, achievementCode: 'MONTHLY_MASTER' },
          { days: 100, bonusXP: 500, achievementCode: 'CENTURY_STREAK' },
        ],
        xpTiersJson: [
          { name: 'Adventurer', minXP: 0 },
          { name: 'Explorer', minXP: 250 },
          { name: 'Challenger', minXP: 750 },
          { name: 'Expert', minXP: 1500 },
          { name: 'Master', minXP: 3000 },
          { name: 'Grandmaster', minXP: 6000 },
        ],
        starThresholdsJson: [
          { minCompleted: 2, stars: 1 },
          { minCompleted: 4, stars: 2 },
          { minCompleted: 6, stars: 3 },
        ],
        updatedById: null,
        updatedAt: new Date(),
      }),
    },
    userStreak: {
      findUnique: async () => null,
    },
    dailyActivity: {
      findUnique: async () => null,
      findMany: async () => [],
    },
    rewardNotification: {
      findMany: async () => [],
    },
  };

  return {
    __state: { users, sessions, levelProgress, problemCompletions },
    __reset() {
      users.length = 0;
      sessions.length = 0;
      levelProgress.length = 0;
      problemCompletions.length = 0;
      seq = 0;
    },
    $connect: async () => {},
    $disconnect: async () => {},
    $queryRaw: async () => [{ '?column?': 1 }],
    $transaction: async <T>(fn: (tx: typeof delegates) => Promise<T>): Promise<T> => fn(delegates),
    ...delegates,
  };
}

describe('Phase 2 Auth, Profile & Progression Integration (HTTP)', () => {
  let app: INestApplication;
  const prismaStub = createStatefulPrismaStub();
  const tempUploadDir = path.join(os.tmpdir(), `codecrush-test-uploads-${Date.now()}`);

  beforeAll(async () => {
    process.env['NODE_ENV'] = 'test';
    process.env['UPLOAD_DIR'] = tempUploadDir;
    process.env['AUTH_RATE_LIMIT_MAX'] = '200';
    process.env['CORS_ORIGIN'] = 'http://localhost:5173';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaStub)
      .overrideProvider(MongoService)
      .useValue({
        checkConnection: async () => ({ status: 'not_configured' as const }),
        getClient: () => null,
        getDatabase: () => null,
      })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    prismaStub.__reset();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    rmSync(tempUploadDir, { recursive: true, force: true });
  });

  const validRegistration = {
    username: 'ada_lovelace',
    email: 'ada@codecrush.dev',
    password: 'StrongPassword1!',
    confirmPassword: 'StrongPassword1!',
  };

  it('registers a user with Argon2id password hash, Level 1 unlocked, and HttpOnly refresh cookie', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(validRegistration)
      .expect(201);

    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user.username).toBe('ada_lovelace');
    expect(res.body.user.email).toBe('ada@codecrush.dev');
    expect(res.body.user.currentLevel).toBe(1);
    expect(res.body.user.completedLevels).toBe(0);
    expect(res.body.user.passwordHash).toBeUndefined();

    const setCookies = res.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookies?.some((c) => c.includes('cc_refresh_token=') && c.includes('HttpOnly'))).toBe(
      true,
    );

    const dbUser = prismaStub.__state.users[0]!;
    expect(dbUser.passwordHash).toMatch(/^\$argon2id\$/);
    expect(dbUser.passwordHash).not.toContain('StrongPassword1!');
    expect(prismaStub.__state.sessions).toHaveLength(1);
    expect(prismaStub.__state.sessions[0]!.refreshTokenHash).toMatch(/^\$argon2id\$/);
    expect(prismaStub.__state.levelProgress[0]?.levelId).toBe('level-1');
    expect(prismaStub.__state.levelProgress[0]?.status).toBe(LevelStatus.CURRENT);
  });

  it('rejects duplicate email, duplicate username, invalid email, and weak password', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(validRegistration)
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        username: 'another_user',
        email: 'ada@codecrush.dev',
        password: 'StrongPassword1!',
        confirmPassword: 'StrongPassword1!',
      })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        username: 'ada_lovelace',
        email: 'other@codecrush.dev',
        password: 'StrongPassword1!',
        confirmPassword: 'StrongPassword1!',
      })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        username: 'bad_email',
        email: 'not-an-email',
        password: 'StrongPassword1!',
        confirmPassword: 'StrongPassword1!',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        username: 'weak_pw',
        email: 'weak@codecrush.dev',
        password: 'short',
        confirmPassword: 'short',
      })
      .expect(400);
  });

  it('logs in with email or username, rejects wrong password/unknown user/demo account', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(validRegistration)
      .expect(201);

    // Demo user seeded separately cannot be logged in as a real user.
    await prismaStub.user.create({
      data: {
        id: 'demo-user-01',
        username: 'algo_voyager',
        email: 'demo@codecrush.dev',
        isDemo: true,
      },
    });

    const loginEmail = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'ada@codecrush.dev', password: 'StrongPassword1!' })
      .expect(200);
    expect(loginEmail.body.accessToken).toEqual(expect.any(String));

    const loginUsername = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'ada_lovelace', password: 'StrongPassword1!' })
      .expect(200);
    expect(loginUsername.body.user.id).toBe(loginEmail.body.user.id);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'ada@codecrush.dev', password: 'WrongPassword1!' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'nonexistent@codecrush.dev', password: 'StrongPassword1!' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'algo_voyager', password: 'StrongPassword1!' })
      .expect(401);
  });

  it('rotates refresh tokens, detects token reuse, rejects expired/revoked sessions, and revokes on logout', async () => {
    const agent = request.agent(app.getHttpServer());

    const reg = await agent.post('/api/v1/auth/register').send(validRegistration).expect(201);
    const firstCookies = reg.headers['set-cookie'] as unknown as string[];
    const firstCookieHeader = firstCookies[0]!.split(';')[0]!;

    // Cross-origin CSRF attempt rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://evil.example.com')
      .set('Cookie', firstCookieHeader)
      .expect(403);

    // Valid refresh rotates cookie & accessToken
    const rotated = await agent
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .expect(200);
    expect(rotated.body.accessToken).toEqual(expect.any(String));

    // Reusing old refresh token triggers reuse detection & revokes session
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', firstCookieHeader)
      .expect(401);
    expect(prismaStub.__state.sessions.every((s) => s.revokedAt !== null)).toBe(true);

    // Re-login and test expired session
    const relogin = await agent
      .post('/api/v1/auth/login')
      .send({ identifier: 'ada_lovelace', password: 'StrongPassword1!' })
      .expect(200);
    expect(relogin.body.accessToken).toEqual(expect.any(String));

    const activeSession = prismaStub.__state.sessions.find((s) => s.revokedAt === null)!;
    activeSession.expiresAt = new Date(Date.now() - 60_000);
    await agent.post('/api/v1/auth/refresh').set('Origin', 'http://localhost:5173').expect(401);

    // Re-login and test logout revocation
    await agent
      .post('/api/v1/auth/login')
      .send({ identifier: 'ada_lovelace', password: 'StrongPassword1!' })
      .expect(200);
    await agent.post('/api/v1/auth/logout').set('Origin', 'http://localhost:5173').expect(200);
    await agent.post('/api/v1/auth/refresh').set('Origin', 'http://localhost:5173').expect(401);
  });

  it('enforces profile authorization, updates own profile, validates avatar magic bytes, and isolates user progression', async () => {
    await request(app.getHttpServer()).get('/api/v1/users/me').expect(401);
    await request(app.getHttpServer()).get('/api/v1/progression/me').expect(401);

    const regA = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(validRegistration)
      .expect(201);
    const tokenA = regA.body.accessToken as string;

    const regB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        username: 'grace_hopper',
        email: 'grace@codecrush.dev',
        password: 'StrongPassword1!',
        confirmPassword: 'StrongPassword1!',
      })
      .expect(201);
    const tokenB = regB.body.accessToken as string;

    // Profile retrieval & update
    const profileA = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(profileA.body.username).toBe('ada_lovelace');
    expect(profileA.body.problemsSolved).toBe(0);
    expect(profileA.body.currentWorldName).toBe('Beginner Valley');

    const updatedA = await request(app.getHttpServer())
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        displayName: 'Ada King',
        bio: 'Graph algorithms and dynamic programming explorer.',
        avatar: 'owl-sage',
      })
      .expect(200);
    expect(updatedA.body.displayName).toBe('Ada King');
    expect(updatedA.body.avatar).toBe('owl-sage');

    // Cannot steal another user's username
    await request(app.getHttpServer())
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ username: 'ada_lovelace' })
      .expect(409);

    // Rejects arbitrary userId in body (forbidNonWhitelisted / Zod)
    await request(app.getHttpServer())
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ id: regA.body.user.id, displayName: 'Spoofed' })
      .expect(200);
    const checkProfileA = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(checkProfileA.body.displayName).toBe('Ada King');

    // Rejects invalid image magic bytes & accepts valid PNG upload
    await request(app.getHttpServer())
      .post('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from('not-a-real-image'), 'fake.png')
      .expect(400);

    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const avatarRes = await request(app.getHttpServer())
      .post('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', pngHeader, 'avatar.png')
      .expect(201);
    expect(avatarRes.body.avatarUrl).toMatch(/^\/api\/v1\/users\/avatars\/.+\.png$/);

    // Independent progression starting at Level 1, surviving logout/login
    const userA = prismaStub.__state.users.find((u) => u.id === regA.body.user.id)!;
    userA.currentLevel = 4;
    prismaStub.__state.levelProgress.push({
      id: 'ulp-custom-1',
      userId: userA.id,
      levelId: 'level-1',
      status: LevelStatus.COMPLETED,
      stars: 3,
      completedAt: new Date(),
      updatedAt: new Date(),
    });

    const progB = await request(app.getHttpServer())
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(progB.body.user.currentLevel).toBe(1);
    expect(progB.body.levels[0].status).toBe('CURRENT');
    expect(progB.body.levels[1].status).toBe('LOCKED');

    const loginA2 = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'ada_lovelace', password: 'StrongPassword1!' })
      .expect(200);
    const progA2 = await request(app.getHttpServer())
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${loginA2.body.accessToken as string}`)
      .expect(200);
    expect(progA2.body.user.currentLevel).toBe(4);
    expect(progA2.body.levels[0].status).toBe('COMPLETED');
  });
});
