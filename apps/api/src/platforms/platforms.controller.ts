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
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ConnectCodeforcesSchema,
  ConnectLeetCodeSchema,
  type CodeforcesRatingHistoryResponse,
  type ConnectCodeforcesInput,
  type ConnectLeetCodeInput,
  type PlatformAccountSummary,
  type PlatformAccountsResponse,
  type PlatformIntegrationStatusResponse,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PlatformsService } from './platforms.service';

@Controller({
  path: 'platforms',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class PlatformsController {
  constructor(@Inject(PlatformsService) private readonly platformsService: PlatformsService) {}

  @Get('accounts')
  listAccounts(@CurrentUser() user: AuthenticatedRequestUser): Promise<PlatformAccountsResponse> {
    return this.platformsService.listUserAccounts(user.id);
  }

  @Post('accounts/leetcode')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  connectLeetCode(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(ConnectLeetCodeSchema)) body: ConnectLeetCodeInput,
  ): Promise<PlatformAccountSummary> {
    return this.platformsService.connectLeetCode(user.id, body.username);
  }

  @Post('accounts/codeforces')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  connectCodeforces(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(ConnectCodeforcesSchema)) body: ConnectCodeforcesInput,
  ): Promise<PlatformAccountSummary> {
    return this.platformsService.connectCodeforces(user.id, body.handle);
  }

  @Post('accounts/codeforces/sync')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  syncCodeforces(@CurrentUser() user: AuthenticatedRequestUser): Promise<PlatformAccountSummary> {
    return this.platformsService.syncCodeforces(user.id);
  }

  @Get('accounts/codeforces/rating')
  getCodeforcesRating(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<CodeforcesRatingHistoryResponse> {
    return this.platformsService.getCodeforcesRatingHistory(user.id);
  }

  @Get('accounts/:platform/status')
  getStatus(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('platform') platform: string,
  ): Promise<PlatformIntegrationStatusResponse> {
    return this.platformsService.getPlatformStatus(user.id, platform);
  }

  @Delete('accounts/:platform')
  disconnect(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('platform') platform: string,
  ): Promise<PlatformAccountSummary> {
    return this.platformsService.disconnectPlatform(user.id, platform);
  }
}
