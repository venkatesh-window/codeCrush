import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CompetitionAttemptStatus as PrismaAttemptStatus,
  CompetitionParticipantStatus as PrismaParticipantStatus,
  CompetitionStatus as PrismaCompetitionStatus,
  CompetitionVerificationPolicy as PrismaVerificationPolicy,
  CompletionVerificationStatus as PrismaVerificationStatus,
  Platform as PrismaPlatform,
  PlatformConnectionStatus as PrismaConnectionStatus,
  VerificationMethod as PrismaVerificationMethod,
  XPTransactionType as PrismaXPTransactionType,
} from '@prisma/client';
import {
  CompetitionStatus,
  CompetitionVerificationPolicy,
  CompletionVerificationStatus,
  SocialActivityType,
  UserNotificationType,
  deriveEffectiveCompetitionStatus,
  rankCompetitionStandings,
  type CompetitionLeaderboardResponse,
  type CompetitionRewardConfig,
  type CompetitionScoringPolicy,
  type CompetitionStandingRow,
  type ConfirmLeetCodeCompetitionInput,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import { GamificationRepository } from '../gamification/gamification.repository';
import { RewardLedgerService } from '../gamification/xp/reward-ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CodeforcesClient } from '../platforms/adapters/codeforces/codeforces.client';
import { buildCodeforcesProblemKey } from '../platforms/adapters/codeforces/codeforces.mapper';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CompetitionsVerificationService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CodeforcesClient) private readonly codeforcesClient: CodeforcesClient,
    @Inject(GamificationRepository) private readonly gamificationRepo: GamificationRepository,
    @Inject(RewardLedgerService) private readonly rewardLedger: RewardLedgerService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Inject(AuditService) private readonly auditService: AuditService,
  ) {}

  async syncCodeforcesAttempts(
    userId: string,
    competitionId: string,
    now = new Date(),
  ): Promise<{ newAttemptsCount: number; standing: CompetitionStandingRow | null }> {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: { problems: { orderBy: { position: 'asc' } } },
    });
    if (!competition) {
      throw new NotFoundException('Competition not found.');
    }
    if (competition.platform !== PrismaPlatform.CODEFORCES) {
      throw new BadRequestException('Codeforces sync applies only to Codeforces competitions.');
    }
    if (competition.verificationPolicy === PrismaVerificationPolicy.LEETCODE_HONOR_SYSTEM) {
      throw new BadRequestException('Invalid verification policy for Codeforces sync.');
    }

    const effectiveStatus = deriveEffectiveCompetitionStatus(
      {
        status: competition.status as CompetitionStatus,
        publishedAt: competition.publishedAt,
        cancelledAt: competition.cancelledAt,
        finalizedAt: competition.finalizedAt,
        registrationOpensAt: competition.registrationOpensAt,
        registrationClosesAt: competition.registrationClosesAt,
        startAt: competition.startAt,
        endAt: competition.endAt,
      },
      now,
    );
    if (
      effectiveStatus !== CompetitionStatus.LIVE &&
      effectiveStatus !== CompetitionStatus.COMPLETED
    ) {
      throw new BadRequestException(
        'Submissions cannot be verified before the competition starts.',
      );
    }
    if (competition.cancelledAt || competition.status === PrismaCompetitionStatus.CANCELLED) {
      throw new BadRequestException('Cancelled competitions do not accept submissions.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isDemo: true, email: true, isCompetitionSuspended: true },
    });
    if (!user || user.isDemo || !user.email) {
      throw new ForbiddenException('Authenticated player account required.');
    }
    if (user.isCompetitionSuspended) {
      throw new ForbiddenException('Competition participation is suspended for this account.');
    }

    const participant = await this.prisma.competitionParticipant.findUnique({
      where: { competitionId_userId: { competitionId, userId } },
    });
    if (
      !participant ||
      participant.status === PrismaParticipantStatus.WITHDRAWN ||
      participant.status === PrismaParticipantStatus.DISQUALIFIED
    ) {
      throw new ForbiddenException('Active registration in this competition is required.');
    }

    const cfAccount = await this.prisma.platformAccount.findUnique({
      where: { userId_platform: { userId, platform: PrismaPlatform.CODEFORCES } },
    });
    if (
      !cfAccount ||
      cfAccount.connectionStatus !== PrismaConnectionStatus.VERIFIED ||
      !cfAccount.platformUsername
    ) {
      throw new ForbiddenException(
        'A verified Codeforces handle is required to submit to verified Codeforces contests.',
      );
    }

    const problemByKey = new Map(
      competition.problems.map((p) => [p.snapshotExternalKey.toUpperCase(), p]),
    );
    const submissions = await this.codeforcesClient.getUserStatus(
      cfAccount.platformUsername,
      1,
      100,
    );

    let newAttemptsCount = 0;
    const startMs = competition.startAt.getTime();
    const endMs = competition.endAt.getTime();

    await this.prisma.$transaction(async (tx) => {
      if (participant.status === PrismaParticipantStatus.REGISTERED) {
        await tx.competitionParticipant.update({
          where: { id: participant.id },
          data: { status: PrismaParticipantStatus.JOINED, joinedAt: participant.joinedAt ?? now },
        });
      }

      const sortedSubs = [...submissions].sort(
        (a, b) => a.creationTimeSeconds - b.creationTimeSeconds,
      );

      for (const sub of sortedSubs) {
        if (
          sub.author?.members?.length &&
          !sub.author.members.some(
            (m) => m.handle.trim().toLowerCase() === cfAccount.normalizedUsername,
          )
        ) {
          continue;
        }

        const subTime = new Date(sub.creationTimeSeconds * 1000);
        const subMs = subTime.getTime();
        // Enforce strict contest time window: pre-contest & post-contest submissions never count.
        if (subMs < startMs || subMs > endMs) {
          continue;
        }

        const key = buildCodeforcesProblemKey(sub.problem);
        if (!key) continue;
        const compProblem = problemByKey.get(key.toUpperCase());
        if (!compProblem) continue;

        const submissionId = String(sub.id);
        const existingAttempt = await tx.competitionAttempt.findUnique({
          where: {
            competitionId_platformSubmissionId: {
              competitionId,
              platformSubmissionId: submissionId,
            },
          },
          select: { id: true },
        });
        if (existingAttempt) continue;

        if (!sub.verdict || sub.verdict === 'TESTING') {
          continue;
        }

        const isAccepted = sub.verdict === 'OK';
        await tx.competitionAttempt.create({
          data: {
            competitionId,
            competitionProblemId: compProblem.id,
            userId,
            platformSubmissionId: submissionId,
            verificationMethod: PrismaVerificationMethod.CODEFORCES_API,
            verificationStrength: PrismaVerificationStatus.PLATFORM_VERIFIED,
            resultStatus: isAccepted
              ? PrismaAttemptStatus.ACCEPTED
              : PrismaAttemptStatus.WRONG_ANSWER,
            submittedAt: subTime,
            verifiedAt: now,
            pointsAwarded: isAccepted ? compProblem.points : 0,
            penaltyMinutes: 0,
          },
        });
        newAttemptsCount += 1;
      }
    });

    const standings = await this.recomputeStandings(competitionId);
    const mine = standings.find((s) => s.userId === userId) ?? null;
    return { newAttemptsCount, standing: mine };
  }

  async confirmLeetCodeAttempt(
    userId: string,
    competitionId: string,
    input: ConfirmLeetCodeCompetitionInput,
    now = new Date(),
  ): Promise<{ standing: CompetitionStandingRow | null }> {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: { problems: { orderBy: { position: 'asc' } } },
    });
    if (!competition) {
      throw new NotFoundException('Competition not found.');
    }
    if (competition.platform !== PrismaPlatform.LEETCODE) {
      throw new BadRequestException('User-confirmed attempts are limited to LeetCode contests.');
    }
    if (competition.verificationPolicy === PrismaVerificationPolicy.CODEFORCES_VERIFIED) {
      throw new BadRequestException(
        'Official Codeforces verification rejects manual confirmation.',
      );
    }

    const effectiveStatus = deriveEffectiveCompetitionStatus(
      {
        status: competition.status as CompetitionStatus,
        publishedAt: competition.publishedAt,
        cancelledAt: competition.cancelledAt,
        finalizedAt: competition.finalizedAt,
        registrationOpensAt: competition.registrationOpensAt,
        registrationClosesAt: competition.registrationClosesAt,
        startAt: competition.startAt,
        endAt: competition.endAt,
      },
      now,
    );
    if (effectiveStatus !== CompetitionStatus.LIVE) {
      throw new BadRequestException(
        'LeetCode contest completion can only be confirmed while the contest is live.',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isDemo: true, email: true, isCompetitionSuspended: true },
    });
    if (!user || user.isDemo || !user.email) {
      throw new ForbiddenException('Authenticated player required.');
    }
    if (user.isCompetitionSuspended) {
      throw new ForbiddenException('Competition participation is suspended for this account.');
    }

    const participant = await this.prisma.competitionParticipant.findUnique({
      where: { competitionId_userId: { competitionId, userId } },
    });
    if (
      !participant ||
      participant.status === PrismaParticipantStatus.WITHDRAWN ||
      participant.status === PrismaParticipantStatus.DISQUALIFIED
    ) {
      throw new ForbiddenException('Active registration in this competition is required.');
    }

    const compProblem = competition.problems.find((p) => p.id === input.competitionProblemId);
    if (!compProblem) {
      throw new NotFoundException('Competition problem not found in this contest.');
    }

    await this.prisma.$transaction(async (tx) => {
      const alreadyAccepted = await tx.competitionAttempt.findFirst({
        where: {
          competitionId,
          competitionProblemId: compProblem.id,
          userId,
          resultStatus: PrismaAttemptStatus.ACCEPTED,
        },
        select: { id: true },
      });
      if (alreadyAccepted) {
        return;
      }

      if (participant.status === PrismaParticipantStatus.REGISTERED) {
        await tx.competitionParticipant.update({
          where: { id: participant.id },
          data: { status: PrismaParticipantStatus.JOINED, joinedAt: participant.joinedAt ?? now },
        });
      }

      await tx.competitionAttempt.create({
        data: {
          competitionId,
          competitionProblemId: compProblem.id,
          userId,
          platformSubmissionId: null,
          verificationMethod: PrismaVerificationMethod.LEETCODE_USER_CONFIRMATION,
          verificationStrength: PrismaVerificationStatus.USER_CONFIRMED,
          resultStatus: PrismaAttemptStatus.ACCEPTED,
          submittedAt: now,
          verifiedAt: now,
          pointsAwarded: compProblem.points,
          penaltyMinutes: 0,
        },
      });
    });

    const standings = await this.recomputeStandings(competitionId);
    const mine = standings.find((s) => s.userId === userId) ?? null;
    return { standing: mine };
  }

  async recomputeStandings(competitionId: string): Promise<CompetitionStandingRow[]> {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: {
        problems: { orderBy: { position: 'asc' } },
        participants: {
          include: {
            user: { select: { id: true, username: true, displayName: true, avatar: true } },
          },
        },
        attempts: {
          orderBy: { submittedAt: 'asc' },
        },
        standings: true,
      },
    });
    if (!competition) {
      throw new NotFoundException('Competition not found.');
    }

    const scoringPolicy: CompetitionScoringPolicy =
      competition.scoringConfig && typeof competition.scoringConfig === 'object'
        ? {
            wrongSubmissionPenaltyMinutes: Number(
              (competition.scoringConfig as Record<string, unknown>)
                .wrongSubmissionPenaltyMinutes ?? 10,
            ),
            timePenaltyMode:
              (competition.scoringConfig as Record<string, unknown>).timePenaltyMode === 'NONE'
                ? 'NONE'
                : 'ICPC',
          }
        : { wrongSubmissionPenaltyMinutes: 10, timePenaltyMode: 'ICPC' };

    const problemMap = new Map(competition.problems.map((p) => [p.id, p]));
    const existingStandingByUser = new Map(competition.standings.map((s) => [s.userId, s]));
    const startMs = competition.startAt.getTime();
    const endMs = competition.endAt.getTime();

    const defaultCategory =
      competition.platform === PrismaPlatform.CODEFORCES &&
      competition.verificationPolicy === PrismaVerificationPolicy.CODEFORCES_VERIFIED
        ? PrismaVerificationStatus.PLATFORM_VERIFIED
        : PrismaVerificationStatus.USER_CONFIRMED;

    const computedInputs = competition.participants
      .filter((p) => p.status !== PrismaParticipantStatus.WITHDRAWN)
      .map((participant) => {
        const userAttempts = competition.attempts.filter(
          (a) =>
            a.userId === participant.userId &&
            a.submittedAt.getTime() >= startMs &&
            a.submittedAt.getTime() <= endMs &&
            a.resultStatus !== PrismaAttemptStatus.REJECTED,
        );

        let totalPoints = 0;
        let solvedCount = 0;
        let totalPenalty = 0;
        let lastAcceptedAt: Date | null = null;
        let verificationCategory = defaultCategory;

        for (const [compProbId, problem] of problemMap.entries()) {
          const attemptsForProblem = userAttempts.filter(
            (a) => a.competitionProblemId === compProbId,
          );
          const firstAccepted = attemptsForProblem.find(
            (a) => a.resultStatus === PrismaAttemptStatus.ACCEPTED,
          );
          if (!firstAccepted) {
            continue;
          }

          solvedCount += 1;
          totalPoints += problem.points;

          const wrongBeforeAccepted = attemptsForProblem.filter(
            (a) =>
              a.resultStatus === PrismaAttemptStatus.WRONG_ANSWER &&
              a.submittedAt.getTime() < firstAccepted.submittedAt.getTime(),
          ).length;

          const penaltyPerWrong =
            problem.penaltyMinutes ?? scoringPolicy.wrongSubmissionPenaltyMinutes;
          const timePenalty =
            scoringPolicy.timePenaltyMode === 'ICPC'
              ? Math.max(0, Math.floor((firstAccepted.submittedAt.getTime() - startMs) / 60_000))
              : 0;
          totalPenalty += wrongBeforeAccepted * penaltyPerWrong + timePenalty;

          if (!lastAcceptedAt || firstAccepted.submittedAt > lastAcceptedAt) {
            lastAcceptedAt = firstAccepted.submittedAt;
          }
          if (firstAccepted.verificationStrength === PrismaVerificationStatus.USER_CONFIRMED) {
            verificationCategory = PrismaVerificationStatus.USER_CONFIRMED;
          }
        }

        const existing = existingStandingByUser.get(participant.userId);
        const isDisqualified =
          participant.status === PrismaParticipantStatus.DISQUALIFIED ||
          Boolean(existing?.isDisqualified);

        return {
          userId: participant.userId,
          user: participant.user,
          totalPoints,
          solvedCount,
          totalPenalty,
          lastAcceptedAt,
          verificationCategory,
          isDisqualified,
          disqualifyReason: existing?.disqualifyReason ?? null,
        };
      });

    // Separate official verified from honor-system self-reported rows when both exist.
    const verifiedRows = rankCompetitionStandings(
      computedInputs.filter(
        (r) => r.verificationCategory === PrismaVerificationStatus.PLATFORM_VERIFIED,
      ),
    );
    const honorRows = rankCompetitionStandings(
      computedInputs.filter(
        (r) => r.verificationCategory === PrismaVerificationStatus.USER_CONFIRMED,
      ),
    );
    const combined = [...verifiedRows, ...honorRows];

    await this.prisma.$transaction(async (tx) => {
      for (const row of combined) {
        await tx.competitionStanding.upsert({
          where: {
            competitionId_userId: { competitionId, userId: row.userId },
          },
          update: {
            totalPoints: row.totalPoints,
            solvedCount: row.solvedCount,
            totalPenalty: row.totalPenalty,
            lastAcceptedAt: row.lastAcceptedAt,
            verificationCategory: row.verificationCategory,
            rank: row.rank,
            isDisqualified: row.isDisqualified,
            disqualifyReason: row.disqualifyReason,
          },
          create: {
            competitionId,
            userId: row.userId,
            totalPoints: row.totalPoints,
            solvedCount: row.solvedCount,
            totalPenalty: row.totalPenalty,
            lastAcceptedAt: row.lastAcceptedAt,
            verificationCategory: row.verificationCategory,
            rank: row.rank,
            isDisqualified: row.isDisqualified,
            disqualifyReason: row.disqualifyReason,
          },
        });
      }
    });

    return combined.map((r) => ({
      rank: r.rank,
      userId: r.userId,
      username: r.user.username,
      displayName: r.user.displayName,
      avatar: r.user.avatar,
      solvedCount: r.solvedCount,
      totalPoints: r.totalPoints,
      totalPenalty: r.totalPenalty,
      lastAcceptedAt: r.lastAcceptedAt ? r.lastAcceptedAt.toISOString() : null,
      verificationCategory: r.verificationCategory as CompletionVerificationStatus,
      verificationLabel:
        r.verificationCategory === PrismaVerificationStatus.PLATFORM_VERIFIED
          ? 'Codeforces Official API Verified'
          : 'Honor System (Self-Reported)',
      isDisqualified: r.isDisqualified,
      disqualifyReason: r.disqualifyReason,
      isCurrentUser: false,
    }));
  }

  async finalizeCompetition(
    adminId: string | null,
    competitionId: string,
  ): Promise<{
    standings: CompetitionStandingRow[];
    rewardsAwardedCount: number;
  }> {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
    });
    if (!competition) {
      throw new NotFoundException('Competition not found.');
    }
    if (!competition.publishedAt || competition.status === PrismaCompetitionStatus.DRAFT) {
      throw new BadRequestException('Draft competitions cannot be finalized.');
    }
    if (competition.status === PrismaCompetitionStatus.CANCELLED || competition.cancelledAt) {
      throw new BadRequestException('Cancelled competitions cannot be finalized or grant rewards.');
    }

    const standings = await this.recomputeStandings(competitionId);
    const rewardConfig: CompetitionRewardConfig | null =
      competition.rewardConfig && typeof competition.rewardConfig === 'object'
        ? (competition.rewardConfig as unknown as CompetitionRewardConfig)
        : null;

    let rewardsAwardedCount = 0;
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.competition.update({
        where: { id: competitionId },
        data: {
          status: PrismaCompetitionStatus.COMPLETED,
          finalizedAt: competition.finalizedAt ?? now,
        },
      });

      await this.gamificationRepo.ensureAchievementCatalog(tx);
      const achievements = await tx.achievement.findMany();
      const achByCode = new Map(achievements.map((a) => [a.code, a]));

      const awardCompetitionAchievement = async (userId: string, code: string) => {
        const ach = achByCode.get(code);
        if (!ach || !ach.isActive) return;
        const existingUA = await tx.userAchievement.findUnique({
          where: { userId_achievementId: { userId, achievementId: ach.id } },
        });
        if (!existingUA?.isUnlocked) {
          await tx.userAchievement.upsert({
            where: { userId_achievementId: { userId, achievementId: ach.id } },
            update: {
              progress: ach.targetValue,
              isUnlocked: true,
              unlockedAt: now,
              revokedAt: null,
            },
            create: {
              userId,
              achievementId: ach.id,
              progress: ach.targetValue,
              isUnlocked: true,
              unlockedAt: now,
            },
          });
        }
        if (ach.rewardXP > 0) {
          await this.rewardLedger.appendTransaction(tx, {
            userId,
            amount: ach.rewardXP,
            transactionType: PrismaXPTransactionType.ACHIEVEMENT_REWARD,
            idempotencyKey: `ach:${userId}:${ach.code}`,
            sourceAchievementId: ach.id,
            sourceCompetitionId: competition.id,
            description: `Unlocked ${ach.name} in ${competition.title}`,
            metadata: { competitionId: competition.id, achievementCode: ach.code },
          });
        }
      };

      const isOfficialVerifiedContest =
        competition.platform === PrismaPlatform.CODEFORCES &&
        competition.verificationPolicy === PrismaVerificationPolicy.CODEFORCES_VERIFIED;

      for (const row of standings) {
        if (row.isDisqualified || row.solvedCount === 0) continue;

        if (
          competition.verificationPolicy !== PrismaVerificationPolicy.UNRANKED_PRACTICE &&
          rewardConfig &&
          rewardConfig.participationXP > 0
        ) {
          const partXP =
            !isOfficialVerifiedContest && rewardConfig.requireOfficialVerificationForPrizes
              ? Math.min(10, rewardConfig.participationXP)
              : rewardConfig.participationXP;
          const res = await this.rewardLedger.appendTransaction(tx, {
            userId: row.userId,
            amount: partXP,
            transactionType: PrismaXPTransactionType.COMPETITION_REWARD,
            idempotencyKey: `comp-part:${competition.id}:${row.userId}`,
            sourceCompetitionId: competition.id,
            description: `Competition participation reward: ${competition.title}`,
            metadata: {
              competitionId: competition.id,
              slug: competition.slug,
              rank: row.rank,
              verificationCategory: row.verificationCategory,
            },
          });
          if (res.created) rewardsAwardedCount += 1;
        }

        if (
          isOfficialVerifiedContest &&
          row.verificationCategory === CompletionVerificationStatus.PLATFORM_VERIFIED
        ) {
          await awardCompetitionAchievement(row.userId, 'FIRST_COMPETITION');
          if (row.rank >= 1 && row.rank <= 10) {
            await awardCompetitionAchievement(row.userId, 'TOP_TEN_FINISHER');
          }
          if (row.rank === 1) {
            await awardCompetitionAchievement(row.userId, 'FIRST_COMPETITION_WIN');
            if (competition.title.toLowerCase().includes('weekly')) {
              await awardCompetitionAchievement(row.userId, 'WEEKLY_SPRINT_CHAMPION');
            }
          }

          if (rewardConfig) {
            const top3Bonus =
              row.rank >= 1 && row.rank <= 3 ? (rewardConfig.top3BonusXP[row.rank - 1] ?? 0) : 0;
            const top10Bonus = row.rank >= 4 && row.rank <= 10 ? rewardConfig.top10BonusXP : 0;
            const bonusXP = top3Bonus || top10Bonus;
            if (bonusXP > 0) {
              const bonusRes = await this.rewardLedger.appendTransaction(tx, {
                userId: row.userId,
                amount: bonusXP,
                transactionType: PrismaXPTransactionType.COMPETITION_REWARD,
                idempotencyKey: `comp-rank:${competition.id}:${row.userId}`,
                sourceCompetitionId: competition.id,
                description: `Placement #${row.rank} reward in ${competition.title}`,
                metadata: { competitionId: competition.id, rank: row.rank },
              });
              if (bonusRes.created) rewardsAwardedCount += 1;
            }
          }
        }

        await tx.socialActivityEvent.upsert({
          where: { idempotencyKey: `social-comp:${competition.id}:${row.userId}` },
          update: {},
          create: {
            userId: row.userId,
            eventType: SocialActivityType.COMPETITION_FINISHED,
            title: `Finished Rank #${row.rank} in ${competition.title}`,
            description: `Solved ${row.solvedCount} problem(s) for ${row.totalPoints} points (${row.verificationLabel}).`,
            metadata: {
              competitionId: competition.id,
              slug: competition.slug,
              rank: row.rank,
              totalPoints: row.totalPoints,
            },
            idempotencyKey: `social-comp:${competition.id}:${row.userId}`,
          },
        });
      }

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'COMPETITION_FINALIZED',
          entityType: 'Competition',
          entityId: competition.id,
          summary: `Finalized competition ${competition.title} (${standings.length} standings, ${rewardsAwardedCount} ledger rewards)`,
          metadata: { rewardsAwardedCount, standingsCount: standings.length },
        },
        tx,
      );
    });

    await this.notifications.createBulkNotifications(
      standings
        .filter((s) => !s.isDisqualified)
        .map((s) => ({
          userId: s.userId,
          type: UserNotificationType.COMPETITION_COMPLETED,
          title: `Results Published: ${competition.title}`,
          message: `You finished Rank #${s.rank} with ${s.totalPoints} points (${s.solvedCount} solved).`,
          payload: { competitionSlug: competition.slug, rank: s.rank, totalPoints: s.totalPoints },
          dedupeKey: `comp-done:${competition.id}:${s.userId}`,
        })),
    );

    return { standings, rewardsAwardedCount };
  }

  async getCompetitionLeaderboard(
    viewerId: string,
    competitionId: string,
    params: { page?: number; pageSize?: number } = {},
  ): Promise<CompetitionLeaderboardResponse> {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
    });
    if (!competition) {
      throw new NotFoundException('Competition not found.');
    }

    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 25));

    let rows = await this.prisma.competitionStanding.findMany({
      where: { competitionId },
      include: {
        user: { select: { id: true, username: true, displayName: true, avatar: true } },
      },
      orderBy: [{ rank: 'asc' }, { totalPoints: 'desc' }],
    });

    if (rows.length === 0) {
      await this.recomputeStandings(competitionId);
      rows = await this.prisma.competitionStanding.findMany({
        where: { competitionId },
        include: {
          user: { select: { id: true, username: true, displayName: true, avatar: true } },
        },
        orderBy: [{ rank: 'asc' }, { totalPoints: 'desc' }],
      });
    }

    const now = new Date();
    const mapped: CompetitionStandingRow[] = rows.map((r) => ({
      rank: r.rank,
      userId: r.userId,
      username: r.user.username,
      displayName: r.user.displayName,
      avatar: r.user.avatar,
      solvedCount: r.solvedCount,
      totalPoints: r.totalPoints,
      totalPenalty: r.totalPenalty,
      lastAcceptedAt: r.lastAcceptedAt ? r.lastAcceptedAt.toISOString() : null,
      verificationCategory: r.verificationCategory as CompletionVerificationStatus,
      verificationLabel:
        r.verificationCategory === PrismaVerificationStatus.PLATFORM_VERIFIED
          ? 'Codeforces Official API Verified'
          : 'Honor System (Self-Reported)',
      isDisqualified: r.isDisqualified,
      disqualifyReason: r.disqualifyReason,
      isCurrentUser: r.userId === viewerId,
    }));

    const isOfficialCF =
      competition.platform === PrismaPlatform.CODEFORCES &&
      competition.verificationPolicy === PrismaVerificationPolicy.CODEFORCES_VERIFIED;
    const isUnranked =
      competition.verificationPolicy === PrismaVerificationPolicy.UNRANKED_PRACTICE;

    const officialEntries = isUnranked
      ? []
      : isOfficialCF
        ? mapped.filter(
            (m) => m.verificationCategory === CompletionVerificationStatus.PLATFORM_VERIFIED,
          )
        : mapped;
    const unrankedEntries = isUnranked
      ? mapped
      : isOfficialCF
        ? mapped.filter(
            (m) => m.verificationCategory !== CompletionVerificationStatus.PLATFORM_VERIFIED,
          )
        : [];

    const total = officialEntries.length;
    const pagedEntries = officialEntries.slice((page - 1) * pageSize, page * pageSize);

    return {
      competitionId: competition.id,
      slug: competition.slug,
      status: deriveEffectiveCompetitionStatus(
        {
          status: competition.status as CompetitionStatus,
          publishedAt: competition.publishedAt,
          cancelledAt: competition.cancelledAt,
          finalizedAt: competition.finalizedAt,
          registrationOpensAt: competition.registrationOpensAt,
          registrationClosesAt: competition.registrationClosesAt,
          startAt: competition.startAt,
          endAt: competition.endAt,
        },
        now,
      ),
      verificationPolicy: competition.verificationPolicy as CompetitionVerificationPolicy,
      serverNow: now.toISOString(),
      entries: pagedEntries,
      unrankedEntries,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }
}
