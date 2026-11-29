import { Inject, Injectable } from '@nestjs/common';
import {
  CompletionVerificationStatus as PrismaVerificationStatus,
  XPTransactionType as PrismaXPTransactionType,
} from '@prisma/client';
import {
  getLocalDateString,
  normalizeTimeZone,
  type DailyActivityEntry,
  type DailyGoalResponse,
  type GamificationConfigSummary,
} from '@codecrush/shared';
import { PrismaService } from '../../prisma/prisma.service';
import type { PrismaDbClient } from '../gamification.types';
import { RewardLedgerService } from '../xp/reward-ledger.service';

@Injectable()
export class ActivityService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RewardLedgerService) private readonly rewardLedger: RewardLedgerService,
  ) {}

  async syncDailyActivityAndBonuses(
    tx: PrismaDbClient,
    userId: string,
    config: GamificationConfigSummary,
    options: {
      targetActivityDate?: string | null;
      mode: 'award' | 'reconcile';
      reason?: string;
      actorId?: string | null;
      now?: Date;
    },
  ): Promise<{
    activeDates: string[];
    xpAwardedDelta: number;
    todayLocalDate: string;
    timezone: string;
  }> {
    const now = options.now ?? new Date();
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        timezone: true,
        dailyGoalTarget: true,
      },
    });

    const timezone = normalizeTimeZone(user?.timezone);
    const goalTarget = user?.dailyGoalTarget ?? 1;
    const todayLocalDate = getLocalDateString(now, timezone);

    const eligibleCompletions = await tx.userProblemCompletion.findMany({
      where: {
        userId,
        verificationStatus: { not: PrismaVerificationStatus.REJECTED },
      },
      select: {
        id: true,
        solvedAt: true,
      },
      orderBy: { solvedAt: 'asc' },
    });

    const completionDateMap = new Map<string, string>();
    const countsByDate = new Map<string, number>();

    for (const completion of eligibleCompletions) {
      const localDate = getLocalDateString(completion.solvedAt, timezone);
      completionDateMap.set(completion.id, localDate);
      countsByDate.set(localDate, (countsByDate.get(localDate) ?? 0) + 1);
    }

    let xpAwardedDelta = 0;
    const targetDate = options.targetActivityDate ?? null;

    if (targetDate) {
      const countForDate = countsByDate.get(targetDate) ?? 0;

      if (options.mode === 'award' && countForDate >= 1) {
        if (config.dailyFirstCompletionXP > 0) {
          const firstRes = await this.rewardLedger.appendTransaction(tx, {
            userId,
            amount: config.dailyFirstCompletionXP,
            transactionType: PrismaXPTransactionType.DAILY_ACTIVITY,
            idempotencyKey: `daily-first:${userId}:${targetDate}`,
            description: `Daily first problem bonus (${targetDate})`,
            metadata: { activityDate: targetDate, timezone },
          });
          xpAwardedDelta += firstRes.appliedAmount;
        }

        if (countForDate >= goalTarget && config.dailyGoalBonusXP > 0) {
          const goalRes = await this.rewardLedger.appendTransaction(tx, {
            userId,
            amount: config.dailyGoalBonusXP,
            transactionType: PrismaXPTransactionType.DAILY_ACTIVITY,
            idempotencyKey: `daily-goal:${userId}:${targetDate}`,
            description: `Daily coding goal bonus (${goalTarget} problem${goalTarget === 1 ? '' : 's'} on ${targetDate})`,
            metadata: { activityDate: targetDate, goalTarget, timezone },
          });
          xpAwardedDelta += goalRes.appliedAmount;
        }
      }

      if (options.mode === 'reconcile') {
        if (countForDate === 0) {
          const dailyFirstTx = await tx.xPTransaction.findUnique({
            where: { idempotencyKey: `daily-first:${userId}:${targetDate}` },
          });
          if (dailyFirstTx) {
            const rev = await this.rewardLedger.reverseTransaction(
              tx,
              dailyFirstTx,
              options.reason ?? 'No eligible completions remain on this activity date',
              options.actorId,
            );
            xpAwardedDelta += rev.appliedAmount;
          }
        }
        if (countForDate < goalTarget) {
          const dailyGoalTx = await tx.xPTransaction.findUnique({
            where: { idempotencyKey: `daily-goal:${userId}:${targetDate}` },
          });
          if (dailyGoalTx) {
            const rev = await this.rewardLedger.reverseTransaction(
              tx,
              dailyGoalTx,
              options.reason ?? 'Daily coding goal no longer met after rejection',
              options.actorId,
            );
            xpAwardedDelta += rev.appliedAmount;
          }
        }
      }
    }

    const allLedger = await tx.xPTransaction.findMany({
      where: { userId },
      select: {
        amount: true,
        sourceCompletionId: true,
        metadata: true,
        createdAt: true,
      },
    });

    const xpByDate = new Map<string, number>();
    for (const entry of allLedger) {
      let localDate: string | null = null;
      if (entry.sourceCompletionId && completionDateMap.has(entry.sourceCompletionId)) {
        localDate = completionDateMap.get(entry.sourceCompletionId)!;
      } else if (
        entry.metadata &&
        typeof entry.metadata === 'object' &&
        typeof (entry.metadata as Record<string, unknown>).activityDate === 'string'
      ) {
        localDate = String((entry.metadata as Record<string, unknown>).activityDate);
      } else {
        localDate = getLocalDateString(entry.createdAt, timezone);
      }
      xpByDate.set(localDate, (xpByDate.get(localDate) ?? 0) + entry.amount);
    }

    const existingDailyRows = await tx.dailyActivity.findMany({
      where: { userId },
    });
    const allDates = new Set<string>([
      ...countsByDate.keys(),
      ...existingDailyRows.map((d) => d.activityDate),
    ]);

    for (const dateStr of allDates) {
      const completedProblems = countsByDate.get(dateStr) ?? 0;
      const xpEarned = Math.max(0, xpByDate.get(dateStr) ?? 0);
      const goalCompleted = completedProblems > 0 && completedProblems >= goalTarget;

      await tx.dailyActivity.upsert({
        where: {
          userId_activityDate: {
            userId,
            activityDate: dateStr,
          },
        },
        update: {
          completedProblems,
          xpEarned,
          goalTarget,
          goalCompleted,
        },
        create: {
          userId,
          activityDate: dateStr,
          completedProblems,
          xpEarned,
          goalTarget,
          goalCompleted,
        },
      });
    }

    return {
      activeDates: [...countsByDate.keys()].sort(),
      xpAwardedDelta,
      todayLocalDate,
      timezone,
    };
  }

  async getDailyGoalForUser(
    userId: string,
    config: GamificationConfigSummary,
    now = new Date(),
  ): Promise<DailyGoalResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true, dailyGoalTarget: true },
    });
    const timezone = normalizeTimeZone(user?.timezone);
    const target = user?.dailyGoalTarget ?? 1;
    const todayLocalDate = getLocalDateString(now, timezone);

    const todayRow = await this.prisma.dailyActivity.findUnique({
      where: {
        userId_activityDate: {
          userId,
          activityDate: todayLocalDate,
        },
      },
    });

    const completedToday = todayRow?.completedProblems ?? 0;
    return {
      target,
      allowedTargets: config.dailyGoalOptions,
      completedToday,
      goalCompleted: completedToday >= target,
      timezone,
      todayLocalDate,
      bonusXP: config.dailyGoalBonusXP,
    };
  }

  async listActivityEntries(userId: string, limitDays = 90): Promise<DailyActivityEntry[]> {
    const rows = await this.prisma.dailyActivity.findMany({
      where: { userId },
      orderBy: { activityDate: 'desc' },
      take: Math.min(365, Math.max(7, limitDays)),
    });

    return rows.map((row) => ({
      activityDate: row.activityDate,
      completedProblems: row.completedProblems,
      xpEarned: row.xpEarned,
      goalTarget: row.goalTarget,
      goalCompleted: row.goalCompleted,
    }));
  }
}
