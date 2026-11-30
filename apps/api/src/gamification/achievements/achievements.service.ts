import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CompletionVerificationStatus as PrismaVerificationStatus,
  LevelStatus as PrismaLevelStatus,
  Platform as PrismaPlatform,
  VerificationMethod as PrismaVerificationMethod,
  XPTransactionType as PrismaXPTransactionType,
} from '@prisma/client';
import type {
  AchievementCategory,
  AchievementItem,
  AchievementsResponse,
  GamificationConfigSummary,
} from '@codecrush/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { GamificationRepository } from '../gamification.repository';
import type { PrismaDbClient } from '../gamification.types';
import { RewardLedgerService } from '../xp/reward-ledger.service';

export interface NewlyUnlockedAchievement {
  code: string;
  name: string;
  rewardXP: number;
}

@Injectable()
export class AchievementsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(GamificationRepository) private readonly repository: GamificationRepository,
    @Inject(RewardLedgerService) private readonly rewardLedger: RewardLedgerService,
  ) {}

  async evaluateAndReconcile(
    tx: PrismaDbClient,
    userId: string,
    _config: GamificationConfigSummary,
    options: {
      mode: 'award' | 'reconcile';
      reason?: string;
      actorId?: string | null;
      now?: Date;
    },
  ): Promise<{
    newlyUnlocked: NewlyUnlockedAchievement[];
    xpAwardedDelta: number;
  }> {
    const now = options.now ?? new Date();
    await this.repository.ensureAchievementCatalog(tx);

    const [
      definitions,
      userAchievements,
      eligibleCompletions,
      levelProgress,
      worlds,
      levels,
      userStreak,
    ] = await Promise.all([
      tx.achievement.findMany({ orderBy: { displayOrder: 'asc' } }),
      tx.userAchievement.findMany({ where: { userId } }),
      tx.userProblemCompletion.findMany({
        where: {
          userId,
          verificationStatus: { not: PrismaVerificationStatus.REJECTED },
        },
        select: {
          problemId: true,
          platform: true,
          verificationMethod: true,
          verificationStatus: true,
        },
      }),
      tx.userLevelProgress.findMany({
        where: { userId },
        select: { levelId: true, status: true, stars: true },
      }),
      tx.world.findMany({ orderBy: { startLevel: 'asc' } }),
      tx.level.findMany({ select: { id: true, levelNumber: true, worldId: true } }),
      tx.userStreak.findUnique({ where: { userId } }),
    ]);

    const uniqueProblemCount = new Set(eligibleCompletions.map((c) => c.problemId)).size;
    const cfVerifiedCount = eligibleCompletions.filter(
      (c) =>
        c.platform === PrismaPlatform.CODEFORCES &&
        c.verificationStatus === PrismaVerificationStatus.PLATFORM_VERIFIED,
    ).length;
    const lcConfirmedCount = eligibleCompletions.filter(
      (c) =>
        c.platform === PrismaPlatform.LEETCODE &&
        (c.verificationMethod === PrismaVerificationMethod.LEETCODE_API ||
          c.verificationMethod === PrismaVerificationMethod.LEETCODE_USER_CONFIRMATION ||
          c.verificationStatus === PrismaVerificationStatus.PLATFORM_VERIFIED ||
          c.verificationStatus === PrismaVerificationStatus.USER_CONFIRMED),
    ).length;
    const distinctPlatformCount = (cfVerifiedCount > 0 ? 1 : 0) + (lcConfirmedCount > 0 ? 1 : 0);

    const completedLevelIdSet = new Set(
      levelProgress
        .filter((lp) => lp.status === PrismaLevelStatus.COMPLETED)
        .map((lp) => lp.levelId),
    );
    const completedLevelsCount = completedLevelIdSet.size;
    const perfectLevelsCount = levelProgress.filter(
      (lp) => lp.status === PrismaLevelStatus.COMPLETED && lp.stars >= 3,
    ).length;

    let completedWorldsCount = 0;
    for (const world of worlds) {
      const worldLevels = levels.filter((lv) => lv.worldId === world.id);
      const expectedCount = world.endLevel - world.startLevel + 1;
      if (
        worldLevels.length >= expectedCount &&
        worldLevels.every((lv) => completedLevelIdSet.has(lv.id))
      ) {
        completedWorldsCount += 1;
      }
    }

    const bestStreak = Math.max(userStreak?.currentStreak ?? 0, userStreak?.longestStreak ?? 0);

    const userAchById = new Map(userAchievements.map((ua) => [ua.achievementId, ua]));
    const newlyUnlocked: NewlyUnlockedAchievement[] = [];
    let xpAwardedDelta = 0;

    // Two evaluation passes so XP achievements (e.g. XP_COLLECTOR) update cleanly after non-XP achievement bonuses.
    for (let pass = 0; pass < 2; pass += 1) {
      const currentUser = await tx.user.findUnique({
        where: { id: userId },
        select: { totalXP: true },
      });
      const currentTotalXP = currentUser?.totalXP ?? 0;

      const metricForCode = (code: string): number => {
        switch (code) {
          case 'FIRST_STEPS':
          case 'TEN_SOLVES':
          case 'FIFTY_SOLVES':
          case 'CENTURY_SOLVER':
            return uniqueProblemCount;
          case 'LEVEL_EXPLORER':
            return completedLevelsCount;
          case 'PERFECTIONIST':
            return perfectLevelsCount;
          case 'WORLD_CHAMPION':
            return completedWorldsCount;
          case 'STREAK_STARTER':
          case 'WEEK_WARRIOR':
          case 'MONTHLY_MASTER':
          case 'CENTURY_STREAK':
            return bestStreak;
          case 'CODEFORCES_CHALLENGER':
            return cfVerifiedCount;
          case 'LEETCODE_ADVENTURER':
            return lcConfirmedCount;
          case 'PLATFORM_EXPLORER':
            return distinctPlatformCount;
          case 'XP_COLLECTOR':
          case 'XP_MASTER':
            return currentTotalXP;
          case 'GAME_CONQUEROR':
            return completedLevelsCount;
          default:
            return 0;
        }
      };

      let unlockedInPass = false;

      for (const def of definitions) {
        const existingUA = userAchById.get(def.id);
        const metricValue = metricForCode(def.code);
        const clampedProgress = Math.min(def.targetValue, Math.max(0, metricValue));

        if (def.isActive && metricValue >= def.targetValue && !existingUA?.isUnlocked) {
          const saved = await tx.userAchievement.upsert({
            where: {
              userId_achievementId: {
                userId,
                achievementId: def.id,
              },
            },
            update: {
              progress: clampedProgress,
              isUnlocked: true,
              unlockedAt: existingUA?.unlockedAt ?? now,
              revokedAt: null,
            },
            create: {
              userId,
              achievementId: def.id,
              progress: clampedProgress,
              isUnlocked: true,
              unlockedAt: now,
              revokedAt: null,
            },
          });
          userAchById.set(def.id, saved);
          newlyUnlocked.push({
            code: def.code,
            name: def.name,
            rewardXP: def.rewardXP,
          });
          unlockedInPass = true;

          if (def.rewardXP > 0) {
            const rewardRes = await this.rewardLedger.appendTransaction(tx, {
              userId,
              amount: def.rewardXP,
              transactionType: PrismaXPTransactionType.ACHIEVEMENT_REWARD,
              idempotencyKey: `achievement:${userId}:${def.code}`,
              sourceAchievementId: def.id,
              description: `Unlocked achievement: ${def.name}`,
              metadata: { achievementCode: def.code },
            });
            xpAwardedDelta += rewardRes.appliedAmount;
          }
          continue;
        }

        if (
          options.mode === 'reconcile' &&
          existingUA?.isUnlocked &&
          metricValue < def.targetValue
        ) {
          const saved = await tx.userAchievement.update({
            where: { id: existingUA.id },
            data: {
              progress: clampedProgress,
              isUnlocked: false,
              revokedAt: now,
            },
          });
          userAchById.set(def.id, saved);

          const achTx = await tx.xPTransaction.findUnique({
            where: { idempotencyKey: `achievement:${userId}:${def.code}` },
          });
          if (achTx) {
            const rev = await this.rewardLedger.reverseTransaction(
              tx,
              achTx,
              options.reason ?? `Achievement "${def.name}" requirement no longer met`,
              options.actorId,
            );
            xpAwardedDelta += rev.appliedAmount;
          }
          unlockedInPass = true;
          continue;
        }

        if (pass === 0) {
          if (!existingUA) {
            if (clampedProgress > 0) {
              const saved = await tx.userAchievement.create({
                data: {
                  userId,
                  achievementId: def.id,
                  progress: clampedProgress,
                  isUnlocked: false,
                },
              });
              userAchById.set(def.id, saved);
            }
          } else if (existingUA.progress !== clampedProgress && !existingUA.isUnlocked) {
            const saved = await tx.userAchievement.update({
              where: { id: existingUA.id },
              data: { progress: clampedProgress },
            });
            userAchById.set(def.id, saved);
          }
        }
      }

      if (!unlockedInPass) {
        break;
      }
    }

    return {
      newlyUnlocked,
      xpAwardedDelta,
    };
  }

  async listUserAchievements(userId: string): Promise<AchievementsResponse> {
    await this.repository.ensureAchievementCatalog();

    const [definitions, userRows, config] = await Promise.all([
      this.prisma.achievement.findMany({ orderBy: { displayOrder: 'asc' } }),
      this.prisma.userAchievement.findMany({ where: { userId } }),
      this.repository.getOrInitConfig(),
    ]);

    // Ensure progress rows reflect latest active metrics for users who haven't triggered sync recently.
    const rowByAchievementId = new Map(userRows.map((row) => [row.achievementId, row]));

    const visibleDefinitions = definitions.filter((def) => {
      const ua = rowByAchievementId.get(def.id);
      return def.isActive || Boolean(ua?.isUnlocked);
    });

    const items: AchievementItem[] = visibleDefinitions.map((def) => {
      const ua = rowByAchievementId.get(def.id);
      const isUnlocked = Boolean(ua?.isUnlocked && !ua.revokedAt);
      const progress = isUnlocked ? def.targetValue : Math.min(def.targetValue, ua?.progress ?? 0);
      return {
        id: def.id,
        code: def.code,
        name: def.name,
        description: def.description,
        iconKey: def.iconKey,
        category: def.category as AchievementCategory,
        targetValue: def.targetValue,
        rewardXP: def.rewardXP,
        isActive: def.isActive,
        displayOrder: def.displayOrder,
        progress,
        isUnlocked,
        unlockedAt: isUnlocked && ua?.unlockedAt ? ua.unlockedAt.toISOString() : null,
        revokedAt: ua?.revokedAt ? ua.revokedAt.toISOString() : null,
      };
    });

    // Reference config to keep type/future achievement settings synced cleanly.
    void config;

    const unlockedItems = items.filter((item) => item.isUnlocked);
    const totalAchievementXP = unlockedItems.reduce((sum, item) => sum + item.rewardXP, 0);

    return {
      unlockedCount: unlockedItems.length,
      totalCount: items.length,
      totalAchievementXP,
      achievements: items,
    };
  }

  async getUserAchievementByCode(userId: string, rawCode: string): Promise<AchievementItem> {
    const code = rawCode.trim().toUpperCase();
    const list = await this.listUserAchievements(userId);
    const found = list.achievements.find((item) => item.code === code);
    if (!found) {
      throw new NotFoundException(`Achievement "${code}" was not found.`);
    }
    return found;
  }
}
