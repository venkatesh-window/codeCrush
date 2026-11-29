import { Controller, Get, Inject, Param, Query, UseGuards } from '@nestjs/common';
import {
  LeaderboardCategory,
  type LeaderboardResponse,
  type LeaderboardSelfRank,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LeaderboardsService } from './leaderboards.service';

@Controller({
  path: 'leaderboards',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class LeaderboardsController {
  constructor(
    @Inject(LeaderboardsService) private readonly leaderboardsService: LeaderboardsService,
  ) {}

  @Get('global')
  getGlobal(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Query('metric') metric?: LeaderboardCategory,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<LeaderboardResponse> {
    return this.leaderboardsService.getGlobalLeaderboard(user.id, {
      metric,
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
    });
  }

  @Get('weekly')
  getWeekly(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Query('weekOffset') weekOffset?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<LeaderboardResponse> {
    return this.leaderboardsService.getWeeklyLeaderboard(user.id, {
      weekOffset: weekOffset ? Number(weekOffset) : 0,
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
    });
  }

  @Get('friends')
  getFriends(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Query('metric') metric?: 'WEEKLY_XP' | 'GLOBAL_XP',
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<LeaderboardResponse> {
    return this.leaderboardsService.getFriendsLeaderboard(user.id, {
      metric,
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
    });
  }

  @Get(':category/me')
  getMyRank(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('category') category: string,
  ): Promise<LeaderboardSelfRank> {
    return this.leaderboardsService.getMyLeaderboardRank(user.id, category);
  }
}
