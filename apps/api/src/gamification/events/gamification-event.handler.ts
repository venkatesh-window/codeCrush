import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CompletionVerificationStatus as PrismaVerificationStatus,
  LevelStatus as PrismaLevelStatus,
  XPTransactionType as PrismaXPTransactionType,
  type Prisma,
} from '@prisma/client';
import {
  SocialActivityType,
  computeXPTierProgress,
  getLocalDateString,
  normalizeTimeZone,
} from '@codecrush/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AchievementsService } from '../achievements/achievements.service';
import { GamificationRepository } from '../gamification.repository';
import type { PrismaDbClient } from '../gamification.types';
import { LevelUnlockService } from '../progression/level-unlock.service';
import { ActivityService } from '../streaks/activity.service';
import { StreaksService } from '../streaks/streaks.service';
import { RewardLedgerService } from '../xp/reward-ledger.service';
import { XPService } from '../xp/xp.service';

export interface GamificationProcessingOutcome {
  processed: boolean;
  xpAwarded: number;
  currentStreak: number;
  completedLevelsCount: number;
  currentLevel: number;
  unlockedLevelNumbers: number[];
  unlockedAchievements: Array<{ code: string; name: string; rewardXP: number }>;
}

@Injectable()
export class GamificationEventHandler {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(GamificationRepository) private readonly repository: GamificationRepository,
    @Inject(RewardLedgerService) private readonly rewardLedger: RewardLedgerService,
    @Inject(XPService) private readonly xpService: XPService,
    @Inject(ActivityService) private readonly activityService: ActivityService,
    @Inject(StreaksService) private readonly streaksService: StreaksService,
    @Inject(LevelUnlockService) private readonly levelUnlockService: LevelUnlockService,
    @Inject(AchievementsService) private readonly achievementsService: AchievementsService,
  ) {}

  async handleEligibleCompletionInTx(
    tx: PrismaDbClient,
    completionId: string,
    now = new Date(),
  ): Promise<GamificationProcessingOutcome> {
    const completion = await tx.userProblemCompletion.findUnique({
      where: { id: completionId },
      include: {
        user: {
          select: {
            id: true,
            isDemo: true,
            email: true,
            timezone: true,
          },
        },
        problem: {
          select: {
            id: true,
            title: true,
            difficulty: true,
            externalProblemKey: true,
          },
        },
      },
    });

    if (
      !completion ||
      !completion.user ||
      completion.user.isDemo ||
      !completion.user.email ||
      completion.verificationStatus === PrismaVerificationStatus.REJECTED
    ) {
      return {
        processed: false,
        xpAwarded: 0,
        currentStreak: 0,
        completedLevelsCount: 0,
        currentLevel: 1,
        unlockedLevelNumbers: [],
        unlockedAchievements: [],
      };
    }

    if (completion.levelId && completion.levelRevisionId) {
      const level = await tx.level.findUnique({
        where: { id: completion.levelId },
        select: {
          id: true,
          isPublished: true,
          publishedRevisionId: true,
        },
      });
      if (
        !level ||
        !level.isPublished ||
        level.publishedRevisionId !== completion.levelRevisionId
      ) {
        return {
          processed: false,
          xpAwarded: 0,
          currentStreak: 0,
          completedLevelsCount: 0,
          currentLevel: 1,
          unlockedLevelNumbers: [],
          unlockedAchievements: [],
        };
      }

      const assignedSlot = await tx.levelRevisionProblem.findFirst({
        where: {
          revisionId: completion.levelRevisionId,
          problemId: completion.problemId,
        },
        select: { id: true },
      });
      if (!assignedSlot) {
        return {
          processed: false,
          xpAwarded: 0,
          currentStreak: 0,
          completedLevelsCount: 0,
          currentLevel: 1,
          unlockedLevelNumbers: [],
          unlockedAchievements: [],
        };
      }
    }

    const config = await this.repository.getOrInitConfig(tx);
    const timezone = normalizeTimeZone(completion.user.timezone);
    const activityDate = getLocalDateString(completion.solvedAt, timezone);

    let totalBatchXP = 0;

    // 1. Problem completion XP (one initial reward per user and problem).
    const problemXP = this.xpService.getProblemXPForDifficulty(
      config,
      completion.problem.difficulty,
    );
    const problemRes = await this.rewardLedger.appendTransaction(tx, {
      userId: completion.userId,
      amount: problemXP,
      transactionType: PrismaXPTransactionType.PROBLEM_COMPLETION,
      idempotencyKey: `problem:${completion.userId}:${completion.problemId}`,
      sourceCompletionId: completion.id,
      sourceLevelId: completion.levelId,
      description: `Completed ${completion.problem.title} (${completion.problem.difficulty})`,
      metadata: {
        problemKey: completion.problem.externalProblemKey,
        difficulty: completion.problem.difficulty,
        activityDate,
      },
    });
    totalBatchXP += problemRes.appliedAmount;

    // 2. Daily activity and daily goal bonuses (timezone-aware).
    const activityRes = await this.activityService.syncDailyActivityAndBonuses(
      tx,
      completion.userId,
      config,
      {
        targetActivityDate: activityDate,
        mode: 'award',
        now,
      },
    );
    totalBatchXP += activityRes.xpAwardedDelta;

    // 3. Consecutive calendar streak & streak milestone bonuses.
    const streakRes = await this.streaksService.syncStreaksAndMilestones(
      tx,
      completion.userId,
      activityRes.activeDates,
      activityRes.timezone,
      activityRes.todayLocalDate,
      config,
      { mode: 'award' },
    );
    totalBatchXP += streakRes.xpAwardedDelta;

    // 4. Stars & sequential level unlocking.
    const unlockRes = await this.levelUnlockService.recalculateProgression(
      tx,
      completion.userId,
      config,
      {
        sourceCompletionId: completion.id,
        affectedLevelId: completion.levelId,
        mode: 'award',
        now,
      },
    );
    totalBatchXP += unlockRes.xpAwardedDelta;

    // 5. Achievements evaluation & reward XP.
    const achRes = await this.achievementsService.evaluateAndReconcile(
      tx,
      completion.userId,
      config,
      { mode: 'award', now },
    );
    totalBatchXP += achRes.xpAwardedDelta;

    // Re-sync DailyActivity xpEarned only when downstream level/streak/achievement bonuses changed XP.
    if (
      streakRes.xpAwardedDelta !== 0 ||
      unlockRes.xpAwardedDelta !== 0 ||
      achRes.xpAwardedDelta !== 0
    ) {
      await this.activityService.syncDailyActivityAndBonuses(tx, completion.userId, config, {
        targetActivityDate: null,
        mode: 'award',
        now,
      });
    }

    // 6. Persist unique completion celebration notifications so refreshes never replay them.
    for (const completedLvl of unlockRes.newlyCompletedLevels) {
      const eventKey = `level-complete:${completion.userId}:${completedLvl.levelId}`;
      const existingNotification = await tx.rewardNotification.findUnique({
        where: { eventKey },
        select: { id: true },
      });
      if (!existingNotification) {
        await tx.rewardNotification.create({
          data: {
            userId: completion.userId,
            eventKey,
            levelId: completedLvl.levelId,
            levelNumber: completedLvl.levelNumber,
            starsEarned: completedLvl.starsEarned,
            xpAwarded: totalBatchXP,
            levelBonusXP: completedLvl.levelBonusXP,
            unlockedNextLevelNumber: completedLvl.unlockedNextLevelNumber,
            unlockedAchievementsJson: achRes.newlyUnlocked as unknown as Prisma.InputJsonValue,
            isGameCompleted: completedLvl.isGameCompleted,
          },
        });
      }
    }

    // 7. Record social activity feed events, achievement notifications, and mark leaderboard aggregates dirty.
    await this.recordPhase7GamificationHooks(tx, {
      userId: completion.userId,
      totalBatchXP,
      config,
      newlyCompletedLevels: unlockRes.newlyCompletedLevels,
      unlockedAchievements: achRes.newlyUnlocked,
      currentStreak: streakRes.currentStreak,
    });

    return {
      processed: true,
      xpAwarded: totalBatchXP,
      currentStreak: streakRes.currentStreak,
      completedLevelsCount: unlockRes.completedLevelsCount,
      currentLevel: unlockRes.currentLevel,
      unlockedLevelNumbers: unlockRes.newlyCompletedLevels
        .map((n) => n.unlockedNextLevelNumber)
        .filter((n): n is number => typeof n === 'number'),
      unlockedAchievements: achRes.newlyUnlocked,
    };
  }

  async handleCompletionRejectedInTx(
    tx: PrismaDbClient,
    completionId: string,
    reason: string,
    adminId: string,
    now = new Date(),
  ): Promise<void> {
    const completion = await tx.userProblemCompletion.findUnique({
      where: { id: completionId },
      include: {
        user: { select: { id: true, timezone: true } },
      },
    });
    if (!completion || !completion.user) {
      return;
    }

    const config = await this.repository.getOrInitConfig(tx);
    const timezone = normalizeTimeZone(completion.user.timezone);
    const affectedDate = getLocalDateString(completion.solvedAt, timezone);

    // 1. Create negative REVERSAL ledger entries for any rewards directly tied to this completion.
    const linkedTransactions = await tx.xPTransaction.findMany({
      where: {
        userId: completion.userId,
        sourceCompletionId: completion.id,
        transactionType: { not: PrismaXPTransactionType.REVERSAL },
      },
    });
    for (const origTx of linkedTransactions) {
      await this.rewardLedger.reverseTransaction(tx, origTx, reason, adminId);
    }

    // 2. Recalculate affected daily activity & reverse daily bonuses if day no longer qualifies.
    const activityRes = await this.activityService.syncDailyActivityAndBonuses(
      tx,
      completion.userId,
      config,
      {
        targetActivityDate: affectedDate,
        mode: 'reconcile',
        reason,
        actorId: adminId,
        now,
      },
    );

    // 3. Recalculate streak & reverse streak milestones if peak streak dropped below threshold.
    await this.streaksService.syncStreaksAndMilestones(
      tx,
      completion.userId,
      activityRes.activeDates,
      activityRes.timezone,
      activityRes.todayLocalDate,
      config,
      {
        mode: 'reconcile',
        reason,
        actorId: adminId,
      },
    );

    // 4. Recalculate level stars/status and log discrepancy if completed level had downstream progress.
    await this.levelUnlockService.recalculateProgression(tx, completion.userId, config, {
      sourceCompletionId: completion.id,
      affectedLevelId: completion.levelId,
      mode: 'reconcile',
      reason,
      actorId: adminId,
      now,
    });

    // 5. Reconcile achievements and reverse invalidated achievement rewards.
    await this.achievementsService.evaluateAndReconcile(tx, completion.userId, config, {
      mode: 'reconcile',
      reason,
      actorId: adminId,
      now,
    });

    // Refresh daily activity XP summary after reversals.
    await this.activityService.syncDailyActivityAndBonuses(tx, completion.userId, config, {
      targetActivityDate: null,
      mode: 'reconcile',
      now,
    });

    const metaDelegate = (
      tx as unknown as {
        leaderboardMeta?: { updateMany: (arg: { data: { isDirty: boolean } }) => Promise<unknown> };
      }
    ).leaderboardMeta;
    await metaDelegate?.updateMany({ data: { isDirty: true } });
  }

  private async recordPhase7GamificationHooks(
    tx: PrismaDbClient,
    input: {
      userId: string;
      totalBatchXP: number;
      config: Awaited<ReturnType<GamificationRepository['getOrInitConfig']>>;
      newlyCompletedLevels: Array<{ levelId: string; levelNumber: number; starsEarned: number }>;
      unlockedAchievements: Array<{ code: string; name: string; rewardXP: number }>;
      currentStreak: number;
    },
  ): Promise<void> {
    const extTx = tx as unknown as {
      leaderboardMeta?: { updateMany: (arg: { data: { isDirty: boolean } }) => Promise<unknown> };
      socialActivityEvent?: {
        upsert: (arg: {
          where: { idempotencyKey: string };
          update: Record<string, unknown>;
          create: {
            userId: string;
            eventType: SocialActivityType;
            title: string;
            description: string;
            metadata?: Prisma.InputJsonValue;
            idempotencyKey: string;
          };
        }) => Promise<unknown>;
      };
      userNotification?: {
        upsert: (arg: {
          where: { dedupeKey: string };
          update: Record<string, unknown>;
          create: {
            userId: string;
            type: string;
            title: string;
            message: string;
            payload?: Prisma.InputJsonValue;
            dedupeKey: string;
          };
        }) => Promise<unknown>;
      };
    };

    await extTx.leaderboardMeta?.updateMany({ data: { isDirty: true } });
    if (!extTx.socialActivityEvent) {
      return;
    }

    for (const lvl of input.newlyCompletedLevels) {
      await extTx.socialActivityEvent.upsert({
        where: { idempotencyKey: `social-lvl:${input.userId}:${lvl.levelId}` },
        update: {},
        create: {
          userId: input.userId,
          eventType: SocialActivityType.LEVEL_COMPLETED,
          title: `Completed Level ${lvl.levelNumber}`,
          description: `Cleared all 6 problems on Level ${lvl.levelNumber} with ${lvl.starsEarned} stars.`,
          metadata: { levelId: lvl.levelId, levelNumber: lvl.levelNumber, stars: lvl.starsEarned },
          idempotencyKey: `social-lvl:${input.userId}:${lvl.levelId}`,
        },
      });

      if (lvl.levelNumber % 20 === 0) {
        const worldNumber = Math.ceil(lvl.levelNumber / 20);
        await extTx.socialActivityEvent.upsert({
          where: { idempotencyKey: `social-world:${input.userId}:${worldNumber}` },
          update: {},
          create: {
            userId: input.userId,
            eventType: SocialActivityType.WORLD_COMPLETED,
            title: `Conquered World ${worldNumber}`,
            description: `Completed World ${worldNumber} boss milestone at Level ${lvl.levelNumber}.`,
            metadata: { worldNumber, levelNumber: lvl.levelNumber },
            idempotencyKey: `social-world:${input.userId}:${worldNumber}`,
          },
        });
      }
    }

    for (const ach of input.unlockedAchievements) {
      await extTx.socialActivityEvent.upsert({
        where: { idempotencyKey: `social-ach:${input.userId}:${ach.code}` },
        update: {},
        create: {
          userId: input.userId,
          eventType: SocialActivityType.ACHIEVEMENT_UNLOCKED,
          title: `Unlocked ${ach.name}`,
          description: `Earned the ${ach.name} achievement${ach.rewardXP > 0 ? ` (+${ach.rewardXP} XP)` : ''}.`,
          metadata: { achievementCode: ach.code, rewardXP: ach.rewardXP },
          idempotencyKey: `social-ach:${input.userId}:${ach.code}`,
        },
      });

      await extTx.userNotification?.upsert({
        where: { dedupeKey: `notif-ach:${input.userId}:${ach.code}` },
        update: {},
        create: {
          userId: input.userId,
          type: 'ACHIEVEMENT_UNLOCKED',
          title: `Achievement Unlocked: ${ach.name}`,
          message: `You earned ${ach.name}${ach.rewardXP > 0 ? ` (+${ach.rewardXP} XP)` : ''}.`,
          payload: { achievementCode: ach.code, rewardXP: ach.rewardXP },
          dedupeKey: `notif-ach:${input.userId}:${ach.code}`,
        },
      });
    }

    const hitMilestone = input.config.streakMilestones.find((m) => m.days === input.currentStreak);
    if (hitMilestone) {
      await extTx.socialActivityEvent.upsert({
        where: { idempotencyKey: `social-streak:${input.userId}:${hitMilestone.days}` },
        update: {},
        create: {
          userId: input.userId,
          eventType: SocialActivityType.STREAK_MILESTONE,
          title: `${hitMilestone.days}-Day Coding Streak`,
          description: `Maintained ${hitMilestone.days} consecutive calendar days of verified solving.`,
          metadata: { days: hitMilestone.days, bonusXP: hitMilestone.bonusXP },
          idempotencyKey: `social-streak:${input.userId}:${hitMilestone.days}`,
        },
      });
    }

    const updatedUser = await tx.user.findUnique({
      where: { id: input.userId },
      select: { totalXP: true },
    });
    if (updatedUser && input.totalBatchXP > 0) {
      const prevTier = computeXPTierProgress(
        Math.max(0, updatedUser.totalXP - input.totalBatchXP),
        input.config.xpTiers,
      );
      const nextTier = computeXPTierProgress(updatedUser.totalXP, input.config.xpTiers);
      if (nextTier.currentTierName !== prevTier.currentTierName) {
        await extTx.socialActivityEvent.upsert({
          where: {
            idempotencyKey: `social-tier:${input.userId}:${nextTier.currentTierName}`,
          },
          update: {},
          create: {
            userId: input.userId,
            eventType: SocialActivityType.XP_TIER_REACHED,
            title: `Reached ${nextTier.currentTierName} Tier`,
            description: `Advanced to ${nextTier.currentTierName} (${updatedUser.totalXP} total XP).`,
            metadata: { tierName: nextTier.currentTierName, totalXP: updatedUser.totalXP },
            idempotencyKey: `social-tier:${input.userId}:${nextTier.currentTierName}`,
          },
        });
      }
    }
  }

  async handleLevelRevisionPublishedInTx(
    tx: PrismaDbClient,
    levelId: string,
    now = new Date(),
  ): Promise<void> {
    const config = await this.repository.getOrInitConfig(tx);
    const affectedUsers = await tx.userLevelProgress.findMany({
      where: {
        levelId,
        status: {
          in: [
            PrismaLevelStatus.IN_PROGRESS,
            PrismaLevelStatus.CURRENT,
            PrismaLevelStatus.UNLOCKED,
          ],
        },
      },
      select: { userId: true },
    });

    for (const row of affectedUsers) {
      await this.levelUnlockService.recalculateProgression(tx, row.userId, config, {
        affectedLevelId: levelId,
        mode: 'revision_publish',
        now,
      });
    }
  }

  async reconcileUserAccount(userId: string, actorId?: string | null): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDemo) {
      throw new NotFoundException('Authenticated player account not found.');
    }

    await this.prisma.$transaction(async (tx) => {
      const config = await this.repository.getOrInitConfig(tx);
      const completions = await tx.userProblemCompletion.findMany({
        where: {
          userId,
          verificationStatus: { not: PrismaVerificationStatus.REJECTED },
        },
        select: { id: true },
        orderBy: { solvedAt: 'asc' },
      });

      for (const completion of completions) {
        await this.handleEligibleCompletionInTx(tx, completion.id);
      }

      const activityRes = await this.activityService.syncDailyActivityAndBonuses(
        tx,
        userId,
        config,
        { targetActivityDate: null, mode: 'reconcile', actorId },
      );

      await this.streaksService.syncStreaksAndMilestones(
        tx,
        userId,
        activityRes.activeDates,
        activityRes.timezone,
        activityRes.todayLocalDate,
        config,
        { mode: 'reconcile', actorId },
      );

      await this.levelUnlockService.recalculateProgression(tx, userId, config, {
        mode: 'reconcile',
        actorId,
      });

      await this.achievementsService.evaluateAndReconcile(tx, userId, config, {
        mode: 'reconcile',
        actorId,
      });
    });
  }
}
