import { Inject, Injectable } from '@nestjs/common';
import { Difficulty as PrismaDifficulty, type Prisma } from '@prisma/client';
import {
  Difficulty,
  XPTransactionType,
  computeXPTierProgress,
  type GamificationConfigSummary,
  type PaginatedResponse,
  type XPBreakdownEntry,
  type XPTierSummary,
  type XPTransactionEntry,
} from '@codecrush/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { GamificationRepository } from '../gamification.repository';

@Injectable()
export class XPService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(GamificationRepository) private readonly repository: GamificationRepository,
  ) {}

  getProblemXPForDifficulty(
    config: GamificationConfigSummary,
    difficulty: Difficulty | PrismaDifficulty,
  ): number {
    const level = String(difficulty);
    if (level === 'HARD') {
      return config.hardProblemXP;
    }
    if (level === 'MEDIUM') {
      return config.mediumProblemXP;
    }
    return config.easyProblemXP;
  }

  async getTierSummaryForUser(userId: string): Promise<XPTierSummary> {
    const [user, config] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { totalXP: true } }),
      this.repository.getOrInitConfig(),
    ]);
    return computeXPTierProgress(user?.totalXP ?? 0, config.xpTiers);
  }

  async getBreakdownForUser(userId: string): Promise<XPBreakdownEntry[]> {
    const rows = await this.prisma.xPTransaction.findMany({
      where: { userId },
      select: {
        transactionType: true,
        amount: true,
      },
    });

    const grouped = new Map<XPTransactionType, { totalAmount: number; transactionCount: number }>();
    for (const row of rows) {
      const type = row.transactionType as XPTransactionType;
      const prev = grouped.get(type) ?? { totalAmount: 0, transactionCount: 0 };
      prev.totalAmount += row.amount;
      prev.transactionCount += 1;
      grouped.set(type, prev);
    }

    return [...grouped.entries()].map(([transactionType, stats]) => ({
      transactionType,
      totalAmount: stats.totalAmount,
      transactionCount: stats.transactionCount,
    }));
  }

  async listLedger(
    userId: string,
    params: { page?: number; pageSize?: number; transactionType?: string } = {},
  ): Promise<PaginatedResponse<XPTransactionEntry>> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));

    const where: Prisma.XPTransactionWhereInput = { userId };
    if (
      params.transactionType &&
      Object.values(XPTransactionType).includes(params.transactionType as XPTransactionType)
    ) {
      where.transactionType = params.transactionType as XPTransactionType;
    }

    const [total, rows] = await Promise.all([
      this.prisma.xPTransaction.count({ where }),
      this.prisma.xPTransaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        amount: row.amount,
        transactionType: row.transactionType as XPTransactionType,
        idempotencyKey: row.idempotencyKey,
        sourceCompletionId: row.sourceCompletionId,
        sourceLevelId: row.sourceLevelId,
        sourceAchievementId: row.sourceAchievementId,
        sourceCompetitionId: row.sourceCompetitionId ?? null,
        reversedTransactionId: row.reversedTransactionId,
        description: row.description,
        metadata: (row.metadata as Record<string, unknown> | null) ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }
}
