import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AccountActionTokenPurpose, type User } from '@prisma/client';
import * as argon2 from 'argon2';
import {
  UserRole,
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
import type { AppEnv } from '../config/env.validation';
import { EmailService } from '../email/email.service';
import { mapUserToProfile } from '../users/user-profile.mapper';
import { AuthRepository } from './auth.repository';
import type { AccessTokenPayload, RefreshTokenPayload } from './auth.types';

// Precomputed valid Argon2id digest used to equalize timing when account is missing.
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHRzYWx0c2FsdA$8xQ2e2vQxR0jD4l2t5v1y8m7w6n4p3q2r1s0t9u8v7w';

export interface SessionClientContext {
  userAgent?: string | null;
  ipPrefix?: string | null;
}

function hashActionToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function generateRawActionToken(): string {
  return randomBytes(32).toString('base64url');
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(AuthRepository) private readonly authRepository: AuthRepository,
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
    @Inject(EmailService) private readonly emailService: EmailService,
  ) {}

  async register(
    input: RegisterInput,
    clientCtx: SessionClientContext = {},
  ): Promise<AuthSessionResponse & { refreshToken: string }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const normalizedUsername = input.username.trim();

    const [existingEmail, existingUsername] = await Promise.all([
      this.authRepository.findUserByEmail(normalizedEmail),
      this.authRepository.findUserByUsername(normalizedUsername),
    ]);

    if (existingEmail) {
      throw new ConflictException('An account with this email already exists.');
    }

    if (existingUsername) {
      throw new ConflictException('This username is already taken.');
    }

    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    const user = await this.authRepository.createRegisteredUserWithInitialProgress({
      username: normalizedUsername,
      email: normalizedEmail,
      passwordHash,
      displayName: normalizedUsername,
    });

    if (this.authRepository.hasAccountActionTokenSupport() && user.email) {
      const rawVerifyToken = generateRawActionToken();
      const verifyTtlMin = this.config.get('EMAIL_VERIFY_TTL_MINUTES', { infer: true });
      await this.authRepository.issueAccountActionToken({
        userId: user.id,
        purpose: AccountActionTokenPurpose.EMAIL_VERIFY,
        targetEmail: user.email,
        tokenHash: hashActionToken(rawVerifyToken),
        expiresAt: new Date(Date.now() + verifyTtlMin * 60 * 1000),
      });
      await this.emailService.sendVerificationEmail(user.email, rawVerifyToken);
    }

    return this.issueNewSession(user, clientCtx);
  }

  async login(
    input: LoginInput,
    clientCtx: SessionClientContext = {},
  ): Promise<AuthSessionResponse & { refreshToken: string }> {
    const user = await this.authRepository.findUserByEmailOrUsername(input.identifier);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;

    if (!user || user.isDemo || deletedAt || !user.passwordHash || !user.email) {
      try {
        await argon2.verify(DUMMY_PASSWORD_HASH, input.password);
      } catch {
        // Ignore dummy verification errors.
      }
      this.logger.warn(
        JSON.stringify({
          event: 'auth_login_failed',
          reason: 'account_missing_or_inactive',
          ipPrefix: clientCtx.ipPrefix ?? null,
        }),
      );
      throw new UnauthorizedException('Invalid credentials.');
    }

    const isPasswordValid = await argon2.verify(user.passwordHash, input.password);
    if (!isPasswordValid) {
      this.logger.warn(
        JSON.stringify({
          event: 'auth_login_failed',
          reason: 'invalid_password',
          userId: user.id,
          ipPrefix: clientCtx.ipPrefix ?? null,
        }),
      );
      throw new UnauthorizedException('Invalid credentials.');
    }

    return this.issueNewSession(user, clientCtx);
  }

  async refresh(
    rawRefreshToken: string | undefined,
  ): Promise<AuthSessionResponse & { refreshToken: string }> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh session cookie missing.');
    }

    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(rawRefreshToken, {
        secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh session.');
    }

    if (payload.type !== 'refresh' || !payload.sub || !payload.sid) {
      throw new UnauthorizedException('Malformed refresh token.');
    }

    const session = await this.authRepository.findSessionById(payload.sid);
    if (!session || session.userId !== payload.sub) {
      throw new UnauthorizedException('Session not found.');
    }

    if (session.revokedAt !== null) {
      this.logger.warn(
        JSON.stringify({
          event: 'auth_refresh_reuse_detected',
          userId: payload.sub,
          sessionId: session.id,
        }),
      );
      await this.authRepository.revokeAllUserSessions(payload.sub);
      throw new UnauthorizedException('Session has been revoked.');
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      await this.authRepository.revokeSession(session.id);
      throw new UnauthorizedException('Session expired.');
    }

    const tokenMatches = await argon2.verify(session.refreshTokenHash, rawRefreshToken);
    if (!tokenMatches) {
      this.logger.warn(
        JSON.stringify({
          event: 'auth_refresh_hash_mismatch',
          userId: payload.sub,
          sessionId: session.id,
        }),
      );
      await this.authRepository.revokeAllUserSessions(payload.sub);
      throw new UnauthorizedException('Invalid refresh token.');
    }

    const user = await this.authRepository.findUserById(payload.sub);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!user || user.isDemo || deletedAt || !user.email) {
      await this.authRepository.revokeSession(session.id);
      throw new UnauthorizedException('Account not available.');
    }

    const nextRefreshToken = await this.signRefreshToken(user.id, session.id);
    const nextRefreshTokenHash = await this.hashToken(nextRefreshToken);
    const nextExpiresAt = this.computeRefreshExpiryDate();

    await this.authRepository.rotateSessionToken({
      sessionId: session.id,
      refreshTokenHash: nextRefreshTokenHash,
      expiresAt: nextExpiresAt,
    });

    const accessToken = await this.signAccessToken(user, session.id);
    const counts = await this.authRepository.getUserStatsCounts(user.id);

    return {
      accessToken,
      refreshToken: nextRefreshToken,
      user: mapUserToProfile(user, counts),
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }

    try {
      const payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(rawRefreshToken, {
        secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }),
      });
      if (payload.sid) {
        await this.authRepository.revokeSession(payload.sid);
      }
    } catch {
      // Even if cookie token expired/tampered, logout still clears cookie cleanly.
    }
  }

  async getMe(userId: string): Promise<UserProfile> {
    const user = await this.authRepository.findUserById(userId);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!user || user.isDemo || deletedAt || !user.email) {
      throw new UnauthorizedException('Authenticated user not found.');
    }

    const counts = await this.authRepository.getUserStatsCounts(user.id);
    return mapUserToProfile(user, counts);
  }

  async resendVerificationEmail(userId: string): Promise<AccountActionAckResponse> {
    const user = await this.authRepository.findUserById(userId);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!user || user.isDemo || deletedAt || !user.email) {
      throw new UnauthorizedException('Authenticated user not found.');
    }

    const verifiedAt = (user as { emailVerifiedAt?: Date | null }).emailVerifiedAt;
    if (verifiedAt) {
      return {
        accepted: true,
        message: 'Your email address is already verified.',
        emailDelivery: {
          configured: this.emailService.getDeliveryCapability().configured,
          sent: false,
          provider: this.emailService.getDeliveryCapability().provider,
          note: 'No verification message needed because email is already verified.',
        },
      };
    }

    const rawToken = generateRawActionToken();
    const ttlMinutes = this.config.get('EMAIL_VERIFY_TTL_MINUTES', { infer: true });
    await this.authRepository.issueAccountActionToken({
      userId: user.id,
      purpose: AccountActionTokenPurpose.EMAIL_VERIFY,
      targetEmail: user.email,
      tokenHash: hashActionToken(rawToken),
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
    });

    const delivery = await this.emailService.sendVerificationEmail(user.email, rawToken);
    return {
      accepted: true,
      message: delivery.sent
        ? 'Verification email dispatched to your inbox.'
        : 'Verification token generated, but email delivery is currently not configured on this server.',
      emailDelivery: delivery,
    };
  }

  async verifyEmailToken(input: VerifyEmailTokenInput): Promise<{ verified: boolean }> {
    const tokenHash = hashActionToken(input.token.trim());
    const record = await this.authRepository.findAccountActionTokenByHash(tokenHash);
    if (
      !record ||
      record.purpose !== AccountActionTokenPurpose.EMAIL_VERIFY ||
      record.consumedAt !== null ||
      record.expiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException('Verification token is invalid or has expired.');
    }

    await this.authRepository.consumeEmailVerificationToken(record.id, record.userId);
    this.logger.log(
      JSON.stringify({
        event: 'auth_email_verified',
        userId: record.userId,
      }),
    );
    return { verified: true };
  }

  async forgotPassword(input: ForgotPasswordInput): Promise<AccountActionAckResponse> {
    const capability = this.emailService.getDeliveryCapability();
    const user = await this.authRepository.findUserByEmailOrUsername(input.identifier);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;

    if (!user || user.isDemo || deletedAt || !user.email) {
      // Equalize timing slightly and never reveal account existence.
      await argon2.hash(generateRawActionToken(), {
        type: argon2.argon2id,
        memoryCost: 8192,
        timeCost: 1,
        parallelism: 1,
      });
      return {
        accepted: true,
        message:
          'If an active account matches that identifier, password reset instructions have been processed.',
        emailDelivery: {
          configured: capability.configured,
          sent: false,
          provider: capability.provider,
          note: capability.configured
            ? undefined
            : 'Email provider is not configured on this environment (EMAIL_PROVIDER=none).',
        },
      };
    }

    const rawToken = generateRawActionToken();
    const resetTtlMinutes = this.config.get('PASSWORD_RESET_TTL_MINUTES', { infer: true });
    await this.authRepository.issueAccountActionToken({
      userId: user.id,
      purpose: AccountActionTokenPurpose.PASSWORD_RESET,
      targetEmail: user.email,
      tokenHash: hashActionToken(rawToken),
      expiresAt: new Date(Date.now() + resetTtlMinutes * 60 * 1000),
    });

    const delivery = await this.emailService.sendPasswordResetEmail(user.email, rawToken);
    this.logger.log(
      JSON.stringify({
        event: 'auth_password_reset_requested',
        userId: user.id,
        delivered: delivery.sent,
        provider: delivery.provider,
      }),
    );

    return {
      accepted: true,
      message:
        'If an active account matches that identifier, password reset instructions have been processed.',
      emailDelivery: delivery,
    };
  }

  async resetPassword(input: ResetPasswordInput): Promise<{ reset: boolean }> {
    const tokenHash = hashActionToken(input.token.trim());
    const record = await this.authRepository.findAccountActionTokenByHash(tokenHash);
    if (
      !record ||
      record.purpose !== AccountActionTokenPurpose.PASSWORD_RESET ||
      record.consumedAt !== null ||
      record.expiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException('Password reset token is invalid or has expired.');
    }

    const user = await this.authRepository.findUserById(record.userId);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!user || user.isDemo || deletedAt || !user.email) {
      throw new BadRequestException('Account is unavailable for password reset.');
    }

    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    await this.authRepository.consumePasswordResetAndRevokeSessions(
      record.id,
      user.id,
      passwordHash,
    );

    this.logger.log(
      JSON.stringify({
        event: 'auth_password_reset_completed',
        userId: user.id,
      }),
    );

    return { reset: true };
  }

  async requestEmailChange(
    userId: string,
    input: RequestEmailChangeInput,
  ): Promise<AccountActionAckResponse> {
    const user = await this.authRepository.findUserById(userId);
    const deletedAt = (user as { deletedAt?: Date | null } | null)?.deletedAt;
    if (!user || user.isDemo || deletedAt || !user.email || !user.passwordHash) {
      throw new UnauthorizedException('Authenticated account not found.');
    }

    const validPassword = await argon2.verify(user.passwordHash, input.currentPassword);
    if (!validPassword) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const normalizedNewEmail = input.newEmail.trim().toLowerCase();
    if (normalizedNewEmail === user.email.toLowerCase()) {
      throw new BadRequestException('New email must differ from your current email address.');
    }

    const existingOwner = await this.authRepository.findUserByEmail(normalizedNewEmail);
    if (existingOwner && existingOwner.id !== user.id) {
      throw new ConflictException('That email address is already associated with another account.');
    }

    const rawToken = generateRawActionToken();
    const ttlMinutes = this.config.get('EMAIL_VERIFY_TTL_MINUTES', { infer: true });

    await this.authRepository.setPendingEmail(user.id, normalizedNewEmail);
    await this.authRepository.issueAccountActionToken({
      userId: user.id,
      purpose: AccountActionTokenPurpose.EMAIL_CHANGE,
      targetEmail: normalizedNewEmail,
      tokenHash: hashActionToken(rawToken),
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
    });

    const delivery = await this.emailService.sendEmailChangeVerification(
      normalizedNewEmail,
      rawToken,
    );

    return {
      accepted: true,
      message: delivery.sent
        ? 'Confirmation link sent to your new email address.'
        : 'Pending email saved, but email delivery is not configured on this environment.',
      emailDelivery: delivery,
    };
  }

  async confirmEmailChange(input: ConfirmEmailChangeInput): Promise<{ updated: boolean }> {
    const tokenHash = hashActionToken(input.token.trim());
    const record = await this.authRepository.findAccountActionTokenByHash(tokenHash);
    if (
      !record ||
      record.purpose !== AccountActionTokenPurpose.EMAIL_CHANGE ||
      record.consumedAt !== null ||
      record.expiresAt.getTime() <= Date.now() ||
      !record.targetEmail
    ) {
      throw new BadRequestException('Email change token is invalid or has expired.');
    }

    const conflict = await this.authRepository.findUserByEmail(record.targetEmail);
    if (conflict && conflict.id !== record.userId) {
      throw new ConflictException('That email address has since been claimed by another account.');
    }

    await this.authRepository.consumeEmailChangeAndRevokeSessions(
      record.id,
      record.userId,
      record.targetEmail,
    );

    this.logger.log(
      JSON.stringify({
        event: 'auth_email_changed',
        userId: record.userId,
      }),
    );

    return { updated: true };
  }

  async listSessions(userId: string, currentSessionId?: string): Promise<UserSessionSummary[]> {
    const rows = await this.authRepository.listActiveSessionsForUser(userId);
    return rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      lastUsedAt: row.lastUsedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      userAgent: (row as { userAgent?: string | null }).userAgent ?? null,
      ipPrefix: (row as { ipPrefix?: string | null }).ipPrefix ?? null,
      isCurrent: Boolean(currentSessionId && row.id === currentSessionId),
    }));
  }

  async revokeSpecificSession(userId: string, sessionId: string): Promise<{ revoked: boolean }> {
    const count = await this.authRepository.revokeSessionForUser(userId, sessionId);
    if (count === 0) {
      throw new BadRequestException('Session was not found or is already revoked.');
    }
    return { revoked: true };
  }

  async revokeOtherSessions(
    userId: string,
    currentSessionId?: string,
  ): Promise<{ revokedCount: number }> {
    const revokedCount = await this.authRepository.revokeOtherSessions(userId, currentSessionId);
    return { revokedCount };
  }

  private async issueNewSession(
    user: User,
    clientCtx: SessionClientContext,
  ): Promise<AuthSessionResponse & { refreshToken: string }> {
    const sessionId = randomUUID();
    const refreshToken = await this.signRefreshToken(user.id, sessionId);
    const refreshTokenHash = await this.hashToken(refreshToken);
    const expiresAt = this.computeRefreshExpiryDate();

    await this.authRepository.createSession({
      id: sessionId,
      userId: user.id,
      refreshTokenHash,
      expiresAt,
      userAgent: clientCtx.userAgent ?? null,
      ipPrefix: clientCtx.ipPrefix ?? null,
    });

    const accessToken = await this.signAccessToken(user, sessionId);
    const counts = await this.authRepository.getUserStatsCounts(user.id);

    return {
      accessToken,
      refreshToken,
      user: mapUserToProfile(user, counts),
    };
  }

  private signAccessToken(user: User, sessionId?: string): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      ...(sessionId ? { sid: sessionId } : {}),
      username: user.username,
      email: user.email ?? '',
      role: (user.role ?? UserRole.USER) as UserRole,
      type: 'access',
    };

    return this.jwtService.signAsync(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
      expiresIn: this.config.get('JWT_ACCESS_TTL', { infer: true }) as never,
    });
  }

  private signRefreshToken(userId: string, sessionId: string): Promise<string> {
    const payload: RefreshTokenPayload = {
      sub: userId,
      sid: sessionId,
      jti: randomUUID(),
      type: 'refresh',
    };

    const days = this.config.get('JWT_REFRESH_TTL_DAYS', { infer: true });
    return this.jwtService.signAsync(payload, {
      secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }),
      expiresIn: `${days}d`,
    });
  }

  private hashToken(token: string): Promise<string> {
    return argon2.hash(token, {
      type: argon2.argon2id,
      memoryCost: 16384,
      timeCost: 2,
      parallelism: 1,
    });
  }

  private computeRefreshExpiryDate(): Date {
    const days = this.config.get('JWT_REFRESH_TTL_DAYS', { infer: true });
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }
}
