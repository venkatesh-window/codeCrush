import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import {
  ConfirmLeetCodeCompletionSchema,
  ExchangePairingCodeSchema,
  ExtensionRefreshSchema,
  type ConfirmLeetCodeCompletionInput,
  type ExchangePairingCodeInput,
  type ExtensionActiveChallenge,
  type ExtensionExchangeResponse,
  type ExtensionPairingCodeResponse,
  type ExtensionRefreshInput,
  type ExtensionStatusResponse,
  type ProblemCompletionSummary,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { CurrentExtensionUser } from './decorators/current-extension-user.decorator';
import type { AuthenticatedExtensionUser } from './extension.types';
import { ExtensionsService } from './extensions.service';
import { ExtensionAuthGuard } from './guards/extension-auth.guard';
import { JwtOrExtensionAuthGuard } from './guards/jwt-or-extension-auth.guard';

@Controller({
  path: 'extensions',
  version: '1',
})
export class ExtensionsController {
  constructor(@Inject(ExtensionsService) private readonly extensionsService: ExtensionsService) {}

  @Post('pairing-codes')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  createPairingCode(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<ExtensionPairingCodeResponse> {
    return this.extensionsService.createPairingCode(user.id);
  }

  @Post('pair')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  pairExtension(
    @Body(new ZodValidationPipe(ExchangePairingCodeSchema)) body: ExchangePairingCodeInput,
  ): Promise<ExtensionExchangeResponse> {
    return this.extensionsService.exchangePairingCode(body);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  refreshExtensionToken(
    @Body(new ZodValidationPipe(ExtensionRefreshSchema)) body: ExtensionRefreshInput,
  ): Promise<ExtensionExchangeResponse> {
    return this.extensionsService.refreshSession(body);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ExtensionAuthGuard)
  logoutExtension(
    @CurrentExtensionUser() extensionUser: AuthenticatedExtensionUser,
  ): Promise<{ revoked: boolean }> {
    return this.extensionsService.logoutInstallation(
      extensionUser.userId,
      extensionUser.installationId,
    );
  }

  @Post('revoke-all')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  revokeAllExtensions(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<{ revokedCount: number }> {
    return this.extensionsService.revokeAllInstallations(user.id);
  }

  @Get('status')
  @UseGuards(JwtOrExtensionAuthGuard)
  getExtensionStatus(
    @Req()
    request: Request & {
      user?: AuthenticatedRequestUser;
      extensionUser?: AuthenticatedExtensionUser;
    },
  ): Promise<ExtensionStatusResponse> {
    const userId = request.extensionUser?.userId ?? request.user?.id;
    if (!userId) {
      throw new UnauthorizedException('Authentication is required.');
    }
    return this.extensionsService.getStatus(userId);
  }

  @Get('challenges/active')
  @UseGuards(ExtensionAuthGuard)
  listActiveChallenges(
    @CurrentExtensionUser() extensionUser: AuthenticatedExtensionUser,
    @Query('tabUrl') tabUrl?: string,
  ): Promise<{
    challenges: ExtensionActiveChallenge[];
    matchedSlug: string | null;
    matchingChallenge: ExtensionActiveChallenge | null;
  }> {
    return this.extensionsService.listActiveLeetCodeChallenges(extensionUser.userId, tabUrl);
  }

  @Post('challenges/confirm')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ExtensionAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  confirmLeetCodeChallenge(
    @CurrentExtensionUser() extensionUser: AuthenticatedExtensionUser,
    @Body(new ZodValidationPipe(ConfirmLeetCodeCompletionSchema))
    body: ConfirmLeetCodeCompletionInput,
  ): Promise<ProblemCompletionSummary> {
    return this.extensionsService.confirmLeetCodeCompletion(
      extensionUser.userId,
      extensionUser.sessionId,
      body,
    );
  }

  @Get('completions/recent')
  @UseGuards(ExtensionAuthGuard)
  listRecentCompletions(
    @CurrentExtensionUser() extensionUser: AuthenticatedExtensionUser,
  ): Promise<ProblemCompletionSummary[]> {
    return this.extensionsService.listRecentLeetCodeCompletions(extensionUser.userId);
  }
}
