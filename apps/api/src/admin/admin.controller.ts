import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import type { Difficulty, Platform } from '@prisma/client';
import {
  CreateProblemSchema,
  CreateTopicSchema,
  ImportProblemsCommitSchema,
  ImportProblemsValidateSchema,
  PublishLevelSchema,
  RejectCompletionSchema,
  SaveLevelDraftSchema,
  UpdateProblemSchema,
  UpdateTopicSchema,
  UserRole,
  type AdminAuditLogEntry,
  type AdminCompletionAuditEntry,
  type AdminDashboardStats,
  type AdminLevelDetail,
  type AdminLevelSummary,
  type CatalogProblem,
  type CreateProblemInput,
  type CreateTopicInput,
  type ImportCommitResult,
  type ImportProblemsCommitInput,
  type ImportProblemsValidateInput,
  type ImportValidationSummary,
  type LevelRevisionSummary,
  type PaginatedResponse,
  type PublishLevelInput,
  type RejectCompletionInput,
  type SaveLevelDraftInput,
  type TopicSummary,
  type UpdateProblemInput,
  type UpdateTopicInput,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ImportsService } from '../imports/imports.service';
import { LevelRevisionsService } from '../level-revisions/level-revisions.service';
import { ProblemsService } from '../problems/problems.service';
import { TopicsService } from '../problems/topics.service';
import { SubmissionsAdminService } from '../submissions/submissions-admin.service';
import { AdminService } from './admin.service';

@Controller({
  path: 'admin',
  version: '1',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(
    @Inject(AdminService) private readonly adminService: AdminService,
    @Inject(ProblemsService) private readonly problemsService: ProblemsService,
    @Inject(TopicsService) private readonly topicsService: TopicsService,
    @Inject(ImportsService) private readonly importsService: ImportsService,
    @Inject(LevelRevisionsService) private readonly levelRevisionsService: LevelRevisionsService,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Inject(SubmissionsAdminService)
    private readonly submissionsAdminService: SubmissionsAdminService,
  ) {}

  @Get('dashboard')
  getDashboard(): Promise<AdminDashboardStats> {
    return this.adminService.getDashboardStats();
  }

  @Get('problems/export')
  async exportProblemsCsv(
    @Res({ passthrough: true }) res: Response,
    @Query('search') search?: string,
    @Query('platform') platform?: Platform,
    @Query('difficulty') difficulty?: Difficulty,
    @Query('topic') topic?: string,
    @Query('isActive') isActive?: string,
  ): Promise<string> {
    const csv = await this.problemsService.exportProblemsCsv({
      search,
      platform,
      difficulty,
      topic,
      isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="codecrush-problems.csv"');
    return csv;
  }

  @Get('problems')
  listProblems(
    @Query('search') search?: string,
    @Query('platform') platform?: Platform,
    @Query('difficulty') difficulty?: Difficulty,
    @Query('topic') topic?: string,
    @Query('isActive') isActive?: string,
    @Query('unassignedOnly') unassignedOnly?: string,
    @Query('sortBy') sortBy?: 'createdAt' | 'title' | 'difficulty' | 'platformRating' | 'platform',
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PaginatedResponse<CatalogProblem>> {
    return this.problemsService.listAdminProblems({
      search,
      platform,
      difficulty,
      topic,
      isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined,
      unassignedOnly: unassignedOnly === 'true',
      sortBy,
      sortOrder,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Post('problems')
  createProblem(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(CreateProblemSchema)) body: CreateProblemInput,
  ): Promise<CatalogProblem> {
    return this.problemsService.createProblem(admin.id, body);
  }

  @Patch('problems/:id')
  updateProblem(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateProblemSchema)) body: UpdateProblemInput,
  ): Promise<CatalogProblem> {
    return this.problemsService.updateProblem(admin.id, id, body);
  }

  @Post('problems/:id/archive')
  @HttpCode(HttpStatus.OK)
  archiveProblem(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body() body?: { isActive?: boolean },
  ): Promise<CatalogProblem> {
    const nextActive = typeof body?.isActive === 'boolean' ? body.isActive : false;
    return this.problemsService.setArchiveState(admin.id, id, nextActive);
  }

  @Post('imports/problems/validate')
  @HttpCode(HttpStatus.OK)
  validateImport(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(ImportProblemsValidateSchema)) body: ImportProblemsValidateInput,
  ): Promise<ImportValidationSummary> {
    return this.importsService.validateImport(admin.id, body);
  }

  @Post('imports/problems/commit')
  @HttpCode(HttpStatus.OK)
  commitImport(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(ImportProblemsCommitSchema)) body: ImportProblemsCommitInput,
  ): Promise<ImportCommitResult> {
    return this.importsService.commitImport(admin.id, body);
  }

  @Get('imports/:id/report')
  async getImportErrorReport(
    @Param('id') id: string,
    @Query('format') format: 'json' | 'csv' = 'json',
    @Res({ passthrough: true }) res: Response,
  ) {
    const report = await this.importsService.getBatchErrorReport(
      id,
      format === 'csv' ? 'csv' : 'json',
    );
    if (report.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${report.fileName}"`);
      return report.csv;
    }
    return report;
  }

  @Get('levels')
  listLevels(
    @Query('worldId') worldId?: string,
    @Query('publishedState') publishedState?: 'all' | 'published' | 'unpublished' | 'has_draft',
    @Query('search') search?: string,
  ): Promise<AdminLevelSummary[]> {
    return this.levelRevisionsService.listAdminLevels({
      worldId,
      publishedState,
      search,
    });
  }

  @Get('levels/:levelId')
  getLevelDetail(@Param('levelId') levelId: string): Promise<AdminLevelDetail> {
    return this.levelRevisionsService.getAdminLevelDetail(levelId);
  }

  @Put('levels/:levelId/draft')
  saveLevelDraft(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('levelId') levelId: string,
    @Body(new ZodValidationPipe(SaveLevelDraftSchema)) body: SaveLevelDraftInput,
  ): Promise<AdminLevelDetail> {
    return this.levelRevisionsService.saveDraft(admin.id, levelId, body);
  }

  @Post('levels/:levelId/publish')
  @HttpCode(HttpStatus.OK)
  publishLevel(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('levelId') levelId: string,
    @Body(new ZodValidationPipe(PublishLevelSchema)) body: PublishLevelInput,
  ): Promise<AdminLevelDetail> {
    return this.levelRevisionsService.publishLevel(admin.id, levelId, body);
  }

  @Get('levels/:levelId/revisions')
  listLevelRevisions(@Param('levelId') levelId: string): Promise<LevelRevisionSummary[]> {
    return this.levelRevisionsService.listRevisions(levelId);
  }

  @Get('topics')
  listTopics(): Promise<TopicSummary[]> {
    return this.topicsService.listTopics();
  }

  @Post('topics')
  createTopic(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(CreateTopicSchema)) body: CreateTopicInput,
  ): Promise<TopicSummary> {
    return this.topicsService.createTopic(admin.id, body);
  }

  @Patch('topics/:id')
  updateTopic(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateTopicSchema)) body: UpdateTopicInput,
  ): Promise<TopicSummary> {
    return this.topicsService.updateTopic(admin.id, id, body);
  }

  @Get('audit-logs')
  listAuditLogs(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('entityType') entityType?: string,
    @Query('action') action?: string,
  ): Promise<PaginatedResponse<AdminAuditLogEntry>> {
    return this.auditService.listLogs({
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      entityType,
      action,
    });
  }

  @Get('completions')
  listCompletions(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('platform') platform?: string,
    @Query('verificationStatus') verificationStatus?: string,
    @Query('verificationMethod') verificationMethod?: string,
    @Query('search') search?: string,
  ): Promise<PaginatedResponse<AdminCompletionAuditEntry>> {
    return this.submissionsAdminService.listCompletions({
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      platform,
      verificationStatus,
      verificationMethod,
      search,
    });
  }

  @Post('completions/:id/reject')
  @HttpCode(HttpStatus.OK)
  rejectCompletion(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(RejectCompletionSchema)) body: RejectCompletionInput,
  ): Promise<AdminCompletionAuditEntry> {
    return this.submissionsAdminService.rejectCompletion(admin.id, id, body.reason);
  }
}
