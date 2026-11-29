import { Inject, Injectable } from '@nestjs/common';
import {
  CompletionVerificationStatus as PrismaVerificationStatus,
  LevelStatus as PrismaLevelStatus,
  ReconciliationDiscrepancyStatus as PrismaDiscrepancyStatus,
  XPTransactionType as PrismaXPTransactionType,
} from '@prisma/client';
import type { GamificationConfigSummary } from '@codecrush/shared';
import { PrismaService } from '../../prisma/prisma.service';
import type { PrismaDbClient } from '../gamification.types';
import { StarsService } from '../stars/stars.service';
import { RewardLedgerService } from '../xp/reward-ledger.service';

export interface NewlyCompletedLevelOutcome {
  levelId: string;
  levelNumber: number;
  starsEarned: number;
  levelBonusXP: number;
  unlockedNextLevelNumber: number | null;
  isGameCompleted: boolean;
}

@Injectable()
export class LevelUnlockService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(StarsService) private readonly starsService: StarsService,
    @Inject(RewardLedgerService) private readonly rewardLedger: RewardLedgerService,
  ) {}

  async recalculateProgression(
    tx: PrismaDbClient,
    userId: string,
    config: GamificationConfigSummary,
    options: {
      sourceCompletionId?: string | null;
      affectedLevelId?: string | null;
      mode: 'award' | 'reconcile' | 'revision_publish';
      reason?: string;
      actorId?: string | null;
      now?: Date;
    },
  ): Promise<{
    newlyCompletedLevels: NewlyCompletedLevelOutcome[];
    xpAwardedDelta: number;
    completedLevelsCount: number;
    currentLevel: number;
  }> {
    const now = options.now ?? new Date();
    const [user, levels, progressRows, eligibleCompletions] = await Promise.all([
      tx.user.findUnique({
        where: { id: userId },
        select: { id: true, currentLevel: true, gameCompletedAt: true },
      }),
      tx.level.findMany({
        orderBy: { levelNumber: 'asc' },
        include: {
          publishedRevision: {
            include: {
              slots: {
                orderBy: { slotOrder: 'asc' },
                select: { problemId: true },
              },
            },
          },
        },
      }),
      tx.userLevelProgress.findMany({ where: { userId } }),
      tx.userProblemCompletion.findMany({
        where: {
          userId,
          verificationStatus: { not: PrismaVerificationStatus.REJECTED },
        },
        select: { problemId: true },
      }),
    ]);

    if (!user || levels.length === 0) {
      return {
        newlyCompletedLevels: [],
        xpAwardedDelta: 0,
        completedLevelsCount: 0,
        currentLevel: user?.currentLevel ?? 1,
      };
    }

    const eligibleProblemIds = new Set(eligibleCompletions.map((c) => c.problemId));
    const progressByLevelId = new Map(progressRows.map((row) => [row.levelId, row]));

    const statusAfterPass = new Map<string, { status: PrismaLevelStatus; stars: number }>();
    const newlyCompletedLevels: NewlyCompletedLevelOutcome[] = [];
    let xpAwardedDelta = 0;

    // Sequential progression rule: Level 1 unlocked initially, Level N > 1 unlocked once Level N-1 is completed.
    let previousLevelCompleted = true;

    for (let idx = 0; idx < levels.length; idx += 1) {
      const level = levels[idx]!;
      const existing = progressByLevelId.get(level.id);
      const publishedSlots = level.isPublished ? (level.publishedRevision?.slots ?? []) : [];
      const hasFullPublishedSet = publishedSlots.length === 6;
      const completedSlotsCount = hasFullPublishedSet
        ? publishedSlots.filter((slot) => eligibleProblemIds.has(slot.problemId)).length
        : 0;
      const computedStars = this.starsService.computeStars(completedSlotsCount, config);

      const wasCompleted = existing?.status === PrismaLevelStatus.COMPLETED;
      const downstreamExists = levels.some((other) => {
        if (other.levelNumber <= level.levelNumber) return false;
        const downstreamProg = progressByLevelId.get(other.id);
        return (
          other.levelNumber <= user.currentLevel ||
          (downstreamProg && downstreamProg.status !== PrismaLevelStatus.LOCKED)
        );
      });

      if (wasCompleted) {
        if (completedSlotsCount === 6 || options.mode === 'revision_publish') {
          // Section 9: Preserve already completed level state & rewards if a new revision changed problems.
          statusAfterPass.set(level.id, {
            status: PrismaLevelStatus.COMPLETED,
            stars: Math.max(existing.stars, completedSlotsCount === 6 ? 3 : existing.stars),
          });
          previousLevelCompleted = true;
          continue;
        }

        // Section 23: Admin rejected a completion belonging to an already-completed level.
        const isAffectedLevel = !options.affectedLevelId || options.affectedLevelId === level.id;
        if (options.mode === 'reconcile' && isAffectedLevel) {
          const levelBonusTx = await tx.xPTransaction.findUnique({
            where: { idempotencyKey: `level-complete:${userId}:${level.id}` },
          });
          if (levelBonusTx) {
            const rev = await this.rewardLedger.reverseTransaction(
              tx,
              levelBonusTx,
              options.reason ?? `Completion rejected on Level ${level.levelNumber}`,
              options.actorId,
            );
            xpAwardedDelta += rev.appliedAmount;
          }

          if (downstreamExists) {
            await tx.progressionDiscrepancy.create({
              data: {
                userId,
                levelId: level.id,
                completionId: options.sourceCompletionId ?? null,
                reason: `Completed Level ${level.levelNumber} dropped to ${completedSlotsCount}/6 after rejection while downstream progression already unlocked.`,
                status: PrismaDiscrepancyStatus.OPEN,
              },
            });
          }

          const nextStatus =
            completedSlotsCount > 0 ? PrismaLevelStatus.IN_PROGRESS : PrismaLevelStatus.UNLOCKED;
          await tx.userLevelProgress.update({
            where: { id: existing.id },
            data: {
              status: nextStatus,
              stars: computedStars,
              completedAt: null,
            },
          });
          statusAfterPass.set(level.id, { status: nextStatus, stars: computedStars });
          previousLevelCompleted = false;
          continue;
        }

        statusAfterPass.set(level.id, {
          status: PrismaLevelStatus.COMPLETED,
          stars: existing.stars,
        });
        previousLevelCompleted = true;
        continue;
      }

      const isAlreadyUnlocked =
        level.levelNumber === 1 ||
        previousLevelCompleted ||
        (existing !== undefined && existing.status !== PrismaLevelStatus.LOCKED);

      if (!isAlreadyUnlocked) {
        statusAfterPass.set(level.id, {
          status: PrismaLevelStatus.LOCKED,
          stars: 0,
        });
        previousLevelCompleted = false;
        continue;
      }

      if (hasFullPublishedSet && completedSlotsCount === 6) {
        await tx.userLevelProgress.upsert({
          where: {
            userId_levelId: {
              userId,
              levelId: level.id,
            },
          },
          update: {
            status: PrismaLevelStatus.COMPLETED,
            stars: 3,
            completedAt: existing?.completedAt ?? now,
          },
          create: {
            userId,
            levelId: level.id,
            status: PrismaLevelStatus.COMPLETED,
            stars: 3,
            completedAt: now,
          },
        });

        let awardedLevelXP = 0;
        if (config.levelCompletionBonusXP > 0) {
          const bonusRes = await this.rewardLedger.appendTransaction(tx, {
            userId,
            amount: config.levelCompletionBonusXP,
            transactionType: PrismaXPTransactionType.LEVEL_COMPLETION,
            idempotencyKey: `level-complete:${userId}:${level.id}`,
            sourceLevelId: level.id,
            sourceCompletionId: options.sourceCompletionId ?? null,
            description: `Completed Level ${level.levelNumber}: ${level.title}`,
            metadata: { levelNumber: level.levelNumber },
          });
          awardedLevelXP = bonusRes.appliedAmount;
          xpAwardedDelta += awardedLevelXP;
        }

        const nextLevel = levels[idx + 1] ?? null;
        if (nextLevel) {
          const nextExisting = progressByLevelId.get(nextLevel.id);
          if (!nextExisting || nextExisting.status === PrismaLevelStatus.LOCKED) {
            await tx.userLevelProgress.upsert({
              where: {
                userId_levelId: {
                  userId,
                  levelId: nextLevel.id,
                },
              },
              update: {
                status: PrismaLevelStatus.CURRENT,
                stars: 0,
              },
              create: {
                userId,
                levelId: nextLevel.id,
                status: PrismaLevelStatus.CURRENT,
                stars: 0,
              },
            });
          }
        }

        if (level.levelNumber === 100 && !user.gameCompletedAt) {
          await tx.user.update({
            where: { id: userId },
            data: { gameCompletedAt: now },
          });
        }

        newlyCompletedLevels.push({
          levelId: level.id,
          levelNumber: level.levelNumber,
          starsEarned: 3,
          levelBonusXP: awardedLevelXP,
          unlockedNextLevelNumber: nextLevel ? nextLevel.levelNumber : null,
          isGameCompleted: level.levelNumber === 100,
        });

        statusAfterPass.set(level.id, { status: PrismaLevelStatus.COMPLETED, stars: 3 });
        previousLevelCompleted = true;
        continue;
      }

      const activeStatus =
        completedSlotsCount > 0
          ? PrismaLevelStatus.IN_PROGRESS
          : level.levelNumber === 1 && !existing
            ? PrismaLevelStatus.CURRENT
            : existing?.status === PrismaLevelStatus.CURRENT
              ? PrismaLevelStatus.CURRENT
              : PrismaLevelStatus.UNLOCKED;

      await tx.userLevelProgress.upsert({
        where: {
          userId_levelId: {
            userId,
            levelId: level.id,
          },
        },
        update: {
          status: activeStatus,
          stars: computedStars,
          completedAt: null,
        },
        create: {
          userId,
          levelId: level.id,
          status: activeStatus,
          stars: computedStars,
        },
      });

      statusAfterPass.set(level.id, { status: activeStatus, stars: computedStars });
      previousLevelCompleted = false;
    }

    const completedLevelsCount = [...statusAfterPass.values()].filter(
      (entry) => entry.status === PrismaLevelStatus.COMPLETED,
    ).length;

    // Pick lowest unlocked non-completed level as currentLevel (or 100 when all levels are mastered).
    let nextCurrentLevel = 100;
    for (const level of levels) {
      const state = statusAfterPass.get(level.id);
      if (
        state &&
        state.status !== PrismaLevelStatus.COMPLETED &&
        state.status !== PrismaLevelStatus.LOCKED
      ) {
        nextCurrentLevel = level.levelNumber;
        break;
      }
    }
    const finalCurrentLevel = Math.max(user.currentLevel, Math.min(100, nextCurrentLevel));

    await tx.user.update({
      where: { id: userId },
      data: {
        completedLevels: completedLevelsCount,
        currentLevel: finalCurrentLevel,
      },
    });

    return {
      newlyCompletedLevels,
      xpAwardedDelta,
      completedLevelsCount,
      currentLevel: finalCurrentLevel,
    };
  }
}
