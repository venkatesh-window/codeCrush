import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CompletionVerificationStatus as PrismaVerificationStatus,
  LevelStatus as PrismaLevelStatus,
  ReconciliationDiscrepancyStatus as PrismaDiscrepancyStatus,
  XPTransactionType as PrismaXPTransactionType,
} from '@prisma/client';
import {
  AchievementCategory,
  ReconciliationDiscrepancyStatus,
  computeXPTierProgress,
  isValidIanaTimeZone,
  normalizeTimeZone,
  type AchievementItem,
  type AchievementsResponse,
  type ActivityOverviewResponse,
  type AdminAdjustXPInput,
  type DailyGoalResponse,
  type GamificationConfigSummary,
  type PaginatedResponse,
  type ProgressionDiscrepancyEntry,
  type RewardNotificationSummary,
  type RewardsSummaryResponse,
  type StreakSummary,
  type UpdateAchievementDefinitionInput,
  type UpdateGamificationConfigInput,
  type UserReconciliationReport,
  type XPTierSummary,
  type XPTransactionEntry,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { AchievementsService } from './achievements/achievements.service';
import { GamificationEventHandler } from './events/gamification-event.handler';
import { GamificationRepository } from './gamification.repository';
import { ActivityService } from './streaks/activity.service';
import { StreaksService } from './streaks/streaks.service';
import { RewardLedgerService } from './xp/reward-ledger.service';
import { XPService } from './xp/xp.service';

@Injectable()
export class GamificationService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Inject(GamificationRepository) private readonly repository: GamificationRepository,
    @Inject(XPService) private readonly xpService: XPService,
    @Inject(RewardLedgerService) private readonly rewardLedger: RewardLedgerService,
    @Inject(ActivityService) private readonly activityService: ActivityService,
    @Inject(StreaksService) private readonly streaksService: StreaksService,
    @Inject(AchievementsService) private readonly achievementsService: AchievementsService,
    @Inject(GamificationEventHandler) private readonly eventHandler: GamificationEventHandler,
  ) {}

  async getUserProgressionBundle(userId: string): Promise<{
    xpSummary: XPTierSummary;
    streakSummary: StreakSummary;
    dailyGoal: DailyGoalResponse;
    pendingCelebrations: RewardNotificationSummary[];
  }> {
    const config = await this.repository.getOrInitConfig();
    const [user, streakSummary, dailyGoal, notifications] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { totalXP: true } }),
      this.streaksService.getStreakSummaryForUser(userId, config),
      this.activityService.getDailyGoalForUser(userId, config),
      this.prisma.rewardNotification.findMany({
        where: { userId, dismissedAt: null },
        orderBy: { createdAt: 'asc' },
        take: 5,
      }),
    ]);

    return {
      xpSummary: computeXPTierProgress(user?.totalXP ?? 0, config.xpTiers),
      streakSummary,
      dailyGoal,
      pendingCelebrations: notifications.map((row) => ({
        id: row.id,
        eventKey: row.eventKey,
        levelId: row.levelId,
        levelNumber: row.levelNumber,
        starsEarned: row.starsEarned,
        xpAwarded: row.xpAwarded,
        levelBonusXP: row.levelBonusXP,
        unlockedNextLevelNumber: row.unlockedNextLevelNumber,
        unlockedAchievements: Array.isArray(row.unlockedAchievementsJson)
          ? (row.unlockedAchievementsJson as Array<{
              code: string;
              name: string;
              rewardXP: number;
            }>)
          : [],
        isGameCompleted: row.isGameCompleted,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async getRewardsSummary(userId: string): Promise<RewardsSummaryResponse> {
    await this.assertActiveUser(userId);
    const config = await this.repository.getOrInitConfig();
    const [tier, breakdown, ledgerPage, dailyGoal] = await Promise.all([
      this.xpService.getTierSummaryForUser(userId),
      this.xpService.getBreakdownForUser(userId),
      this.xpService.listLedger(userId, { page: 1, pageSize: 15 }),
      this.activityService.getDailyGoalForUser(userId, config),
    ]);

    return {
      totalXP: tier.totalXP,
      tier,
      breakdown,
      recentTransactions: ledgerPage.items,
      dailyGoal,
    };
  }

  async getRewardsLedger(
    userId: string,
    query: { page?: number; pageSize?: number; transactionType?: string } = {},
  ): Promise<PaginatedResponse<XPTransactionEntry>> {
    await this.assertActiveUser(userId);
    return this.xpService.listLedger(userId, query);
  }

  async getXPSummary(userId: string): Promise<XPTierSummary> {
    await this.assertActiveUser(userId);
    return this.xpService.getTierSummaryForUser(userId);
  }

  async getUserAchievements(userId: string): Promise<AchievementsResponse> {
    await this.assertActiveUser(userId);
    return this.achievementsService.listUserAchievements(userId);
  }

  async getUserAchievementByCode(userId: string, code: string): Promise<AchievementItem> {
    await this.assertActiveUser(userId);
    return this.achievementsService.getUserAchievementByCode(userId, code);
  }

  async getStreaks(userId: string): Promise<StreakSummary> {
    await this.assertActiveUser(userId);
    const config = await this.repository.getOrInitConfig();
    return this.streaksService.getStreakSummaryForUser(userId, config);
  }

  async getActivityOverview(userId: string, days = 90): Promise<ActivityOverviewResponse> {
    await this.assertActiveUser(userId);
    const config = await this.repository.getOrInitConfig();
    const [streak, dailyGoal, entries] = await Promise.all([
      this.streaksService.getStreakSummaryForUser(userId, config),
      this.activityService.getDailyGoalForUser(userId, config),
      this.activityService.listActivityEntries(userId, days),
    ]);

    return {
      streak,
      dailyGoal,
      calendar: entries,
      recentDays: entries.slice(0, 14),
    };
  }

  async getDailyGoal(userId: string): Promise<DailyGoalResponse> {
    await this.assertActiveUser(userId);
    const config = await this.repository.getOrInitConfig();
    return this.activityService.getDailyGoalForUser(userId, config);
  }

  async updateDailyGoal(userId: string, dailyGoalTarget: number): Promise<DailyGoalResponse> {
    await this.assertActiveUser(userId);
    const config = await this.repository.getOrInitConfig();
    if (!config.dailyGoalOptions.includes(dailyGoalTarget)) {
      throw new BadRequestException(
        `Daily goal must be one of: ${config.dailyGoalOptions.join(', ')} problems per day.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { dailyGoalTarget },
      });

      const actRes = await this.activityService.syncDailyActivityAndBonuses(tx, userId, config, {
        targetActivityDate: null,
        mode: 'award',
      });

      await this.streaksService.syncStreaksAndMilestones(
        tx,
        userId,
        actRes.activeDates,
        actRes.timezone,
        actRes.todayLocalDate,
        config,
        { mode: 'award' },
      );
    });

    return this.activityService.getDailyGoalForUser(userId, config);
  }

  async updateTimezone(userId: string, rawTimeZone: string): Promise<StreakSummary> {
    await this.assertActiveUser(userId);
    if (!isValidIanaTimeZone(rawTimeZone)) {
      throw new BadRequestException('Invalid IANA timezone identifier.');
    }
    const timezone = normalizeTimeZone(rawTimeZone);
    const config = await this.repository.getOrInitConfig();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { timezone },
      });

      const actRes = await this.activityService.syncDailyActivityAndBonuses(tx, userId, config, {
        targetActivityDate: null,
        mode: 'reconcile',
      });

      await this.streaksService.syncStreaksAndMilestones(
        tx,
        userId,
        actRes.activeDates,
        timezone,
        actRes.todayLocalDate,
        config,
        { mode: 'reconcile' },
      );
    });

    return this.streaksService.getStreakSummaryForUser(userId, config);
  }

  async dismissNotification(
    userId: string,
    notificationId: string,
  ): Promise<{ dismissed: boolean }> {
    const existing = await this.prisma.rewardNotification.findUnique({
      where: { id: notificationId },
    });
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException('Reward notification not found.');
    }
    if (!existing.dismissedAt) {
      await this.prisma.rewardNotification.update({
        where: { id: existing.id },
        data: { dismissedAt: new Date() },
      });
    }
    return { dismissed: true };
  }

  async getAdminConfig(): Promise<GamificationConfigSummary> {
    return this.repository.getOrInitConfig();
  }

  async updateAdminConfig(
    adminId: string,
    input: UpdateGamificationConfigInput,
  ): Promise<GamificationConfigSummary> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await this.repository.updateConfig(adminId, input, tx);
      await this.auditService.record(
        {
          actorId: adminId,
          action: 'GAMIFICATION_CONFIG_UPDATED',
          entityType: 'GamificationConfig',
          entityId: updated.id,
          summary: `Updated gamification rewards (Easy ${updated.easyProblemXP}, Medium ${updated.mediumProblemXP}, Hard ${updated.hardProblemXP}, Level +${updated.levelCompletionBonusXP})`,
          metadata: updated as unknown as Record<string, unknown>,
        },
        tx,
      );
      return updated;
    });
  }

  async listAdminAchievements(): Promise<AchievementItem[]> {
    await this.repository.ensureAchievementCatalog();
    const defs = await this.prisma.achievement.findMany({
      orderBy: { displayOrder: 'asc' },
    });
    return defs.map((def) => ({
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
      progress: 0,
      isUnlocked: false,
      unlockedAt: null,
      revokedAt: null,
    }));
  }

  async updateAdminAchievement(
    adminId: string,
    achievementId: string,
    input: UpdateAchievementDefinitionInput,
  ): Promise<AchievementItem> {
    const existing = await this.prisma.achievement.findUnique({ where: { id: achievementId } });
    if (!existing) {
      throw new NotFoundException('Achievement definition not found.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.achievement.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.iconKey !== undefined ? { iconKey: input.iconKey } : {}),
          ...(input.targetValue !== undefined ? { targetValue: input.targetValue } : {}),
          ...(input.rewardXP !== undefined ? { rewardXP: input.rewardXP } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
        },
      });

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'ACHIEVEMENT_DEFINITION_UPDATED',
          entityType: 'Achievement',
          entityId: row.id,
          summary: `Updated achievement ${row.code} (active=${row.isActive}, rewardXP=${row.rewardXP}, target=${row.targetValue})`,
          metadata: input as unknown as Record<string, unknown>,
        },
        tx,
      );

      return row;
    });

    return {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      description: updated.description,
      iconKey: updated.iconKey,
      category: updated.category as AchievementCategory,
      targetValue: updated.targetValue,
      rewardXP: updated.rewardXP,
      isActive: updated.isActive,
      displayOrder: updated.displayOrder,
      progress: 0,
      isUnlocked: false,
      unlockedAt: null,
      revokedAt: null,
    };
  }

  async adjustUserXP(adminId: string, input: AdminAdjustXPInput): Promise<XPTransactionEntry> {
    const config = await this.repository.getOrInitConfig();
    const txResult = await this.prisma.$transaction(async (tx) => {
      const idempotencyKey = `admin-adj:${input.userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
      const res = await this.rewardLedger.appendTransaction(tx, {
        userId: input.userId,
        amount: input.amount,
        transactionType: PrismaXPTransactionType.ADMIN_ADJUSTMENT,
        idempotencyKey,
        description: `Admin XP adjustment: ${input.reason}`,
        metadata: { actorId: adminId, reason: input.reason },
      });

      if (!res.transaction) {
        throw new BadRequestException('XP adjustment had no effect.');
      }

      await this.achievementsService.evaluateAndReconcile(tx, input.userId, config, {
        mode: input.amount >= 0 ? 'award' : 'reconcile',
        reason: input.reason,
        actorId: adminId,
      });

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'ADMIN_XP_ADJUSTED',
          entityType: 'XPTransaction',
          entityId: res.transaction.id,
          summary: `Adjusted XP by ${input.amount >= 0 ? '+' : ''}${input.amount} for user ${input.userId}: ${input.reason}`,
          metadata: {
            userId: input.userId,
            amount: res.appliedAmount,
            newTotalXP: res.newTotalXP,
            reason: input.reason,
          },
        },
        tx,
      );

      return res.transaction;
    });

    return {
      id: txResult.id,
      userId: txResult.userId,
      amount: txResult.amount,
      transactionType: txResult.transactionType as XPTransactionEntry['transactionType'],
      idempotencyKey: txResult.idempotencyKey,
      sourceCompletionId: txResult.sourceCompletionId,
      sourceLevelId: txResult.sourceLevelId,
      sourceAchievementId: txResult.sourceAchievementId,
      reversedTransactionId: txResult.reversedTransactionId,
      description: txResult.description,
      metadata: (txResult.metadata as Record<string, unknown> | null) ?? null,
      createdAt: txResult.createdAt.toISOString(),
    };
  }

  async getUserReconciliationReport(userId: string): Promise<UserReconciliationReport> {
    const [
      user,
      ledgerSumXP,
      completedProblemsCount,
      completedLevelsCount,
      streakRow,
      discrepancies,
    ] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.rewardLedger.computeLedgerBalance(userId),
      this.prisma.userProblemCompletion.count({
        where: {
          userId,
          verificationStatus: { not: PrismaVerificationStatus.REJECTED },
        },
      }),
      this.prisma.userLevelProgress.count({
        where: { userId, status: PrismaLevelStatus.COMPLETED },
      }),
      this.prisma.userStreak.findUnique({ where: { userId } }),
      this.prisma.progressionDiscrepancy.findMany({
        where: { userId, status: PrismaDiscrepancyStatus.OPEN },
        orderBy: { createdAt: 'desc' },
        include: {
          level: { select: { levelNumber: true } },
        },
      }),
    ]);

    if (!user || user.isDemo) {
      throw new NotFoundException('Player account not found.');
    }

    return {
      userId: user.id,
      username: user.username,
      persistedTotalXP: user.totalXP,
      ledgerSumXP,
      discrepancyXP: user.totalXP - ledgerSumXP,
      completedProblemsCount,
      completedLevelsCount,
      currentLevel: user.currentLevel,
      currentStreak: streakRow?.currentStreak ?? user.streakDays,
      longestStreak: streakRow?.longestStreak ?? user.streakDays,
      openDiscrepancies: discrepancies.map((row) => ({
        id: row.id,
        userId: row.userId,
        username: user.username,
        levelId: row.levelId,
        levelNumber: row.level?.levelNumber ?? null,
        completionId: row.completionId,
        reason: row.reason,
        status: row.status as ReconciliationDiscrepancyStatus,
        resolvedById: row.resolvedById,
        resolvedAt: row.resolvedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async reconcileUserAccount(adminId: string, userId: string): Promise<UserReconciliationReport> {
    await this.eventHandler.reconcileUserAccount(userId, adminId);
    await this.auditService.record({
      actorId: adminId,
      action: 'USER_GAMIFICATION_RECONCILED',
      entityType: 'User',
      entityId: userId,
      summary: `Reconciled XP, streak, level unlock, and achievements for user ${userId}`,
    });
    return this.getUserReconciliationReport(userId);
  }

  async listOpenDiscrepancies(): Promise<ProgressionDiscrepancyEntry[]> {
    const rows = await this.prisma.progressionDiscrepancy.findMany({
      where: { status: PrismaDiscrepancyStatus.OPEN },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        user: { select: { username: true } },
        level: { select: { levelNumber: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      username: row.user.username,
      levelId: row.levelId,
      levelNumber: row.level?.levelNumber ?? null,
      completionId: row.completionId,
      reason: row.reason,
      status: row.status as ReconciliationDiscrepancyStatus,
      resolvedById: row.resolvedById,
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async resolveDiscrepancy(
    adminId: string,
    discrepancyId: string,
    resolutionNote?: string,
  ): Promise<ProgressionDiscrepancyEntry> {
    const existing = await this.prisma.progressionDiscrepancy.findUnique({
      where: { id: discrepancyId },
      include: {
        user: { select: { username: true } },
        level: { select: { levelNumber: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Progression discrepancy not found.');
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.progressionDiscrepancy.update({
        where: { id: existing.id },
        data: {
          status: PrismaDiscrepancyStatus.RESOLVED,
          resolvedById: adminId,
          resolvedAt: now,
        },
        include: {
          user: { select: { username: true } },
          level: { select: { levelNumber: true } },
        },
      });

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'PROGRESSION_DISCREPANCY_RESOLVED',
          entityType: 'ProgressionDiscrepancy',
          entityId: row.id,
          summary: `Resolved progression discrepancy for @${existing.user.username} on Level ${existing.level.levelNumber}: ${resolutionNote ?? 'Approved'}`,
          metadata: {
            userId: row.userId,
            levelId: row.levelId,
            resolutionNote: resolutionNote ?? null,
          },
        },
        tx,
      );
      return row;
    });

    return {
      id: updated.id,
      userId: updated.userId,
      username: updated.user.username,
      levelId: updated.levelId,
      levelNumber: updated.level?.levelNumber ?? null,
      completionId: updated.completionId,
      reason: updated.reason,
      status: updated.status as ReconciliationDiscrepancyStatus,
      resolvedById: updated.resolvedById,
      resolvedAt: updated.resolvedAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  private async assertActiveUser(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isDemo: true, email: true },
    });
    if (!user || user.isDemo || !user.email) {
      throw new UnauthorizedException('Authenticated user account not found.');
    }
  }
}
