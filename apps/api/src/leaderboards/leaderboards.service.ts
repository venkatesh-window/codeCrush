import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  CompletionVerificationStatus as PrismaVerificationStatus,
  LevelStatus as PrismaLevelStatus,
  ProfileVisibility as PrismaProfileVisibility,
} from '@prisma/client';
import {
  LeaderboardCategory,
  computeXPTierProgress,
  getIsoUtcWeekWindow,
  rankLeaderboardCandidates,
  type LeaderboardEntry,
  type LeaderboardResponse,
  type LeaderboardSelfRank,
  type PublicAchievementHighlight,
} from '@codecrush/shared';
import { GamificationRepository } from '../gamification/gamification.repository';
import { PrismaService } from '../prisma/prisma.service';
import { FriendsService } from '../social/friends.service';

const SNAPSHOT_MAX_AGE_MS = 60_000;

@Injectable()
export class LeaderboardsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(FriendsService) private readonly friendsService: FriendsService,
    @Inject(GamificationRepository) private readonly gamificationRepo: GamificationRepository,
  ) {}

  async getGlobalLeaderboard(
    viewerId: string,
    params: { metric?: LeaderboardCategory; page?: number; pageSize?: number } = {},
  ): Promise<LeaderboardResponse> {
    const category =
      params.metric &&
      params.metric !== LeaderboardCategory.FRIENDS &&
      params.metric !== LeaderboardCategory.WEEKLY_XP
        ? params.metric
        : LeaderboardCategory.GLOBAL_XP;

    return this.getProjectedLeaderboard(viewerId, category, {
      page: params.page,
      pageSize: params.pageSize,
    });
  }

  async getWeeklyLeaderboard(
    viewerId: string,
    params: { weekOffset?: number; page?: number; pageSize?: number } = {},
  ): Promise<LeaderboardResponse> {
    const offset = Math.max(-12, Math.min(0, Math.trunc(params.weekOffset ?? 0)));
    const refDate = new Date(Date.now() + offset * 7 * 24 * 60 * 60 * 1000);
    return this.getProjectedLeaderboard(viewerId, LeaderboardCategory.WEEKLY_XP, {
      page: params.page,
      pageSize: params.pageSize,
      referenceDate: refDate,
    });
  }

  async getFriendsLeaderboard(
    viewerId: string,
    params: { metric?: 'WEEKLY_XP' | 'GLOBAL_XP'; page?: number; pageSize?: number } = {},
  ): Promise<LeaderboardResponse> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 20));
    const metric =
      params.metric === 'GLOBAL_XP' ? LeaderboardCategory.GLOBAL_XP : LeaderboardCategory.WEEKLY_XP;

    const weekWindow = getIsoUtcWeekWindow(new Date());
    const [friendIds, blockedIds, config] = await Promise.all([
      this.friendsService.getAcceptedFriendIds(viewerId),
      this.friendsService.getBlockedUserIdsSet(viewerId),
      this.gamificationRepo.getOrInitConfig(),
    ]);

    const scopeIds = [viewerId, ...friendIds.filter((id) => !blockedIds.has(id))];
    const users = await this.prisma.user.findMany({
      where: {
        id: { in: scopeIds },
        isDemo: false,
        email: { not: null },
      },
      include: {
        userStreak: true,
        userAchievements: {
          where: { isUnlocked: true },
          include: { achievement: true },
          orderBy: { unlockedAt: 'desc' },
          take: 3,
        },
      },
    });

    const eligibleUsers = users.filter((u) => {
      if (u.id === viewerId) return u.showOnLeaderboard;
      return u.showOnLeaderboard && u.profileVisibility !== PrismaProfileVisibility.PRIVATE;
    });

    const metrics = await this.computeUserMetricRows(
      eligibleUsers.map((u) => u.id),
      weekWindow,
    );

    const candidates = eligibleUsers.map((u) => {
      const m = metrics.get(u.id)!;
      const score = metric === LeaderboardCategory.WEEKLY_XP ? m.weeklyXP : m.allTimeXP;
      const reachedAt =
        metric === LeaderboardCategory.WEEKLY_XP ? m.weeklyReachedAt : m.allTimeReachedAt;
      return {
        user: u,
        userId: u.id,
        score,
        totalXP: m.allTimeXP,
        weeklyXP: m.weeklyXP,
        completedLevels: m.completedLevels,
        problemsSolved: m.problemsSolved,
        totalStars: m.totalStars,
        currentStreak: m.currentStreak,
        longestStreak: m.longestStreak,
        scoreReachedAt: reachedAt,
      };
    });

    const ranked = rankLeaderboardCandidates(candidates);
    const total = ranked.length;
    const sliced = ranked.slice((page - 1) * pageSize, page * pageSize);

    const entries: LeaderboardEntry[] = sliced.map((r) =>
      this.mapCandidateToEntry(r, null, config.xpTiers, viewerId, metric),
    );
    const selfRanked = ranked.find((r) => r.userId === viewerId);
    const viewerRecord = users.find((u) => u.id === viewerId);

    return {
      category: LeaderboardCategory.FRIENDS,
      periodStart:
        metric === LeaderboardCategory.WEEKLY_XP ? weekWindow.weekStart.toISOString() : null,
      periodEnd: metric === LeaderboardCategory.WEEKLY_XP ? weekWindow.weekEnd.toISOString() : null,
      weekKey: metric === LeaderboardCategory.WEEKLY_XP ? weekWindow.weekKey : null,
      lastComputedAt: new Date().toISOString(),
      entries,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      currentUserRank: {
        category: LeaderboardCategory.FRIENDS,
        rank: selfRanked ? selfRanked.rank : null,
        score: selfRanked ? selfRanked.score : 0,
        totalEligible: total,
        isOptedOut: Boolean(viewerRecord && !viewerRecord.showOnLeaderboard),
        entry: selfRanked
          ? this.mapCandidateToEntry(selfRanked, null, config.xpTiers, viewerId, metric)
          : null,
      },
    };
  }

  async getMyLeaderboardRank(viewerId: string, rawCategory: string): Promise<LeaderboardSelfRank> {
    const allowed = Object.values(LeaderboardCategory) as string[];
    if (!allowed.includes(rawCategory)) {
      throw new BadRequestException(`Unsupported leaderboard category: ${rawCategory}`);
    }
    const category = rawCategory as LeaderboardCategory;
    if (category === LeaderboardCategory.FRIENDS) {
      const res = await this.getFriendsLeaderboard(viewerId, { page: 1, pageSize: 1 });
      return res.currentUserRank!;
    }
    const res = await this.getProjectedLeaderboard(viewerId, category, { page: 1, pageSize: 1 });
    return res.currentUserRank!;
  }

  async rebuildCategorySnapshot(
    category: LeaderboardCategory,
    referenceDate = new Date(),
  ): Promise<{
    snapshotKey: string;
    totalEligiblePlayers: number;
    lastComputedAt: string;
  }> {
    const weekWindow = getIsoUtcWeekWindow(referenceDate);
    const snapshotKey =
      category === LeaderboardCategory.WEEKLY_XP
        ? `${LeaderboardCategory.WEEKLY_XP}:${weekWindow.weekKey}`
        : category;

    await this.recomputeProjection(snapshotKey, category, weekWindow);
    const meta = await this.prisma.leaderboardMeta.findUnique({ where: { category: snapshotKey } });
    return {
      snapshotKey,
      totalEligiblePlayers: meta?.totalEligiblePlayers ?? 0,
      lastComputedAt: meta?.lastComputedAt?.toISOString() ?? new Date().toISOString(),
    };
  }

  async invalidateAllSnapshots(): Promise<void> {
    await this.prisma.leaderboardMeta.updateMany({ data: { isDirty: true } });
  }

  private async getProjectedLeaderboard(
    viewerId: string,
    category: LeaderboardCategory,
    options: { page?: number; pageSize?: number; referenceDate?: Date },
  ): Promise<LeaderboardResponse> {
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 20));
    const weekWindow = getIsoUtcWeekWindow(options.referenceDate ?? new Date());
    const snapshotKey =
      category === LeaderboardCategory.WEEKLY_XP
        ? `${LeaderboardCategory.WEEKLY_XP}:${weekWindow.weekKey}`
        : category;

    const meta = await this.prisma.leaderboardMeta.findUnique({
      where: { category: snapshotKey },
    });

    const isStale =
      !meta ||
      meta.isDirty ||
      !meta.lastComputedAt ||
      Date.now() - meta.lastComputedAt.getTime() > SNAPSHOT_MAX_AGE_MS;

    if (isStale) {
      await this.recomputeProjection(snapshotKey, category, weekWindow);
    }

    const [updatedMeta, blockedIds, config, selfUser] = await Promise.all([
      this.prisma.leaderboardMeta.findUnique({ where: { category: snapshotKey } }),
      this.friendsService.getBlockedUserIdsSet(viewerId),
      this.gamificationRepo.getOrInitConfig(),
      this.prisma.user.findUnique({
        where: { id: viewerId },
        select: { showOnLeaderboard: true },
      }),
    ]);

    const blockedList = [...blockedIds];
    const snapshotWhere = {
      category: snapshotKey,
      ...(blockedList.length > 0 ? { userId: { notIn: blockedList } } : {}),
    };

    const [total, snapshotRows, selfSnapshot] = await Promise.all([
      this.prisma.leaderboardSnapshot.count({ where: snapshotWhere }),
      this.prisma.leaderboardSnapshot.findMany({
        where: snapshotWhere,
        orderBy: { rank: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: {
            include: {
              userStreak: true,
              userAchievements: {
                where: { isUnlocked: true },
                include: { achievement: true },
                orderBy: { unlockedAt: 'desc' },
                take: 3,
              },
            },
          },
        },
      }),
      this.prisma.leaderboardSnapshot.findUnique({
        where: {
          category_userId: {
            category: snapshotKey,
            userId: viewerId,
          },
        },
        include: {
          user: {
            include: {
              userStreak: true,
              userAchievements: {
                where: { isUnlocked: true },
                include: { achievement: true },
                orderBy: { unlockedAt: 'desc' },
                take: 3,
              },
            },
          },
        },
      }),
    ]);

    const allRowUserIds = snapshotRows.map((r) => r.userId);
    if (selfSnapshot && !allRowUserIds.includes(selfSnapshot.userId)) {
      allRowUserIds.push(selfSnapshot.userId);
    }

    const extraStats = await this.computeUserMetricRows(allRowUserIds, weekWindow);

    const mapSnapshotRow = (row: (typeof snapshotRows)[number]): LeaderboardEntry => {
      const m = extraStats.get(row.userId);
      const tier = computeXPTierProgress(row.totalXP, config.xpTiers);
      const highlights: PublicAchievementHighlight[] = row.user.userAchievements.map((ua) => ({
        code: ua.achievement.code,
        name: ua.achievement.name,
        iconKey: ua.achievement.iconKey,
        unlockedAt: ua.unlockedAt ? ua.unlockedAt.toISOString() : null,
      }));
      const rankDelta =
        row.previousRank !== null && row.previousRank !== undefined
          ? row.previousRank - row.rank
          : null;

      return {
        rank: row.rank,
        previousRank: row.previousRank ?? null,
        rankDelta,
        userId: row.userId,
        username: row.user.username,
        displayName: row.user.displayName,
        avatar: row.user.avatar,
        avatarUrl: row.user.avatarUrl,
        score: row.score,
        scoreLabel: this.formatScoreLabel(category, row.score),
        totalXP: row.totalXP,
        weeklyXP:
          m?.weeklyXP ?? (category === LeaderboardCategory.WEEKLY_XP ? row.score : undefined),
        currentLevel: row.user.currentLevel,
        completedLevels: row.completedLevels,
        problemsSolved: row.problemsSolved,
        totalStars: m?.totalStars ?? 0,
        currentStreak: row.user.userStreak?.currentStreak ?? row.user.streakDays,
        longestStreak: row.user.userStreak?.longestStreak ?? row.user.streakDays,
        tierName: tier.currentTierName,
        achievementHighlights: highlights,
        isCurrentUser: row.userId === viewerId,
      };
    };

    const selfEntry = selfSnapshot ? mapSnapshotRow(selfSnapshot) : null;

    return {
      category,
      periodStart:
        category === LeaderboardCategory.WEEKLY_XP ? weekWindow.weekStart.toISOString() : null,
      periodEnd:
        category === LeaderboardCategory.WEEKLY_XP ? weekWindow.weekEnd.toISOString() : null,
      weekKey: category === LeaderboardCategory.WEEKLY_XP ? weekWindow.weekKey : null,
      lastComputedAt: updatedMeta?.lastComputedAt?.toISOString() ?? null,
      entries: snapshotRows.map(mapSnapshotRow),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      currentUserRank: {
        category,
        rank: selfEntry ? selfEntry.rank : null,
        score: selfEntry ? selfEntry.score : 0,
        totalEligible: total,
        isOptedOut: Boolean(selfUser && !selfUser.showOnLeaderboard),
        entry: selfEntry,
      },
    };
  }

  private async recomputeProjection(
    snapshotKey: string,
    category: LeaderboardCategory,
    weekWindow: { weekStart: Date; weekEnd: Date },
  ): Promise<void> {
    const eligibleUsers = await this.prisma.user.findMany({
      where: {
        isDemo: false,
        email: { not: null },
        showOnLeaderboard: true,
        profileVisibility: { not: PrismaProfileVisibility.PRIVATE },
      },
      select: {
        id: true,
        createdAt: true,
      },
    });

    const userIds = eligibleUsers.map((u) => u.id);
    const metrics = await this.computeUserMetricRows(userIds, weekWindow);

    const candidates = eligibleUsers
      .map((u) => {
        const m = metrics.get(u.id)!;
        let score = m.allTimeXP;
        let reachedAt = m.allTimeReachedAt ?? u.createdAt;
        switch (category) {
          case LeaderboardCategory.WEEKLY_XP:
            score = m.weeklyXP;
            reachedAt = m.weeklyReachedAt ?? u.createdAt;
            break;
          case LeaderboardCategory.PROBLEMS_SOLVED:
            score = m.problemsSolved;
            reachedAt = m.latestSolveAt ?? u.createdAt;
            break;
          case LeaderboardCategory.STARS:
            score = m.totalStars;
            break;
          case LeaderboardCategory.LONGEST_STREAK:
            score = m.longestStreak;
            break;
          case LeaderboardCategory.CURRENT_STREAK:
            score = m.currentStreak;
            break;
          case LeaderboardCategory.WORLD_COMPLETION:
            score = m.worldsCompleted;
            break;
          default:
            score = m.allTimeXP;
            break;
        }
        return {
          userId: u.id,
          score,
          totalXP: m.allTimeXP,
          completedLevels: m.completedLevels,
          problemsSolved: m.problemsSolved,
          scoreReachedAt: reachedAt,
        };
      })
      .filter((c) => {
        // Weekly leaderboard only lists players with positive net activity in the active week unless 0
        if (category === LeaderboardCategory.WEEKLY_XP) return c.score > 0;
        return true;
      });

    const ranked = rankLeaderboardCandidates(candidates);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const rawCapable = tx as unknown as {
        $executeRaw?: (strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown>;
      };
      if (typeof rawCapable.$executeRaw === 'function') {
        await rawCapable.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`leaderboard:${snapshotKey}`}))`;
      }

      const existingRows = await tx.leaderboardSnapshot.findMany({
        where: { category: snapshotKey },
        select: { userId: true, rank: true },
      });
      const prevRankByUser = new Map(existingRows.map((r) => [r.userId, r.rank]));

      await tx.leaderboardSnapshot.deleteMany({
        where: { category: snapshotKey },
      });

      if (ranked.length > 0) {
        await tx.leaderboardSnapshot.createMany({
          data: ranked.map((r) => ({
            category: snapshotKey,
            userId: r.userId,
            score: r.score,
            totalXP: r.totalXP,
            completedLevels: r.completedLevels,
            problemsSolved: r.problemsSolved,
            scoreReachedAt: r.scoreReachedAt,
            rank: r.rank,
            previousRank: prevRankByUser.get(r.userId) ?? null,
          })),
        });
      }

      await tx.leaderboardMeta.upsert({
        where: { category: snapshotKey },
        update: {
          isDirty: false,
          lastComputedAt: now,
          totalEligiblePlayers: ranked.length,
        },
        create: {
          category: snapshotKey,
          isDirty: false,
          lastComputedAt: now,
          totalEligiblePlayers: ranked.length,
        },
      });
    });
  }

  private async computeUserMetricRows(
    userIds: string[],
    weekWindow: { weekStart: Date; weekEnd: Date },
  ): Promise<
    Map<
      string,
      {
        allTimeXP: number;
        weeklyXP: number;
        completedLevels: number;
        problemsSolved: number;
        totalStars: number;
        currentStreak: number;
        longestStreak: number;
        worldsCompleted: number;
        allTimeReachedAt: Date;
        weeklyReachedAt: Date;
        latestSolveAt: Date;
      }
    >
  > {
    const result = new Map<
      string,
      {
        allTimeXP: number;
        weeklyXP: number;
        completedLevels: number;
        problemsSolved: number;
        totalStars: number;
        currentStreak: number;
        longestStreak: number;
        worldsCompleted: number;
        allTimeReachedAt: Date;
        weeklyReachedAt: Date;
        latestSolveAt: Date;
      }
    >();

    if (userIds.length === 0) return result;

    const epoch = new Date('1970-01-01T00:00:00.000Z');
    for (const id of userIds) {
      result.set(id, {
        allTimeXP: 0,
        weeklyXP: 0,
        completedLevels: 0,
        problemsSolved: 0,
        totalStars: 0,
        currentStreak: 0,
        longestStreak: 0,
        worldsCompleted: 0,
        allTimeReachedAt: epoch,
        weeklyReachedAt: epoch,
        latestSolveAt: epoch,
      });
    }

    const xpTxDelegate = this.prisma.xPTransaction as unknown as {
      findMany: PrismaService['xPTransaction']['findMany'];
      groupBy?: (args: unknown) => Promise<
        Array<{
          userId: string;
          _sum: { amount: number | null };
          _max: { createdAt: Date | null };
        }>
      >;
    };
    const completionDelegate = this.prisma.userProblemCompletion as unknown as {
      findMany: PrismaService['userProblemCompletion']['findMany'];
      groupBy?: (args: unknown) => Promise<
        Array<{
          userId: string;
          _count: { _all: number };
          _max: { solvedAt: Date | null };
        }>
      >;
    };

    const useDbGroupBy =
      typeof xpTxDelegate.groupBy === 'function' &&
      typeof completionDelegate.groupBy === 'function';

    if (useDbGroupBy && xpTxDelegate.groupBy && completionDelegate.groupBy) {
      const [
        allTimeGroups,
        allTimePosMaxGroups,
        weeklyGroups,
        weeklyPosMaxGroups,
        levelProgRows,
        completionGroups,
        streakRows,
        worlds,
        levels,
      ] = await Promise.all([
        xpTxDelegate.groupBy({
          by: ['userId'],
          where: { userId: { in: userIds } },
          _sum: { amount: true },
        }),
        xpTxDelegate.groupBy({
          by: ['userId'],
          where: { userId: { in: userIds }, amount: { gt: 0 } },
          _max: { createdAt: true },
        }),
        xpTxDelegate.groupBy({
          by: ['userId'],
          where: {
            userId: { in: userIds },
            createdAt: { gte: weekWindow.weekStart, lte: weekWindow.weekEnd },
          },
          _sum: { amount: true },
        }),
        xpTxDelegate.groupBy({
          by: ['userId'],
          where: {
            userId: { in: userIds },
            amount: { gt: 0 },
            createdAt: { gte: weekWindow.weekStart, lte: weekWindow.weekEnd },
          },
          _max: { createdAt: true },
        }),
        this.prisma.userLevelProgress.findMany({
          where: { userId: { in: userIds } },
          select: { userId: true, levelId: true, status: true, stars: true },
        }),
        completionDelegate.groupBy({
          by: ['userId'],
          where: {
            userId: { in: userIds },
            verificationStatus: { not: PrismaVerificationStatus.REJECTED },
          },
          _count: { _all: true },
          _max: { solvedAt: true },
        }),
        this.prisma.userStreak.findMany({
          where: { userId: { in: userIds } },
          select: { userId: true, currentStreak: true, longestStreak: true },
        }),
        this.prisma.world.findMany({ orderBy: { startLevel: 'asc' } }),
        this.prisma.level.findMany({ select: { id: true, worldId: true } }),
      ]);

      for (const row of allTimeGroups) {
        const m = result.get(row.userId);
        if (m) m.allTimeXP = Math.max(0, row._sum.amount ?? 0);
      }
      for (const row of allTimePosMaxGroups) {
        const m = result.get(row.userId);
        if (m && row._max.createdAt && row._max.createdAt > m.allTimeReachedAt) {
          m.allTimeReachedAt = row._max.createdAt;
        }
      }
      for (const row of weeklyGroups) {
        const m = result.get(row.userId);
        if (m) m.weeklyXP = Math.max(0, row._sum.amount ?? 0);
      }
      for (const row of weeklyPosMaxGroups) {
        const m = result.get(row.userId);
        if (m && row._max.createdAt && row._max.createdAt > m.weeklyReachedAt) {
          m.weeklyReachedAt = row._max.createdAt;
        }
      }

      const completedLevelsByUser = new Map<string, Set<string>>();
      for (const lp of levelProgRows) {
        const m = result.get(lp.userId);
        if (!m) continue;
        m.totalStars += lp.stars;
        if (lp.status === PrismaLevelStatus.COMPLETED) {
          m.completedLevels += 1;
          let set = completedLevelsByUser.get(lp.userId);
          if (!set) {
            set = new Set<string>();
            completedLevelsByUser.set(lp.userId, set);
          }
          set.add(lp.levelId);
        }
      }

      for (const [uid, completedSet] of completedLevelsByUser.entries()) {
        const m = result.get(uid);
        if (!m) continue;
        let worldsCount = 0;
        for (const world of worlds) {
          const wLevels = levels.filter((lv) => lv.worldId === world.id);
          const expected = world.endLevel - world.startLevel + 1;
          if (wLevels.length >= expected && wLevels.every((lv) => completedSet.has(lv.id))) {
            worldsCount += 1;
          }
        }
        m.worldsCompleted = worldsCount;
      }

      for (const comp of completionGroups) {
        const m = result.get(comp.userId);
        if (!m) continue;
        m.problemsSolved = comp._count._all;
        if (comp._max.solvedAt && comp._max.solvedAt > m.latestSolveAt) {
          m.latestSolveAt = comp._max.solvedAt;
        }
      }

      for (const st of streakRows) {
        const m = result.get(st.userId);
        if (!m) continue;
        m.currentStreak = st.currentStreak;
        m.longestStreak = st.longestStreak;
      }

      return result;
    }

    const [txRows, levelProgRows, completionRows, streakRows, worlds, levels] = await Promise.all([
      this.prisma.xPTransaction.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, amount: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.userLevelProgress.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, levelId: true, status: true, stars: true },
      }),
      this.prisma.userProblemCompletion.findMany({
        where: {
          userId: { in: userIds },
          verificationStatus: { not: PrismaVerificationStatus.REJECTED },
        },
        select: { userId: true, solvedAt: true },
      }),
      this.prisma.userStreak.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, currentStreak: true, longestStreak: true },
      }),
      this.prisma.world.findMany({ orderBy: { startLevel: 'asc' } }),
      this.prisma.level.findMany({ select: { id: true, worldId: true } }),
    ]);

    for (const row of txRows) {
      const m = result.get(row.userId);
      if (!m) continue;
      m.allTimeXP += row.amount;
      if (row.amount > 0 && row.createdAt > m.allTimeReachedAt) {
        m.allTimeReachedAt = row.createdAt;
      }
      if (row.createdAt >= weekWindow.weekStart && row.createdAt <= weekWindow.weekEnd) {
        m.weeklyXP += row.amount;
        if (row.amount > 0 && row.createdAt > m.weeklyReachedAt) {
          m.weeklyReachedAt = row.createdAt;
        }
      }
    }

    for (const entry of result.values()) {
      entry.allTimeXP = Math.max(0, entry.allTimeXP);
      entry.weeklyXP = Math.max(0, entry.weeklyXP);
    }

    const completedLevelsByUser = new Map<string, Set<string>>();
    for (const lp of levelProgRows) {
      const m = result.get(lp.userId);
      if (!m) continue;
      m.totalStars += lp.stars;
      if (lp.status === PrismaLevelStatus.COMPLETED) {
        m.completedLevels += 1;
        let set = completedLevelsByUser.get(lp.userId);
        if (!set) {
          set = new Set<string>();
          completedLevelsByUser.set(lp.userId, set);
        }
        set.add(lp.levelId);
      }
    }

    for (const [uid, completedSet] of completedLevelsByUser.entries()) {
      const m = result.get(uid);
      if (!m) continue;
      let worldsCount = 0;
      for (const world of worlds) {
        const wLevels = levels.filter((lv) => lv.worldId === world.id);
        const expected = world.endLevel - world.startLevel + 1;
        if (wLevels.length >= expected && wLevels.every((lv) => completedSet.has(lv.id))) {
          worldsCount += 1;
        }
      }
      m.worldsCompleted = worldsCount;
    }

    for (const comp of completionRows) {
      const m = result.get(comp.userId);
      if (!m) continue;
      m.problemsSolved += 1;
      if (comp.solvedAt > m.latestSolveAt) {
        m.latestSolveAt = comp.solvedAt;
      }
    }

    for (const st of streakRows) {
      const m = result.get(st.userId);
      if (!m) continue;
      m.currentStreak = st.currentStreak;
      m.longestStreak = st.longestStreak;
    }

    return result;
  }

  private mapCandidateToEntry(
    r: {
      user: {
        username: string;
        displayName: string | null;
        avatar: string;
        avatarUrl: string | null;
        currentLevel: number;
        userAchievements: Array<{
          unlockedAt: Date | null;
          achievement: { code: string; name: string; iconKey: string };
        }>;
      };
      userId: string;
      score: number;
      totalXP: number;
      weeklyXP?: number;
      completedLevels: number;
      problemsSolved: number;
      totalStars: number;
      currentStreak: number;
      longestStreak: number;
      rank: number;
    },
    previousRank: number | null,
    xpTiers: Parameters<typeof computeXPTierProgress>[1],
    viewerId: string,
    metric: LeaderboardCategory,
  ): LeaderboardEntry {
    const tier = computeXPTierProgress(r.totalXP, xpTiers);
    return {
      rank: r.rank,
      previousRank,
      rankDelta: previousRank !== null ? previousRank - r.rank : null,
      userId: r.userId,
      username: r.user.username,
      displayName: r.user.displayName,
      avatar: r.user.avatar,
      avatarUrl: r.user.avatarUrl,
      score: r.score,
      scoreLabel: this.formatScoreLabel(metric, r.score),
      totalXP: r.totalXP,
      weeklyXP: r.weeklyXP,
      currentLevel: r.user.currentLevel,
      completedLevels: r.completedLevels,
      problemsSolved: r.problemsSolved,
      totalStars: r.totalStars,
      currentStreak: r.currentStreak,
      longestStreak: r.longestStreak,
      tierName: tier.currentTierName,
      achievementHighlights: r.user.userAchievements.map((ua) => ({
        code: ua.achievement.code,
        name: ua.achievement.name,
        iconKey: ua.achievement.iconKey,
        unlockedAt: ua.unlockedAt ? ua.unlockedAt.toISOString() : null,
      })),
      isCurrentUser: r.userId === viewerId,
    };
  }

  private formatScoreLabel(category: LeaderboardCategory, score: number): string {
    switch (category) {
      case LeaderboardCategory.WEEKLY_XP:
      case LeaderboardCategory.GLOBAL_XP:
        return `${score} XP`;
      case LeaderboardCategory.PROBLEMS_SOLVED:
        return `${score} solved`;
      case LeaderboardCategory.STARS:
        return `${score} stars`;
      case LeaderboardCategory.LONGEST_STREAK:
      case LeaderboardCategory.CURRENT_STREAK:
        return `${score} days`;
      case LeaderboardCategory.WORLD_COMPLETION:
        return `${score} worlds`;
      default:
        return String(score);
    }
  }
}
