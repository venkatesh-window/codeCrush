import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ConfirmLeetCodeCompetitionSchema,
  type CompetitionDetail,
  type CompetitionLeaderboardResponse,
  type CompetitionParticipantStatus,
  type CompetitionResultSummary,
  type CompetitionStandingRow,
  type CompetitionSummary,
  type ConfirmLeetCodeCompetitionInput,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { CompetitionsVerificationService } from './competitions-verification.service';
import { CompetitionsService } from './competitions.service';

@Controller({
  path: 'competitions',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class CompetitionsController {
  constructor(
    @Inject(CompetitionsService) private readonly competitionsService: CompetitionsService,
    @Inject(CompetitionsVerificationService)
    private readonly verificationService: CompetitionsVerificationService,
  ) {}

  @Get()
  listCompetitions(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Query('status') status?: string,
    @Query('visibility') visibility?: string,
  ): Promise<CompetitionSummary[]> {
    return this.competitionsService.listCompetitions(user.id, {
      includeDrafts: false,
      status,
      visibility,
    });
  }

  @Get(':slug')
  getCompetition(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('slug') slug: string,
  ): Promise<CompetitionDetail> {
    return this.competitionsService.getCompetitionDetailBySlug(user.id, slug);
  }

  @Post(':id/register')
  @HttpCode(HttpStatus.OK)
  register(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<{ status: CompetitionParticipantStatus; registeredAt: string }> {
    return this.competitionsService.registerParticipant(user.id, id);
  }

  @Delete(':id/register')
  withdraw(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<{ withdrawn: boolean }> {
    return this.competitionsService.withdrawRegistration(user.id, id);
  }

  @Post(':id/join')
  @HttpCode(HttpStatus.OK)
  join(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<{ joined: boolean }> {
    return this.competitionsService.joinCompetition(user.id, id);
  }

  @Post(':id/codeforces/sync')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  syncCodeforces(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<{ newAttemptsCount: number; standing: CompetitionStandingRow | null }> {
    return this.verificationService.syncCodeforcesAttempts(user.id, id);
  }

  @Post(':id/leetcode/confirm')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  confirmLeetCode(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ConfirmLeetCodeCompetitionSchema))
    body: ConfirmLeetCodeCompetitionInput,
  ): Promise<{ standing: CompetitionStandingRow | null }> {
    return this.verificationService.confirmLeetCodeAttempt(user.id, id, body);
  }

  @Get(':id/standings')
  getStandings(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<CompetitionLeaderboardResponse> {
    return this.verificationService.getCompetitionLeaderboard(user.id, id, {
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 25,
    });
  }

  @Get(':id/results')
  getResults(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<CompetitionResultSummary> {
    return this.competitionsService.getCompetitionResults(user.id, id);
  }
}
