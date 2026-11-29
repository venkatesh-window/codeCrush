import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  XPTransactionType as PrismaXPTransactionType,
  type Prisma,
  type XPTransaction,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { PrismaDbClient } from '../gamification.types';

export interface AppendLedgerInput {
  userId: string;
  amount: number;
  transactionType: PrismaXPTransactionType;
  idempotencyKey: string;
  sourceCompletionId?: string | null;
  sourceLevelId?: string | null;
  sourceAchievementId?: string | null;
  sourceCompetitionId?: string | null;
  reversedTransactionId?: string | null;
  description: string;
  metadata?: Record<string, unknown> | null;
  allowZero?: boolean;
}

export interface AppendLedgerResult {
  created: boolean;
  transaction: XPTransaction | null;
  appliedAmount: number;
  newTotalXP: number;
}

@Injectable()
export class RewardLedgerService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async appendTransaction(
    tx: PrismaDbClient,
    input: AppendLedgerInput,
  ): Promise<AppendLedgerResult> {
    const existing = await tx.xPTransaction.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });

    const user = await tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, totalXP: true, isDemo: true },
    });
    if (!user || user.isDemo) {
      throw new NotFoundException('Authenticated user account not found for XP ledger.');
    }

    if (existing) {
      return {
        created: false,
        transaction: existing,
        appliedAmount: 0,
        newTotalXP: user.totalXP,
      };
    }

    const requestedAmount = Math.trunc(input.amount);
    if (requestedAmount === 0 && !input.allowZero) {
      return {
        created: false,
        transaction: null,
        appliedAmount: 0,
        newTotalXP: user.totalXP,
      };
    }

    const projected = user.totalXP + requestedAmount;
    if (projected < 0 && input.transactionType === PrismaXPTransactionType.ADMIN_ADJUSTMENT) {
      throw new BadRequestException('Manual XP deduction cannot bring a player below 0 total XP.');
    }

    // Enforce ledger non-negativity invariant: totalXP never becomes negative.
    const appliedAmount = projected < 0 ? -user.totalXP : requestedAmount;
    if (appliedAmount === 0 && requestedAmount < 0) {
      return {
        created: false,
        transaction: null,
        appliedAmount: 0,
        newTotalXP: user.totalXP,
      };
    }

    const created = await tx.xPTransaction.create({
      data: {
        userId: user.id,
        amount: appliedAmount,
        transactionType: input.transactionType,
        idempotencyKey: input.idempotencyKey,
        sourceCompletionId: input.sourceCompletionId ?? null,
        sourceLevelId: input.sourceLevelId ?? null,
        sourceAchievementId: input.sourceAchievementId ?? null,
        sourceCompetitionId: input.sourceCompetitionId ?? null,
        reversedTransactionId: input.reversedTransactionId ?? null,
        description: input.description,
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });

    const nextTotalXP = Math.max(0, user.totalXP + appliedAmount);
    await tx.user.update({
      where: { id: user.id },
      data: { totalXP: nextTotalXP },
    });

    // Mark PostgreSQL-backed leaderboard aggregates dirty on ledger mutation.
    const metaDelegate = (
      tx as unknown as {
        leaderboardMeta?: { updateMany: (arg: { data: { isDirty: boolean } }) => Promise<unknown> };
      }
    ).leaderboardMeta;
    await metaDelegate?.updateMany({ data: { isDirty: true } });

    return {
      created: true,
      transaction: created,
      appliedAmount,
      newTotalXP: nextTotalXP,
    };
  }

  async reverseTransaction(
    tx: PrismaDbClient,
    original: XPTransaction,
    reason: string,
    actorId?: string | null,
  ): Promise<AppendLedgerResult> {
    if (original.amount <= 0) {
      const user = await tx.user.findUnique({
        where: { id: original.userId },
        select: { totalXP: true },
      });
      return {
        created: false,
        transaction: null,
        appliedAmount: 0,
        newTotalXP: user?.totalXP ?? 0,
      };
    }

    const alreadyReversed = await tx.xPTransaction.findFirst({
      where: { reversedTransactionId: original.id },
    });
    if (alreadyReversed) {
      const user = await tx.user.findUnique({
        where: { id: original.userId },
        select: { totalXP: true },
      });
      return {
        created: false,
        transaction: alreadyReversed,
        appliedAmount: 0,
        newTotalXP: user?.totalXP ?? 0,
      };
    }

    return this.appendTransaction(tx, {
      userId: original.userId,
      amount: -original.amount,
      transactionType: PrismaXPTransactionType.REVERSAL,
      idempotencyKey: `reversal:${original.id}`,
      sourceCompletionId: original.sourceCompletionId,
      sourceLevelId: original.sourceLevelId,
      sourceAchievementId: original.sourceAchievementId,
      reversedTransactionId: original.id,
      description: `Reversal of "${original.description}": ${reason}`,
      metadata: {
        reversedById: actorId ?? null,
        reason,
        originalType: original.transactionType,
      },
    });
  }

  async computeLedgerBalance(userId: string, db: PrismaDbClient = this.prisma): Promise<number> {
    const rows = await db.xPTransaction.findMany({
      where: { userId },
      select: { amount: true },
    });
    return rows.reduce((sum, row) => sum + row.amount, 0);
  }
}
