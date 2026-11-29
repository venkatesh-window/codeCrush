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
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import {
  ConfirmEmailChangeSchema,
  ForgotPasswordSchema,
  LoginSchema,
  RegisterSchema,
  RequestEmailChangeSchema,
  ResetPasswordSchema,
  VerifyEmailTokenSchema,
  type AccountActionAckResponse,
  type AuthSessionResponse,
  type ConfirmEmailChangeInput,
  type ForgotPasswordInput,
  type LoginInput,
  type RegisterInput,
  type RequestEmailChangeInput,
  type ResetPasswordInput,
  type UserProfile,
  type UserSessionSummary,
  type VerifyEmailTokenInput,
} from '@codecrush/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import type { AppEnv } from '../config/env.validation';
import type { AuthenticatedRequestUser } from './auth.types';
import { AuthService, type SessionClientContext } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { RefreshDto } from './dto/refresh.dto';
import { CsrfOriginGuard } from './guards/csrf-origin.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

export const REFRESH_COOKIE_NAME = 'cc_refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

function extractIpPrefix(req: Request): string | null {
  const raw = (req.ip || req.socket?.remoteAddress || '').trim();
  if (!raw) return null;
  const cleaned = raw.startsWith('::ffff:') ? raw.slice(7) : raw;
  if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    }
  }
  if (cleaned.includes(':')) {
    const segments = cleaned.split(':').slice(0, 3).join(':');
    return `${segments}::/48`;
  }
  return null;
}

function extractClientContext(req: Request): SessionClientContext {
  const rawUa = req.headers['user-agent'];
  const userAgent = typeof rawUa === 'string' ? rawUa.trim().slice(0, 180) : null;
  return {
    userAgent: userAgent && userAgent.length > 0 ? userAgent : null,
    ipPrefix: extractIpPrefix(req),
  };
}

@Controller({
  path: 'auth',
  version: '1',
})
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
  ) {}

  @Post('register')
  @Throttle({ auth: { limit: 10, ttl: 60000 } })
  async register(
    @Body(new ZodValidationPipe(RegisterSchema)) body: RegisterInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    const result = await this.authService.register(body, extractClientContext(req));
    this.setRefreshCookie(res, result.refreshToken);
    return {
      accessToken: result.accessToken,
      user: result.user,
    };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { limit: 10, ttl: 60000 } })
  async login(
    @Body(new ZodValidationPipe(LoginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    const result = await this.authService.login(body, extractClientContext(req));
    this.setRefreshCookie(res, result.refreshToken);
    return {
      accessToken: result.accessToken,
      user: result.user,
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfOriginGuard)
  @Throttle({ auth: { limit: 30, ttl: 60000 } })
  async refresh(
    @Req() req: Request,
    @Body() _body: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    const rawRefreshToken = cookies?.[REFRESH_COOKIE_NAME];

    try {
      const result = await this.authService.refresh(rawRefreshToken);
      this.setRefreshCookie(res, result.refreshToken);
      return {
        accessToken: result.accessToken,
        user: result.user,
      };
    } catch (error) {
      this.clearRefreshCookie(res);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfOriginGuard)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: true }> {
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    const rawRefreshToken = cookies?.[REFRESH_COOKIE_NAME];

    await this.authService.logout(rawRefreshToken);
    this.clearRefreshCookie(res);

    return { success: true };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMe(@CurrentUser() user: AuthenticatedRequestUser): Promise<UserProfile> {
    return this.authService.getMe(user.id);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { limit: 10, ttl: 60000 } })
  verifyEmail(
    @Body(new ZodValidationPipe(VerifyEmailTokenSchema)) body: VerifyEmailTokenInput,
  ): Promise<{ verified: boolean }> {
    return this.authService.verifyEmailToken(body);
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  resendVerification(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<AccountActionAckResponse> {
    return this.authService.resendVerificationEmail(user.id);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  forgotPassword(
    @Body(new ZodValidationPipe(ForgotPasswordSchema)) body: ForgotPasswordInput,
  ): Promise<AccountActionAckResponse> {
    return this.authService.forgotPassword(body);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  resetPassword(
    @Body(new ZodValidationPipe(ResetPasswordSchema)) body: ResetPasswordInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ reset: boolean }> {
    this.clearRefreshCookie(res);
    return this.authService.resetPassword(body);
  }

  @Post('email-change/request')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  requestEmailChange(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(RequestEmailChangeSchema)) body: RequestEmailChangeInput,
  ): Promise<AccountActionAckResponse> {
    return this.authService.requestEmailChange(user.id, body);
  }

  @Post('email-change/confirm')
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { limit: 10, ttl: 60000 } })
  confirmEmailChange(
    @Body(new ZodValidationPipe(ConfirmEmailChangeSchema)) body: ConfirmEmailChangeInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ updated: boolean }> {
    this.clearRefreshCookie(res);
    return this.authService.confirmEmailChange(body);
  }

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  listSessions(@CurrentUser() user: AuthenticatedRequestUser): Promise<UserSessionSummary[]> {
    return this.authService.listSessions(user.id, user.sessionId);
  }

  @Delete('sessions/:sessionId')
  @UseGuards(JwtAuthGuard)
  revokeSession(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('sessionId') sessionId: string,
  ): Promise<{ revoked: boolean }> {
    return this.authService.revokeSpecificSession(user.id, sessionId);
  }

  @Post('sessions/revoke-others')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  revokeOtherSessions(
    @CurrentUser() user: AuthenticatedRequestUser,
  ): Promise<{ revokedCount: number }> {
    return this.authService.revokeOtherSessions(user.id, user.sessionId);
  }

  private getCookieOptions(): CookieOptions {
    const isProduction = this.config.get('NODE_ENV', { infer: true }) === 'production';
    const domain = this.config.get('COOKIE_DOMAIN', { infer: true });
    const sameSite = this.config.get('COOKIE_SAME_SITE', { infer: true });
    const days = this.config.get('JWT_REFRESH_TTL_DAYS', { infer: true });

    return {
      httpOnly: true,
      secure: isProduction || sameSite === 'none',
      sameSite,
      path: REFRESH_COOKIE_PATH,
      maxAge: days * 24 * 60 * 60 * 1000,
      ...(domain ? { domain } : {}),
    };
  }

  private setRefreshCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE_NAME, token, this.getCookieOptions());
  }

  private clearRefreshCookie(res: Response): void {
    const opts = this.getCookieOptions();
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: opts.httpOnly,
      secure: opts.secure,
      sameSite: opts.sameSite,
      path: opts.path,
      ...(opts.domain ? { domain: opts.domain } : {}),
    });
  }
}
