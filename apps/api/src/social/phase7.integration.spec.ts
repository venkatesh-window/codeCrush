import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  CompletionVerificationStatus,
  Difficulty,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  ProfileVisibility,
  UserRole,
  XPTransactionType,
} from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.CORS_ORIGIN = 'http://localhost:5173';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:5432/codecrush';
  process.env.JWT_ACCESS_SECRET = 'phase7-social-access-secret-key-32chars';
  process.env.JWT_REFRESH_SECRET = 'phase7-social-refresh-secret-key-32chars';
  process.env.JWT_ACCESS_TTL = '15m';
  process.env.JWT_REFRESH_TTL_DAYS = '7';
  process.env.JWT_EXTENSION_ACCESS_SECRET = 'phase7-ext-access-secret-key-min-32chars';
  process.env.JWT_EXTENSION_REFRESH_SECRET = 'phase7-ext-refresh-secret-key-min-32chars';
  process.env.CHALLENGE_LAUNCH_TTL_HOURS = '24';
  process.env.AUTH_RATE_LIMIT_MAX = '100';
});

import { AppModule } from '../app.module';
import { configureApp } from '../app.setup';
import { MongoService } from '../mongo/mongo.service';
import { CodeforcesClient } from '../platforms/adapters/codeforces/codeforces.client';
import { PrismaService } from '../prisma/prisma.service';

interface MockCodeforcesSubmission {
  id: number;
  creationTimeSeconds: number;
  problem: { contestId: number; index: string; name: string };
  author?: { members?: Array<{ handle: string }> };
  verdict?: string;
}

type StubRow = Record<string, unknown>;

function createPhase7PrismaStub() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;

  const worlds = [{ id: 'world-1', startLevel: 1, endLevel: 20 }];
  const levels = [{ id: 'level-1', levelNumber: 1, worldId: 'world-1' }];

  let users: StubRow[] = [];
  let problems: StubRow[] = [];
  let levelProgress: StubRow[] = [];
  let completions: StubRow[] = [];
  let platformAccounts: StubRow[] = [];
  let gamificationConfigRow: StubRow | null = null;
  let xpTransactions: StubRow[] = [];
  let streaks: StubRow[] = [];
  let achievements: StubRow[] = [];
  let userAchievements: StubRow[] = [];
  let sessions: StubRow[] = [];
  let auditLogs: StubRow[] = [];

  let friendRequests: StubRow[] = [];
  let friendships: StubRow[] = [];
  let blocks: StubRow[] = [];
  let socialEvents: StubRow[] = [];
  let reports: StubRow[] = [];
  let leaderboardMeta: StubRow[] = [];
  let leaderboardSnapshots: StubRow[] = [];
  let tournaments: StubRow[] = [];
  let competitions: StubRow[] = [];
  let competitionProblems: StubRow[] = [];
  let competitionParticipants: StubRow[] = [];
  let competitionAttempts: StubRow[] = [];
  let competitionStandings: StubRow[] = [];
  let notifications: StubRow[] = [];

  const matchesVal = (val: unknown, cond: unknown): boolean => {
    if (cond === undefined) return true;
    if (cond === null) return val === null;
    if (typeof cond === 'object' && cond !== null) {
      const c = cond as StubRow;
      if ('equals' in c) {
        if (c.mode === 'insensitive' && typeof val === 'string' && typeof c.equals === 'string') {
          return val.toLowerCase() === c.equals.toLowerCase();
        }
        return val === c.equals;
      }
      if ('contains' in c) {
        if (typeof val !== 'string') return false;
        return val.toLowerCase().includes(String(c.contains).toLowerCase());
      }
      if ('in' in c && Array.isArray(c.in)) return c.in.includes(val);
      if ('notIn' in c && Array.isArray(c.notIn)) return !c.notIn.includes(val);
      if ('not' in c) {
        if (c.not === null) return val !== null;
        return val !== c.not;
      }
    }
    return val === cond;
  };

  const matchObj = (row: StubRow, where: StubRow = {}): boolean => {
    for (const [k, v] of Object.entries(where)) {
      if (v === undefined) continue;
      if (k === 'OR' && Array.isArray(v)) {
        if (!v.some((clause) => matchObj(row, clause as StubRow))) return false;
      } else if (!matchesVal(row[k], v)) {
        return false;
      }
    }
    return true;
  };

  const hydrateUserRelations = (u: StubRow) => ({
    ...u,
    userStreak: streaks.find((s) => s.userId === u.id) ?? null,
    platformAccounts: platformAccounts.filter((pa) => pa.userId === u.id),
    userAchievements: userAchievements
      .filter((ua) => ua.userId === u.id && ua.isUnlocked)
      .map((ua) => ({
        ...ua,
        achievement: achievements.find((a) => a.id === ua.achievementId)!,
      })),
  });

  const hydrateCompetition = (c: StubRow, opts: { viewerId?: string } = {}) => ({
    ...c,
    tournament: c.tournamentId ? (tournaments.find((t) => t.id === c.tournamentId) ?? null) : null,
    problems: competitionProblems
      .filter((cp) => cp.competitionId === c.id)
      .sort((a, b) => (a.position as number) - (b.position as number)),
    participants: competitionParticipants
      .filter((p) => p.competitionId === c.id && (!opts.viewerId || p.userId === opts.viewerId))
      .map((p) => ({
        ...p,
        user: users.find((u) => u.id === p.userId)!,
      })),
    attempts: competitionAttempts
      .filter((a) => a.competitionId === c.id && (!opts.viewerId || a.userId === opts.viewerId))
      .sort((a, b) => (a.submittedAt as Date).getTime() - (b.submittedAt as Date).getTime()),
    standings: competitionStandings
      .filter((s) => s.competitionId === c.id && (!opts.viewerId || s.userId === opts.viewerId))
      .sort((a, b) => (a.rank as number) - (b.rank as number))
      .map((s) => ({
        ...s,
        user: users.find((u) => u.id === s.userId)!,
      })),
    _count: {
      participants: competitionParticipants.filter((p) => p.competitionId === c.id).length,
      problems: competitionProblems.filter((cp) => cp.competitionId === c.id).length,
    },
  });

  const prismaStub: StubRow & {
    $transaction: <T>(fn: (tx: PrismaService) => Promise<T>) => Promise<T>;
  } = {
    $transaction: async <T>(fn: (tx: PrismaService) => Promise<T>): Promise<T> =>
      fn(prismaStub as unknown as PrismaService),

    world: { findMany: async () => worlds },
    level: { findMany: async () => levels },
    problem: {
      findMany: async ({ where }: { where?: StubRow } = {}) =>
        problems.filter((p) => matchObj(p, where)),
    },

    user: {
      findUnique: async ({ where }: { where: StubRow }) => {
        const u = where.id
          ? users.find((item) => item.id === where.id)
          : where.email
            ? users.find((item) => item.email === where.email)
            : users.find((item) => item.username === where.username);
        return u ? hydrateUserRelations(u) : null;
      },
      findFirst: async ({ where }: { where: StubRow }) => {
        const u = users.find((item) => matchObj(item, where));
        return u ? hydrateUserRelations(u) : null;
      },
      findMany: async ({
        where = {},
        skip,
        take,
      }: { where?: StubRow; skip?: number; take?: number } = {}) => {
        const filtered = users.filter((u) => matchObj(u, where)).map(hydrateUserRelations);
        return typeof skip === 'number' || typeof take === 'number'
          ? filtered.slice(skip ?? 0, (skip ?? 0) + (take ?? filtered.length))
          : filtered;
      },
      count: async ({ where = {} }: { where?: StubRow } = {}) =>
        users.filter((u) => matchObj(u, where)).length,
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const u = users.find((item) => item.id === where.id)!;
        Object.assign(u, data, { updatedAt: new Date() });
        return hydrateUserRelations(u);
      },
    },

    userSession: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        sessions.find((s) => s.id === where.id) ?? null,
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = {
          id: (data.id as string | undefined) ?? nextId('sess'),
          ...data,
          createdAt: new Date(),
        };
        sessions.push(row);
        return row;
      },
    },

    userLevelProgress: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        levelProgress.filter((lp) => matchObj(lp, where)),
      count: async ({ where = {} }: { where?: StubRow } = {}) =>
        levelProgress.filter((lp) => matchObj(lp, where)).length,
    },

    userProblemCompletion: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        completions.filter((c) => matchObj(c, where)),
      count: async ({ where = {} }: { where?: StubRow } = {}) =>
        completions.filter((c) => matchObj(c, where)).length,
    },

    platformAccount: {
      findUnique: async ({
        where,
      }: {
        where: { userId_platform?: { userId: string; platform: Platform } };
      }) =>
        platformAccounts.find(
          (pa) =>
            pa.userId === where.userId_platform?.userId &&
            pa.platform === where.userId_platform?.platform,
        ) ?? null,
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

    xPTransaction: {
      findUnique: async ({ where }: { where: { idempotencyKey: string } }) =>
        xpTransactions.find((t) => t.idempotencyKey === where.idempotencyKey) ?? null,
      findFirst: async ({ where }: { where: { reversedTransactionId?: string } }) =>
        xpTransactions.find((t) => t.reversedTransactionId === where.reversedTransactionId) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        xpTransactions.filter((t) => matchObj(t, where)),
      count: async ({ where = {} }: { where?: StubRow } = {}) =>
        xpTransactions.filter((t) => matchObj(t, where)).length,
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = {
          id: nextId('xptx'),
          createdAt: new Date(),
          ...data,
        };
        xpTransactions.push(row);
        return row;
      },
    },

    userStreak: {
      findUnique: async ({ where }: { where: { userId: string } }) =>
        streaks.find((s) => s.userId === where.userId) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        streaks.filter((s) => matchObj(s, where)),
    },

    achievement: {
      findMany: async () =>
        [...achievements].sort((a, b) => (a.displayOrder as number) - (b.displayOrder as number)),
      findUnique: async ({ where }: { where: { code?: string; id?: string } }) =>
        achievements.find((a) => (where.code ? a.code === where.code : a.id === where.id)) ?? null,
      upsert: async ({ where, create }: { where: { code: string }; create: StubRow }) => {
        const existing = achievements.find((a) => a.code === where.code);
        if (existing) return existing;
        const row: StubRow = {
          id: nextId('ach'),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...create,
        };
        achievements.push(row);
        return row;
      },
    },

    userAchievement: {
      findUnique: async ({
        where,
      }: {
        where: { userId_achievementId: { userId: string; achievementId: string } };
      }) =>
        userAchievements.find(
          (ua) =>
            ua.userId === where.userId_achievementId.userId &&
            ua.achievementId === where.userId_achievementId.achievementId,
        ) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        userAchievements
          .filter((ua) => matchObj(ua, where))
          .map((ua) => ({
            ...ua,
            achievement: achievements.find((a) => a.id === ua.achievementId)!,
          })),
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { userId_achievementId: { userId: string; achievementId: string } };
        create: StubRow;
        update: StubRow;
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
        const row: StubRow = { id: nextId('ua'), ...create, updatedAt: new Date() };
        userAchievements.push(row);
        return row;
      },
    },

    adminAuditLog: {
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = { id: nextId('audit'), createdAt: new Date(), ...data };
        auditLogs.push(row);
        return row;
      },
      findMany: async () => auditLogs,
    },

    // Phase 7 models
    friendRequest: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const r = friendRequests.find((fr) => fr.id === where.id);
        if (!r) return null;
        return {
          ...r,
          sender: users.find((u) => u.id === r.senderId)!,
          receiver: users.find((u) => u.id === r.receiverId)!,
        };
      },
      findFirst: async ({ where }: { where: StubRow }) =>
        friendRequests.find((fr) => matchObj(fr, where)) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        friendRequests
          .filter((fr) => matchObj(fr, where))
          .map((r) => ({
            ...r,
            sender: users.find((u) => u.id === r.senderId)!,
            receiver: users.find((u) => u.id === r.receiverId)!,
          })),
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = {
          id: nextId('fr'),
          createdAt: new Date(),
          respondedAt: null,
          ...data,
        };
        friendRequests.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = friendRequests.find((fr) => fr.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }: { where: StubRow; data: StubRow }) => {
        let count = 0;
        for (const r of friendRequests) {
          if (matchObj(r, where)) {
            Object.assign(r, data);
            count += 1;
          }
        }
        return { count };
      },
    },

    friendship: {
      findUnique: async ({
        where,
      }: {
        where: { userAId_userBId: { userAId: string; userBId: string } };
      }) =>
        friendships.find(
          (f) =>
            f.userAId === where.userAId_userBId.userAId &&
            f.userBId === where.userAId_userBId.userBId,
        ) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        friendships
          .filter((f) => matchObj(f, where))
          .map((f) => ({
            ...f,
            userA: hydrateUserRelations(users.find((u) => u.id === f.userAId)!),
            userB: hydrateUserRelations(users.find((u) => u.id === f.userBId)!),
          })),
      upsert: async ({
        where,
        create,
      }: {
        where: { userAId_userBId: { userAId: string; userBId: string } };
        create: StubRow;
      }) => {
        const existing = friendships.find(
          (f) =>
            f.userAId === where.userAId_userBId.userAId &&
            f.userBId === where.userAId_userBId.userBId,
        );
        if (existing) return existing;
        const row: StubRow = { id: nextId('friend'), createdAt: new Date(), ...create };
        friendships.push(row);
        return row;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        friendships = friendships.filter((f) => f.id !== where.id);
        return { id: where.id };
      },
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = friendships.length;
        friendships = friendships.filter((f) => !matchObj(f, where));
        return { count: before - friendships.length };
      },
    },

    userBlock: {
      findFirst: async ({ where }: { where: StubRow }) =>
        blocks.find((b) => matchObj(b, where)) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        blocks
          .filter((b) => matchObj(b, where))
          .map((b) => ({
            ...b,
            blocked: users.find((u) => u.id === b.blockedId)!,
          })),
      upsert: async ({
        where,
        create,
      }: {
        where: { blockerId_blockedId: { blockerId: string; blockedId: string } };
        create: StubRow;
      }) => {
        const existing = blocks.find(
          (b) =>
            b.blockerId === where.blockerId_blockedId.blockerId &&
            b.blockedId === where.blockerId_blockedId.blockedId,
        );
        if (existing) return existing;
        const row: StubRow = { id: nextId('blk'), createdAt: new Date(), ...create };
        blocks.push(row);
        return row;
      },
      deleteMany: async ({ where }: { where: StubRow }) => {
        const before = blocks.length;
        blocks = blocks.filter((b) => !matchObj(b, where));
        return { count: before - blocks.length };
      },
    },

    socialActivityEvent: {
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        socialEvents
          .filter((e) => matchObj(e, where))
          .sort((a, b) => (b.createdAt as Date).getTime() - (a.createdAt as Date).getTime()),
      upsert: async ({ where, create }: { where: { idempotencyKey: string }; create: StubRow }) => {
        const existing = socialEvents.find((e) => e.idempotencyKey === where.idempotencyKey);
        if (existing) return existing;
        const row: StubRow = { id: nextId('ev'), createdAt: new Date(), ...create };
        socialEvents.push(row);
        return row;
      },
    },

    socialModerationReport: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        reports.find((r) => r.id === where.id) ?? null,
      findMany: async () =>
        reports.map((r) => ({
          ...r,
          reporter: users.find((u) => u.id === r.reporterId)!,
          reportedUser: users.find((u) => u.id === r.reportedUserId)!,
        })),
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = {
          id: nextId('rep'),
          status: 'OPEN',
          resolutionNote: null,
          reviewedAt: null,
          createdAt: new Date(),
          ...data,
        };
        reports.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = reports.find((r) => r.id === where.id)!;
        Object.assign(row, data);
        return {
          ...row,
          reporter: users.find((u) => u.id === row.reporterId)!,
          reportedUser: users.find((u) => u.id === row.reportedUserId)!,
        };
      },
    },

    leaderboardMeta: {
      findUnique: async ({ where }: { where: { category: string } }) =>
        leaderboardMeta.find((m) => m.category === where.category) ?? null,
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { category: string };
        create: StubRow;
        update: StubRow;
      }) => {
        const existing = leaderboardMeta.find((m) => m.category === where.category);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const row: StubRow = { ...create, updatedAt: new Date() };
        leaderboardMeta.push(row);
        return row;
      },
      updateMany: async ({ data }: { data: StubRow }) => {
        for (const m of leaderboardMeta) Object.assign(m, data);
        return { count: leaderboardMeta.length };
      },
    },

    leaderboardSnapshot: {
      count: async ({ where = {} }: { where?: StubRow } = {}) =>
        leaderboardSnapshots.filter((s) => matchObj(s, where)).length,
      findMany: async ({
        where = {},
        skip,
        take,
      }: { where?: StubRow; skip?: number; take?: number } = {}) => {
        const sorted = leaderboardSnapshots
          .filter((s) => matchObj(s, where))
          .sort((a, b) => (a.rank as number) - (b.rank as number));
        const sliced =
          typeof skip === 'number' || typeof take === 'number'
            ? sorted.slice(skip ?? 0, (skip ?? 0) + (take ?? sorted.length))
            : sorted;
        return sliced.map((s) => ({
          ...s,
          user: hydrateUserRelations(users.find((u) => u.id === s.userId)!),
        }));
      },
      findUnique: async ({
        where,
      }: {
        where: { category_userId: { category: string; userId: string } };
      }) => {
        const s = leaderboardSnapshots.find(
          (row) =>
            row.category === where.category_userId.category &&
            row.userId === where.category_userId.userId,
        );
        if (!s) return null;
        return {
          ...s,
          user: hydrateUserRelations(users.find((u) => u.id === s.userId)!),
        };
      },
      deleteMany: async ({ where }: { where: { category: string } }) => {
        const before = leaderboardSnapshots.length;
        leaderboardSnapshots = leaderboardSnapshots.filter((s) => s.category !== where.category);
        return { count: before - leaderboardSnapshots.length };
      },
      createMany: async ({ data }: { data: StubRow[] }) => {
        for (const row of data) {
          leaderboardSnapshots.push({ id: nextId('lbs'), ...row, updatedAt: new Date() });
        }
        return { count: data.length };
      },
    },

    tournament: {
      findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
        const t = tournaments.find((row) =>
          where.id ? row.id === where.id : row.slug === where.slug,
        );
        if (!t) return null;
        return {
          ...t,
          champion: t.championUserId
            ? (users.find((u) => u.id === t.championUserId) ?? null)
            : null,
          rounds: competitions
            .filter((c) => c.tournamentId === t.id)
            .sort(
              (a, b) =>
                ((a.roundNumber as number | null) ?? 0) - ((b.roundNumber as number | null) ?? 0),
            )
            .map((c) => hydrateCompetition(c)),
        };
      },
      findMany: async () =>
        tournaments.map((t) => ({
          ...t,
          champion: t.championUserId
            ? (users.find((u) => u.id === t.championUserId) ?? null)
            : null,
          _count: { rounds: competitions.filter((c) => c.tournamentId === t.id).length },
        })),
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = {
          id: nextId('tourn'),
          championUserId: null,
          publishedAt: null,
          finalizedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        tournaments.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = tournaments.find((t) => t.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },

    competition: {
      findUnique: async ({
        where,
        include,
      }: {
        where: { id?: string; slug?: string };
        include?: StubRow;
      }) => {
        const c = competitions.find((item) =>
          where.id ? item.id === where.id : item.slug === where.slug,
        );
        if (!c) return null;
        const viewerId = (include?.participants as { where?: { userId?: string } } | undefined)
          ?.where?.userId;
        return hydrateCompetition(c, { viewerId });
      },
      findMany: async () => competitions.map((c) => hydrateCompetition(c)),
      create: async ({ data }: { data: StubRow }) => {
        const { problems: nestedProbsRaw, ...rest } = data;
        const nestedProbs = nestedProbsRaw as { create?: StubRow[] } | undefined;
        const row: StubRow = {
          id: nextId('comp'),
          publishedAt: null,
          cancelledAt: null,
          finalizedAt: null,
          cancelReason: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...rest,
        };
        competitions.push(row);
        if (nestedProbs?.create) {
          for (const p of nestedProbs.create) {
            competitionProblems.push({
              id: nextId('cp'),
              competitionId: row.id,
              createdAt: new Date(),
              ...p,
            });
          }
        }
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = competitions.find((c) => c.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },

    competitionProblem: {
      deleteMany: async ({ where }: { where: { competitionId: string } }) => {
        const before = competitionProblems.length;
        competitionProblems = competitionProblems.filter(
          (p) => p.competitionId !== where.competitionId,
        );
        return { count: before - competitionProblems.length };
      },
      createMany: async ({ data }: { data: StubRow[] }) => {
        for (const p of data) {
          competitionProblems.push({ id: nextId('cp'), createdAt: new Date(), ...p });
        }
        return { count: data.length };
      },
    },

    competitionParticipant: {
      findUnique: async ({
        where,
      }: {
        where: { competitionId_userId: { competitionId: string; userId: string } };
      }) =>
        competitionParticipants.find(
          (p) =>
            p.competitionId === where.competitionId_userId.competitionId &&
            p.userId === where.competitionId_userId.userId,
        ) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        competitionParticipants
          .filter((p) => matchObj(p, where))
          .map((p) => ({ ...p, user: users.find((u) => u.id === p.userId)! })),
      count: async ({ where = {} }: { where?: StubRow } = {}) =>
        competitionParticipants.filter((p) => matchObj(p, where)).length,
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = { id: nextId('cpart'), joinedAt: null, ...data };
        competitionParticipants.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = competitionParticipants.find((p) => p.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }: { where: StubRow; data: StubRow }) => {
        let count = 0;
        for (const p of competitionParticipants) {
          if (matchObj(p, where)) {
            Object.assign(p, data);
            count += 1;
          }
        }
        return { count };
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { competitionId_userId: { competitionId: string; userId: string } };
        create: StubRow;
        update: StubRow;
      }) => {
        const existing = competitionParticipants.find(
          (p) =>
            p.competitionId === where.competitionId_userId.competitionId &&
            p.userId === where.competitionId_userId.userId,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row: StubRow = { id: nextId('cpart'), joinedAt: null, ...create };
        competitionParticipants.push(row);
        return row;
      },
    },

    competitionAttempt: {
      findUnique: async ({
        where,
      }: {
        where: {
          competitionId_platformSubmissionId: {
            competitionId: string;
            platformSubmissionId: string;
          };
        };
      }) =>
        competitionAttempts.find(
          (a) =>
            a.competitionId === where.competitionId_platformSubmissionId.competitionId &&
            a.platformSubmissionId ===
              where.competitionId_platformSubmissionId.platformSubmissionId,
        ) ?? null,
      findFirst: async ({ where }: { where: StubRow }) =>
        competitionAttempts.find((a) => matchObj(a, where)) ?? null,
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = { id: nextId('catt'), createdAt: new Date(), ...data };
        competitionAttempts.push(row);
        return row;
      },
    },

    competitionStanding: {
      findUnique: async ({
        where,
      }: {
        where: { competitionId_userId: { competitionId: string; userId: string } };
      }) =>
        competitionStandings.find(
          (s) =>
            s.competitionId === where.competitionId_userId.competitionId &&
            s.userId === where.competitionId_userId.userId,
        ) ?? null,
      findMany: async ({ where = {} }: { where?: StubRow } = {}) =>
        competitionStandings
          .filter((s) => matchObj(s, where))
          .sort((a, b) => (a.rank as number) - (b.rank as number))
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
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const row: StubRow = { id: nextId('cstd'), ...create, updatedAt: new Date() };
        competitionStandings.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = competitionStandings.find((s) => s.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },

    userNotification: {
      findUnique: async ({ where }: { where: { id?: string; dedupeKey?: string } }) =>
        notifications.find((n) =>
          where.id ? n.id === where.id : n.dedupeKey === where.dedupeKey,
        ) ?? null,
      findMany: async ({
        where = {},
        skip,
        take,
      }: { where?: StubRow; skip?: number; take?: number } = {}) => {
        const sorted = notifications
          .filter((n) => matchObj(n, where))
          .sort((a, b) => (b.createdAt as Date).getTime() - (a.createdAt as Date).getTime());
        return typeof skip === 'number' || typeof take === 'number'
          ? sorted.slice(skip ?? 0, (skip ?? 0) + (take ?? sorted.length))
          : sorted;
      },
      count: async ({ where = {} }: { where?: StubRow } = {}) =>
        notifications.filter((n) => matchObj(n, where)).length,
      create: async ({ data }: { data: StubRow }) => {
        const row: StubRow = {
          id: nextId('unot'),
          isRead: false,
          readAt: null,
          createdAt: new Date(),
          ...data,
        };
        notifications.push(row);
        return row;
      },
      upsert: async ({ where, create }: { where: { dedupeKey: string }; create: StubRow }) => {
        const existing = notifications.find((n) => n.dedupeKey === where.dedupeKey);
        if (existing) return existing;
        const row: StubRow = {
          id: nextId('unot'),
          isRead: false,
          readAt: null,
          createdAt: new Date(),
          ...create,
        };
        notifications.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: StubRow }) => {
        const row = notifications.find((n) => n.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }: { where: StubRow; data: StubRow }) => {
        let count = 0;
        for (const n of notifications) {
          if (matchObj(n, where)) {
            Object.assign(n, data);
            count += 1;
          }
        }
        return { count };
      },
    },
  };

  return {
    prismaStub,
    getAuditLogs: () => auditLogs,
    getCompletions: () => completions,
    getXpTransactions: () => xpTransactions,
    getUsers: () => users,
    seed: async () => {
      seq = 1;
      gamificationConfigRow = null;
      xpTransactions = [];
      streaks = [];
      achievements = [];
      userAchievements = [];
      sessions = [];
      auditLogs = [];
      friendRequests = [];
      friendships = [];
      blocks = [];
      socialEvents = [];
      reports = [];
      leaderboardMeta = [];
      leaderboardSnapshots = [];
      tournaments = [];
      competitions = [];
      competitionProblems = [];
      competitionParticipants = [];
      competitionAttempts = [];
      competitionStandings = [];
      notifications = [];
      levelProgress = [];
      completions = [];

      const passwordHash = await argon2.hash('Phase7Pass!2026');
      const baseTime = new Date('2026-11-28T00:00:00.000Z');
      users = [
        {
          id: 'u-alice',
          username: 'alice_cf',
          displayName: 'Alice Explorer',
          email: 'alice@codecrush.dev',
          passwordHash,
          role: UserRole.USER,
          avatar: 'compass-fox',
          avatarUrl: null,
          bio: 'Competitive programmer',
          totalXP: 400,
          currentLevel: 3,
          completedLevels: 2,
          streakDays: 5,
          timezone: 'UTC',
          dailyGoalTarget: 1,
          gameCompletedAt: null,
          profileVisibility: ProfileVisibility.PUBLIC,
          showOnLeaderboard: true,
          shareActivityFeed: true,
          hiddenActivityTypesJson: [],
          notificationPrefsJson: {},
          isCompetitionSuspended: false,
          competitionSuspendedReason: null,
          isDemo: false,
          createdAt: baseTime,
          updatedAt: baseTime,
        },
        {
          id: 'u-bob',
          username: 'bob_dev',
          displayName: 'Bob Builder',
          email: 'bob@codecrush.dev',
          passwordHash,
          role: UserRole.USER,
          avatar: 'star-owl',
          avatarUrl: null,
          bio: null,
          totalXP: 250,
          currentLevel: 2,
          completedLevels: 1,
          streakDays: 3,
          timezone: 'UTC',
          dailyGoalTarget: 1,
          gameCompletedAt: null,
          profileVisibility: ProfileVisibility.FRIENDS_ONLY,
          showOnLeaderboard: true,
          shareActivityFeed: true,
          hiddenActivityTypesJson: [],
          notificationPrefsJson: {},
          isCompetitionSuspended: false,
          competitionSuspendedReason: null,
          isDemo: false,
          createdAt: baseTime,
          updatedAt: baseTime,
        },
        {
          id: 'u-carol',
          username: 'carol_hidden',
          displayName: 'Carol Optout',
          email: 'carol@codecrush.dev',
          passwordHash,
          role: UserRole.USER,
          avatar: 'gem-badger',
          avatarUrl: null,
          bio: null,
          totalXP: 900,
          currentLevel: 5,
          completedLevels: 4,
          streakDays: 7,
          timezone: 'UTC',
          dailyGoalTarget: 1,
          gameCompletedAt: null,
          profileVisibility: ProfileVisibility.PRIVATE,
          showOnLeaderboard: false,
          shareActivityFeed: false,
          hiddenActivityTypesJson: [],
          notificationPrefsJson: {},
          isCompetitionSuspended: false,
          competitionSuspendedReason: null,
          isDemo: false,
          createdAt: baseTime,
          updatedAt: baseTime,
        },
        {
          id: 'u-admin',
          username: 'admin_chief',
          displayName: 'Admin Chief',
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
          profileVisibility: ProfileVisibility.PRIVATE,
          showOnLeaderboard: false,
          shareActivityFeed: false,
          hiddenActivityTypesJson: [],
          notificationPrefsJson: {},
          isCompetitionSuspended: false,
          competitionSuspendedReason: null,
          isDemo: false,
          createdAt: baseTime,
          updatedAt: baseTime,
        },
      ];

      problems = [
        {
          id: 'cf-p1',
          platform: Platform.CODEFORCES,
          title: 'Watermelon Sprint',
          externalProblemKey: '4:A',
          problemUrl: 'https://codeforces.com/problemset/problem/4/A',
          difficulty: Difficulty.EASY,
        },
        {
          id: 'cf-p2',
          platform: Platform.CODEFORCES,
          title: 'Way Too Long',
          externalProblemKey: '71:A',
          problemUrl: 'https://codeforces.com/problemset/problem/71/A',
          difficulty: Difficulty.MEDIUM,
        },
        {
          id: 'lc-p1',
          platform: Platform.LEETCODE,
          title: 'Two Sum Honor',
          externalProblemKey: 'two-sum',
          problemUrl: 'https://leetcode.com/problems/two-sum/',
          difficulty: Difficulty.EASY,
        },
      ];

      platformAccounts = [
        {
          id: 'pa-alice-cf',
          userId: 'u-alice',
          platform: Platform.CODEFORCES,
          platformUsername: 'alice_cf_handle',
          normalizedUsername: 'alice_cf_handle',
          connectionStatus: PlatformConnectionStatus.VERIFIED,
          profileUrl: 'https://codeforces.com/profile/alice_cf_handle',
          currentRating: 1640,
          maximumRating: 1700,
          currentRank: 'expert',
          lastSyncStatus: PlatformSyncStatus.SUCCESS,
        },
        {
          id: 'pa-bob-cf',
          userId: 'u-bob',
          platform: Platform.CODEFORCES,
          platformUsername: 'bob_cf_handle',
          normalizedUsername: 'bob_cf_handle',
          connectionStatus: PlatformConnectionStatus.VERIFIED,
          profileUrl: 'https://codeforces.com/profile/bob_cf_handle',
          currentRating: 1410,
          maximumRating: 1450,
          currentRank: 'specialist',
          lastSyncStatus: PlatformSyncStatus.SUCCESS,
        },
      ];

      // Historical vs this-week XP transactions for leaderboard testing
      const now = new Date();
      const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
      xpTransactions = [
        // Alice: 500 positive - 100 reversal = 400 all-time XP (all this week)
        {
          id: 'tx-a1',
          userId: 'u-alice',
          amount: 500,
          transactionType: XPTransactionType.PROBLEM_COMPLETION,
          idempotencyKey: 'seed-a1',
          createdAt: new Date(now.getTime() - 120_000),
          description: 'Seed Alice solve',
        },
        {
          id: 'tx-a2',
          userId: 'u-alice',
          amount: -100,
          transactionType: XPTransactionType.REVERSAL,
          idempotencyKey: 'seed-a2',
          reversedTransactionId: 'tx-a1',
          createdAt: new Date(now.getTime() - 60_000),
          description: 'Seed moderation reversal',
        },
        // Bob: 1000 historical 2 weeks ago + 250 this week -> Weekly XP = 250!
        {
          id: 'tx-b1',
          userId: 'u-bob',
          amount: 1000,
          transactionType: XPTransactionType.LEVEL_COMPLETION,
          idempotencyKey: 'seed-b1',
          createdAt: twoWeeksAgo,
          description: 'Old level bonus',
        },
        {
          id: 'tx-b2',
          userId: 'u-bob',
          amount: 250,
          transactionType: XPTransactionType.PROBLEM_COMPLETION,
          idempotencyKey: 'seed-b2',
          createdAt: new Date(now.getTime() - 90_000),
          description: 'Recent problem XP',
        },
        // Carol (opted-out, private): 900 XP
        {
          id: 'tx-c1',
          userId: 'u-carol',
          amount: 900,
          transactionType: XPTransactionType.PROBLEM_COMPLETION,
          idempotencyKey: 'seed-c1',
          createdAt: now,
          description: 'Carol XP',
        },
      ];
      users[1]!.totalXP = 1250; // Bob has more all-time XP (1250 > 400) but LOWER weekly XP (250 < 400)!
    },
  };
}

describe('Phase 7 Social & Competitive Integration (HTTP)', () => {
  const store = createPhase7PrismaStub();
  let app: INestApplication;
  const cachedTokens = new Map<string, string>();
  const mockCfGetUserStatus =
    vi.fn<(handle: string, from?: number, count?: number) => Promise<MockCodeforcesSubmission[]>>();

  const login = async (identifier: string) => {
    const cached = cachedTokens.get(identifier);
    if (cached) return cached;
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier, password: 'Phase7Pass!2026' })
      .expect(200);
    const tok = String(res.body.accessToken);
    cachedTokens.set(identifier, tok);
    return tok;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(store.prismaStub)
      .overrideProvider(MongoService)
      .useValue({ checkConnection: async () => 'disconnected' })
      .overrideProvider(CodeforcesClient)
      .useValue({
        getUserStatus: mockCfGetUserStatus,
        getUserInfo: vi.fn(),
        getUserRating: vi.fn(),
      })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  beforeEach(async () => {
    await store.seed();
    mockCfGetUserStatus.mockReset();
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces friend request lifecycle, blocking, privacy visibility, activity filtering & notifications', async () => {
    const agent = request(app.getHttpServer());
    const aliceToken = await login('alice_cf');
    const bobToken = await login('bob_dev');
    const carolToken = await login('carol_hidden');

    // Search players finds alice/bob, never exposes email
    const searchRes = await agent
      .get('/api/v1/social/users/search?q=bob')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(searchRes.body.items).toHaveLength(1);
    expect(searchRes.body.items[0].username).toBe('bob_dev');
    expect(JSON.stringify(searchRes.body)).not.toContain('bob@codecrush.dev');

    // Bob's profile is FRIENDS_ONLY so Alice sees restricted stub before friendship
    const restrictedBob = await agent
      .get('/api/v1/social/users/bob_dev')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(restrictedBob.body.isAccessible).toBe(false);
    expect(restrictedBob.body.stats).toBeNull();

    // Self-request rejected
    await agent
      .post('/api/v1/social/friends/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ username: 'alice_cf' })
      .expect(400);

    // Send friend request Alice -> Bob
    const reqRes = await agent
      .post('/api/v1/social/friends/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ username: 'bob_dev' })
      .expect(201);
    const reqId = reqRes.body.id;

    // Duplicate pending request rejected
    await agent
      .post('/api/v1/social/friends/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ username: 'bob_dev' })
      .expect(409);

    // Sender cannot accept their own request
    await agent
      .post(`/api/v1/social/friends/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(403);

    // Bob receives notification and unread count === 1
    const unreadBefore = await agent
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    expect(unreadBefore.body.unreadCount).toBe(1);

    const bobNotifs = await agent
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    // User isolation: Alice cannot mark Bob's notification read
    await agent
      .patch(`/api/v1/notifications/${bobNotifs.body.items[0].id}/read`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(404);

    // Bob accepts request
    await agent
      .post(`/api/v1/social/friends/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);

    // Now Alice CAN view Bob's FRIENDS_ONLY profile (without email/private secrets!)
    const bobProfile = await agent
      .get('/api/v1/social/users/bob_dev')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(bobProfile.body.isAccessible).toBe(true);
    expect(bobProfile.body.stats.totalXP).toBe(1250);
    expect(JSON.stringify(bobProfile.body)).not.toContain('bob@codecrush.dev');

    // PRIVATE profile (Carol) stays hidden EVEN from accepted friends!
    const carolReq = await agent
      .post('/api/v1/social/friends/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ username: 'carol_hidden' })
      .expect(201);
    await agent
      .post(`/api/v1/social/friends/requests/${carolReq.body.id}/accept`)
      .set('Authorization', `Bearer ${carolToken}`)
      .expect(200);
    const carolProfile = await agent
      .get('/api/v1/social/users/carol_hidden')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(carolProfile.body.isAccessible).toBe(false);

    // Removing friend preserves historical XP/levels
    await agent
      .delete('/api/v1/social/friends/u-bob')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(store.getUsers().find((u) => u.id === 'u-bob')?.totalXP).toBe(1250);

    // Blocking rejects friend requests & profile inspection
    await agent
      .post('/api/v1/social/blocks/u-bob')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    await agent
      .post('/api/v1/social/friends/requests')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ username: 'alice_cf' })
      .expect(403);
    await agent
      .get('/api/v1/social/users/alice_cf')
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(403);
  });

  it('computes All-Time vs ISO UTC Weekly XP leaderboards from real ledger entries, enforces opt-out, and filters Friends leaderboard', async () => {
    const agent = request(app.getHttpServer());
    const aliceToken = await login('alice_cf');
    const bobToken = await login('bob_dev');
    const carolToken = await login('carol_hidden');

    // Weekly XP uses ledger timestamps: Alice has 400 this week vs Bob 250 this week!
    const weeklyRes = await agent
      .get('/api/v1/leaderboards/weekly')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(
      weeklyRes.body.entries.map((e: { username: string; score: number }) => [e.username, e.score]),
    ).toEqual([
      ['alice_cf', 400],
      ['bob_dev', 250],
    ]);
    // Opted-out Carol must NOT appear on global/weekly rankings
    expect(
      weeklyRes.body.entries.some((e: { username: string }) => e.username === 'carol_hidden'),
    ).toBe(false);

    // Global All-Time XP includes Bob's older 1000 XP + 250 XP = 1250 > Alice 400 (500 - 100 reversal)
    const globalRes = await agent
      .get('/api/v1/leaderboards/global?metric=GLOBAL_XP')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(
      globalRes.body.entries.map((e: { username: string; score: number }) => [e.username, e.score]),
    ).toEqual([
      ['bob_dev', 1250],
      ['alice_cf', 400],
    ]);

    // Pagination pageSize=1 & currentUserRank lookup even when on page 2
    const page1 = await agent
      .get('/api/v1/leaderboards/global?metric=GLOBAL_XP&page=1&pageSize=1')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(page1.body.entries).toHaveLength(1);
    expect(page1.body.currentUserRank.rank).toBe(2);

    // Carol's self rank reports opted-out cleanly
    const carolSelf = await agent
      .get('/api/v1/leaderboards/GLOBAL_XP/me')
      .set('Authorization', `Bearer ${carolToken}`)
      .expect(200);
    expect(carolSelf.body.isOptedOut).toBe(true);
    expect(carolSelf.body.rank).toBeNull();

    // Friends leaderboard excludes pending requests, includes accepted friends only
    const reqRes = await agent
      .post('/api/v1/social/friends/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ username: 'bob_dev' })
      .expect(201);
    const friendsBeforeAccept = await agent
      .get('/api/v1/leaderboards/friends')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(friendsBeforeAccept.body.entries).toHaveLength(1);

    await agent
      .post(`/api/v1/social/friends/requests/${reqRes.body.id}/accept`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    const friendsAfterAccept = await agent
      .get('/api/v1/leaderboards/friends')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(friendsAfterAccept.body.entries).toHaveLength(2);
  });

  it('enforces competition lifecycle, Codeforces pre-contest rejection, scoring & isolation, LeetCode honor-system limits, cancellation & audited adjustments', async () => {
    const agent = request(app.getHttpServer());
    const aliceToken = await login('alice_cf');
    const bobToken = await login('bob_dev');
    const adminToken = await login('admin_chief');

    const now = Math.floor(Date.now() / 1000) * 1000;
    const startAt = new Date(now - 30 * 60_000).toISOString(); // Started 30m ago on whole second -> LIVE
    const endAt = new Date(now + 90 * 60_000).toISOString();
    const regOpen = new Date(now - 120 * 60_000).toISOString();
    const regClose = new Date(now + 60 * 60_000).toISOString();

    // Regular USER cannot create competitions
    await agent
      .post('/api/v1/admin/competitions')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({})
      .expect(403);

    // Create LIVE Codeforces Weekly Sprint
    const createRes = await agent
      .post('/api/v1/admin/competitions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'CodeCrush Weekly Sprint #1',
        description: 'Official Codeforces API verified sprint',
        visibility: 'PUBLIC',
        startAt,
        endAt,
        registrationOpensAt: regOpen,
        registrationClosesAt: regClose,
        durationMinutes: 120,
        maxParticipants: 2,
        platform: 'CODEFORCES',
        verificationPolicy: 'CODEFORCES_VERIFIED',
        scoringConfig: { wrongSubmissionPenaltyMinutes: 10, timePenaltyMode: 'ICPC' },
        rewardConfig: {
          participationXP: 25,
          top3BonusXP: [150, 100, 60],
          top10BonusXP: 30,
          requireOfficialVerificationForPrizes: true,
        },
        problems: [
          { problemId: 'cf-p1', points: 100, penaltyMinutes: 10 },
          { problemId: 'cf-p2', points: 200, penaltyMinutes: 10 },
        ],
      })
      .expect(201);
    const compId = createRes.body.id;
    const compSlug = createRes.body.slug;

    // Publish locks problem set
    await agent
      .post(`/api/v1/admin/competitions/${compId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await agent
      .patch(`/api/v1/admin/competitions/${compId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Mutated After Publish' })
      .expect(400);

    // Alice & Bob register; duplicate registration fails (409)
    await agent
      .post(`/api/v1/competitions/${compId}/register`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    await agent
      .post(`/api/v1/competitions/${compId}/register`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(409);
    await agent
      .post(`/api/v1/competitions/${compId}/register`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);

    // Mock Codeforces submissions:
    // - Submission 1000: wrong Codeforces handle -> MUST be ignored
    // - Submission 1001: pre-contest (before startAt) -> MUST be ignored
    // - Submission 1002: WRONG_ANSWER at +5m -> adds 10m penalty once solved
    // - Submission 1003: OK on 4:A at +15m -> 100 pts, penalty = 10 + 15 = 25m
    const startSec = Math.floor(Date.parse(startAt) / 1000);
    mockCfGetUserStatus.mockResolvedValueOnce([
      {
        id: 1000,
        creationTimeSeconds: startSec + 60,
        problem: { contestId: 71, index: 'A', name: 'Way Too Long' },
        author: { members: [{ handle: 'imposter_handle' }] },
        verdict: 'OK',
      },
      {
        id: 1001,
        creationTimeSeconds: startSec - 300,
        problem: { contestId: 71, index: 'A', name: 'Way Too Long' },
        author: { members: [{ handle: 'alice_cf_handle' }] },
        verdict: 'OK',
      },
      {
        id: 1002,
        creationTimeSeconds: startSec + 300,
        problem: { contestId: 4, index: 'A', name: 'Watermelon' },
        author: { members: [{ handle: 'alice_cf_handle' }] },
        verdict: 'WRONG_ANSWER',
      },
      {
        id: 1003,
        creationTimeSeconds: startSec + 900,
        problem: { contestId: 4, index: 'A', name: 'Watermelon' },
        author: { members: [{ handle: 'alice_cf_handle' }] },
        verdict: 'OK',
      },
    ]);

    const syncRes = await agent
      .post(`/api/v1/competitions/${compId}/codeforces/sync`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(syncRes.body.newAttemptsCount).toBe(2); // Pre-contest 1001 ignored!
    expect(syncRes.body.standing.solvedCount).toBe(1);
    expect(syncRes.body.standing.totalPoints).toBe(100);
    expect(syncRes.body.standing.totalPenalty).toBe(25);
    expect(syncRes.body.standing.rank).toBe(1);

    // Contest isolation check: normal UserProblemCompletion & XP unchanged before finalize
    expect(store.getCompletions()).toHaveLength(0);
    expect(store.getUsers().find((u) => u.id === 'u-alice')?.totalXP).toBe(400);

    // Finalize competition -> awards participation (+25), top-1 bonus (+150), FIRST_COMPETITION (+15), TOP_TEN_FINISHER (+30), FIRST_COMPETITION_WIN (+50), WEEKLY_SPRINT_CHAMPION (+75)
    const finRes = await agent
      .post(`/api/v1/admin/competitions/${compId}/finalize`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(finRes.body.rewardsAwardedCount).toBeGreaterThanOrEqual(2);
    const aliceAfterFin = store.getUsers().find((u) => u.id === 'u-alice')!.totalXP;
    expect(aliceAfterFin).toBe(400 + 25 + 150 + 15 + 30 + 50 + 75);

    // Detail reflects COMPLETED standings
    const detailRes = await agent
      .get(`/api/v1/competitions/${compSlug}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(detailRes.body.myStanding.rank).toBe(1);

    // Audited adjustment updates standing & logs audit
    await agent
      .post(`/api/v1/admin/competitions/${compId}/standings/adjust`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 'u-bob', totalPoints: 50, solvedCount: 1, reason: 'Partial credit audit' })
      .expect(200);
    expect(
      store.getAuditLogs().some((a) => a.action === 'COMPETITION_RESULT_AUDITED_CORRECTION'),
    ).toBe(true);

    // LeetCode Honor-System contest clearly labels USER_CONFIRMED and does NOT award official winner trophies!
    const lcCompRes = await agent
      .post('/api/v1/admin/competitions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'LeetCode Honor Practice',
        description: 'Self-reported honor-system LeetCode event',
        visibility: 'PUBLIC',
        startAt,
        endAt,
        registrationOpensAt: regOpen,
        registrationClosesAt: regClose,
        durationMinutes: 120,
        platform: 'LEETCODE',
        verificationPolicy: 'LEETCODE_HONOR_SYSTEM',
        problems: [{ problemId: 'lc-p1', points: 100, penaltyMinutes: 0 }],
      })
      .expect(201);
    const lcId = lcCompRes.body.id;
    await agent
      .post(`/api/v1/admin/competitions/${lcId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await agent
      .post(`/api/v1/competitions/${lcId}/register`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);

    const lcDetail = await agent
      .get(`/api/v1/competitions/${lcCompRes.body.slug}`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    const confirmLcRes = await agent
      .post(`/api/v1/competitions/${lcId}/leetcode/confirm`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ competitionProblemId: lcDetail.body.problems[0].id })
      .expect(200);
    expect(confirmLcRes.body.standing.verificationCategory).toBe(
      CompletionVerificationStatus.USER_CONFIRMED,
    );
    expect(confirmLcRes.body.standing.verificationLabel).toContain('Honor System');

    // Cancelled competition refuses finalization and grants zero rewards
    const cancelledRes = await agent
      .post('/api/v1/admin/competitions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Cancelled Sprint',
        description: 'Will be cancelled cleanly',
        visibility: 'PUBLIC',
        startAt,
        endAt,
        registrationOpensAt: regOpen,
        registrationClosesAt: regClose,
        durationMinutes: 60,
        platform: 'CODEFORCES',
        verificationPolicy: 'CODEFORCES_VERIFIED',
        problems: [{ problemId: 'cf-p1', points: 100, penaltyMinutes: 10 }],
      })
      .expect(201);
    await agent
      .post(`/api/v1/admin/competitions/${cancelledRes.body.id}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Upstream API maintenance window' })
      .expect(200);
    await agent
      .post(`/api/v1/admin/competitions/${cancelledRes.body.id}/finalize`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  it('supports multi-round tournaments with server-side advancement and admin social moderation', async () => {
    const agent = request(app.getHttpServer());
    const aliceToken = await login('alice_cf');
    const bobToken = await login('bob_dev');
    const adminToken = await login('admin_chief');

    const now = Date.now();
    const startAt = new Date(now - 30 * 60_000).toISOString();
    const endAt = new Date(now + 90 * 60_000).toISOString();
    const regOpen = new Date(now - 120 * 60_000).toISOString();
    const regClose = new Date(now + 60 * 60_000).toISOString();

    const tournRes = await agent
      .post('/api/v1/admin/tournaments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Monthly CodeCrush Championship',
        description: 'Two-round official Codeforces championship',
        visibility: 'PUBLIC',
        platform: 'CODEFORCES',
        verificationPolicy: 'CODEFORCES_VERIFIED',
      })
      .expect(201);
    const tournId = tournRes.body.id;

    const r1 = await agent
      .post('/api/v1/admin/competitions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Qualifier Round',
        description: 'Round 1 qualifier',
        visibility: 'PUBLIC',
        startAt,
        endAt,
        registrationOpensAt: regOpen,
        registrationClosesAt: regClose,
        durationMinutes: 120,
        platform: 'CODEFORCES',
        verificationPolicy: 'CODEFORCES_VERIFIED',
        tournamentId: tournId,
        roundNumber: 1,
        roundName: 'Qualifier',
        advanceCount: 1,
        problems: [{ problemId: 'cf-p1', points: 100, penaltyMinutes: 10 }],
      })
      .expect(201);

    const r2 = await agent
      .post('/api/v1/admin/competitions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Grand Final Round',
        description: 'Round 2 final',
        visibility: 'PUBLIC',
        startAt,
        endAt,
        registrationOpensAt: regOpen,
        registrationClosesAt: regClose,
        durationMinutes: 120,
        platform: 'CODEFORCES',
        verificationPolicy: 'CODEFORCES_VERIFIED',
        tournamentId: tournId,
        roundNumber: 2,
        roundName: 'Finals',
        problems: [{ problemId: 'cf-p2', points: 300, penaltyMinutes: 10 }],
      })
      .expect(201);

    await agent
      .post(`/api/v1/admin/tournaments/${tournId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Bob cannot bypass qualification and register directly into Round 2
    await agent
      .post(`/api/v1/competitions/${r2.body.id}/register`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(403);

    // Alice registers & solves Round 1 -> advances to Round 2
    await agent
      .post(`/api/v1/competitions/${r1.body.id}/register`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    const startSec = Math.floor(Date.parse(startAt) / 1000);
    mockCfGetUserStatus.mockResolvedValue([
      {
        id: 2001,
        creationTimeSeconds: startSec + 120,
        problem: { contestId: 4, index: 'A', name: 'Watermelon' },
        author: { members: [{ handle: 'alice_cf_handle' }] },
        verdict: 'OK',
      },
      {
        id: 2002,
        creationTimeSeconds: startSec + 240,
        problem: { contestId: 71, index: 'A', name: 'Way Too Long' },
        author: { members: [{ handle: 'alice_cf_handle' }] },
        verdict: 'OK',
      },
    ]);
    await agent
      .post(`/api/v1/competitions/${r1.body.id}/codeforces/sync`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);

    const advRes = await agent
      .post(`/api/v1/admin/tournaments/${tournId}/advance`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fromRoundCompetitionId: r1.body.id,
        toRoundCompetitionId: r2.body.id,
        topN: 1,
      })
      .expect(200);
    expect(advRes.body.promotedUserIds).toEqual(['u-alice']);

    // Alice competes in Round 2 -> Tournament finalized with Alice champion + MONTHLY_CHAMPION (+150 XP)
    await agent
      .post(`/api/v1/competitions/${r2.body.id}/codeforces/sync`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);

    const finalizedTourn = await agent
      .post(`/api/v1/admin/tournaments/${tournId}/finalize`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(200);
    expect(finalizedTourn.body.championUsername).toBe('alice_cf');
    expect(
      store.getXpTransactions().some((t) => t.idempotencyKey === 'ach:u-alice:MONTHLY_CHAMPION'),
    ).toBe(true);

    // Moderation report workflow + suspending Bob blocks Bob from future registrations
    const reportRes = await agent
      .post('/api/v1/social/reports')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        reportedUserId: 'u-bob',
        category: 'CONDUCT',
        reason: 'Suspicious contest activity report test',
      })
      .expect(201);

    await agent
      .post(`/api/v1/admin/social/reports/${reportRes.body.id}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED',
        resolutionNote: 'Suspended from competitions pending audit.',
        disablePublicProfile: true,
        suspendCompetitions: true,
      })
      .expect(200);

    await agent
      .post(`/api/v1/competitions/${r1.body.id}/register`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(403);
  });
});
