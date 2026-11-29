import type { Prisma } from '@prisma/client';
import type {
  GamificationConfigSummary,
  StarThresholdConfig,
  StreakMilestoneConfig,
  XPTierConfig,
} from '@codecrush/shared';
import type { PrismaService } from '../prisma/prisma.service';

export type PrismaDbClient = PrismaService | Prisma.TransactionClient;

export interface RawGamificationConfigRow {
  id: string;
  easyProblemXP: number;
  mediumProblemXP: number;
  hardProblemXP: number;
  levelCompletionBonusXP: number;
  dailyFirstCompletionXP: number;
  dailyGoalBonusXP: number;
  dailyGoalOptionsJson: unknown;
  streakMilestonesJson: unknown;
  xpTiersJson: unknown;
  starThresholdsJson: unknown;
  updatedById: string | null;
  updatedAt: Date;
}

export function normalizeGamificationConfig(
  row: RawGamificationConfigRow,
): GamificationConfigSummary {
  return {
    id: row.id,
    easyProblemXP: row.easyProblemXP,
    mediumProblemXP: row.mediumProblemXP,
    hardProblemXP: row.hardProblemXP,
    levelCompletionBonusXP: row.levelCompletionBonusXP,
    dailyFirstCompletionXP: row.dailyFirstCompletionXP,
    dailyGoalBonusXP: row.dailyGoalBonusXP,
    dailyGoalOptions: Array.isArray(row.dailyGoalOptionsJson)
      ? (row.dailyGoalOptionsJson as number[])
      : [1, 2, 3, 5],
    streakMilestones: Array.isArray(row.streakMilestonesJson)
      ? (row.streakMilestonesJson as StreakMilestoneConfig[])
      : [],
    xpTiers: Array.isArray(row.xpTiersJson) ? (row.xpTiersJson as XPTierConfig[]) : [],
    starThresholds: Array.isArray(row.starThresholdsJson)
      ? (row.starThresholdsJson as StarThresholdConfig[])
      : [],
    updatedById: row.updatedById,
    updatedAt: row.updatedAt.toISOString(),
  };
}
