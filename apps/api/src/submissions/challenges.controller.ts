import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ConfirmWebLeetCodeCompletionSchema,
  CreateChallengeLaunchSchema,
  type ChallengeLaunchSummary,
  type CodeforcesSubmissionSyncResponse,
  type ConfirmWebLeetCodeCompletionInput,
  type CreateChallengeLaunchInput,
  type LeetCodeSubmissionSyncResponse,
  type ProblemCompletionSummary,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ChallengesService } from './challenges.service';
import { CodeforcesSubmissionsService } from './codeforces-submissions.service';
import { LeetCodeSubmissionsService } from './leetcode-submissions.service';

@Controller({
  path: 'challenges',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class ChallengesController {
  constructor(
    @Inject(ChallengesService) private readonly challengesService: ChallengesService,
    @Inject(CodeforcesSubmissionsService)
    private readonly codeforcesSubmissionsService: CodeforcesSubmissionsService,
    @Inject(LeetCodeSubmissionsService)
    private readonly leetCodeSubmissionsService: LeetCodeSubmissionsService,
  ) {}

  @Post('launches')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  createLaunch(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(CreateChallengeLaunchSchema)) body: CreateChallengeLaunchInput,
  ): Promise<ChallengeLaunchSummary> {
    return this.challengesService.createChallengeLaunch(user.id, body.levelId, body.problemId);
  }

  @Get('launches/active')
  listActiveLaunches(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<ChallengeLaunchSummary[]> {
    return this.challengesService.listActiveLaunches(user.id);
  }

  @Get('completions')
  listMyCompletions(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<ProblemCompletionSummary[]> {
    return this.challengesService.listUserCompletions(user.id);
  }

  @Post('codeforces/sync')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  syncCodeforcesSubmissions(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<CodeforcesSubmissionSyncResponse> {
    return this.codeforcesSubmissionsService.syncUserSubmissions(user.id);
  }

  @Post('leetcode/sync')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  syncLeetCodeSubmissions(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<LeetCodeSubmissionSyncResponse> {
    return this.leetCodeSubmissionsService.syncUserSubmissions(user.id);
  }

  @Post('leetcode/confirm')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  confirmLeetCodeChallengeInWeb(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(ConfirmWebLeetCodeCompletionSchema))
    body: ConfirmWebLeetCodeCompletionInput,
  ): Promise<ProblemCompletionSummary> {
    return this.leetCodeSubmissionsService.confirmLaunchInWeb(user.id, body);
  }
}
