import { Inject, Injectable } from '@nestjs/common';
import { Platform } from '@prisma/client';
import type { AdminDashboardStats } from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly auditService: AuditService,
  ) {}

  async getDashboardStats(): Promise<AdminDashboardStats> {
    const [
      totalProblems,
      activeProblems,
      leetcodeProblems,
      codeforcesProblems,
      totalLevels,
      publishedLevels,
      draftLevelsWithChanges,
      totalTopics,
      recentLogs,
    ] = await Promise.all([
      this.prisma.problem.count(),
      this.prisma.problem.count({ where: { isActive: true } }),
      this.prisma.problem.count({ where: { platform: Platform.LEETCODE, isActive: true } }),
      this.prisma.problem.count({ where: { platform: Platform.CODEFORCES, isActive: true } }),
      this.prisma.level.count(),
      this.prisma.level.count({ where: { isPublished: true } }),
      this.prisma.level.count({ where: { draftRevisionId: { not: null } } }),
      this.prisma.topic.count(),
      this.auditService.listLogs({ page: 1, pageSize: 10 }),
    ]);

    return {
      totalProblems,
      activeProblems,
      archivedProblems: Math.max(0, totalProblems - activeProblems),
      leetcodeProblems,
      codeforcesProblems,
      totalLevels,
      publishedLevels,
      incompleteLevels: Math.max(0, totalLevels - publishedLevels),
      draftLevelsWithChanges,
      totalTopics,
      recentAuditLogs: recentLogs.items,
    };
  }
}
