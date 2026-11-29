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
  UpdateDailyGoalSchema,
  UpdateTimezoneSchema,
  type AchievementItem,
  type AchievementsResponse,
  type ActivityOverviewResponse,
  type DailyGoalResponse,
  type PaginatedResponse,
  type RewardsSummaryResponse,
  type StreakSummary,
  type UpdateDailyGoalInput,
  type UpdateTimezoneInput,
  type XPTierSummary,
  type XPTransactionEntry,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { GamificationService } from './gamification.service';

@Controller({
  path: 'gamification',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class GamificationController {
  constructor(
    @Inject(GamificationService) private readonly gamificationService: GamificationService,
  ) {}

  @Get('rewards/summary')
  getRewardsSummary(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<RewardsSummaryResponse> {
    return this.gamificationService.getRewardsSummary(user.id);
  }

  @Get('rewards/ledger')
  getRewardsLedger(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('transactionType') transactionType?: string,
  ): Promise<PaginatedResponse<XPTransactionEntry>> {
    return this.gamificationService.getRewardsLedger(user.id, {
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      transactionType,
    });
  }

  @Get('xp')
  getXPTierSummary(@CurrentUser() user: AuthenticatedRequestUser): Promise<XPTierSummary> {
    return this.gamificationService.getXPSummary(user.id);
  }

  @Get('achievements')
  getAchievements(@CurrentUser() user: AuthenticatedRequestUser): Promise<AchievementsResponse> {
    return this.gamificationService.getUserAchievements(user.id);
  }

  @Get('achievements/:code')
  getAchievementByCode(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('code') code: string,
  ): Promise<AchievementItem> {
    return this.gamificationService.getUserAchievementByCode(user.id, code);
  }

  @Get('streaks')
  getStreaks(@CurrentUser() user: AuthenticatedRequestUser): Promise<StreakSummary> {
    return this.gamificationService.getStreaks(user.id);
  }

  @Get('activity')
  getActivity(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Query('days') days?: string,
  ): Promise<ActivityOverviewResponse> {
    return this.gamificationService.getActivityOverview(user.id, days ? Number(days) : 90);
  }

  @Get('daily-goal')
  getDailyGoal(@CurrentUser() user: AuthenticatedRequestUser): Promise<DailyGoalResponse> {
    return this.gamificationService.getDailyGoal(user.id);
  }

  @Patch('daily-goal')
  updateDailyGoal(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(UpdateDailyGoalSchema)) body: UpdateDailyGoalInput,
  ): Promise<DailyGoalResponse> {
    return this.gamificationService.updateDailyGoal(user.id, body.dailyGoalTarget);
  }

  @Patch('timezone')
  updateTimezone(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(UpdateTimezoneSchema)) body: UpdateTimezoneInput,
  ): Promise<StreakSummary> {
    return this.gamificationService.updateTimezone(user.id, body.timezone);
  }

  @Post('notifications/:id/dismiss')
  @HttpCode(HttpStatus.OK)
  dismissNotification(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<{ dismissed: boolean }> {
    return this.gamificationService.dismissNotification(user.id, id);
  }
}
