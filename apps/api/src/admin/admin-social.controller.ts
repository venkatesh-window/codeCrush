import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ModerationReportStatus as PrismaModerationStatus,
  ProfileVisibility as PrismaVisibility,
} from '@prisma/client';
import {
  AdminModerateUserSchema,
  LeaderboardCategory,
  ModerationReportStatus,
  ProfileVisibility,
  ResolveModerationReportSchema,
  UserRole,
  type AdminModerateUserInput,
  type ModerationReportEntry,
  type ResolveModerationReportInput,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuditService } from '../audit/audit.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { LeaderboardsService } from '../leaderboards/leaderboards.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller({
  path: 'admin',
  version: '1',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminSocialController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Inject(LeaderboardsService) private readonly leaderboardsService: LeaderboardsService,
  ) {}

  @Get('social/reports')
  async listReports(): Promise<ModerationReportEntry[]> {
    const rows = await this.prisma.socialModerationReport.findMany({
      include: {
        reporter: { select: { username: true } },
        reportedUser: {
          select: { username: true, profileVisibility: true, isCompetitionSuspended: true },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    return rows.map((r) => ({
      id: r.id,
      reporterUsername: r.reporter.username,
      reportedUserId: r.reportedUserId,
      reportedUsername: r.reportedUser.username,
      reportedProfileVisibility: r.reportedUser.profileVisibility as ProfileVisibility,
      isCompetitionSuspended: r.reportedUser.isCompetitionSuspended,
      competitionId: r.competitionId,
      category: r.category,
      reason: r.reason,
      status: r.status as ModerationReportStatus,
      resolutionNote: r.resolutionNote,
      createdAt: r.createdAt.toISOString(),
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
    }));
  }

  @Post('social/reports/:id/resolve')
  @HttpCode(HttpStatus.OK)
  async resolveReport(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ResolveModerationReportSchema)) body: ResolveModerationReportInput,
  ): Promise<ModerationReportEntry> {
    const existing = await this.prisma.socialModerationReport.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Moderation report not found.');
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      if (body.disablePublicProfile || body.suspendCompetitions) {
        await tx.user.update({
          where: { id: existing.reportedUserId },
          data: {
            ...(body.disablePublicProfile
              ? { profileVisibility: PrismaVisibility.PRIVATE, showOnLeaderboard: false }
              : {}),
            ...(body.suspendCompetitions
              ? {
                  isCompetitionSuspended: true,
                  competitionSuspendedReason: body.resolutionNote,
                }
              : {}),
          },
        });
      }

      const row = await tx.socialModerationReport.update({
        where: { id: existing.id },
        data: {
          status: body.status as PrismaModerationStatus,
          resolutionNote: body.resolutionNote,
          reviewedById: admin.id,
          reviewedAt: now,
        },
        include: {
          reporter: { select: { username: true } },
          reportedUser: {
            select: { username: true, profileVisibility: true, isCompetitionSuspended: true },
          },
        },
      });

      await this.auditService.record(
        {
          actorId: admin.id,
          action: 'SOCIAL_REPORT_RESOLVED',
          entityType: 'SocialModerationReport',
          entityId: row.id,
          summary: `Marked social report ${row.id} ${body.status} for @${row.reportedUser.username}`,
          metadata: {
            disablePublicProfile: Boolean(body.disablePublicProfile),
            suspendCompetitions: Boolean(body.suspendCompetitions),
            resolutionNote: body.resolutionNote,
          },
        },
        tx,
      );

      return row;
    });

    await this.leaderboardsService.invalidateAllSnapshots();

    return {
      id: updated.id,
      reporterUsername: updated.reporter.username,
      reportedUserId: updated.reportedUserId,
      reportedUsername: updated.reportedUser.username,
      reportedProfileVisibility: updated.reportedUser.profileVisibility as ProfileVisibility,
      isCompetitionSuspended: updated.reportedUser.isCompetitionSuspended,
      competitionId: updated.competitionId,
      category: updated.category,
      reason: updated.reason,
      status: updated.status as ModerationReportStatus,
      resolutionNote: updated.resolutionNote,
      createdAt: updated.createdAt.toISOString(),
      reviewedAt: updated.reviewedAt?.toISOString() ?? null,
    };
  }

  @Post('social/users/:userId/moderate')
  @HttpCode(HttpStatus.OK)
  async moderateUser(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(AdminModerateUserSchema)) body: AdminModerateUserInput,
  ): Promise<{ updated: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDemo) {
      throw new NotFoundException('User account not found.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          ...(body.profileVisibility !== undefined
            ? { profileVisibility: body.profileVisibility as PrismaVisibility }
            : {}),
          ...(body.showOnLeaderboard !== undefined
            ? { showOnLeaderboard: body.showOnLeaderboard }
            : {}),
          ...(body.isCompetitionSuspended !== undefined
            ? {
                isCompetitionSuspended: body.isCompetitionSuspended,
                competitionSuspendedReason: body.isCompetitionSuspended ? body.reason : null,
              }
            : {}),
        },
      });

      await this.auditService.record(
        {
          actorId: admin.id,
          action: 'USER_SOCIAL_MODERATED',
          entityType: 'User',
          entityId: userId,
          summary: `Moderated social/competitive permissions for @${user.username}: ${body.reason}`,
          metadata: body as unknown as Record<string, unknown>,
        },
        tx,
      );
    });

    await this.leaderboardsService.invalidateAllSnapshots();
    return { updated: true };
  }

  @Post('leaderboards/rebuild')
  @HttpCode(HttpStatus.OK)
  async rebuildLeaderboards(@CurrentUser() admin: AuthenticatedRequestUser) {
    const categories = [
      LeaderboardCategory.GLOBAL_XP,
      LeaderboardCategory.WEEKLY_XP,
      LeaderboardCategory.PROBLEMS_SOLVED,
      LeaderboardCategory.STARS,
      LeaderboardCategory.LONGEST_STREAK,
      LeaderboardCategory.CURRENT_STREAK,
      LeaderboardCategory.WORLD_COMPLETION,
    ];
    const results = [];
    for (const cat of categories) {
      results.push(await this.leaderboardsService.rebuildCategorySnapshot(cat));
    }

    await this.auditService.record({
      actorId: admin.id,
      action: 'LEADERBOARDS_REBUILT',
      entityType: 'LeaderboardMeta',
      entityId: 'all',
      summary: `Rebuilt ${results.length} PostgreSQL leaderboard projections`,
    });

    return { rebuilt: results };
  }
}
