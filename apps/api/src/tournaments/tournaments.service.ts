import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CompetitionParticipantStatus as PrismaParticipantStatus,
  CompetitionStatus as PrismaCompetitionStatus,
  CompetitionVerificationPolicy as PrismaVerificationPolicy,
  CompetitionVisibility as PrismaVisibility,
  CompletionVerificationStatus as PrismaVerificationStatus,
  Platform as PrismaPlatform,
  TournamentStatus as PrismaTournamentStatus,
  XPTransactionType as PrismaXPTransactionType,
  type Prisma,
} from '@prisma/client';
import {
  CompetitionStatus,
  CompetitionVerificationPolicy,
  CompetitionVisibility,
  Platform,
  TournamentStatus,
  UserNotificationType,
  deriveEffectiveCompetitionStatus,
  slugifyCompetitionTitle,
  type AdvanceTournamentRoundInput,
  type CompetitionLeaderboardResponse,
  type CompetitionRewardConfig,
  type CreateTournamentInput,
  type TournamentDetail,
  type TournamentRoundSummary,
  type TournamentSummary,
  type UpdateTournamentInput,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import { CompetitionsVerificationService } from '../competitions/competitions-verification.service';
import { GamificationRepository } from '../gamification/gamification.repository';
import { RewardLedgerService } from '../gamification/xp/reward-ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { FriendsService } from '../social/friends.service';

@Injectable()
export class TournamentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Inject(GamificationRepository) private readonly gamificationRepo: GamificationRepository,
    @Inject(RewardLedgerService) private readonly rewardLedger: RewardLedgerService,
    @Inject(FriendsService) private readonly friendsService: FriendsService,
    @Inject(CompetitionsVerificationService)
    private readonly verificationService: CompetitionsVerificationService,
  ) {}

  async createTournament(adminId: string, input: CreateTournamentInput): Promise<TournamentDetail> {
    const baseSlug = input.slug ?? slugifyCompetitionTitle(input.title);
    const slug = await this.ensureUniqueSlug(baseSlug || 'tournament');

    const created = await this.prisma.tournament.create({
      data: {
        title: input.title,
        slug,
        description: input.description,
        status: PrismaTournamentStatus.DRAFT,
        visibility: input.visibility as PrismaVisibility,
        platform: input.platform as PrismaPlatform,
        verificationPolicy: input.verificationPolicy as PrismaVerificationPolicy,
        advancementRuleJson: (input.advancementRule ?? undefined) as
          Prisma.InputJsonValue | undefined,
        rewardConfigJson: (input.rewardConfig ?? undefined) as Prisma.InputJsonValue | undefined,
        createdById: adminId,
      },
    });

    await this.auditService.record({
      actorId: adminId,
      action: 'TOURNAMENT_CREATED',
      entityType: 'Tournament',
      entityId: created.id,
      summary: `Created tournament draft "${created.title}" (${created.platform})`,
    });

    return this.getTournamentDetailById(adminId, created.id, true);
  }

  async updateTournament(
    adminId: string,
    tournamentId: string,
    input: UpdateTournamentInput,
  ): Promise<TournamentDetail> {
    const existing = await this.prisma.tournament.findUnique({ where: { id: tournamentId } });
    if (!existing) {
      throw new NotFoundException('Tournament not found.');
    }
    if (existing.status === PrismaTournamentStatus.COMPLETED) {
      throw new BadRequestException('Completed tournaments cannot be modified.');
    }

    await this.prisma.tournament.update({
      where: { id: tournamentId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.visibility !== undefined
          ? { visibility: input.visibility as PrismaVisibility }
          : {}),
        ...(input.advancementRule !== undefined
          ? {
              advancementRuleJson: (input.advancementRule ?? undefined) as
                Prisma.InputJsonValue | undefined,
            }
          : {}),
        ...(input.rewardConfig !== undefined
          ? {
              rewardConfigJson: (input.rewardConfig ?? undefined) as
                Prisma.InputJsonValue | undefined,
            }
          : {}),
      },
    });

    await this.auditService.record({
      actorId: adminId,
      action: 'TOURNAMENT_UPDATED',
      entityType: 'Tournament',
      entityId: tournamentId,
      summary: `Updated tournament "${existing.title}"`,
    });

    return this.getTournamentDetailById(adminId, tournamentId, true);
  }

  async publishTournament(adminId: string, tournamentId: string): Promise<TournamentDetail> {
    const existing = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { rounds: { include: { problems: true }, orderBy: { roundNumber: 'asc' } } },
    });
    if (!existing) {
      throw new NotFoundException('Tournament not found.');
    }
    if (existing.rounds.length === 0) {
      throw new BadRequestException('Attach at least one competition round before publishing.');
    }
    for (const r of existing.rounds) {
      if (r.problems.length === 0) {
        throw new BadRequestException(
          `Round ${r.roundNumber ?? ''} ("${r.title}") has no assigned problems.`,
        );
      }
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.tournament.update({
        where: { id: tournamentId },
        data: {
          status: PrismaTournamentStatus.PUBLISHED,
          publishedAt: existing.publishedAt ?? now,
        },
      });

      for (const r of existing.rounds) {
        if (!r.publishedAt && r.status === PrismaCompetitionStatus.DRAFT) {
          const roundStatus =
            now >= r.startAt
              ? PrismaCompetitionStatus.LIVE
              : now >= r.registrationOpensAt && now <= r.registrationClosesAt
                ? PrismaCompetitionStatus.REGISTRATION_OPEN
                : PrismaCompetitionStatus.SCHEDULED;
          await tx.competition.update({
            where: { id: r.id },
            data: { status: roundStatus, publishedAt: now },
          });
        }
      }

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'TOURNAMENT_PUBLISHED',
          entityType: 'Tournament',
          entityId: tournamentId,
          summary: `Published tournament "${existing.title}" (${existing.rounds.length} rounds)`,
        },
        tx,
      );
    });

    return this.getTournamentDetailById(adminId, tournamentId, true);
  }

  async advanceRound(
    adminId: string,
    tournamentId: string,
    input: AdvanceTournamentRoundInput,
  ): Promise<{ promotedUserIds: string[]; skippedReasons: string[] }> {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { rounds: { orderBy: { roundNumber: 'asc' } } },
    });
    if (!tournament) {
      throw new NotFoundException('Tournament not found.');
    }

    const fromRound = tournament.rounds.find((r) => r.id === input.fromRoundCompetitionId);
    const toRound = tournament.rounds.find((r) => r.id === input.toRoundCompetitionId);
    if (!fromRound || !toRound) {
      throw new NotFoundException('Specified tournament round(s) not found.');
    }
    if (fromRound.id === toRound.id) {
      throw new BadRequestException('Source and destination rounds must be different.');
    }
    if (fromRound.status === PrismaCompetitionStatus.CANCELLED || fromRound.cancelledAt) {
      throw new BadRequestException('Cannot advance participants from a cancelled round.');
    }
    if (toRound.status === PrismaCompetitionStatus.CANCELLED || toRound.cancelledAt) {
      throw new BadRequestException('Cannot advance participants into a cancelled round.');
    }

    await this.verificationService.recomputeStandings(fromRound.id);

    const topN = Math.max(1, input.topN ?? fromRound.advanceCount ?? 10);
    const standings = await this.prisma.competitionStanding.findMany({
      where: {
        competitionId: fromRound.id,
        isDisqualified: false,
      },
      include: {
        user: { select: { id: true, isCompetitionSuspended: true } },
      },
      orderBy: [{ rank: 'asc' }, { totalPoints: 'desc' }],
    });

    const requireVerified =
      tournament.verificationPolicy === PrismaVerificationPolicy.CODEFORCES_VERIFIED;
    const isFinalDestination =
      tournament.rounds.length > 0 &&
      tournament.rounds[tournament.rounds.length - 1]?.id === toRound.id;

    const promotedUserIds: string[] = [];
    const skippedReasons: string[] = [];
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await this.gamificationRepo.ensureAchievementCatalog(tx);
      const finalistAch = await tx.achievement.findUnique({
        where: { code: 'TOURNAMENT_FINALIST' },
      });

      for (const s of standings) {
        if (promotedUserIds.length >= topN) break;
        if (s.solvedCount <= 0) continue;
        if (s.user.isCompetitionSuspended) {
          skippedReasons.push(`${s.userId}: suspended`);
          continue;
        }
        if (
          requireVerified &&
          s.verificationCategory !== PrismaVerificationStatus.PLATFORM_VERIFIED
        ) {
          skippedReasons.push(`${s.userId}: unverified attempt`);
          continue;
        }

        await tx.competitionParticipant.upsert({
          where: {
            competitionId_userId: { competitionId: toRound.id, userId: s.userId },
          },
          update: {
            status: PrismaParticipantStatus.REGISTERED,
          },
          create: {
            competitionId: toRound.id,
            userId: s.userId,
            status: PrismaParticipantStatus.REGISTERED,
            registeredAt: now,
          },
        });
        promotedUserIds.push(s.userId);

        if (isFinalDestination && finalistAch && finalistAch.isActive) {
          const ua = await tx.userAchievement.findUnique({
            where: { userId_achievementId: { userId: s.userId, achievementId: finalistAch.id } },
          });
          if (!ua?.isUnlocked) {
            await tx.userAchievement.upsert({
              where: {
                userId_achievementId: { userId: s.userId, achievementId: finalistAch.id },
              },
              update: {
                progress: finalistAch.targetValue,
                isUnlocked: true,
                unlockedAt: now,
                revokedAt: null,
              },
              create: {
                userId: s.userId,
                achievementId: finalistAch.id,
                progress: finalistAch.targetValue,
                isUnlocked: true,
                unlockedAt: now,
              },
            });
          }
          if (finalistAch.rewardXP > 0) {
            await this.rewardLedger.appendTransaction(tx, {
              userId: s.userId,
              amount: finalistAch.rewardXP,
              transactionType: PrismaXPTransactionType.ACHIEVEMENT_REWARD,
              idempotencyKey: `ach:${s.userId}:${finalistAch.code}`,
              sourceAchievementId: finalistAch.id,
              sourceCompetitionId: toRound.id,
              description: `Qualified for tournament finale: ${tournament.title}`,
              metadata: { tournamentId: tournament.id, roundId: toRound.id },
            });
          }
        }
      }

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'TOURNAMENT_ROUND_ADVANCED',
          entityType: 'Tournament',
          entityId: tournament.id,
          summary: `Promoted ${promotedUserIds.length} player(s) from Round ${fromRound.roundNumber ?? '?'} to Round ${toRound.roundNumber ?? '?'}`,
          metadata: { fromRoundId: fromRound.id, toRoundId: toRound.id, promotedUserIds },
        },
        tx,
      );
    });

    await this.notifications.createBulkNotifications(
      promotedUserIds.map((uid) => ({
        userId: uid,
        type: UserNotificationType.TOURNAMENT_ADVANCEMENT,
        title: `Qualified for ${toRound.roundName ?? toRound.title}!`,
        message: `You advanced in ${tournament.title} from ${fromRound.roundName ?? fromRound.title} to ${toRound.roundName ?? toRound.title}.`,
        payload: { tournamentSlug: tournament.slug, roundId: toRound.id },
        dedupeKey: `tourn-adv:${tournament.id}:${toRound.id}:${uid}`,
      })),
    );

    return { promotedUserIds, skippedReasons };
  }

  async finalizeTournament(
    adminId: string,
    tournamentId: string,
    explicitChampionUserId?: string,
  ): Promise<TournamentDetail> {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        rounds: {
          orderBy: { roundNumber: 'asc' },
          include: {
            standings: { orderBy: [{ rank: 'asc' }, { totalPoints: 'desc' }] },
          },
        },
      },
    });
    if (!tournament) {
      throw new NotFoundException('Tournament not found.');
    }
    if (tournament.status === PrismaTournamentStatus.CANCELLED) {
      throw new BadRequestException('Cancelled tournaments cannot be finalized.');
    }

    const activeRounds = tournament.rounds.filter(
      (r) => r.status !== PrismaCompetitionStatus.CANCELLED && !r.cancelledAt,
    );
    const finalRound = activeRounds[activeRounds.length - 1];
    if (!finalRound) {
      throw new BadRequestException('Tournament has no non-cancelled final round.');
    }

    const officialVerified =
      tournament.verificationPolicy === PrismaVerificationPolicy.CODEFORCES_VERIFIED;
    const validTop = finalRound.standings.find(
      (s) =>
        !s.isDisqualified &&
        s.solvedCount > 0 &&
        (!officialVerified ||
          s.verificationCategory === PrismaVerificationStatus.PLATFORM_VERIFIED),
    );
    const championUserId = explicitChampionUserId ?? validTop?.userId ?? null;
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.tournament.update({
        where: { id: tournament.id },
        data: {
          status: PrismaTournamentStatus.COMPLETED,
          championUserId,
          finalizedAt: tournament.finalizedAt ?? now,
        },
      });

      if (championUserId && officialVerified) {
        await this.gamificationRepo.ensureAchievementCatalog(tx);
        const monthlyAch = await tx.achievement.findUnique({
          where: { code: 'MONTHLY_CHAMPION' },
        });
        if (monthlyAch && monthlyAch.isActive) {
          const ua = await tx.userAchievement.findUnique({
            where: {
              userId_achievementId: { userId: championUserId, achievementId: monthlyAch.id },
            },
          });
          if (!ua?.isUnlocked) {
            await tx.userAchievement.upsert({
              where: {
                userId_achievementId: { userId: championUserId, achievementId: monthlyAch.id },
              },
              update: {
                progress: monthlyAch.targetValue,
                isUnlocked: true,
                unlockedAt: now,
                revokedAt: null,
              },
              create: {
                userId: championUserId,
                achievementId: monthlyAch.id,
                progress: monthlyAch.targetValue,
                isUnlocked: true,
                unlockedAt: now,
              },
            });
          }
          if (monthlyAch.rewardXP > 0) {
            await this.rewardLedger.appendTransaction(tx, {
              userId: championUserId,
              amount: monthlyAch.rewardXP,
              transactionType: PrismaXPTransactionType.ACHIEVEMENT_REWARD,
              idempotencyKey: `ach:${championUserId}:${monthlyAch.code}`,
              sourceAchievementId: monthlyAch.id,
              sourceCompetitionId: finalRound.id,
              description: `Tournament Champion in ${tournament.title}`,
              metadata: { tournamentId: tournament.id },
            });
          }
        }
      }

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'TOURNAMENT_FINALIZED',
          entityType: 'Tournament',
          entityId: tournament.id,
          summary: `Finalized tournament "${tournament.title}" (Champion: ${championUserId ?? 'None'})`,
          metadata: { championUserId },
        },
        tx,
      );
    });

    if (championUserId) {
      await this.notifications.createNotification({
        userId: championUserId,
        type: UserNotificationType.TOURNAMENT_RESULT_PUBLISHED,
        title: `Tournament Champion: ${tournament.title}`,
        message: `Congratulations! Final standings for ${tournament.title} are published.`,
        payload: { tournamentSlug: tournament.slug },
        dedupeKey: `tourn-champ:${tournament.id}:${championUserId}`,
      });
    }

    return this.getTournamentDetailById(adminId, tournament.id, true);
  }

  async listTournaments(viewerId: string, includeDrafts = false): Promise<TournamentSummary[]> {
    const [friendIds, rows] = await Promise.all([
      this.friendsService.getAcceptedFriendIds(viewerId),
      this.prisma.tournament.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          champion: { select: { username: true } },
          _count: { select: { rounds: true } },
        },
      }),
    ]);

    const friendSet = new Set(friendIds);
    return rows
      .filter((t) => {
        if (includeDrafts) return true;
        if (t.status === PrismaTournamentStatus.DRAFT) return false;
        if (t.visibility === PrismaVisibility.PRIVATE && t.createdById !== viewerId) return false;
        if (
          t.visibility === PrismaVisibility.FRIENDS_ONLY &&
          t.createdById !== viewerId &&
          (!t.createdById || !friendSet.has(t.createdById))
        ) {
          return false;
        }
        return true;
      })
      .map((t) => ({
        id: t.id,
        title: t.title,
        slug: t.slug,
        description: t.description,
        status: t.status as TournamentStatus,
        visibility: t.visibility as CompetitionVisibility,
        platform: t.platform as Platform,
        verificationPolicy: t.verificationPolicy as CompetitionVerificationPolicy,
        roundsCount: t._count.rounds,
        championUsername: t.champion?.username ?? null,
        createdAt: t.createdAt.toISOString(),
      }));
  }

  async getTournamentDetailBySlug(viewerId: string, slug: string): Promise<TournamentDetail> {
    const t = await this.prisma.tournament.findUnique({ where: { slug } });
    if (!t) {
      throw new NotFoundException('Tournament not found.');
    }
    return this.getTournamentDetailById(viewerId, t.id, false);
  }

  async getTournamentDetailById(
    viewerId: string,
    tournamentId: string,
    isAdmin = false,
  ): Promise<TournamentDetail> {
    const now = new Date();
    const t = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        champion: { select: { username: true } },
        rounds: {
          orderBy: [{ roundNumber: 'asc' }, { startAt: 'asc' }],
          include: {
            participants: { where: { userId: viewerId } },
            _count: { select: { participants: true } },
          },
        },
      },
    });
    if (!t) {
      throw new NotFoundException('Tournament not found.');
    }

    if (!isAdmin && t.status === PrismaTournamentStatus.DRAFT) {
      throw new NotFoundException('Tournament not found.');
    }
    if (
      !isAdmin &&
      t.visibility === PrismaVisibility.FRIENDS_ONLY &&
      t.createdById !== viewerId &&
      (!t.createdById || !(await this.friendsService.areFriends(viewerId, t.createdById)))
    ) {
      throw new ForbiddenException('This tournament is restricted to friends.');
    }

    const rounds: TournamentRoundSummary[] = t.rounds.map((r, idx) => ({
      id: r.id,
      title: r.title,
      slug: r.slug,
      roundNumber: r.roundNumber ?? idx + 1,
      roundName: r.roundName ?? `Round ${idx + 1}`,
      status: deriveEffectiveCompetitionStatus(
        {
          status: r.status as CompetitionStatus,
          publishedAt: r.publishedAt,
          cancelledAt: r.cancelledAt,
          finalizedAt: r.finalizedAt,
          registrationOpensAt: r.registrationOpensAt,
          registrationClosesAt: r.registrationClosesAt,
          startAt: r.startAt,
          endAt: r.endAt,
        },
        now,
      ),
      startAt: r.startAt.toISOString(),
      endAt: r.endAt.toISOString(),
      advanceCount: r.advanceCount,
      participantCount: r._count.participants,
      isQualifiedForUser:
        r.participants.length > 0 &&
        r.participants[0]?.status !== PrismaParticipantStatus.WITHDRAWN &&
        r.participants[0]?.status !== PrismaParticipantStatus.DISQUALIFIED,
    }));

    return {
      id: t.id,
      title: t.title,
      slug: t.slug,
      description: t.description,
      status: t.status as TournamentStatus,
      visibility: t.visibility as CompetitionVisibility,
      platform: t.platform as Platform,
      verificationPolicy: t.verificationPolicy as CompetitionVerificationPolicy,
      roundsCount: rounds.length,
      championUsername: t.champion?.username ?? null,
      createdAt: t.createdAt.toISOString(),
      rounds,
      advancementRule: (t.advancementRuleJson as Record<string, unknown> | null) ?? null,
      rewardConfig: (t.rewardConfigJson as unknown as CompetitionRewardConfig | null) ?? null,
      publishedAt: t.publishedAt?.toISOString() ?? null,
      finalizedAt: t.finalizedAt?.toISOString() ?? null,
    };
  }

  async getTournamentRoundStandings(
    viewerId: string,
    tournamentOrRoundId: string,
    roundId?: string,
    page = 1,
    pageSize = 25,
  ): Promise<CompetitionLeaderboardResponse> {
    if (roundId) {
      return this.verificationService.getCompetitionLeaderboard(viewerId, roundId, {
        page,
        pageSize,
      });
    }
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentOrRoundId },
      include: { rounds: { orderBy: { roundNumber: 'desc' } } },
    });
    if (tournament) {
      const target = tournament.rounds[0];
      if (!target) {
        throw new NotFoundException('Tournament has no rounds yet.');
      }
      return this.verificationService.getCompetitionLeaderboard(viewerId, target.id, {
        page,
        pageSize,
      });
    }
    return this.verificationService.getCompetitionLeaderboard(viewerId, tournamentOrRoundId, {
      page,
      pageSize,
    });
  }

  private async ensureUniqueSlug(baseSlug: string): Promise<string> {
    let candidate = baseSlug;
    let suffix = 1;
    while (await this.prisma.tournament.findUnique({ where: { slug: candidate } })) {
      candidate = `${baseSlug}-${suffix++}`;
    }
    return candidate;
  }
}
