import {
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ChallengeLaunchStatus as PrismaLaunchStatus,
  CompletionVerificationStatus as PrismaVerificationStatus,
  Platform as PrismaPlatform,
  PlatformConnectionStatus as PrismaConnectionStatus,
  PlatformSyncStatus as PrismaSyncStatus,
  VerificationMethod as PrismaVerificationMethod,
  type Prisma,
} from '@prisma/client';
import type { CodeforcesSubmissionSyncResponse } from '@codecrush/shared';
import type { AppEnv } from '../config/env.validation';
import { GamificationEventHandler } from '../gamification/events/gamification-event.handler';
import {
  CodeforcesClient,
  CodeforcesClientError,
} from '../platforms/adapters/codeforces/codeforces.client';
import {
  buildCodeforcesProblemKey,
  type CodeforcesApiSubmission,
} from '../platforms/adapters/codeforces/codeforces.mapper';
import { PrismaService } from '../prisma/prisma.service';

const CLOCK_SKEW_TOLERANCE_MS = 5000;

function mapClientErrorToSyncStatus(err: CodeforcesClientError): PrismaSyncStatus {
  if (err.category === 'RATE_LIMITED') return PrismaSyncStatus.RATE_LIMITED;
  if (err.category === 'INVALID_HANDLE') return PrismaSyncStatus.INVALID_HANDLE;
  return PrismaSyncStatus.FAILED;
}

@Injectable()
export class CodeforcesSubmissionsService {
  private readonly logger = new Logger(CodeforcesSubmissionsService.name);
  private readonly inFlightByUserId = new Map<string, Promise<CodeforcesSubmissionSyncResponse>>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
    @Inject(CodeforcesClient) private readonly codeforcesClient: CodeforcesClient,
    @Inject(GamificationEventHandler)
    private readonly gamificationEvents: GamificationEventHandler,
  ) {}

  async syncUserSubmissions(userId: string): Promise<CodeforcesSubmissionSyncResponse> {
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

  private async executeSync(userId: string): Promise<CodeforcesSubmissionSyncResponse> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDemo || !user.email) {
      throw new UnauthorizedException('Authenticated user account not found.');
    }

    const account = await this.prisma.platformAccount.findUnique({
      where: {
        userId_platform: {
          userId: user.id,
          platform: PrismaPlatform.CODEFORCES,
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
        'Connect your Codeforces handle in Settings before syncing submissions.',
      );
    }

    const now = new Date();

    // Expire stale Codeforces launches cleanly before evaluating candidates.
    await this.prisma.challengeLaunch.updateMany({
      where: {
        userId: user.id,
        platform: PrismaPlatform.CODEFORCES,
        status: PrismaLaunchStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      data: { status: PrismaLaunchStatus.EXPIRED },
    });

    const activeLaunches = await this.prisma.challengeLaunch.findMany({
      where: {
        userId: user.id,
        platform: PrismaPlatform.CODEFORCES,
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
        verificationStatus: true,
      },
    });
    const existingProblemIds = new Set(existingCompletions.map((row) => row.problemId));

    const warnings: string[] = [];
    if (publishedLaunches.length === 0) {
      warnings.push(
        'No active published Codeforces challenge launches found. Click Open Problem on a level problem first.',
      );
    }

    const pageSize = this.config.get('CODEFORCES_SUBMISSION_PAGE_SIZE', { infer: true });
    const configuredMaxPages = this.config.get('CODEFORCES_SUBMISSION_MAX_PAGES', { infer: true });
    const maxPages = publishedLaunches.length === 0 ? 1 : configuredMaxPages;
    const previousCursor = account.lastProcessedSubmissionId;
    const earliestLaunchMs =
      publishedLaunches.length > 0
        ? Math.min(...publishedLaunches.map((l) => l.launchedAt.getTime()))
        : null;

    const freshSubmissions: CodeforcesApiSubmission[] = [];
    let pagesFetched = 0;
    let highestSeenSubmissionId: bigint | null = null;

    try {
      for (let pageIndex = 0; pageIndex < maxPages; pageIndex += 1) {
        const from = pageIndex * pageSize + 1;
        const page = await this.codeforcesClient.getUserStatus(
          account.platformUsername,
          from,
          pageSize,
        );
        pagesFetched += 1;

        if (page.length === 0) {
          break;
        }

        let reachedCursor = false;
        let passedEarliestLaunch = false;

        for (const submission of page) {
          if (typeof submission.id !== 'number' || !Number.isInteger(submission.id)) {
            continue;
          }
          const subIdBigInt = BigInt(submission.id);
          if (highestSeenSubmissionId === null || subIdBigInt > highestSeenSubmissionId) {
            highestSeenSubmissionId = subIdBigInt;
          }

          if (previousCursor !== null && subIdBigInt <= previousCursor) {
            reachedCursor = true;
            break;
          }

          freshSubmissions.push(submission);

          if (
            previousCursor === null &&
            earliestLaunchMs !== null &&
            typeof submission.creationTimeSeconds === 'number' &&
            submission.creationTimeSeconds * 1000 < earliestLaunchMs - CLOCK_SKEW_TOLERANCE_MS
          ) {
            passedEarliestLaunch = true;
          }
        }

        if (reachedCursor || passedEarliestLaunch || page.length < pageSize) {
          break;
        }
      }
    } catch (err) {
      const syncErr =
        err instanceof CodeforcesClientError
          ? err
          : new CodeforcesClientError('UPSTREAM_UNAVAILABLE', 'Codeforces sync failed.', 503, true);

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
        `Codeforces submission sync failed for ${account.platformUsername}: ${syncErr.category}`,
      );
      throw new HttpException(syncErr.message, syncErr.httpStatus);
    }

    // Evaluate newest submissions earliest-first so first post-launch OK wins deterministically.
    const chronological = [...freshSubmissions].sort((a, b) => {
      if (a.creationTimeSeconds !== b.creationTimeSeconds) {
        return a.creationTimeSeconds - b.creationTimeSeconds;
      }
      return a.id - b.id;
    });

    const launchesByProblemKey = new Map<string, typeof publishedLaunches>();
    for (const launch of publishedLaunches) {
      const key = launch.externalProblemKey.toUpperCase();
      const bucket = launchesByProblemKey.get(key) ?? [];
      bucket.push(launch);
      launchesByProblemKey.set(key, bucket);
    }

    let matchedCompletions = 0;
    const syncedAt = new Date();
    const shouldVerifyAccountNow =
      account.connectionStatus === PrismaConnectionStatus.LINKED_UNVERIFIED;
    let newlyVerifiedAccount = false;

    const candidateCursor =
      highestSeenSubmissionId !== null &&
      (previousCursor === null || highestSeenSubmissionId > previousCursor)
        ? highestSeenSubmissionId
        : previousCursor;

    await this.prisma.$transaction(async (tx) => {
      for (const submission of chronological) {
        if (submission.verdict !== 'OK') {
          continue;
        }

        const members = submission.author?.members;
        if (
          Array.isArray(members) &&
          members.length > 0 &&
          !members.some(
            (member) => member.handle?.trim().toLowerCase() === account.normalizedUsername,
          )
        ) {
          continue;
        }

        const problemKey = buildCodeforcesProblemKey(submission.problem, submission.contestId);
        if (!problemKey) {
          continue;
        }

        const matchingLaunches = launchesByProblemKey.get(problemKey);
        if (!matchingLaunches || matchingLaunches.length === 0) {
          continue;
        }

        const submittedAtMs = submission.creationTimeSeconds * 1000;
        const matchedLaunch = matchingLaunches.find(
          (launch) =>
            !existingProblemIds.has(launch.problemId) &&
            submittedAtMs >= launch.launchedAt.getTime() - CLOCK_SKEW_TOLERANCE_MS &&
            submittedAtMs <= launch.expiresAt.getTime(),
        );

        if (!matchedLaunch) {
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
              platform: PrismaPlatform.CODEFORCES,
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
            platform: PrismaPlatform.CODEFORCES,
            platformSubmissionId,
            challengeLaunchId: matchedLaunch.id,
            verificationMethod: PrismaVerificationMethod.CODEFORCES_API,
            verificationStatus: PrismaVerificationStatus.PLATFORM_VERIFIED,
            metadataJson: {
              handle: account.platformUsername,
              contestId: submission.problem.contestId ?? submission.contestId ?? null,
              problemIndex: submission.problem.index,
              verdict: submission.verdict,
              programmingLanguage: submission.programmingLanguage ?? null,
              participantType: submission.author?.participantType ?? null,
              passedTestCount: submission.passedTestCount ?? null,
              timeConsumedMillis: submission.timeConsumedMillis ?? null,
              memoryConsumedBytes: submission.memoryConsumedBytes ?? null,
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
          lastProcessedSubmissionId: candidateCursor,
          lastSubmissionSyncAt: syncedAt,
          lastSyncStatus: PrismaSyncStatus.SUCCESS,
          lastSuccessfulApiAt: syncedAt,
          lastErrorCategory: null,
          lastErrorMessage: null,
        },
      });
    });

    return {
      syncedAt: syncedAt.toISOString(),
      handle: account.platformUsername,
      processedSubmissions: freshSubmissions.length,
      matchedCompletions,
      newlyVerifiedAccount,
      cursorSubmissionId: candidateCursor !== null ? candidateCursor.toString() : null,
      pagesFetched,
      warnings,
    };
  }
}
