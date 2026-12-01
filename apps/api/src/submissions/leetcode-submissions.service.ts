import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ChallengeLaunchStatus as PrismaLaunchStatus,
  CompletionVerificationStatus as PrismaVerificationStatus,
  Platform as PrismaPlatform,
  PlatformConnectionStatus as PrismaConnectionStatus,
  PlatformSyncStatus as PrismaSyncStatus,
  VerificationMethod as PrismaVerificationMethod,
  type Prisma,
} from '@prisma/client';
import {
  CompletionVerificationStatus,
  Platform,
  VerificationMethod,
  type ConfirmWebLeetCodeCompletionInput,
  type LeetCodeSubmissionSyncResponse,
  type ProblemCompletionSummary,
} from '@codecrush/shared';
import { GamificationEventHandler } from '../gamification/events/gamification-event.handler';
import {
  LeetCodeClient,
  LeetCodeClientError,
} from '../platforms/adapters/leetcode/leetcode.client';
import { PrismaService } from '../prisma/prisma.service';

const CLOCK_SKEW_TOLERANCE_MS = 5000;

function mapClientErrorToSyncStatus(err: LeetCodeClientError): PrismaSyncStatus {
  if (err.category === 'RATE_LIMITED') return PrismaSyncStatus.RATE_LIMITED;
  if (err.category === 'INVALID_HANDLE') return PrismaSyncStatus.INVALID_HANDLE;
  return PrismaSyncStatus.FAILED;
}

@Injectable()
export class LeetCodeSubmissionsService {
  private readonly logger = new Logger(LeetCodeSubmissionsService.name);
  private readonly inFlightByUserId = new Map<string, Promise<LeetCodeSubmissionSyncResponse>>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(LeetCodeClient) private readonly leetCodeClient: LeetCodeClient,
    @Inject(GamificationEventHandler)
    private readonly gamificationEvents: GamificationEventHandler,
  ) {}

  async syncUserSubmissions(userId: string): Promise<LeetCodeSubmissionSyncResponse> {
    const existingPromise = this.inFlightByUserId.get(userId);
    if (existingPromise) {
      return existingPromise;
    }

    const syncPromise = this.executeSync(userId).finally(() => {
      this.inFlightByUserId.delete(userId);
    });
    this.inFlightByUserId.set(userId, syncPromise);
    return syncPromise;
  }

  private async executeSync(userId: string): Promise<LeetCodeSubmissionSyncResponse> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDemo || !user.email) {
      throw new UnauthorizedException('Authenticated user account not found.');
    }

    const account = await this.prisma.platformAccount.findUnique({
      where: {
        userId_platform: {
          userId: user.id,
          platform: PrismaPlatform.LEETCODE,
        },
      },
    });

    if (
      !account ||
      account.connectionStatus === PrismaConnectionStatus.NOT_CONNECTED ||
      account.connectionStatus === PrismaConnectionStatus.DISCONNECTED ||
      !account.platformUsername
    ) {
      throw new BadRequestException(
        'Connect your LeetCode username first before verifying submissions.',
      );
    }

    const now = new Date();

    await this.prisma.challengeLaunch.updateMany({
      where: {
        userId: user.id,
        platform: PrismaPlatform.LEETCODE,
        status: PrismaLaunchStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      data: { status: PrismaLaunchStatus.EXPIRED },
    });

    const activeLaunches = await this.prisma.challengeLaunch.findMany({
      where: {
        userId: user.id,
        platform: PrismaPlatform.LEETCODE,
        status: PrismaLaunchStatus.ACTIVE,
        expiresAt: { gt: now },
      },
      include: {
        level: {
          select: {
            id: true,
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
        problem: {
          select: {
            id: true,
            externalProblemKey: true,
            isActive: true,
          },
        },
      },
      orderBy: { launchedAt: 'asc' },
    });

    const publishedLaunches = activeLaunches.filter(
      (launch) =>
        launch.level.isPublished &&
        launch.level.publishedRevisionId === launch.levelRevisionId &&
        launch.problem.isActive &&
        launch.levelRevision.slots.some((slot) => slot.problemId === launch.problemId),
    );

    const existingCompletions = await this.prisma.userProblemCompletion.findMany({
      where: { userId: user.id },
      select: {
        problemId: true,
      },
    });
    const existingProblemIds = new Set(existingCompletions.map((row) => row.problemId));

    const warnings: string[] = [];
    if (publishedLaunches.length === 0) {
      warnings.push(
        'No active published LeetCode challenge launches found. Click Open Problem on a level problem first.',
      );
    }

    let upstreamResult;
    try {
      upstreamResult = await this.leetCodeClient.getUserRecentAccepted(account.platformUsername);
    } catch (err) {
      const syncErr =
        err instanceof LeetCodeClientError
          ? err
          : new LeetCodeClientError('UPSTREAM_UNAVAILABLE', 'LeetCode sync failed.', 503, true);

      await this.prisma.platformAccount.update({
        where: { id: account.id },
        data: {
          lastFailedApiAt: new Date(),
          lastSyncStatus: mapClientErrorToSyncStatus(syncErr),
          lastErrorCategory: syncErr.category,
          lastErrorMessage: syncErr.message,
        },
      });

      this.logger.warn(
        `LeetCode submission sync failed for ${account.platformUsername}: ${syncErr.category}`,
      );
      throw new HttpException(syncErr.message, syncErr.httpStatus);
    }

    const chronological = [...upstreamResult.submissions].sort(
      (a, b) => a.timestampSeconds - b.timestampSeconds,
    );

    const launchesBySlug = new Map<string, typeof publishedLaunches>();
    for (const launch of publishedLaunches) {
      const slug = launch.externalProblemKey.toLowerCase();
      const bucket = launchesBySlug.get(slug) ?? [];
      bucket.push(launch);
      launchesBySlug.set(slug, bucket);
    }

    const syncedAt = new Date();
    const shouldVerifyAccountNow =
      account.connectionStatus === PrismaConnectionStatus.LINKED_UNVERIFIED;
    let matchedCompletions = 0;
    let newlyVerifiedAccount = false;
    const preLaunchOnlySlugs = new Set<string>();

    await this.prisma.$transaction(async (tx) => {
      for (const submission of chronological) {
        const matchingLaunches = launchesBySlug.get(submission.titleSlug);
        if (!matchingLaunches || matchingLaunches.length === 0) {
          continue;
        }

        const submittedAtMs = submission.timestampSeconds * 1000;
        const matchedLaunch = matchingLaunches.find(
          (launch) =>
            !existingProblemIds.has(launch.problemId) &&
            submittedAtMs >= launch.launchedAt.getTime() - CLOCK_SKEW_TOLERANCE_MS &&
            submittedAtMs <= launch.expiresAt.getTime(),
        );

        if (!matchedLaunch) {
          if (
            matchingLaunches.some(
              (launch) =>
                !existingProblemIds.has(launch.problemId) &&
                submittedAtMs < launch.launchedAt.getTime() - CLOCK_SKEW_TOLERANCE_MS,
            )
          ) {
            preLaunchOnlySlugs.add(submission.titleSlug);
          }
          continue;
        }

        const existingForProblem = await tx.userProblemCompletion.findUnique({
          where: {
            userId_problemId: {
              userId: user.id,
              problemId: matchedLaunch.problemId,
            },
          },
          select: { id: true },
        });
        if (existingForProblem) {
          existingProblemIds.add(matchedLaunch.problemId);
          continue;
        }

        const platformSubmissionId = String(submission.id);
        const duplicateExternal = await tx.userProblemCompletion.findUnique({
          where: {
            platform_platformSubmissionId: {
              platform: PrismaPlatform.LEETCODE,
              platformSubmissionId,
            },
          },
          select: { id: true },
        });
        if (duplicateExternal) {
          continue;
        }

        const slot = matchedLaunch.levelRevision.slots.find(
          (item) => item.problemId === matchedLaunch.problemId,
        );
        const submittedAt = new Date(submittedAtMs);

        const createdCompletion = await tx.userProblemCompletion.create({
          data: {
            userId: user.id,
            problemId: matchedLaunch.problemId,
            levelRevisionProblemId: slot?.id ?? null,
            levelId: matchedLaunch.levelId,
            levelRevisionId: matchedLaunch.levelRevisionId,
            platform: PrismaPlatform.LEETCODE,
            platformSubmissionId,
            challengeLaunchId: matchedLaunch.id,
            verificationMethod: PrismaVerificationMethod.LEETCODE_API,
            verificationStatus: PrismaVerificationStatus.PLATFORM_VERIFIED,
            metadataJson: {
              source: 'leetcode_public_graphql',
              username: account.platformUsername,
              matchedUsername: upstreamResult.profile.username,
              titleSlug: submission.titleSlug,
              title: submission.title,
              submissionId: platformSubmissionId,
              submissionUrl: `https://leetcode.com/submissions/detail/${platformSubmissionId}/`,
            } as Prisma.InputJsonValue,
            verified: true,
            submittedAt,
            verifiedAt: syncedAt,
            solvedAt: submittedAt,
          },
        });

        await tx.challengeLaunch.update({
          where: { id: matchedLaunch.id },
          data: { status: PrismaLaunchStatus.COMPLETED },
        });

        await this.gamificationEvents.handleEligibleCompletionInTx(
          tx,
          createdCompletion.id,
          syncedAt,
        );

        existingProblemIds.add(matchedLaunch.problemId);
        preLaunchOnlySlugs.delete(submission.titleSlug);
        matchedCompletions += 1;
      }

      const verifyAccount = shouldVerifyAccountNow && matchedCompletions > 0;
      if (verifyAccount) {
        newlyVerifiedAccount = true;
      }

      await tx.platformAccount.update({
        where: { id: account.id },
        data: {
          ...(verifyAccount
            ? {
                connectionStatus: PrismaConnectionStatus.VERIFIED,
                verifiedAt: syncedAt,
              }
            : {}),
          displayName: upstreamResult.profile.realName ?? account.displayName,
          avatarUrl: upstreamResult.profile.avatarUrl ?? account.avatarUrl,
          lastProfileSyncAt: syncedAt,
          lastSubmissionSyncAt: syncedAt,
          lastSyncStatus: PrismaSyncStatus.SUCCESS,
          lastSuccessfulApiAt: syncedAt,
          lastErrorCategory: null,
          lastErrorMessage: null,
        },
      });
    });

    if (matchedCompletions === 0 && preLaunchOnlySlugs.size > 0) {
      const slugList = [...preLaunchOnlySlugs].slice(0, 3).join(', ');
      warnings.push(
        `Found earlier LeetCode submission(s) for ${slugList} submitted before your CodeCrush launch. Submit again after launching, or click Confirm Solved below to self-report.`,
      );
    }

    return {
      syncedAt: syncedAt.toISOString(),
      handle: account.platformUsername,
      processedSubmissions: upstreamResult.submissions.length,
      matchedCompletions,
      newlyVerifiedAccount,
      warnings,
    };
  }

  async confirmLaunchInWeb(
    userId: string,
    input: ConfirmWebLeetCodeCompletionInput,
  ): Promise<ProblemCompletionSummary> {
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
        'Only LeetCode challenge launches can use manual solve confirmation.',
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
        'This challenge launch has expired. Click Open Problem first to create a fresh launch.',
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

    const completion = await this.prisma.$transaction(async (tx) => {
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
            source: 'web_honor_system',
            confirmedByUser: true,
            leetcodeSlug: launch.externalProblemKey,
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
}
