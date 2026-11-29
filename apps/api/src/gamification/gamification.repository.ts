import { Inject, Injectable } from '@nestjs/common';
import { AchievementCategory as PrismaAchievementCategory, type Prisma } from '@prisma/client';
import {
  DEFAULT_GAMIFICATION_CONFIG,
  INITIAL_ACHIEVEMENT_CATALOG,
  type GamificationConfigSummary,
  type UpdateGamificationConfigInput,
} from '@codecrush/shared';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeGamificationConfig, type PrismaDbClient } from './gamification.types';

@Injectable()
export class GamificationRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getOrInitConfig(db: PrismaDbClient = this.prisma): Promise<GamificationConfigSummary> {
    const existing = await db.gamificationConfig.findUnique({
      where: { id: 'default' },
    });
    if (existing) {
      return normalizeGamificationConfig(existing);
    }

    const created = await db.gamificationConfig.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        easyProblemXP: DEFAULT_GAMIFICATION_CONFIG.easyProblemXP,
        mediumProblemXP: DEFAULT_GAMIFICATION_CONFIG.mediumProblemXP,
        hardProblemXP: DEFAULT_GAMIFICATION_CONFIG.hardProblemXP,
        levelCompletionBonusXP: DEFAULT_GAMIFICATION_CONFIG.levelCompletionBonusXP,
        dailyFirstCompletionXP: DEFAULT_GAMIFICATION_CONFIG.dailyFirstCompletionXP,
        dailyGoalBonusXP: DEFAULT_GAMIFICATION_CONFIG.dailyGoalBonusXP,
        dailyGoalOptionsJson:
          DEFAULT_GAMIFICATION_CONFIG.dailyGoalOptions as unknown as Prisma.InputJsonValue,
        streakMilestonesJson:
          DEFAULT_GAMIFICATION_CONFIG.streakMilestones as unknown as Prisma.InputJsonValue,
        xpTiersJson: DEFAULT_GAMIFICATION_CONFIG.xpTiers as unknown as Prisma.InputJsonValue,
        starThresholdsJson:
          DEFAULT_GAMIFICATION_CONFIG.starThresholds as unknown as Prisma.InputJsonValue,
      },
    });
    return normalizeGamificationConfig(created);
  }

  async updateConfig(
    adminId: string,
    input: UpdateGamificationConfigInput,
    db: PrismaDbClient = this.prisma,
  ): Promise<GamificationConfigSummary> {
    await this.getOrInitConfig(db);
    const updated = await db.gamificationConfig.update({
      where: { id: 'default' },
      data: {
        easyProblemXP: input.easyProblemXP,
        mediumProblemXP: input.mediumProblemXP,
        hardProblemXP: input.hardProblemXP,
        levelCompletionBonusXP: input.levelCompletionBonusXP,
        dailyFirstCompletionXP: input.dailyFirstCompletionXP,
        dailyGoalBonusXP: input.dailyGoalBonusXP,
        dailyGoalOptionsJson: [...new Set(input.dailyGoalOptions)].sort(
          (a, b) => a - b,
        ) as unknown as Prisma.InputJsonValue,
        streakMilestonesJson: [...input.streakMilestones].sort(
          (a, b) => a.days - b.days,
        ) as unknown as Prisma.InputJsonValue,
        xpTiersJson: [...input.xpTiers].sort(
          (a, b) => a.minXP - b.minXP,
        ) as unknown as Prisma.InputJsonValue,
        starThresholdsJson: [...input.starThresholds].sort(
          (a, b) => a.stars - b.stars,
        ) as unknown as Prisma.InputJsonValue,
        updatedById: adminId,
      },
    });
    return normalizeGamificationConfig(updated);
  }

  async ensureAchievementCatalog(db: PrismaDbClient = this.prisma): Promise<void> {
    const existing = await db.achievement.findMany({
      select: { code: true },
    });
    const existingCodes = new Set(existing.map((row) => row.code));

    for (const def of INITIAL_ACHIEVEMENT_CATALOG) {
      if (existingCodes.has(def.code)) continue;
      await db.achievement.upsert({
        where: { code: def.code },
        update: {},
        create: {
          code: def.code,
          name: def.name,
          description: def.description,
          iconKey: def.iconKey,
          category: def.category as PrismaAchievementCategory,
          targetValue: def.targetValue,
          rewardXP: def.rewardXP,
          isActive: def.isActive,
          displayOrder: def.displayOrder,
        },
      });
    }
  }
}
