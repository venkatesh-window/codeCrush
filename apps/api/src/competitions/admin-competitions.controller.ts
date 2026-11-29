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
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AdminAdjustCompetitionStandingSchema,
  CancelCompetitionSchema,
  CreateCompetitionSchema,
  UpdateCompetitionSchema,
  UserRole,
  type AdminAdjustCompetitionStandingInput,
  type AdminCompetitionParticipantEntry,
  type CancelCompetitionInput,
  type CompetitionDetail,
  type CompetitionLeaderboardResponse,
  type CompetitionStandingRow,
  type CompetitionSummary,
  type CreateCompetitionInput,
  type UpdateCompetitionInput,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { CompetitionsVerificationService } from './competitions-verification.service';
import { CompetitionsService } from './competitions.service';

@Controller({
  path: 'admin/competitions',
  version: '1',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminCompetitionsController {
  constructor(
    @Inject(CompetitionsService) private readonly competitionsService: CompetitionsService,
    @Inject(CompetitionsVerificationService)
    private readonly verificationService: CompetitionsVerificationService,
  ) {}

  @Get()
  listAll(@CurrentUser() admin: AuthenticatedRequestUser): Promise<CompetitionSummary[]> {
    return this.competitionsService.listCompetitions(admin.id, { includeDrafts: true });
  }

  @Get(':id')
  getOne(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<CompetitionDetail> {
    return this.competitionsService.getCompetitionDetailById(admin.id, id, true);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(CreateCompetitionSchema)) body: CreateCompetitionInput,
  ): Promise<CompetitionDetail> {
    return this.competitionsService.createCompetition(admin.id, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateCompetitionSchema)) body: UpdateCompetitionInput,
  ): Promise<CompetitionDetail> {
    return this.competitionsService.updateCompetition(admin.id, id, body);
  }

  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  publish(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<CompetitionDetail> {
    return this.competitionsService.publishCompetition(admin.id, id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(CancelCompetitionSchema)) body: CancelCompetitionInput,
  ): Promise<CompetitionDetail> {
    return this.competitionsService.cancelCompetition(admin.id, id, body.reason);
  }

  @Post(':id/finalize')
  @HttpCode(HttpStatus.OK)
  finalize(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<{ standings: CompetitionStandingRow[]; rewardsAwardedCount: number }> {
    return this.verificationService.finalizeCompetition(admin.id, id);
  }

  @Get(':id/participants')
  listParticipants(@Param('id') id: string): Promise<AdminCompetitionParticipantEntry[]> {
    return this.competitionsService.listParticipantsAdmin(id);
  }

  @Get(':id/standings')
  getStandings(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<CompetitionLeaderboardResponse> {
    return this.verificationService.getCompetitionLeaderboard(admin.id, id, {
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 50,
    });
  }

  @Post(':id/standings/adjust')
  @HttpCode(HttpStatus.OK)
  adjustStanding(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(AdminAdjustCompetitionStandingSchema))
    body: AdminAdjustCompetitionStandingInput,
  ): Promise<CompetitionStandingRow[]> {
    return this.competitionsService.adminAdjustStanding(admin.id, id, body);
  }
}
