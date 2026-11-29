import { createHash, randomInt, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ChallengeLaunchStatus as PrismaLaunchStatus,
  CompletionVerificationStatus as PrismaVerificationStatus,
  Platform as PrismaPlatform,
  PlatformConnectionStatus as PrismaConnectionStatus,
  VerificationMethod as PrismaVerificationMethod,
  type Prisma,
} from '@prisma/client';
import * as argon2 from 'argon2';
import {
  ChallengeLaunchStatus,
  CompletionVerificationStatus,
  Difficulty,
  Platform,
  PlatformConnectionStatus,
  VerificationMethod,
  extractLeetCodeSlugFromUrl,
  type ConfirmLeetCodeCompletionInput,
  type ExchangePairingCodeInput,
  type ExtensionActiveChallenge,
  type ExtensionExchangeResponse,
  type ExtensionPairingCodeResponse,
  type ExtensionRefreshInput,
  type ExtensionStatusResponse,
  type ExtensionUserSummary,
  type ProblemCompletionSummary,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import type { AppEnv } from '../config/env.validation';
import { GamificationEventHandler } from '../gamification/events/gamification-event.handler';
import { PrismaService } from '../prisma/prisma.service';
import type { ExtensionAccessTokenPayload, ExtensionRefreshTokenPayload } from './extension.types';

const PAIRING_CODE_TTL_SECONDS = 300;
const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function sha256Hex(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

function generateReadablePairingCode(): string {
  const pick = (length: number) => {
    let out = '';
    for (let i = 0; i < length; i += 1) {
      out += PAIRING_ALPHABET[randomInt(0, PAIRING_ALPHABET.length)]!;
    }
    return out;
  };
  return `CC-${pick(4)}-${pick(4)}`;
}

@Injectable()
export class ExtensionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Inject(GamificationEventHandler)
    private readonly gamificationEvents: GamificationEventHandler,
  ) {}

  async createPairingCode(userId: string): Promise<ExtensionPairingCodeResponse> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDemo || !user.email) {
      throw new UnauthorizedException('Authenticated user account not found.');
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + PAIRING_CODE_TTL_SECONDS * 1000);
    const pairingCode = generateReadablePairingCode();
    const codeHash = sha256Hex(pairingCode);

    await this.prisma.$transaction(async (tx) => {
      // Mark any earlier unconsumed codes for this user expired so only the latest code is usable.
      await tx.extensionPairingCode.updateMany({
        where: {
          userId: user.id,
          consumedAt: null,
        },
        data: {
          consumedAt: now,
        },
      });

      await tx.extensionPairingCode.create({
        data: {
          userId: user.id,
          codeHash,
          expiresAt,
        },
      });
    });

    return {
      pairingCode,
      expiresAt: expiresAt.toISOString(),
      ttlSeconds: PAIRING_CODE_TTL_SECONDS,
    };
  }

  async exchangePairingCode(input: ExchangePairingCodeInput): Promise<ExtensionExchangeResponse> {
    const normalizedCode = input.pairingCode.trim().toUpperCase();
    const codeHash = sha256Hex(normalizedCode);
    const now = new Date();

    const codeRecord = await this.prisma.extensionPairingCode.findUnique({
      where: { codeHash },
      include: {
        user: true,
      },
    });

    if (
      !codeRecord ||
      codeRecord.consumedAt !== null ||
      codeRecord.expiresAt.getTime() <= now.getTime() ||
      !codeRecord.user ||
      codeRecord.user.isDemo ||
      !codeRecord.user.email
    ) {
      throw new UnauthorizedException('Pairing code is invalid, already used, or expired.');
    }

    const user = codeRecord.user;
    const maxInstallations = this.config.get('EXTENSION_MAX_INSTALLATIONS', { infer: true });
    const sessionId = randomUUID();
    const refreshToken = await this.signRefreshToken(user.id, sessionId, input.installationId);
    const refreshTokenHash = await this.hashToken(refreshToken);
    const expiresAt = this.computeRefreshExpiryDate();

    const session = await this.prisma.$transaction(async (tx) => {
      const consumeResult = await tx.extensionPairingCode.updateMany({
        where: {
          id: codeRecord.id,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          consumedAt: now,
        },
      });

      if (consumeResult.count !== 1) {
        throw new UnauthorizedException('Pairing code has already been used or expired.');
      }

      const activeSessions = await tx.extensionSession.findMany({
        where: {
          userId: user.id,
          revokedAt: null,
          expiresAt: { gt: now },
        },
      });

      const activeOtherCount = activeSessions.filter(
        (s) => s.installationId !== input.installationId,
      ).length;

      if (activeOtherCount >= maxInstallations) {
        throw new ForbiddenException(
          `Maximum of ${maxInstallations} paired Chrome extensions reached. Revoke existing extensions in Settings first.`,
        );
      }

      const existingInstallation = await tx.extensionSession.findUnique({
        where: {
          userId_installationId: {
            userId: user.id,
            installationId: input.installationId,
          },
        },
      });

      let savedSession;
      if (existingInstallation) {
        savedSession = await tx.extensionSession.update({
          where: { id: existingInstallation.id },
          data: {
            deviceName:
              input.deviceName?.trim() || existingInstallation.deviceName || 'Chrome Browser',
            refreshTokenHash,
            expiresAt,
            lastUsedAt: now,
            revokedAt: null,
          },
        });
      } else {
        savedSession = await tx.extensionSession.create({
          data: {
            id: sessionId,
            userId: user.id,
            installationId: input.installationId,
            deviceName: input.deviceName?.trim() || 'Chrome Browser',
            refreshTokenHash,
            expiresAt,
            lastUsedAt: now,
          },
        });
      }

      await this.auditService.record(
        {
          actorId: user.id,
          action: 'EXTENSION_PAIRED',
          entityType: 'ExtensionSession',
          entityId: savedSession.id,
          summary: `Paired Chrome extension installation ${input.installationId}`,
          metadata: {
            installationId: input.installationId,
            deviceName: savedSession.deviceName,
          },
        },
        tx,
      );

      return savedSession;
    });

    // If an existing installation row was reused, ensure tokens match its persisted session id.
    let finalRefreshToken = refreshToken;
    if (session.id !== sessionId) {
      finalRefreshToken = await this.signRefreshToken(user.id, session.id, input.installationId);
      const updatedHash = await this.hashToken(finalRefreshToken);
      await this.prisma.extensionSession.update({
        where: { id: session.id },
        data: { refreshTokenHash: updatedHash },
      });
    }

    const accessToken = await this.signAccessToken(user.id, session.id, input.installationId);
    const userSummary = await this.buildExtensionUserSummary(user.id);

    return {
      accessToken,
      refreshToken: finalRefreshToken,
      installationId: session.installationId,
      expiresAt: session.expiresAt.toISOString(),
      user: userSummary,
    };
  }

  async refreshSession(input: ExtensionRefreshInput): Promise<ExtensionExchangeResponse> {
    let payload: ExtensionRefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<ExtensionRefreshTokenPayload>(
        input.refreshToken,
        {
          secret: this.config.get('JWT_EXTENSION_REFRESH_SECRET', { infer: true }),
        },
      );
    } catch {
      throw new UnauthorizedException('Extension refresh token is invalid or expired.');
    }

    if (
      payload.type !== 'extension_refresh' ||
      !payload.sub ||
      !payload.sid ||
      !payload.inst ||
      payload.inst !== input.installationId
    ) {
      throw new UnauthorizedException('Malformed extension refresh token.');
    }

    const session = await this.prisma.extensionSession.findUnique({
      where: { id: payload.sid },
      include: { user: true },
    });

    const now = new Date();
    if (
      !session ||
      session.userId !== payload.sub ||
      session.installationId !== input.installationId ||
      !session.user ||
      session.user.isDemo ||
      !session.user.email
    ) {
      throw new UnauthorizedException('Extension session not found.');
    }

    if (session.revokedAt !== null) {
      // Refresh token replay detected on a revoked extension session: revoke all active sessions.
      await this.prisma.extensionSession.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException('Extension session was revoked. Please pair again.');
    }

    if (session.expiresAt.getTime() <= now.getTime()) {
      throw new UnauthorizedException('Extension session has expired. Please pair again.');
    }

    const tokenMatches = await argon2.verify(session.refreshTokenHash, input.refreshToken);
    if (!tokenMatches) {
      await this.prisma.extensionSession.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException('Invalid extension refresh credential. Sessions revoked.');
    }

    const newRefreshToken = await this.signRefreshToken(
      session.userId,
      session.id,
      session.installationId,
    );
    const newRefreshHash = await this.hashToken(newRefreshToken);
    const newExpiresAt = this.computeRefreshExpiryDate();

    await this.prisma.extensionSession.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: newRefreshHash,
        lastUsedAt: now,
        expiresAt: newExpiresAt,
      },
    });

    const accessToken = await this.signAccessToken(
      session.userId,
      session.id,
      session.installationId,
    );
    const userSummary = await this.buildExtensionUserSummary(session.userId);

    return {
      accessToken,
      refreshToken: newRefreshToken,
      installationId: session.installationId,
      expiresAt: newExpiresAt.toISOString(),
      user: userSummary,
    };
  }

  async logoutInstallation(userId: string, installationId: string): Promise<{ revoked: boolean }> {
    const now = new Date();
    const result = await this.prisma.extensionSession.updateMany({
      where: {
        userId,
        installationId,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    return { revoked: result.count > 0 };
  }

  async revokeAllInstallations(userId: string): Promise<{ revokedCount: number }> {
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.extensionSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });

      await tx.extensionPairingCode.updateMany({
        where: { userId, consumedAt: null },
        data: { consumedAt: now },
      });

      await this.auditService.record(
        {
          actorId: userId,
          action: 'EXTENSION_REVOKE_ALL',
          entityType: 'ExtensionSession',
          entityId: userId,
          summary: `Revoked ${revoked.count} Chrome extension installation(s)`,
          metadata: { revokedCount: revoked.count },
        },
        tx,
      );

      return revoked.count;
    });

    return { revokedCount: result };
  }

  async getStatus(userId: string): Promise<ExtensionStatusResponse> {
    const now = new Date();
    const [sessions, userSummary] = await Promise.all([
      this.prisma.extensionSession.findMany({
        where: {
          userId,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        orderBy: { lastUsedAt: 'desc' },
      }),
      this.buildExtensionUserSummary(userId),
    ]);

    return {
      connected: sessions.length > 0,
      installationCount: sessions.length,
      activeInstallations: sessions.map((session) => ({
        id: session.id,
        installationId: session.installationId,
        deviceName: session.deviceName,
        lastUsedAt: session.lastUsedAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
        createdAt: session.createdAt.toISOString(),
      })),
      linkedLeetCodeUsername: userSummary.leetcodeUsername,
      linkedLeetCodeStatus: userSummary.leetcodeConnectionStatus,
      user: userSummary,
    };
  }

  async listActiveLeetCodeChallenges(
    userId: string,
    tabUrl?: string,
  ): Promise<{
    challenges: ExtensionActiveChallenge[];
    matchedSlug: string | null;
    matchingChallenge: ExtensionActiveChallenge | null;
  }> {
    const now = new Date();

    await this.prisma.challengeLaunch.updateMany({
      where: {
        userId,
        platform: PrismaPlatform.LEETCODE,
        status: PrismaLaunchStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      data: { status: PrismaLaunchStatus.EXPIRED },
    });

    const [launches, completions] = await Promise.all([
      this.prisma.challengeLaunch.findMany({
        where: {
          userId,
          platform: PrismaPlatform.LEETCODE,
          status: PrismaLaunchStatus.ACTIVE,
          expiresAt: { gt: now },
        },
        orderBy: { launchedAt: 'desc' },
        include: {
          problem: {
            select: {
              id: true,
              title: true,
              externalProblemKey: true,
              problemUrl: true,
              difficulty: true,
              isActive: true,
            },
          },
          level: {
            include: {
              world: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
          levelRevision: {
            select: {
              id: true,
              title: true,
              slots: {
                select: {
                  problemId: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.userProblemCompletion.findMany({
        where: {
          userId,
          verificationStatus: { not: PrismaVerificationStatus.REJECTED },
        },
        select: { problemId: true },
      }),
    ]);

    const completedSet = new Set(completions.map((c) => c.problemId));

    const challenges: ExtensionActiveChallenge[] = launches
      .filter(
        (launch) =>
          launch.level.isPublished &&
          launch.level.publishedRevisionId === launch.levelRevisionId &&
          launch.problem.isActive &&
          launch.levelRevision.slots.some((s) => s.problemId === launch.problemId),
      )
      .map((launch) => ({
        launchId: launch.id,
        problemId: launch.problemId,
        problemTitle: launch.problem.title,
        externalProblemKey: launch.externalProblemKey,
        problemUrl: launch.problem.problemUrl,
        difficulty: launch.problem.difficulty as Difficulty,
        levelId: launch.levelId,
        levelNumber: launch.level.levelNumber,
        levelTitle: launch.levelRevision.title || launch.level.title,
        worldId: launch.level.world.id,
        worldName: launch.level.world.name,
        launchedAt: launch.launchedAt.toISOString(),
        expiresAt: launch.expiresAt.toISOString(),
        status: launch.status as ChallengeLaunchStatus,
        alreadyCompleted: completedSet.has(launch.problemId),
      }));

    let matchedSlug: string | null = null;
    if (tabUrl?.trim()) {
      const parsed = extractLeetCodeSlugFromUrl(tabUrl);
      if ('slug' in parsed) {
        matchedSlug = parsed.slug;
      }
    }

    const matchingChallenge = matchedSlug
      ? (challenges.find((c) => c.externalProblemKey.toLowerCase() === matchedSlug) ?? null)
      : null;

    return {
      challenges,
      matchedSlug,
      matchingChallenge,
    };
  }

  async confirmLeetCodeCompletion(
    userId: string,
    sessionId: string,
    input: ConfirmLeetCodeCompletionInput,
  ): Promise<ProblemCompletionSummary> {
    const parsedUrl = extractLeetCodeSlugFromUrl(input.tabUrl);
    if (!('slug' in parsedUrl)) {
      throw new BadRequestException(parsedUrl.error);
    }

    const extractedSlug = parsedUrl.slug;
    if (extractedSlug !== input.externalProblemKey.toLowerCase()) {
      throw new BadRequestException(
        'The active LeetCode problem page does not match the selected challenge.',
      );
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDemo || !user.email) {
      throw new UnauthorizedException('Authenticated user account not found.');
    }

    const launch = await this.prisma.challengeLaunch.findUnique({
      where: { id: input.launchId },
      include: {
        problem: true,
        level: {
          select: {
            id: true,
            levelNumber: true,
            isPublished: true,
            publishedRevisionId: true,
          },
        },
        levelRevision: {
          include: {
            slots: {
              select: {
                id: true,
                problemId: true,
              },
            },
          },
        },
      },
    });

    if (!launch) {
      throw new NotFoundException('Challenge launch was not found.');
    }

    if (launch.userId !== user.id) {
      throw new ForbiddenException(
        'You cannot confirm a challenge launch belonging to another account.',
      );
    }

    if (launch.platform !== PrismaPlatform.LEETCODE) {
      throw new BadRequestException(
        'Only LeetCode challenge launches can be confirmed from the Chrome extension.',
      );
    }

    if (launch.externalProblemKey.toLowerCase() !== extractedSlug) {
      throw new BadRequestException(
        'The open LeetCode tab does not match the launched CodeCrush problem.',
      );
    }

    const now = new Date();
    if (
      launch.status === PrismaLaunchStatus.EXPIRED ||
      launch.expiresAt.getTime() <= now.getTime()
    ) {
      if (launch.status === PrismaLaunchStatus.ACTIVE) {
        await this.prisma.challengeLaunch.update({
          where: { id: launch.id },
          data: { status: PrismaLaunchStatus.EXPIRED },
        });
      }
      throw new BadRequestException(
        'This challenge launch has expired. Re-open the problem from CodeCrush first.',
      );
    }

    if (launch.status === PrismaLaunchStatus.CANCELLED) {
      throw new BadRequestException('This challenge launch was cancelled.');
    }

    if (
      !launch.level.isPublished ||
      launch.level.publishedRevisionId !== launch.levelRevisionId ||
      !launch.problem.isActive ||
      !launch.levelRevision.slots.some((slot) => slot.problemId === launch.problemId)
    ) {
      throw new BadRequestException(
        'This problem is no longer active in the currently published revision of this level.',
      );
    }

    const leetcodeAccount = await this.prisma.platformAccount.findUnique({
      where: {
        userId_platform: {
          userId: user.id,
          platform: PrismaPlatform.LEETCODE,
        },
      },
    });

    const slot = launch.levelRevision.slots.find((item) => item.problemId === launch.problemId);
    const parsedOriginUrl = new URL(input.tabUrl.trim());

    const completion = await this.prisma.$transaction(async (tx) => {
      await tx.extensionSession.update({
        where: { id: sessionId },
        data: { lastUsedAt: now },
      });

      const existing = await tx.userProblemCompletion.findUnique({
        where: {
          userId_problemId: {
            userId: user.id,
            problemId: launch.problemId,
          },
        },
        include: {
          problem: { select: { title: true, externalProblemKey: true } },
          level: { select: { levelNumber: true } },
        },
      });

      if (existing) {
        if (existing.verificationStatus === PrismaVerificationStatus.REJECTED) {
          throw new ConflictException(
            'This completion record was rejected by an administrator and cannot be re-confirmed.',
          );
        }

        if (launch.status === PrismaLaunchStatus.ACTIVE) {
          await tx.challengeLaunch.update({
            where: { id: launch.id },
            data: { status: PrismaLaunchStatus.COMPLETED },
          });
        }

        return existing;
      }

      const created = await tx.userProblemCompletion.create({
        data: {
          userId: user.id,
          problemId: launch.problemId,
          levelRevisionProblemId: slot?.id ?? null,
          levelId: launch.levelId,
          levelRevisionId: launch.levelRevisionId,
          platform: PrismaPlatform.LEETCODE,
          platformSubmissionId: null,
          challengeLaunchId: launch.id,
          verificationMethod: PrismaVerificationMethod.LEETCODE_USER_CONFIRMATION,
          verificationStatus: PrismaVerificationStatus.USER_CONFIRMED,
          verified: false,
          metadataJson: {
            source: 'chrome_extension_mv3',
            confirmedByUser: true,
            leetcodeSlug: extractedSlug,
            tabUrlOrigin: parsedOriginUrl.origin,
            tabUrlPathname: parsedOriginUrl.pathname,
            leetcodeUsername:
              leetcodeAccount &&
              leetcodeAccount.connectionStatus !== PrismaConnectionStatus.DISCONNECTED
                ? leetcodeAccount.platformUsername
                : null,
          } as Prisma.InputJsonValue,
          submittedAt: now,
          verifiedAt: null,
          solvedAt: now,
        },
        include: {
          problem: { select: { title: true, externalProblemKey: true } },
          level: { select: { levelNumber: true } },
        },
      });

      await tx.challengeLaunch.update({
        where: { id: launch.id },
        data: { status: PrismaLaunchStatus.COMPLETED },
      });

      await this.gamificationEvents.handleEligibleCompletionInTx(tx, created.id, now);

      return created;
    });

    return {
      id: completion.id,
      userId: completion.userId,
      problemId: completion.problemId,
      problemTitle: completion.problem.title,
      externalProblemKey: completion.problem.externalProblemKey,
      levelId: completion.levelId,
      levelNumber: completion.level?.levelNumber ?? launch.level.levelNumber,
      levelRevisionId: completion.levelRevisionId,
      platform: (completion.platform as Platform | null) ?? Platform.LEETCODE,
      platformSubmissionId: completion.platformSubmissionId,
      challengeLaunchId: completion.challengeLaunchId,
      verificationMethod:
        (completion.verificationMethod as VerificationMethod | null) ??
        VerificationMethod.LEETCODE_USER_CONFIRMATION,
      verificationStatus: completion.verificationStatus as CompletionVerificationStatus,
      submittedAt: completion.submittedAt?.toISOString() ?? null,
      verifiedAt: completion.verifiedAt?.toISOString() ?? null,
      solvedAt: completion.solvedAt.toISOString(),
    };
  }

  async listRecentLeetCodeCompletions(
    userId: string,
    limit = 10,
  ): Promise<ProblemCompletionSummary[]> {
    const safeLimit = Math.min(25, Math.max(1, limit));
    const rows = await this.prisma.userProblemCompletion.findMany({
      where: {
        userId,
        platform: PrismaPlatform.LEETCODE,
        verificationStatus: { not: PrismaVerificationStatus.REJECTED },
      },
      orderBy: { solvedAt: 'desc' },
      take: safeLimit,
      include: {
        problem: { select: { title: true, externalProblemKey: true } },
        level: { select: { levelNumber: true } },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      problemId: row.problemId,
      problemTitle: row.problem.title,
      externalProblemKey: row.problem.externalProblemKey,
      levelId: row.levelId,
      levelNumber: row.level?.levelNumber ?? null,
      levelRevisionId: row.levelRevisionId,
      platform: (row.platform as Platform | null) ?? null,
      platformSubmissionId: row.platformSubmissionId,
      challengeLaunchId: row.challengeLaunchId,
      verificationMethod: (row.verificationMethod as VerificationMethod | null) ?? null,
      verificationStatus: row.verificationStatus as CompletionVerificationStatus,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      verifiedAt: row.verifiedAt?.toISOString() ?? null,
      solvedAt: row.solvedAt.toISOString(),
    }));
  }

  private async buildExtensionUserSummary(userId: string): Promise<ExtensionUserSummary> {
    const [user, leetcodeAccount] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.prisma.platformAccount.findUnique({
        where: {
          userId_platform: {
            userId,
            platform: PrismaPlatform.LEETCODE,
          },
        },
      }),
    ]);

    if (!user || user.isDemo || !user.email) {
      throw new UnauthorizedException('Authenticated user account not found.');
    }

    const leetcodeConnected =
      leetcodeAccount &&
      leetcodeAccount.connectionStatus !== PrismaConnectionStatus.DISCONNECTED &&
      Boolean(leetcodeAccount.platformUsername);

    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      leetcodeUsername: leetcodeConnected ? leetcodeAccount.platformUsername : null,
      leetcodeConnectionStatus:
        (leetcodeAccount?.connectionStatus as PlatformConnectionStatus | undefined) ??
        PlatformConnectionStatus.NOT_CONNECTED,
    };
  }

  private signAccessToken(
    userId: string,
    sessionId: string,
    installationId: string,
  ): Promise<string> {
    const payload: ExtensionAccessTokenPayload = {
      sub: userId,
      sid: sessionId,
      inst: installationId,
      type: 'extension_access',
    };

    return this.jwtService.signAsync(payload, {
      secret: this.config.get('JWT_EXTENSION_ACCESS_SECRET', { infer: true }),
      expiresIn: this.config.get('JWT_EXTENSION_ACCESS_TTL', { infer: true }) as never,
    });
  }

  private signRefreshToken(
    userId: string,
    sessionId: string,
    installationId: string,
  ): Promise<string> {
    const payload: ExtensionRefreshTokenPayload = {
      sub: userId,
      sid: sessionId,
      inst: installationId,
      jti: randomUUID(),
      type: 'extension_refresh',
    };

    const days = this.config.get('JWT_EXTENSION_REFRESH_TTL_DAYS', { infer: true });
    return this.jwtService.signAsync(payload, {
      secret: this.config.get('JWT_EXTENSION_REFRESH_SECRET', { infer: true }),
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
    const days = this.config.get('JWT_EXTENSION_REFRESH_TTL_DAYS', { infer: true });
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }
}
