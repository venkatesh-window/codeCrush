import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CompletionVerificationStatus as PrismaVerificationStatus,
  Platform as PrismaPlatform,
  VerificationMethod as PrismaVerificationMethod,
  type Prisma,
} from '@prisma/client';
import type {
  AdminCompletionAuditEntry,
  CompletionVerificationStatus,
  PaginatedResponse,
  Platform,
  VerificationMethod,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import { GamificationEventHandler } from '../gamification/events/gamification-event.handler';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SubmissionsAdminService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Inject(GamificationEventHandler)
    private readonly gamificationEvents: GamificationEventHandler,
  ) {}

  async listCompletions(params: {
    page?: number;
    pageSize?: number;
    platform?: string;
    verificationStatus?: string;
    verificationMethod?: string;
    search?: string;
  }): Promise<PaginatedResponse<AdminCompletionAuditEntry>> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));

    const where: Prisma.UserProblemCompletionWhereInput = {};
    if (
      params.platform === PrismaPlatform.CODEFORCES ||
      params.platform === PrismaPlatform.LEETCODE
    ) {
      where.platform = params.platform;
    }
    if (
      params.verificationStatus === PrismaVerificationStatus.PLATFORM_VERIFIED ||
      params.verificationStatus === PrismaVerificationStatus.USER_CONFIRMED ||
      params.verificationStatus === PrismaVerificationStatus.REJECTED
    ) {
      where.verificationStatus = params.verificationStatus;
    }
    if (
      params.verificationMethod === PrismaVerificationMethod.CODEFORCES_API ||
      params.verificationMethod === PrismaVerificationMethod.LEETCODE_API ||
      params.verificationMethod === PrismaVerificationMethod.LEETCODE_USER_CONFIRMATION
    ) {
      where.verificationMethod = params.verificationMethod;
    }
    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { user: { username: { contains: q, mode: 'insensitive' } } },
        { problem: { title: { contains: q, mode: 'insensitive' } } },
        { problem: { externalProblemKey: { contains: q, mode: 'insensitive' } } },
        { platformSubmissionId: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [total, rows] = await Promise.all([
      this.prisma.userProblemCompletion.count({ where }),
      this.prisma.userProblemCompletion.findMany({
        where,
        orderBy: { solvedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: { select: { username: true } },
          problem: { select: { title: true, externalProblemKey: true } },
          level: { select: { levelNumber: true } },
          challengeLaunch: { select: { launchedAt: true } },
        },
      }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        username: row.user.username,
        problemId: row.problemId,
        problemTitle: row.problem.title,
        externalProblemKey: row.problem.externalProblemKey,
        levelId: row.levelId,
        levelNumber: row.level?.levelNumber ?? null,
        levelRevisionId: row.levelRevisionId,
        platform: (row.platform as Platform | null) ?? null,
        platformSubmissionId: row.platformSubmissionId,
        challengeLaunchId: row.challengeLaunchId,
        verificationMethod: (row.verificationMethod as VerificationMethod | null) ?? null,
        verificationStatus: row.verificationStatus as CompletionVerificationStatus,
        launchedAt: row.challengeLaunch?.launchedAt.toISOString() ?? null,
        submittedAt: row.submittedAt?.toISOString() ?? null,
        verifiedAt: row.verifiedAt?.toISOString() ?? null,
        solvedAt: row.solvedAt.toISOString(),
        metadata: (row.metadataJson as Record<string, unknown> | null) ?? null,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async rejectCompletion(
    adminId: string,
    completionId: string,
    reason: string,
  ): Promise<AdminCompletionAuditEntry> {
    const existing = await this.prisma.userProblemCompletion.findUnique({
      where: { id: completionId },
      include: {
        user: { select: { username: true } },
        problem: { select: { title: true, externalProblemKey: true } },
        level: { select: { levelNumber: true } },
        challengeLaunch: { select: { launchedAt: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException('Completion record not found.');
    }

    const rejectedAt = new Date();
    const existingMeta =
      existing.metadataJson && typeof existing.metadataJson === 'object'
        ? (existing.metadataJson as Record<string, unknown>)
        : {};

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.userProblemCompletion.update({
        where: { id: existing.id },
        data: {
          verificationStatus: PrismaVerificationStatus.REJECTED,
          verified: false,
          metadataJson: {
            ...existingMeta,
            rejectedById: adminId,
            rejectedAt: rejectedAt.toISOString(),
            rejectionReason: reason,
          } as Prisma.InputJsonValue,
        },
        include: {
          user: { select: { username: true } },
          problem: { select: { title: true, externalProblemKey: true } },
          level: { select: { levelNumber: true } },
          challengeLaunch: { select: { launchedAt: true } },
        },
      });

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'COMPLETION_REJECTED',
          entityType: 'UserProblemCompletion',
          entityId: row.id,
          summary: `Rejected completion for ${existing.user.username} on ${existing.problem.externalProblemKey}: ${reason}`,
          metadata: {
            userId: row.userId,
            problemId: row.problemId,
            previousStatus: existing.verificationStatus,
            verificationMethod: row.verificationMethod,
            reason,
          },
        },
        tx,
      );

      await this.gamificationEvents.handleCompletionRejectedInTx(
        tx,
        row.id,
        reason,
        adminId,
        rejectedAt,
      );

      return row;
    });

    return {
      id: updated.id,
      userId: updated.userId,
      username: updated.user.username,
      problemId: updated.problemId,
      problemTitle: updated.problem.title,
      externalProblemKey: updated.problem.externalProblemKey,
      levelId: updated.levelId,
      levelNumber: updated.level?.levelNumber ?? null,
      levelRevisionId: updated.levelRevisionId,
      platform: (updated.platform as Platform | null) ?? null,
      platformSubmissionId: updated.platformSubmissionId,
      challengeLaunchId: updated.challengeLaunchId,
      verificationMethod: (updated.verificationMethod as VerificationMethod | null) ?? null,
      verificationStatus: updated.verificationStatus as CompletionVerificationStatus,
      launchedAt: updated.challengeLaunch?.launchedAt.toISOString() ?? null,
      submittedAt: updated.submittedAt?.toISOString() ?? null,
      verifiedAt: updated.verifiedAt?.toISOString() ?? null,
      solvedAt: updated.solvedAt.toISOString(),
      metadata: (updated.metadataJson as Record<string, unknown> | null) ?? null,
    };
  }
}
