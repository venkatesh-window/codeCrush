import { Inject, Injectable } from '@nestjs/common';
import { XPTransactionType as PrismaXPTransactionType } from '@prisma/client';
import {
  calculateConsecutiveStreaks,
  getLocalDateString,
  normalizeTimeZone,
  type GamificationConfigSummary,
  type StreakSummary,
} from '@codecrush/shared';
import { PrismaService } from '../../prisma/prisma.service';
import type { PrismaDbClient } from '../gamification.types';
import { RewardLedgerService } from '../xp/reward-ledger.service';

@Injectable()
export class StreaksService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RewardLedgerService) private readonly rewardLedger: RewardLedgerService,
  ) {}

  async syncStreaksAndMilestones(
    tx: PrismaDbClient,
    userId: string,
    activeDates: readonly string[],
    timezone: string,
    todayLocalDate: string,
    config: GamificationConfigSummary,
    options: {
      mode: 'award' | 'reconcile';
      reason?: string;
      actorId?: string | null;
    },
  ): Promise<{
    currentStreak: number;
    longestStreak: number;
    lastActivityDate: string | null;
    isTodayActive: boolean;
    xpAwardedDelta: number;
  }> {
    const existingRecord = await tx.userStreak.findUnique({
      where: { userId },
      select: { longestStreak: true },
    });

    const computed = calculateConsecutiveStreaks(activeDates, todayLocalDate);
    // On normal forward progression, preserve previously reached all-time longestStreak.
    const longestStreak =
      options.mode === 'award' && existingRecord
        ? Math.max(existingRecord.longestStreak, computed.longestStreak)
        : computed.longestStreak;

    await tx.userStreak.upsert({
      where: { userId },
      update: {
        currentStreak: computed.currentStreak,
        longestStreak,
        lastActivityDate: computed.lastActivityDate,
        timezone,
      },
      create: {
        userId,
        currentStreak: computed.currentStreak,
        longestStreak,
        lastActivityDate: computed.lastActivityDate,
        timezone,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: {
        streakDays: computed.currentStreak,
        timezone,
      },
    });

    let xpAwardedDelta = 0;

    for (const milestone of config.streakMilestones) {
      const idempotencyKey = `streak-milestone:${userId}:${milestone.days}`;
      if (options.mode === 'award' && computed.currentStreak >= milestone.days) {
        if (milestone.bonusXP > 0) {
          const res = await this.rewardLedger.appendTransaction(tx, {
            userId,
            amount: milestone.bonusXP,
            transactionType: PrismaXPTransactionType.STREAK_MILESTONE,
            idempotencyKey,
            description: `${milestone.days}-day coding streak milestone bonus`,
            metadata: {
              milestoneDays: milestone.days,
              activityDate: todayLocalDate,
            },
          });
          xpAwardedDelta += res.appliedAmount;
        }
      } else if (options.mode === 'reconcile' && longestStreak < milestone.days) {
        const existingTx = await tx.xPTransaction.findUnique({
          where: { idempotencyKey },
        });
        if (existingTx) {
          const rev = await this.rewardLedger.reverseTransaction(
            tx,
            existingTx,
            options.reason ?? `Streak fell below ${milestone.days}-day milestone after moderation`,
            options.actorId,
          );
          xpAwardedDelta += rev.appliedAmount;
        }
      }
    }

    return {
      currentStreak: computed.currentStreak,
      longestStreak,
      lastActivityDate: computed.lastActivityDate,
      isTodayActive: computed.isTodayActive,
      xpAwardedDelta,
    };
  }

  async getStreakSummaryForUser(
    userId: string,
    config: GamificationConfigSummary,
    now = new Date(),
  ): Promise<StreakSummary> {
    const [user, streakRow, activities] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { timezone: true, streakDays: true },
      }),
      this.prisma.userStreak.findUnique({ where: { userId } }),
      this.prisma.dailyActivity.findMany({
        where: { userId, completedProblems: { gt: 0 } },
        select: { activityDate: true },
      }),
    ]);

    const timezone = normalizeTimeZone(streakRow?.timezone ?? user?.timezone);
    const todayLocalDate = getLocalDateString(now, timezone);
    const computed = calculateConsecutiveStreaks(
      activities.map((a) => a.activityDate),
      todayLocalDate,
    );

    const longestStreak = Math.max(streakRow?.longestStreak ?? 0, computed.longestStreak);
    const currentStreak = computed.currentStreak;
    const sortedMilestones = [...config.streakMilestones].sort((a, b) => a.days - b.days);
    const nextMilestone = sortedMilestones.find((m) => m.days > currentStreak) ?? null;

    return {
      currentStreak,
      longestStreak,
      lastActivityDate: computed.lastActivityDate ?? streakRow?.lastActivityDate ?? null,
      timezone,
      todayLocalDate,
      isTodayActive: computed.isTodayActive,
      nextMilestoneDays: nextMilestone?.days ?? null,
      nextMilestoneBonusXP: nextMilestone?.bonusXP ?? null,
    };
  }
}
