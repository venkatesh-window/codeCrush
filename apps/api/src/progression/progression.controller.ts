import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import type { AuthenticatedProgressionResponse } from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ProgressionService } from './progression.service';

@Controller({
  path: 'progression',
  version: '1',
})
export class ProgressionController {
  constructor(
    @Inject(ProgressionService) private readonly progressionService: ProgressionService,
  ) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMyProgression(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<AuthenticatedProgressionResponse> {
    return this.progressionService.getMyProgression(user.id);
  }
}
