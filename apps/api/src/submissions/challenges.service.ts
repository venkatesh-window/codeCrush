import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ChallengeLaunchStatus as PrismaLaunchStatus,
  CompletionVerificationStatus as PrismaVerificationStatus,
  LevelStatus as PrismaLevelStatus,
} from '@prisma/client';
import {
  ChallengeLaunchStatus,
  CompletionVerificationStatus,
  Platform,
  VerificationMethod,
  type ChallengeLaunchSummary,
  type ProblemCompletionSummary,
} from '@codecrush/shared';
import type { AppEnv } from '../config/env.validation';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ChallengesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
  ) {}

  async createChallengeLaunch(
    userId: string,
    levelId: string,
    problemId: string,
  ): Promise<ChallengeLaunchSummary> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDemo || !user.email) {
      throw new UnauthorizedException('Authenticated user account not found.');
    }

    const level = await this.prisma.level.findUnique({
      where: { id: levelId },
      include: {
        publishedRevision: {
          include: {
            slots: {
              include: {
                problem: true,
              },
            },
          },
        },
      },
    });

    if (!level) {
      throw new NotFoundException('Coding level not found.');
    }

    if (!level.isPublished || !level.publishedRevisionId || !level.publishedRevision) {
      throw new BadRequestException('This coding level does not have a published problem set yet.');
    }

    const levelProgress = await this.prisma.userLevelProgress.findUnique({
      where: {
        userId_levelId: {
          userId: user.id,
          levelId: level.id,
        },
      },
    });

    const isLevelAccessible =
      level.levelNumber <= user.currentLevel ||
      levelProgress?.status === PrismaLevelStatus.UNLOCKED ||
      levelProgress?.status === PrismaLevelStatus.IN_PROGRESS ||
      levelProgress?.status === PrismaLevelStatus.COMPLETED ||
      levelProgress?.status === PrismaLevelStatus.CURRENT;

    if (!isLevelAccessible) {
      throw new ForbiddenException('Unlock this coding level before launching its problems.');
    }

    const slot = level.publishedRevision.slots.find((item) => item.problemId === problemId);
    if (!slot) {
      throw new NotFoundException(
        'This problem is not part of the active published revision for this level.',
      );
    }

    if (!slot.problem.isActive) {
      throw new BadRequestException('This problem is currently inactive and cannot be launched.');
    }

    const now = new Date();
    const ttlHours = this.config.get('CHALLENGE_LAUNCH_TTL_HOURS', { infer: true });
    const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);

    const launch = await this.prisma.$transaction(async (tx) => {
      // Mark any stale launches for this user/level/problem as EXPIRED cleanly without deleting history.
      await tx.challengeLaunch.updateMany({
        where: {
          userId: user.id,
          levelId: level.id,
          problemId: slot.problem.id,
          status: PrismaLaunchStatus.ACTIVE,
          expiresAt: { lte: now },
        },
        data: {
          status: PrismaLaunchStatus.EXPIRED,
        },
      });

      const existingActive = await tx.challengeLaunch.findFirst({
        where: {
          userId: user.id,
          levelId: level.id,
          levelRevisionId: level.publishedRevisionId!,
          problemId: slot.problem.id,
          status: PrismaLaunchStatus.ACTIVE,
          expiresAt: { gt: now },
        },
        orderBy: { launchedAt: 'desc' },
      });

      if (existingActive) {
        // Preserve original launchedAt so recent submissions remain eligible while extending expiry cleanly.
        if (existingActive.expiresAt.getTime() >= expiresAt.getTime()) {
          return existingActive;
        }
        return tx.challengeLaunch.update({
          where: { id: existingActive.id },
          data: { expiresAt },
        });
      }

      return tx.challengeLaunch.create({
        data: {
          userId: user.id,
          problemId: slot.problem.id,
          levelId: level.id,
          levelRevisionId: level.publishedRevisionId!,
          platform: slot.problem.platform,
          externalProblemKey: slot.problem.externalProblemKey,
          launchedAt: now,
          expiresAt,
          status: PrismaLaunchStatus.ACTIVE,
        },
      });
    });

    return {
      id: launch.id,
      userId: launch.userId,
      problemId: launch.problemId,
      levelId: launch.levelId,
      levelRevisionId: launch.levelRevisionId,
      levelNumber: level.levelNumber,
      platform: launch.platform as Platform,
      externalProblemKey: launch.externalProblemKey,
      externalUrl: slot.problem.problemUrl,
      status: launch.status as ChallengeLaunchStatus,
      launchedAt: launch.launchedAt.toISOString(),
      expiresAt: launch.expiresAt.toISOString(),
    };
  }

  async listActiveLaunches(userId: string): Promise<ChallengeLaunchSummary[]> {
    const now = new Date();
    await this.prisma.challengeLaunch.updateMany({
      where: {
        userId,
        status: PrismaLaunchStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      data: {
        status: PrismaLaunchStatus.EXPIRED,
      },
    });

    const rows = await this.prisma.challengeLaunch.findMany({
      where: {
        userId,
        status: PrismaLaunchStatus.ACTIVE,
        expiresAt: { gt: now },
      },
      orderBy: { launchedAt: 'desc' },
      include: {
        level: { select: { levelNumber: true } },
        problem: { select: { problemUrl: true } },
      },
    });

    return rows.map((launch) => ({
      id: launch.id,
      userId: launch.userId,
      problemId: launch.problemId,
      levelId: launch.levelId,
      levelRevisionId: launch.levelRevisionId,
      levelNumber: launch.level.levelNumber,
      platform: launch.platform as Platform,
      externalProblemKey: launch.externalProblemKey,
      externalUrl: launch.problem.problemUrl,
      status: launch.status as ChallengeLaunchStatus,
      launchedAt: launch.launchedAt.toISOString(),
      expiresAt: launch.expiresAt.toISOString(),
    }));
  }

  async listUserCompletions(userId: string): Promise<ProblemCompletionSummary[]> {
    const rows = await this.prisma.userProblemCompletion.findMany({
      where: {
        userId,
        verificationStatus: { not: PrismaVerificationStatus.REJECTED },
      },
      orderBy: { solvedAt: 'desc' },
      include: {
        problem: {
          select: {
            title: true,
            externalProblemKey: true,
          },
        },
        level: {
          select: {
            levelNumber: true,
          },
        },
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
}
