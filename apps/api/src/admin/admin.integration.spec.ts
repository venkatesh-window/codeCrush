import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  Difficulty,
  ImportBatchStatus,
  ImportSourceFormat,
  LevelStatus,
  Platform,
  RevisionStatus,
  UserRole,
  WorldTheme,
} from '@prisma/client';
import * as argon2 from 'argon2';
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

interface StoredWorld {
  id: string;
  name: string;
  subtitle: string | null;
  description: string;
  theme: WorldTheme;
  startLevel: number;
  endLevel: number;
  badgeLabel: string | null;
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
  createdAt: Date;
  updatedAt: Date;
}

interface StoredTopic {
  id: string;
  name: string;
  slug: string;
  description: string | null;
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
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredProblemTopic {
  problemId: string;
  topicId: string;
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
  changeNote: string | null;
  createdById: string | null;
  publishedById: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredRevisionProblem {
  id: string;
  revisionId: string;
  problemId: string;
  slotOrder: number;
  createdAt: Date;
}

interface StoredImportBatch {
  id: string;
  uploadedById: string | null;
  fileName: string;
  format: ImportSourceFormat;
  status: ImportBatchStatus;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  importedCount: number;
  skippedCount: number;
  warningCount: number;
  previewJson: unknown;
  errorReportJson: unknown;
  createdAt: Date;
  committedAt: Date | null;
}

interface StoredAuditLog {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata: unknown;
  createdAt: Date;
}

function createPhase3PrismaStub() {
  const users: StoredUser[] = [];
  const sessions: StoredSession[] = [];
  const worlds: StoredWorld[] = [];
  const levels: StoredLevel[] = [];
  const topics: StoredTopic[] = [];
  const problems: StoredProblem[] = [];
  const problemTopics: StoredProblemTopic[] = [];
  const revisions: StoredRevision[] = [];
  const revisionSlots: StoredRevisionProblem[] = [];
  const importBatches: StoredImportBatch[] = [];
  const auditLogs: StoredAuditLog[] = [];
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

  const hydrateRevision = (rev: StoredRevision | undefined | null) => {
    if (!rev) return null;
    const lvl = levels.find((l) => l.id === rev.levelId)!;
    const publishedFor = lvl.publishedRevisionId === rev.id ? { id: lvl.id } : null;
    const draftFor = lvl.draftRevisionId === rev.id ? { id: lvl.id } : null;
    const createdBy = users.find((u) => u.id === rev.createdById) ?? null;
    const publishedBy = users.find((u) => u.id === rev.publishedById) ?? null;
    const slots = revisionSlots
      .filter((s) => s.revisionId === rev.id)
      .sort((a, b) => a.slotOrder - b.slotOrder)
      .map((slot) => ({
        ...slot,
        problem: hydrateProblem(problems.find((p) => p.id === slot.problemId)!),
      }));

    return {
      ...rev,
      level: { levelNumber: lvl.levelNumber },
      publishedFor,
      draftFor,
      createdBy: createdBy ? { id: createdBy.id, username: createdBy.username } : null,
      publishedBy: publishedBy ? { id: publishedBy.id, username: publishedBy.username } : null,
      slots,
    };
  };

  const hydrateProblem = (problem: StoredProblem) => {
    const pTopics = problemTopics
      .filter((pt) => pt.problemId === problem.id)
      .map((pt) => ({
        problemId: pt.problemId,
        topicId: pt.topicId,
        topic: topics.find((t) => t.id === pt.topicId)!,
      }));

    const rSlots = revisionSlots
      .filter((s) => s.problemId === problem.id)
      .map((slot) => {
        const rev = revisions.find((r) => r.id === slot.revisionId)!;
        const lvl = levels.find((l) => l.id === rev.levelId)!;
        return {
          ...slot,
          revision: {
            ...rev,
            level: { levelNumber: lvl.levelNumber },
            publishedFor: lvl.publishedRevisionId === rev.id ? { id: lvl.id } : null,
            draftFor: lvl.draftRevisionId === rev.id ? { id: lvl.id } : null,
          },
        };
      });

    return {
      ...problem,
      topics: pTopics,
      revisionSlots: rSlots,
    };
  };

  const matchesProblemWhere = (
    p: StoredProblem,
    where: Record<string, unknown> | undefined,
  ): boolean => {
    if (!where) return true;
    if (where.isActive !== undefined && p.isActive !== where.isActive) return false;
    if (where.platform !== undefined && p.platform !== where.platform) return false;
    if (where.difficulty !== undefined && p.difficulty !== where.difficulty) return false;
    if (Array.isArray(where.OR)) {
      const matched = where.OR.some((clause: Record<string, Record<string, string>>) => {
        if (clause.title?.contains) {
          return p.title.toLowerCase().includes(clause.title.contains.toLowerCase());
        }
        if (clause.externalProblemKey?.contains) {
          return p.externalProblemKey
            .toLowerCase()
            .includes(clause.externalProblemKey.contains.toLowerCase());
        }
        return false;
      });
      if (!matched) return false;
    }
    const topicsFilter = where.topics as
      | { some?: { topic?: { OR?: Array<{ slug?: string; name?: { equals?: string } }> } } }
      | undefined;
    if (topicsFilter?.some?.topic?.OR) {
      const assignedTopicIds = problemTopics
        .filter((pt) => pt.problemId === p.id)
        .map((pt) => pt.topicId);
      const assignedTopics = topics.filter((t) => assignedTopicIds.includes(t.id));
      const matchedTopic = topicsFilter.some.topic.OR.some((cond) =>
        assignedTopics.some(
          (t) =>
            (cond.slug && t.slug === cond.slug) ||
            (cond.name?.equals && t.name.toLowerCase() === cond.name.equals.toLowerCase()),
        ),
      );
      if (!matchedTopic) return false;
    }
    const revSlotsFilter = where.revisionSlots as { none?: unknown } | undefined;
    if (revSlotsFilter?.none !== undefined) {
      const activeAssigned = revisionSlots.some((slot) => {
        if (slot.problemId !== p.id) return false;
        const rev = revisions.find((r) => r.id === slot.revisionId);
        if (!rev) return false;
        const lvl = levels.find((l) => l.id === rev.levelId);
        return Boolean(
          lvl && (lvl.publishedRevisionId === rev.id || lvl.draftRevisionId === rev.id),
        );
      });
      if (activeAssigned) return false;
    }
    return true;
  };

  const delegates = {
    reset: () => {
      users.length = 0;
      sessions.length = 0;
      worlds.length = 0;
      levels.length = 0;
      topics.length = 0;
      problems.length = 0;
      problemTopics.length = 0;
      revisions.length = 0;
      revisionSlots.length = 0;
      importBatches.length = 0;
      auditLogs.length = 0;
      levelProgress.length = 0;
      problemCompletions.length = 0;
      seq = 0;

      const now = new Date();
      worlds.push({
        id: 'world-1',
        name: 'Beginner Valley',
        subtitle: 'Foundations & Arrays',
        description: 'Warm up with core fundamentals.',
        theme: WorldTheme.VALLEY,
        startLevel: 1,
        endLevel: 20,
        badgeLabel: 'Foundations',
        createdAt: now,
        updatedAt: now,
      });

      levels.push(
        {
          id: 'level-1',
          levelNumber: 1,
          worldId: 'world-1',
          title: 'Pebble Crossing',
          description: null,
          difficulty: Difficulty.EASY,
          isMilestone: false,
          xpReward: 200,
          focusTopic: 'Arrays',
          isPublished: false,
          publishedRevisionId: null,
          draftRevisionId: null,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'level-2',
          levelNumber: 2,
          worldId: 'world-1',
          title: 'Stream Hoppers',
          description: null,
          difficulty: Difficulty.EASY,
          isMilestone: false,
          xpReward: 200,
          focusTopic: 'Hashing',
          isPublished: false,
          publishedRevisionId: null,
          draftRevisionId: null,
          createdAt: now,
          updatedAt: now,
        },
      );
    },
    seedUser: async (input: {
      username: string;
      email: string;
      password: string;
      role: UserRole;
    }) => {
      const now = new Date();
      const passwordHash = await argon2.hash(input.password, {
        type: argon2.argon2id,
        memoryCost: 16384,
        timeCost: 2,
        parallelism: 1,
      });
      const user: StoredUser = {
        id: nextId('user'),
        username: input.username,
        displayName: input.username,
        email: input.email.toLowerCase(),
        passwordHash,
        role: input.role,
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
        status: LevelStatus.CURRENT,
        stars: 0,
        completedAt: null,
        updatedAt: now,
      });
      return user;
    },
    getStoredAuditLogs: () => auditLogs,
    getStoredLevelProgress: () => levelProgress,
    getStoredCompletions: () => problemCompletions,
    seedCompletion: (userId: string, problemId: string) => {
      problemCompletions.push({
        id: nextId('comp'),
        userId,
        problemId,
        levelRevisionProblemId: null,
        verified: true,
        solvedAt: new Date(),
      });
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
        users.find((u) => {
          if (where.isDemo !== undefined && u.isDemo !== where.isDemo) return false;
          if (!where.OR) return true;
          return where.OR.some(
            (c) => (c.email && u.email === c.email) || (c.username && u.username === c.username),
          );
        }) ?? null,
      create: async ({ data }: { data: Partial<StoredUser> & { username: string } }) => {
        const now = new Date();
        const row: StoredUser = {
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
        users.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredUser> }) => {
        const user = users.find((u) => u.id === where.id);
        if (!user) throw new Error('User not found');
        Object.assign(user, data, { updatedAt: new Date() });
        return user;
      },
    },
    userSession: {
      create: async ({
        data,
      }: {
        data: { id: string; userId: string; refreshTokenHash: string; expiresAt: Date };
      }) => {
        const now = new Date();
        const row: StoredSession = { ...data, createdAt: now, lastUsedAt: now, revokedAt: null };
        sessions.push(row);
        return row;
      },
      findUnique: async ({ where }: { where: { id: string } }) =>
        sessions.find((s) => s.id === where.id) ?? null,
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
        where: { userId?: string; revokedAt?: null };
        data: Partial<StoredSession>;
      }) => {
        let count = 0;
        for (const s of sessions) {
          if (where.userId && s.userId !== where.userId) continue;
          if (where.revokedAt === null && s.revokedAt !== null) continue;
          Object.assign(s, data);
          count += 1;
        }
        return { count };
      },
    },
    world: {
      findMany: async () => worlds,
    },
    level: {
      count: async ({
        where,
      }: {
        where?: { isPublished?: boolean; draftRevisionId?: { not?: null } };
      } = {}) =>
        levels.filter((l) => {
          if (where?.isPublished !== undefined && l.isPublished !== where.isPublished) return false;
          if (where?.draftRevisionId?.not === null && l.draftRevisionId === null) return false;
          return true;
        }).length,
      findUnique: async ({ where }: { where: { id?: string; levelNumber?: number } }) => {
        const row = levels.find(
          (l) =>
            (where.id && l.id === where.id) ||
            (where.levelNumber !== undefined && l.levelNumber === where.levelNumber),
        );
        if (!row) return null;
        return {
          ...row,
          world: { id: row.worldId, name: worlds.find((w) => w.id === row.worldId)!.name },
          publishedRevision: hydrateRevision(
            revisions.find((r) => r.id === row.publishedRevisionId),
          ),
          draftRevision: hydrateRevision(revisions.find((r) => r.id === row.draftRevisionId)),
        };
      },
      findFirst: async ({
        where,
      }: {
        where: { id?: string; OR?: Array<{ id?: string; levelNumber?: number }> };
      }) => {
        const row = levels.find((l) => {
          if (where.id && l.id === where.id) return true;
          if (where.OR) {
            return where.OR.some(
              (c) =>
                (c.id && l.id === c.id) ||
                (c.levelNumber !== undefined && l.levelNumber === c.levelNumber),
            );
          }
          return false;
        });
        if (!row) return null;
        const levelRevs = revisions
          .filter((r) => r.levelId === row.id)
          .sort((a, b) => b.revisionNumber - a.revisionNumber)
          .map((r) => hydrateRevision(r)!);
        return {
          ...row,
          world: { id: row.worldId, name: worlds.find((w) => w.id === row.worldId)!.name },
          publishedRevision: hydrateRevision(
            revisions.find((r) => r.id === row.publishedRevisionId),
          ),
          draftRevision: hydrateRevision(revisions.find((r) => r.id === row.draftRevisionId)),
          revisions: levelRevs,
        };
      },
      findMany: async ({
        where,
      }: {
        where?: { worldId?: string };
      } = {}) =>
        levels
          .filter((l) => (!where?.worldId ? true : l.worldId === where.worldId))
          .sort((a, b) => a.levelNumber - b.levelNumber)
          .map((row) => ({
            ...row,
            world: { name: worlds.find((w) => w.id === row.worldId)!.name },
            publishedRevision: hydrateRevision(
              revisions.find((r) => r.id === row.publishedRevisionId),
            ),
            draftRevision: hydrateRevision(revisions.find((r) => r.id === row.draftRevisionId)),
          })),
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredLevel> }) => {
        const lvl = levels.find((l) => l.id === where.id);
        if (!lvl) throw new Error('Level not found');
        Object.assign(lvl, data, { updatedAt: new Date() });
        return lvl;
      },
    },
    levelRevision: {
      create: async ({
        data,
      }: {
        data: Partial<StoredRevision> & {
          levelId: string;
          revisionNumber: number;
          title: string;
          difficulty: Difficulty;
        };
      }) => {
        const now = new Date();
        const rev: StoredRevision = {
          id: nextId('rev'),
          levelId: data.levelId,
          revisionNumber: data.revisionNumber,
          status: data.status ?? RevisionStatus.DRAFT,
          title: data.title,
          description: data.description ?? null,
          difficulty: data.difficulty,
          focusTopic: data.focusTopic ?? null,
          xpReward: data.xpReward ?? 200,
          isMilestone: data.isMilestone ?? false,
          changeNote: data.changeNote ?? null,
          createdById: data.createdById ?? null,
          publishedById: data.publishedById ?? null,
          publishedAt: data.publishedAt ?? null,
          createdAt: now,
          updatedAt: now,
        };
        revisions.push(rev);
        return rev;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredRevision> }) => {
        const rev = revisions.find((r) => r.id === where.id);
        if (!rev) throw new Error('Revision not found');
        Object.assign(rev, data, { updatedAt: new Date() });
        return rev;
      },
    },
    levelRevisionProblem: {
      findMany: async ({
        where,
      }: {
        where: { problemId?: { in: string[] }; revision?: { levelId?: { not: string } } };
      }) => {
        return revisionSlots
          .filter((slot) => {
            if (where.problemId?.in && !where.problemId.in.includes(slot.problemId)) return false;
            const rev = revisions.find((r) => r.id === slot.revisionId);
            if (!rev) return false;
            if (where.revision?.levelId?.not && rev.levelId === where.revision.levelId.not) {
              return false;
            }
            const lvl = levels.find((l) => l.id === rev.levelId);
            return Boolean(
              lvl && (lvl.publishedRevisionId === rev.id || lvl.draftRevisionId === rev.id),
            );
          })
          .map((slot) => {
            const rev = revisions.find((r) => r.id === slot.revisionId)!;
            const lvl = levels.find((l) => l.id === rev.levelId)!;
            return {
              ...slot,
              revision: { ...rev, level: { levelNumber: lvl.levelNumber } },
            };
          });
      },
      deleteMany: async ({ where }: { where: { revisionId: string } }) => {
        for (let i = revisionSlots.length - 1; i >= 0; i -= 1) {
          if (revisionSlots[i]!.revisionId === where.revisionId) {
            revisionSlots.splice(i, 1);
          }
        }
        return { count: 1 };
      },
      createMany: async ({
        data,
      }: {
        data: Array<{ revisionId: string; problemId: string; slotOrder: number }>;
      }) => {
        const now = new Date();
        for (const row of data) {
          revisionSlots.push({
            id: nextId('slot'),
            revisionId: row.revisionId,
            problemId: row.problemId,
            slotOrder: row.slotOrder,
            createdAt: now,
          });
        }
        return { count: data.length };
      },
    },
    topic: {
      count: async () => topics.length,
      findMany: async () =>
        [...topics]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((t) => ({
            ...t,
            _count: { problems: problemTopics.filter((pt) => pt.topicId === t.id).length },
          })),
      findUnique: async ({ where }: { where: { id?: string; slug?: string } }) =>
        topics.find(
          (t) => (where.id && t.id === where.id) || (where.slug && t.slug === where.slug),
        ) ?? null,
      findFirst: async ({
        where,
      }: {
        where: { id?: { not: string }; OR?: Array<{ slug?: string; name?: string }> };
      }) =>
        topics.find((t) => {
          if (where.id?.not && t.id === where.id.not) return false;
          if (!where.OR) return true;
          return where.OR.some(
            (c) => (c.slug && t.slug === c.slug) || (c.name && t.name === c.name),
          );
        }) ?? null,
      upsert: async ({
        where,
        create,
      }: {
        where: { slug: string };
        update: Record<string, unknown>;
        create: { name: string; slug: string; description?: string | null };
      }) => {
        const existing = topics.find((t) => t.slug === where.slug);
        if (existing) return existing;
        const now = new Date();
        const row: StoredTopic = {
          id: nextId('topic'),
          name: create.name,
          slug: create.slug,
          description: create.description ?? null,
          createdAt: now,
          updatedAt: now,
        };
        topics.push(row);
        return row;
      },
      create: async ({
        data,
      }: {
        data: { name: string; slug: string; description?: string | null };
      }) => {
        const now = new Date();
        const row: StoredTopic = {
          id: nextId('topic'),
          name: data.name,
          slug: data.slug,
          description: data.description ?? null,
          createdAt: now,
          updatedAt: now,
        };
        topics.push(row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredTopic> }) => {
        const t = topics.find((item) => item.id === where.id);
        if (!t) throw new Error('Topic not found');
        Object.assign(t, data, { updatedAt: new Date() });
        return {
          ...t,
          _count: { problems: problemTopics.filter((pt) => pt.topicId === t.id).length },
        };
      },
    },
    problemTopic: {
      deleteMany: async ({ where }: { where: { problemId: string } }) => {
        for (let i = problemTopics.length - 1; i >= 0; i -= 1) {
          if (problemTopics[i]!.problemId === where.problemId) {
            problemTopics.splice(i, 1);
          }
        }
        return { count: 1 };
      },
      createMany: async ({ data }: { data: StoredProblemTopic[] }) => {
        for (const item of data) {
          if (
            !problemTopics.some(
              (pt) => pt.problemId === item.problemId && pt.topicId === item.topicId,
            )
          ) {
            problemTopics.push(item);
          }
        }
        return { count: data.length };
      },
    },
    problem: {
      count: async ({
        where,
      }: {
        where?: Record<string, unknown>;
      } = {}) => problems.filter((p) => matchesProblemWhere(p, where)).length,
      findMany: async ({
        where,
        skip = 0,
        take,
      }: {
        where?: Record<string, unknown>;
        skip?: number;
        take?: number;
        select?: { platform?: boolean; externalProblemKey?: boolean };
      } = {}) => {
        const filtered = problems
          .filter((p) => matchesProblemWhere(p, where))
          .slice(skip, take !== undefined ? skip + take : undefined);
        return filtered.map(hydrateProblem);
      },
      findUnique: async ({
        where,
      }: {
        where: {
          id?: string;
          platform_externalProblemKey?: { platform: Platform; externalProblemKey: string };
        };
      }) => {
        const found = problems.find((p) => {
          if (where.id) return p.id === where.id;
          if (where.platform_externalProblemKey) {
            return (
              p.platform === where.platform_externalProblemKey.platform &&
              p.externalProblemKey === where.platform_externalProblemKey.externalProblemKey
            );
          }
          return false;
        });
        return found ? hydrateProblem(found) : null;
      },
      create: async ({
        data,
      }: {
        data: Partial<StoredProblem> & {
          platform: Platform;
          title: string;
          externalProblemKey: string;
          problemUrl: string;
          difficulty: Difficulty;
          topics?: { create?: Array<{ topicId: string }> };
        };
      }) => {
        const now = new Date();
        const row: StoredProblem = {
          id: nextId('prob'),
          platform: data.platform,
          title: data.title,
          externalProblemKey: data.externalProblemKey,
          problemUrl: data.problemUrl,
          difficulty: data.difficulty,
          platformRating: data.platformRating ?? null,
          description: data.description ?? null,
          isActive: data.isActive ?? true,
          createdAt: now,
          updatedAt: now,
        };
        problems.push(row);
        for (const tLink of data.topics?.create ?? []) {
          problemTopics.push({ problemId: row.id, topicId: tLink.topicId });
        }
        return hydrateProblem(row);
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<StoredProblem> }) => {
        const row = problems.find((p) => p.id === where.id);
        if (!row) throw new Error('Problem not found');
        Object.assign(row, data, { updatedAt: new Date() });
        return hydrateProblem(row);
      },
    },
    problemImportBatch: {
      create: async ({
        data,
      }: {
        data: Omit<
          StoredImportBatch,
          'id' | 'createdAt' | 'committedAt' | 'importedCount' | 'skippedCount'
        >;
      }) => {
        const batch: StoredImportBatch = {
          ...data,
          id: nextId('batch'),
          importedCount: 0,
          skippedCount: 0,
          createdAt: new Date(),
          committedAt: null,
        };
        importBatches.push(batch);
        return batch;
      },
      findUnique: async ({ where }: { where: { id: string } }) =>
        importBatches.find((b) => b.id === where.id) ?? null,
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<StoredImportBatch>;
      }) => {
        const batch = importBatches.find((b) => b.id === where.id);
        if (!batch) throw new Error('Batch not found');
        Object.assign(batch, data);
        return batch;
      },
    },
    adminAuditLog: {
      count: async ({ where }: { where?: { entityType?: string; action?: string } } = {}) =>
        auditLogs.filter((l) => {
          if (where?.entityType && l.entityType !== where.entityType) return false;
          if (where?.action && l.action !== where.action) return false;
          return true;
        }).length,
      findMany: async ({
        where,
        skip = 0,
        take = 25,
      }: {
        where?: { entityType?: string; action?: string };
        skip?: number;
        take?: number;
      } = {}) =>
        [...auditLogs]
          .reverse()
          .filter((l) => {
            if (where?.entityType && l.entityType !== where.entityType) return false;
            if (where?.action && l.action !== where.action) return false;
            return true;
          })
          .slice(skip, skip + take)
          .map((log) => {
            const actor = users.find((u) => u.id === log.actorId);
            return {
              ...log,
              actor: actor ? { id: actor.id, username: actor.username } : null,
            };
          }),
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
        const log: StoredAuditLog = {
          id: nextId('audit'),
          actorId: data.actorId,
          action: data.action,
          entityType: data.entityType,
          entityId: data.entityId,
          summary: data.summary,
          metadata: data.metadata ?? null,
          createdAt: new Date(),
        };
        auditLogs.push(log);
        return log;
      },
    },
    userLevelProgress: {
      findMany: async ({ where }: { where: { userId: string } }) =>
        levelProgress.filter((lp) => lp.userId === where.userId),
      count: async ({ where }: { where: { userId: string; status?: LevelStatus } }) =>
        levelProgress.filter(
          (lp) => lp.userId === where.userId && (!where.status || lp.status === where.status),
        ).length,
      create: async ({
        data,
      }: {
        data: { userId: string; levelId: string; status: LevelStatus; stars: number };
      }) => {
        const row = {
          id: nextId('ulp'),
          ...data,
          completedAt: null,
          updatedAt: new Date(),
        };
        levelProgress.push(row);
        return row;
      },
    },
    userProblemCompletion: {
      findMany: async ({
        where,
      }: {
        where: { userId: string; verificationStatus?: { not?: string } };
      }) =>
        problemCompletions.filter(
          (pc) =>
            pc.userId === where.userId &&
            (!where.verificationStatus?.not ||
              (pc.verificationStatus ?? 'PLATFORM_VERIFIED') !== where.verificationStatus.not),
        ),
      count: async ({
        where,
      }: {
        where: { userId: string; verificationStatus?: { not?: string } };
      }) =>
        problemCompletions.filter(
          (pc) =>
            pc.userId === where.userId &&
            (!where.verificationStatus?.not ||
              (pc.verificationStatus ?? 'PLATFORM_VERIFIED') !== where.verificationStatus.not),
        ).length,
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
    $queryRaw: async () => [{ '?column?': 1 }],
  };

  const prismaStub = {
    ...delegates,
    $transaction: async <T>(fn: (tx: typeof delegates) => Promise<T>): Promise<T> => fn(delegates),
  };

  prismaStub.reset();
  return prismaStub;
}

describe('Phase 3 Admin, Problem Catalog, Bulk Import & Level Revision Integration (HTTP)', () => {
  let app: INestApplication;
  const prismaStub = createPhase3PrismaStub();

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:5432/codecrush';
    process.env.JWT_ACCESS_SECRET = 'phase3-integration-access-secret-key-min-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase3-integration-refresh-secret-key-min-32-chars';
    process.env.JWT_ACCESS_TTL = '15m';
    process.env.JWT_REFRESH_TTL_DAYS = '7';
    process.env.AUTH_RATE_LIMIT_MAX = '200';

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

  afterAll(async () => {
    await app.close();
  });

  async function loginAs(identifier: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier, password })
      .expect(200);
    return res.body.accessToken as string;
  }

  it('enforces RBAC: rejects unauthenticated (401) & regular users (403), forces USER role on registration', async () => {
    await request(app.getHttpServer()).get('/api/v1/admin/dashboard').expect(401);

    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        username: 'player_one',
        email: 'player@codecrush.dev',
        password: 'StrongPassword1!',
        confirmPassword: 'StrongPassword1!',
      })
      .expect(201);

    expect(regRes.body.user.role).toBe('USER');

    const userToken = regRes.body.accessToken as string;
    await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(403);

    await prismaStub.seedUser({
      username: 'lead_admin',
      email: 'admin@codecrush.dev',
      password: 'AdminPassword1!',
      role: UserRole.ADMIN,
    });
    const adminToken = await loginAs('admin@codecrush.dev', 'AdminPassword1!');

    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(dashRes.body.totalLevels).toBe(2);
    expect(dashRes.body.publishedLevels).toBe(0);
  });

  it('creates, validates, rejects duplicate keys, edits, filters, exports safely, and archives problems', async () => {
    await prismaStub.seedUser({
      username: 'lead_admin',
      email: 'admin@codecrush.dev',
      password: 'AdminPassword1!',
      role: UserRole.ADMIN,
    });
    const adminToken = await loginAs('admin@codecrush.dev', 'AdminPassword1!');

    // Invalid platform URL host -> 400
    await request(app.getHttpServer())
      .post('/api/v1/admin/problems')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        platform: Platform.LEETCODE,
        title: 'Bad Host Problem',
        externalProblemKey: 'bad-host',
        problemUrl: 'https://evil.example/problems/bad-host',
        difficulty: Difficulty.EASY,
        topics: ['Arrays'],
      })
      .expect(400);

    // Create LeetCode + Codeforces problems (Codeforces key with = formula injection test on CSV export)
    const lcRes = await request(app.getHttpServer())
      .post('/api/v1/admin/problems')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        platform: Platform.LEETCODE,
        title: 'Two Sum',
        externalProblemKey: 'two-sum',
        problemUrl: 'https://leetcode.com/problems/two-sum/',
        difficulty: Difficulty.EASY,
        topics: ['Arrays', 'Hash Table'],
      })
      .expect(201);

    const cfRes = await request(app.getHttpServer())
      .post('/api/v1/admin/problems')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        platform: Platform.CODEFORCES,
        title: '=Watermelon',
        externalProblemKey: '4:a',
        problemUrl: 'https://codeforces.com/problemset/problem/4/A',
        difficulty: Difficulty.EASY,
        platformRating: 800,
        topics: ['Math'],
      })
      .expect(201);

    expect(cfRes.body.externalProblemKey).toBe('4:A');

    // Duplicate platform + externalProblemKey -> 409
    await request(app.getHttpServer())
      .post('/api/v1/admin/problems')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        platform: Platform.LEETCODE,
        title: 'Two Sum Duplicate',
        externalProblemKey: 'two-sum',
        problemUrl: 'https://leetcode.com/problems/two-sum/',
        difficulty: Difficulty.EASY,
        topics: ['Arrays'],
      })
      .expect(409);

    // Filter active problems publicly
    const filterRes = await request(app.getHttpServer())
      .get('/api/v1/problems?platform=CODEFORCES&topic=math')
      .expect(200);
    expect(filterRes.body.total).toBe(1);
    expect(filterRes.body.items[0].externalProblemKey).toBe('4:A');

    // Archive Two Sum; ensure public list omits it while admin sees archived record
    await request(app.getHttpServer())
      .post(`/api/v1/admin/problems/${lcRes.body.id}/archive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false })
      .expect(200);

    const publicAfterArchive = await request(app.getHttpServer())
      .get('/api/v1/problems')
      .expect(200);
    expect(publicAfterArchive.body.total).toBe(1);

    const adminArchived = await request(app.getHttpServer())
      .get('/api/v1/admin/problems?isActive=false')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminArchived.body.total).toBe(1);

    // Export CSV neutralizes leading = with '
    const exportRes = await request(app.getHttpServer())
      .get('/api/v1/admin/problems/export')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(exportRes.text).toContain('"\'=Watermelon"');
  });

  it('validates CSV/JSON bulk imports, handles duplicates & error reports without overwriting, and supports dry-run', async () => {
    await prismaStub.seedUser({
      username: 'lead_admin',
      email: 'admin@codecrush.dev',
      password: 'AdminPassword1!',
      role: UserRole.ADMIN,
    });
    const adminToken = await loginAs('admin@codecrush.dev', 'AdminPassword1!');

    // Existing catalog record to test non-overwrite duplicate handling
    await request(app.getHttpServer())
      .post('/api/v1/admin/problems')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        platform: Platform.LEETCODE,
        title: 'Two Sum Original',
        externalProblemKey: 'two-sum',
        problemUrl: 'https://leetcode.com/problems/two-sum/',
        difficulty: Difficulty.EASY,
        topics: ['Arrays'],
      })
      .expect(201);

    const csvPayload = [
      'platform,title,externalProblemKey,problemUrl,difficulty,topics,platformRating,description',
      'LEETCODE,Two Sum Attempted Overwrite,two-sum,https://leetcode.com/problems/two-sum/,EASY,Arrays,,Should skip',
      'LEETCODE,Valid Anagram,valid-anagram,https://leetcode.com/problems/valid-anagram/,EASY,Strings|Hash Table,,Great warmup',
      'LEETCODE,Valid Anagram Dup,valid-anagram,https://leetcode.com/problems/valid-anagram/,EASY,Strings,,Duplicate inside file',
      'CODEFORCES,Way Too Long Words,71:A,https://codeforces.com/problemset/problem/71/A,EASY,Strings,800,Basic string len',
      'CODEFORCES,Invalid URL Row,1:A,http://codeforces.com/problemset/problem/1/A,MEDIUM,Math,1000,Bad protocol',
    ].join('\n');

    const validateRes = await request(app.getHttpServer())
      .post('/api/v1/admin/imports/problems/validate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        format: ImportSourceFormat.CSV,
        fileName: 'batch-1.csv',
        content: csvPayload,
      })
      .expect(200);

    expect(validateRes.body.totalRows).toBe(5);
    expect(validateRes.body.validRows).toBe(2);
    expect(validateRes.body.invalidRows).toBe(1);
    expect(validateRes.body.duplicateRows).toBe(2);

    // Dry-run does NOT persist rows
    const dryRunRes = await request(app.getHttpServer())
      .post('/api/v1/admin/imports/problems/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ batchId: validateRes.body.batchId, dryRun: true })
      .expect(200);
    expect(dryRunRes.body.dryRun).toBe(true);
    expect(dryRunRes.body.importedCount).toBe(2);

    const beforeCommit = await request(app.getHttpServer()).get('/api/v1/problems').expect(200);
    expect(beforeCommit.body.total).toBe(1);

    // Real commit inserts only the 2 valid new rows and preserves Two Sum Original
    const commitRes = await request(app.getHttpServer())
      .post('/api/v1/admin/imports/problems/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ batchId: validateRes.body.batchId, dryRun: false })
      .expect(200);
    expect(commitRes.body.importedCount).toBe(2);
    expect(commitRes.body.skippedCount).toBe(3);

    const afterCommit = await request(app.getHttpServer()).get('/api/v1/problems').expect(200);
    expect(afterCommit.body.total).toBe(3);
    const twoSum = afterCommit.body.items.find(
      (p: { externalProblemKey: string }) => p.externalProblemKey === 'two-sum',
    );
    expect(twoSum.title).toBe('Two Sum Original');

    // Downloadable CSV error report works
    const reportRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/imports/${validateRes.body.batchId}/report?format=csv`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(reportRes.text).toContain('INVALID');
    expect(reportRes.text).toContain('DUPLICATE_EXISTING');
  });

  it('enforces 6-problem publish rule, hides drafts from players, publishes revisions, and preserves player history', async () => {
    const player = await prismaStub.seedUser({
      username: 'ada_player',
      email: 'ada@codecrush.dev',
      password: 'PlayerPassword1!',
      role: UserRole.USER,
    });
    await prismaStub.seedUser({
      username: 'lead_admin',
      email: 'admin@codecrush.dev',
      password: 'AdminPassword1!',
      role: UserRole.ADMIN,
    });

    const playerToken = await loginAs('ada@codecrush.dev', 'PlayerPassword1!');
    const adminToken = await loginAs('admin@codecrush.dev', 'AdminPassword1!');

    // Import 7 valid problems via JSON
    const jsonImport = Array.from({ length: 7 }, (_, i) => ({
      platform: i % 2 === 0 ? 'LEETCODE' : 'CODEFORCES',
      title: `Curated Challenge ${i + 1}`,
      externalProblemKey: i % 2 === 0 ? `curated-problem-${i + 1}` : `${100 + i}:A`,
      problemUrl:
        i % 2 === 0
          ? `https://leetcode.com/problems/curated-problem-${i + 1}/`
          : `https://codeforces.com/problemset/problem/${100 + i}/A`,
      difficulty: i === 5 ? 'HARD' : 'EASY',
      topics: i % 2 === 0 ? ['Arrays'] : ['Graphs'],
    }));

    const val = await request(app.getHttpServer())
      .post('/api/v1/admin/imports/problems/validate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        format: ImportSourceFormat.JSON,
        fileName: 'seven.json',
        content: JSON.stringify(jsonImport),
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/admin/imports/problems/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ batchId: val.body.batchId, dryRun: false })
      .expect(200);

    const catalogRes = await request(app.getHttpServer())
      .get('/api/v1/admin/problems?pageSize=20')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const problemIds = catalogRes.body.items.map((p: { id: string }) => p.id) as string[];
    expect(problemIds).toHaveLength(7);

    // Save draft with only 4 problems -> allowed as draft, MUST NOT leak publicly or publish!
    await request(app.getHttpServer())
      .put('/api/v1/admin/levels/level-1/draft')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Pebble Crossing Draft',
        difficulty: Difficulty.EASY,
        focusTopic: 'Arrays',
        problemIds: problemIds.slice(0, 4),
      })
      .expect(200);

    const publicWhileDraft = await request(app.getHttpServer()).get('/api/v1/levels/1').expect(200);
    expect(publicWhileDraft.body.isPublished).toBe(false);
    expect(publicWhileDraft.body.problems).toEqual([]);

    const progWhileDraft = await request(app.getHttpServer())
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    expect(progWhileDraft.body.levels[0].problems).toEqual([]);

    // Trying to publish 4-problem draft -> 400
    await request(app.getHttpServer())
      .post('/api/v1/admin/levels/level-1/publish')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmWarnings: true })
      .expect(400);

    // Save draft with 6 distinct active problems + publish v1
    const draft6Res = await request(app.getHttpServer())
      .put('/api/v1/admin/levels/level-1/draft')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Pebble Crossing v1',
        difficulty: Difficulty.EASY,
        focusTopic: 'Arrays & Hashing',
        problemIds: problemIds.slice(0, 6),
      })
      .expect(200);
    expect(
      draft6Res.body.warnings.some((w: { code: string }) => w.code === 'DIFFICULTY_SPIKE'),
    ).toBe(true);

    const pub1Res = await request(app.getHttpServer())
      .post('/api/v1/admin/levels/level-1/publish')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ changeNote: 'Initial 6-problem publish', confirmWarnings: true })
      .expect(200);
    expect(pub1Res.body.level.isPublished).toBe(true);
    expect(pub1Res.body.publishedRevision.revisionNumber).toBe(1);

    // Player now sees 6 published problems on /progression/me
    prismaStub.seedCompletion(player.id, problemIds[0]!);
    const progAfterPub1 = await request(app.getHttpServer())
      .get('/api/v1/progression/me')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    expect(progAfterPub1.body.levels[0].isPublished).toBe(true);
    expect(progAfterPub1.body.levels[0].problems).toHaveLength(6);

    // Edit draft v2 replacing slot 6 with 7th problem without affecting v1 live map
    await request(app.getHttpServer())
      .put('/api/v1/admin/levels/level-1/draft')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Pebble Crossing v2 Draft',
        difficulty: Difficulty.EASY,
        focusTopic: 'Arrays & Graphs',
        problemIds: [...problemIds.slice(0, 5), problemIds[6]!],
      })
      .expect(200);

    const publicDuringV2Draft = await request(app.getHttpServer())
      .get('/api/v1/levels/1')
      .expect(200);
    expect(publicDuringV2Draft.body.title).toBe('Pebble Crossing v1');

    // Publish v2 -> archives v1 and preserves UserLevelProgress & UserProblemCompletion!
    const pub2Res = await request(app.getHttpServer())
      .post('/api/v1/admin/levels/level-1/publish')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ changeNote: 'Swapped final slot', confirmWarnings: true })
      .expect(200);
    expect(pub2Res.body.publishedRevision.revisionNumber).toBe(2);
    expect(
      prismaStub.getStoredLevelProgress().filter((lp) => lp.userId === player.id),
    ).toHaveLength(1);
    expect(prismaStub.getStoredCompletions().filter((pc) => pc.userId === player.id)).toHaveLength(
      1,
    );

    const revHistory = await request(app.getHttpServer())
      .get('/api/v1/admin/levels/level-1/revisions')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(revHistory.body).toHaveLength(2);
    expect(revHistory.body.some((r: { status: string }) => r.status === 'ARCHIVED')).toBe(true);
  });
});
