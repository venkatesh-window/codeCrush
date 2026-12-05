import {
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ChallengeLaunchStatus as PrismaLaunchStatus,
  CompletionVerificationStatus as PrismaVerificationStatus,
  LevelStatus as PrismaLevelStatus,
  Platform as PrismaPlatform,
  PlatformConnectionStatus as PrismaConnectionStatus,
  PlatformSyncStatus as PrismaSyncStatus,
  VerificationMethod as PrismaVerificationMethod,
  type Prisma,
} from '@prisma/client';
import type { LeetCodeSubmissionSyncResponse } from '@codecrush/shared';
import { GamificationEventHandler } from '../gamification/events/gamification-event.handler';
import {
  LeetCodeClient,
  LeetCodeClientError,
} from '../platforms/adapters/leetcode/leetcode.client';
import { PrismaService } from '../prisma/prisma.service';

interface LeetCodeSyncCandidate {
  levelId: string;
  levelNumber: number;
  levelRevisionId: string;
  slotId: string | null;
  problemId: string;
  externalProblemKey: string;
  activeLaunchId: string | null;
}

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

    const [activeLaunches, levelProgressRows, publishedLevels, existingCompletions] =
      await Promise.all([
        this.prisma.challengeLaunch.findMany({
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
            problem: {
              select: {
                id: true,
                externalProblemKey: true,
                isActive: true,
              },
            },
          },
          orderBy: { launchedAt: 'asc' },
        }),
        this.prisma.userLevelProgress.findMany({
          where: { userId: user.id },
          select: { levelId: true, status: true },
        }),
        this.prisma.level.findMany({
          where: {
            isPublished: true,
            publishedRevisionId: { not: null },
          },
          orderBy: { levelNumber: 'asc' },
          include: {
            publishedRevision: {
              include: {
                slots: {
                  orderBy: { slotOrder: 'asc' },
                  include: {
                    problem: {
                      select: {
                        id: true,
                        platform: true,
                        externalProblemKey: true,
                        isActive: true,
                      },
                    },
                  },
                },
              },
            },
          },
        }),
        this.prisma.userProblemCompletion.findMany({
          where: { userId: user.id },
          select: {
            problemId: true,
            verificationStatus: true,
          },
        }),
      ]);

    const publishedLaunches = activeLaunches.filter(
      (launch) =>
        launch.level.isPublished &&
        launch.level.publishedRevisionId === launch.levelRevisionId &&
        launch.problem.isActive &&
        launch.levelRevision.slots.some((slot) => slot.problemId === launch.problemId),
    );

    // Problems already PLATFORM_VERIFIED or REJECTED stay finalized; USER_CONFIRMED can upgrade to PLATFORM_VERIFIED.
    const blockedProblemIds = new Set(
      existingCompletions
        .filter(
          (row) =>
            row.verificationStatus === PrismaVerificationStatus.PLATFORM_VERIFIED ||
            row.verificationStatus === PrismaVerificationStatus.REJECTED,
        )
        .map((row) => row.problemId),
    );

    const activeLaunchByProblemId = new Map<string, (typeof publishedLaunches)[number]>();
    for (const launch of publishedLaunches) {
      if (!activeLaunchByProblemId.has(launch.problemId)) {
        activeLaunchByProblemId.set(launch.problemId, launch);
      }
    }

    const progressStatusByLevelId = new Map(
      levelProgressRows.map((row) => [row.levelId, row.status]),
    );

    const candidatesBySlug = new Map<string, LeetCodeSyncCandidate[]>();
    const registeredProblemIds = new Set<string>();
    const addCandidate = (candidate: LeetCodeSyncCandidate) => {
      if (
        blockedProblemIds.has(candidate.problemId) ||
        registeredProblemIds.has(candidate.problemId)
      ) {
        return;
      }
      registeredProblemIds.add(candidate.problemId);
      const slug = candidate.externalProblemKey.trim().toLowerCase();
      if (!slug) return;
      const bucket = candidatesBySlug.get(slug) ?? [];
      bucket.push(candidate);
      candidatesBySlug.set(slug, bucket);
    };

    const sortedLevels = [...publishedLevels].sort((a, b) => a.levelNumber - b.levelNumber);
    for (const level of sortedLevels) {
      if (!level.isPublished || !level.publishedRevisionId || !level.publishedRevision) {
        continue;
      }
      if (level.publishedRevision.id !== level.publishedRevisionId) {
        continue;
      }
      const lpStatus = progressStatusByLevelId.get(level.id);
      const isAccessible =
        level.levelNumber <= user.currentLevel ||
        lpStatus === PrismaLevelStatus.UNLOCKED ||
        lpStatus === PrismaLevelStatus.IN_PROGRESS ||
        lpStatus === PrismaLevelStatus.COMPLETED ||
        lpStatus === PrismaLevelStatus.CURRENT;
      if (!isAccessible) {
        continue;
      }

      const sortedSlots = [...level.publishedRevision.slots].sort(
        (a, b) => a.slotOrder - b.slotOrder,
      );
      for (const slot of sortedSlots) {
        if (slot.problem.platform !== PrismaPlatform.LEETCODE || !slot.problem.isActive) {
          continue;
        }
        addCandidate({
          levelId: level.id,
          levelNumber: level.levelNumber,
          levelRevisionId: level.publishedRevisionId,
          slotId: slot.id,
          problemId: slot.problemId,
          externalProblemKey: slot.problem.externalProblemKey,
          activeLaunchId: activeLaunchByProblemId.get(slot.problemId)?.id ?? null,
        });
      }
    }

    for (const launch of publishedLaunches) {
      const slot = launch.levelRevision.slots.find((item) => item.problemId === launch.problemId);
      addCandidate({
        levelId: launch.levelId,
        levelNumber: launch.level.levelNumber,
        levelRevisionId: launch.levelRevisionId,
        slotId: slot?.id ?? null,
        problemId: launch.problemId,
        externalProblemKey: launch.problem.externalProblemKey,
        activeLaunchId: launch.id,
      });
    }

    const warnings: string[] = [];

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

    const syncedAt = new Date();
    const shouldVerifyAccountNow =
      account.connectionStatus === PrismaConnectionStatus.LINKED_UNVERIFIED;
    let matchedCompletions = 0;
    let newlyVerifiedAccount = false;
    const matchedProblemIds = new Set<string>();
    const alreadyClaimedSlugs = new Set<string>();

    await this.prisma.$transaction(async (tx) => {
      for (const submission of chronological) {
        const slug = submission.titleSlug.trim().toLowerCase();
        const matchingCandidates = candidatesBySlug.get(slug);
        if (!matchingCandidates || matchingCandidates.length === 0) {
          continue;
        }

        const matchedCandidate = matchingCandidates.find(
          (candidate) =>
            !blockedProblemIds.has(candidate.problemId) &&
            !matchedProblemIds.has(candidate.problemId),
        );
        if (!matchedCandidate) {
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
          select: { id: true, userId: true },
        });
        if (duplicateExternal) {
          if (duplicateExternal.userId !== user.id) {
            alreadyClaimedSlugs.add(slug);
          }
          continue;
        }

        const existingForProblem = await tx.userProblemCompletion.findUnique({
          where: {
            userId_problemId: {
              userId: user.id,
              problemId: matchedCandidate.problemId,
            },
          },
          select: {
            id: true,
            verificationStatus: true,
            challengeLaunchId: true,
            levelRevisionProblemId: true,
            levelId: true,
            levelRevisionId: true,
            metadataJson: true,
          },
        });

        if (
          existingForProblem &&
          existingForProblem.verificationStatus !== PrismaVerificationStatus.USER_CONFIRMED
        ) {
          blockedProblemIds.add(matchedCandidate.problemId);
          continue;
        }

        const submittedAt = new Date(submission.timestampSeconds * 1000);
        const verificationMetadata = {
          source: 'leetcode_public_graphql',
          username: account.platformUsername,
          matchedUsername: upstreamResult.profile.username,
          titleSlug: submission.titleSlug,
          title: submission.title,
          submissionId: platformSubmissionId,
          submissionUrl: `https://leetcode.com/submissions/detail/${platformSubmissionId}/`,
        };

        let targetCompletionId: string;
        if (
          existingForProblem &&
          existingForProblem.verificationStatus === PrismaVerificationStatus.USER_CONFIRMED
        ) {
          const priorMetadata =
            existingForProblem.metadataJson &&
            typeof existingForProblem.metadataJson === 'object' &&
            !Array.isArray(existingForProblem.metadataJson)
              ? (existingForProblem.metadataJson as Record<string, unknown>)
              : {};

          const upgradedCompletion = await tx.userProblemCompletion.update({
            where: { id: existingForProblem.id },
            data: {
              levelRevisionProblemId:
                existingForProblem.levelRevisionProblemId ?? matchedCandidate.slotId,
              levelId: existingForProblem.levelId ?? matchedCandidate.levelId,
              levelRevisionId:
                existingForProblem.levelRevisionId ?? matchedCandidate.levelRevisionId,
              platform: PrismaPlatform.LEETCODE,
              platformSubmissionId,
              challengeLaunchId:
                existingForProblem.challengeLaunchId ?? matchedCandidate.activeLaunchId,
              verificationMethod: PrismaVerificationMethod.LEETCODE_API,
              verificationStatus: PrismaVerificationStatus.PLATFORM_VERIFIED,
              metadataJson: {
                ...priorMetadata,
                ...verificationMetadata,
                upgradedFromUserConfirmed: true,
              } as Prisma.InputJsonValue,
              verified: true,
              submittedAt,
              verifiedAt: syncedAt,
            },
          });
          targetCompletionId = upgradedCompletion.id;
        } else {
          const createdCompletion = await tx.userProblemCompletion.create({
            data: {
              userId: user.id,
              problemId: matchedCandidate.problemId,
              levelRevisionProblemId: matchedCandidate.slotId,
              levelId: matchedCandidate.levelId,
              levelRevisionId: matchedCandidate.levelRevisionId,
              platform: PrismaPlatform.LEETCODE,
              platformSubmissionId,
              challengeLaunchId: matchedCandidate.activeLaunchId,
              verificationMethod: PrismaVerificationMethod.LEETCODE_API,
              verificationStatus: PrismaVerificationStatus.PLATFORM_VERIFIED,
              metadataJson: verificationMetadata as Prisma.InputJsonValue,
              verified: true,
              submittedAt,
              verifiedAt: syncedAt,
              solvedAt: submittedAt,
            },
          });
          targetCompletionId = createdCompletion.id;
        }

        await tx.challengeLaunch.updateMany({
          where: {
            userId: user.id,
            problemId: matchedCandidate.problemId,
            platform: PrismaPlatform.LEETCODE,
            status: PrismaLaunchStatus.ACTIVE,
          },
          data: { status: PrismaLaunchStatus.COMPLETED },
        });

        await this.gamificationEvents.handleEligibleCompletionInTx(
          tx,
          targetCompletionId,
          syncedAt,
        );

        matchedProblemIds.add(matchedCandidate.problemId);
        blockedProblemIds.add(matchedCandidate.problemId);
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

    if (matchedCompletions === 0) {
      if (alreadyClaimedSlugs.size > 0) {
        const slugList = [...alreadyClaimedSlugs].slice(0, 3).join(', ');
        warnings.push(
          `LeetCode submission(s) for ${slugList} are already linked to another CodeCrush completion and were skipped.`,
        );
      } else if (registeredProblemIds.size === 0) {
        warnings.push('All unlocked published LeetCode problems are already Platform Verified.');
      }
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
}
