import {
  BadRequestException,
  ConflictException,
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
  CompetitionVisibility as PrismaVisibility,
  Platform as PrismaPlatform,
  PlatformConnectionStatus as PrismaConnectionStatus,
  type Prisma,
} from '@prisma/client';
import {
  CompetitionAttemptStatus,
  CompetitionParticipantStatus,
  CompetitionStatus,
  CompetitionVerificationPolicy,
  CompetitionVisibility,
  CompletionVerificationStatus,
  Difficulty,
  Platform,
  UserNotificationType,
  VerificationMethod,
  deriveEffectiveCompetitionStatus,
  rankCompetitionStandings,
  slugifyCompetitionTitle,
  type AdminAdjustCompetitionStandingInput,
  type AdminCompetitionParticipantEntry,
  type CompetitionDetail,
  type CompetitionProblemItem,
  type CompetitionResultSummary,
  type CompetitionRewardConfig,
  type CompetitionScoringPolicy,
  type CompetitionStandingRow,
  type CompetitionSummary,
  type CreateCompetitionInput,
  type UpdateCompetitionInput,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { FriendsService } from '../social/friends.service';
import { CompetitionsVerificationService } from './competitions-verification.service';

@Injectable()
export class CompetitionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(FriendsService) private readonly friendsService: FriendsService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Inject(CompetitionsVerificationService)
    private readonly verificationService: CompetitionsVerificationService,
  ) {}

  async createCompetition(
    adminId: string,
    input: CreateCompetitionInput,
  ): Promise<CompetitionDetail> {
    const baseSlug = input.slug ?? slugifyCompetitionTitle(input.title);
    const slug = await this.ensureUniqueSlug(baseSlug || 'competition');

    const problemIds = input.problems.map((p) => p.problemId);
    const dbProblems = await this.prisma.problem.findMany({
      where: { id: { in: problemIds } },
    });
    const problemMap = new Map(dbProblems.map((p) => [p.id, p]));
    if (dbProblems.length !== problemIds.length) {
      throw new NotFoundException('One or more assigned competition problems were not found.');
    }

    for (const p of dbProblems) {
      if (p.platform !== (input.platform as PrismaPlatform)) {
        throw new BadRequestException(
          `Problem "${p.title}" belongs to ${p.platform}, which does not match competition platform ${input.platform}.`,
        );
      }
    }

    const created = await this.prisma.competition.create({
      data: {
        title: input.title,
        slug,
        description: input.description,
        status: PrismaCompetitionStatus.DRAFT,
        visibility: input.visibility as PrismaVisibility,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        registrationOpensAt: new Date(input.registrationOpensAt),
        registrationClosesAt: new Date(input.registrationClosesAt),
        durationMinutes: input.durationMinutes,
        maxParticipants: input.maxParticipants ?? null,
        platform: input.platform as PrismaPlatform,
        verificationPolicy: input.verificationPolicy as PrismaVerificationPolicy,
        scoringConfig: input.scoringConfig as unknown as Prisma.InputJsonValue,
        rewardConfig: (input.rewardConfig ?? undefined) as Prisma.InputJsonValue | undefined,
        tournamentId: input.tournamentId ?? null,
        roundNumber: input.roundNumber ?? null,
        roundName: input.roundName ?? null,
        advanceCount: input.advanceCount ?? null,
        createdById: adminId,
        problems: {
          create: input.problems.map((item, idx) => {
            const p = problemMap.get(item.problemId)!;
            return {
              problemId: p.id,
              position: idx + 1,
              points: item.points,
              penaltyMinutes: item.penaltyMinutes ?? 10,
              snapshotTitle: p.title,
              snapshotExternalKey: p.externalProblemKey,
              snapshotUrl: p.problemUrl,
              snapshotPlatform: p.platform,
              snapshotDifficulty: p.difficulty,
            };
          }),
        },
      },
    });

    await this.auditService.record({
      actorId: adminId,
      action: 'COMPETITION_CREATED',
      entityType: 'Competition',
      entityId: created.id,
      summary: `Created competition draft "${created.title}" (${created.platform}, ${created.verificationPolicy})`,
    });

    return this.getCompetitionDetailById(adminId, created.id, true);
  }

  async updateCompetition(
    adminId: string,
    competitionId: string,
    input: UpdateCompetitionInput,
  ): Promise<CompetitionDetail> {
    const existing = await this.prisma.competition.findUnique({
      where: { id: competitionId },
    });
    if (!existing) {
      throw new NotFoundException('Competition not found.');
    }
    if (existing.publishedAt && existing.status !== PrismaCompetitionStatus.DRAFT) {
      throw new BadRequestException(
        'Published competition problem sets and official rules are snapshotted and immutable.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (input.problems) {
        const problemIds = input.problems.map((p) => p.problemId);
        const dbProblems = await tx.problem.findMany({ where: { id: { in: problemIds } } });
        const problemMap = new Map(dbProblems.map((p) => [p.id, p]));
        if (dbProblems.length !== problemIds.length) {
          throw new NotFoundException('One or more assigned problems not found.');
        }
        await tx.competitionProblem.deleteMany({ where: { competitionId } });
        await tx.competitionProblem.createMany({
          data: input.problems.map((item, idx) => {
            const p = problemMap.get(item.problemId)!;
            return {
              competitionId,
              problemId: p.id,
              position: idx + 1,
              points: item.points,
              penaltyMinutes: item.penaltyMinutes ?? 10,
              snapshotTitle: p.title,
              snapshotExternalKey: p.externalProblemKey,
              snapshotUrl: p.problemUrl,
              snapshotPlatform: p.platform,
              snapshotDifficulty: p.difficulty,
            };
          }),
        });
      }

      await tx.competition.update({
        where: { id: competitionId },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.visibility !== undefined
            ? { visibility: input.visibility as PrismaVisibility }
            : {}),
          ...(input.startAt !== undefined ? { startAt: new Date(input.startAt) } : {}),
          ...(input.endAt !== undefined ? { endAt: new Date(input.endAt) } : {}),
          ...(input.registrationOpensAt !== undefined
            ? { registrationOpensAt: new Date(input.registrationOpensAt) }
            : {}),
          ...(input.registrationClosesAt !== undefined
            ? { registrationClosesAt: new Date(input.registrationClosesAt) }
            : {}),
          ...(input.durationMinutes !== undefined
            ? { durationMinutes: input.durationMinutes }
            : {}),
          ...(input.maxParticipants !== undefined
            ? { maxParticipants: input.maxParticipants }
            : {}),
          ...(input.scoringConfig !== undefined
            ? { scoringConfig: input.scoringConfig as unknown as Prisma.InputJsonValue }
            : {}),
          ...(input.rewardConfig !== undefined
            ? {
                rewardConfig: (input.rewardConfig ?? undefined) as
                  Prisma.InputJsonValue | undefined,
              }
            : {}),
        },
      });

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'COMPETITION_UPDATED',
          entityType: 'Competition',
          entityId: competitionId,
          summary: `Updated draft competition "${existing.title}"`,
        },
        tx,
      );
    });

    return this.getCompetitionDetailById(adminId, competitionId, true);
  }

  async publishCompetition(adminId: string, competitionId: string): Promise<CompetitionDetail> {
    const existing = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: { problems: true },
    });
    if (!existing) {
      throw new NotFoundException('Competition not found.');
    }
    if (existing.status === PrismaCompetitionStatus.CANCELLED) {
      throw new BadRequestException('Cannot publish a cancelled competition.');
    }
    if (existing.problems.length === 0) {
      throw new BadRequestException('Assign at least 1 problem before publishing.');
    }

    const now = new Date();
    const nextStatus =
      now >= existing.startAt
        ? PrismaCompetitionStatus.LIVE
        : now >= existing.registrationOpensAt && now <= existing.registrationClosesAt
          ? PrismaCompetitionStatus.REGISTRATION_OPEN
          : PrismaCompetitionStatus.SCHEDULED;

    await this.prisma.$transaction(async (tx) => {
      await tx.competition.update({
        where: { id: competitionId },
        data: {
          status: nextStatus,
          publishedAt: existing.publishedAt ?? now,
        },
      });

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'COMPETITION_PUBLISHED',
          entityType: 'Competition',
          entityId: competitionId,
          summary: `Published competition "${existing.title}" (${existing.problems.length} snapshotted problems)`,
        },
        tx,
      );
    });

    if (existing.visibility === PrismaVisibility.PUBLIC) {
      const players = await this.prisma.user.findMany({
        where: { isDemo: false, email: { not: null } },
        select: { id: true },
        take: 250,
      });
      await this.notifications.createBulkNotifications(
        players.map((p) => ({
          userId: p.id,
          type: UserNotificationType.COMPETITION_PUBLISHED,
          title: `New Competition Scheduled: ${existing.title}`,
          message: `Registration opens ${existing.registrationOpensAt.toISOString()} (${existing.platform}).`,
          payload: { competitionSlug: existing.slug, platform: existing.platform },
          dedupeKey: `comp-pub:${existing.id}:${p.id}`,
        })),
      );
    }

    return this.getCompetitionDetailById(adminId, competitionId, true);
  }

  async cancelCompetition(
    adminId: string,
    competitionId: string,
    reason: string,
  ): Promise<CompetitionDetail> {
    const existing = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: { participants: true },
    });
    if (!existing) {
      throw new NotFoundException('Competition not found.');
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.competition.update({
        where: { id: competitionId },
        data: {
          status: PrismaCompetitionStatus.CANCELLED,
          cancelledAt: now,
          cancelReason: reason,
        },
      });

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'COMPETITION_CANCELLED',
          entityType: 'Competition',
          entityId: competitionId,
          summary: `Cancelled competition "${existing.title}": ${reason}`,
          metadata: { reason },
        },
        tx,
      );
    });

    await this.notifications.createBulkNotifications(
      existing.participants.map((p) => ({
        userId: p.userId,
        type: UserNotificationType.COMPETITION_COMPLETED,
        title: `Competition Cancelled: ${existing.title}`,
        message: `Event cancelled by administrators: ${reason}`,
        payload: { competitionSlug: existing.slug, cancelled: true },
        dedupeKey: `comp-cancel:${existing.id}:${p.userId}`,
      })),
    );

    return this.getCompetitionDetailById(adminId, competitionId, true);
  }

  async listCompetitions(
    viewerId: string,
    params: { includeDrafts?: boolean; status?: string; visibility?: string } = {},
  ): Promise<CompetitionSummary[]> {
    const now = new Date();
    const [friendIds, competitions, myParticipations] = await Promise.all([
      this.friendsService.getAcceptedFriendIds(viewerId),
      this.prisma.competition.findMany({
        orderBy: [{ startAt: 'desc' }, { createdAt: 'desc' }],
        include: {
          tournament: { select: { id: true, slug: true, title: true } },
          _count: { select: { participants: true, problems: true } },
        },
      }),
      this.prisma.competitionParticipant.findMany({
        where: { userId: viewerId },
      }),
    ]);

    const friendSet = new Set(friendIds);
    const myPartByComp = new Map(myParticipations.map((p) => [p.competitionId, p]));

    const result: CompetitionSummary[] = [];
    for (const c of competitions) {
      const effectiveStatus = deriveEffectiveCompetitionStatus(
        {
          status: c.status as CompetitionStatus,
          publishedAt: c.publishedAt,
          cancelledAt: c.cancelledAt,
          finalizedAt: c.finalizedAt,
          registrationOpensAt: c.registrationOpensAt,
          registrationClosesAt: c.registrationClosesAt,
          startAt: c.startAt,
          endAt: c.endAt,
        },
        now,
      );

      if (!params.includeDrafts && effectiveStatus === CompetitionStatus.DRAFT) {
        continue;
      }

      const myPart = myPartByComp.get(c.id);
      if (!params.includeDrafts) {
        if (c.visibility === PrismaVisibility.PRIVATE && c.createdById !== viewerId && !myPart) {
          continue;
        }
        if (
          c.visibility === PrismaVisibility.FRIENDS_ONLY &&
          c.createdById !== viewerId &&
          !myPart &&
          (!c.createdById || !friendSet.has(c.createdById))
        ) {
          continue;
        }
      }

      if (params.status && effectiveStatus !== params.status) continue;
      if (params.visibility && c.visibility !== params.visibility) continue;

      result.push(
        this.mapSummary(
          c,
          effectiveStatus,
          now,
          myPart ? (myPart.status as CompetitionParticipantStatus) : null,
        ),
      );
    }
    return result;
  }

  async getCompetitionDetailBySlug(viewerId: string, slug: string): Promise<CompetitionDetail> {
    const found = await this.prisma.competition.findUnique({ where: { slug } });
    if (!found) {
      throw new NotFoundException('Competition not found.');
    }
    return this.getCompetitionDetailById(viewerId, found.id, false);
  }

  async getCompetitionDetailById(
    viewerId: string,
    competitionId: string,
    isAdmin = false,
  ): Promise<CompetitionDetail> {
    const now = new Date();
    const comp = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: {
        tournament: { select: { id: true, slug: true, title: true } },
        problems: { orderBy: { position: 'asc' } },
        participants: { where: { userId: viewerId } },
        attempts: { where: { userId: viewerId }, orderBy: { submittedAt: 'asc' } },
        standings: {
          where: { userId: viewerId },
          include: {
            user: { select: { id: true, username: true, displayName: true, avatar: true } },
          },
        },
        _count: { select: { participants: true, problems: true } },
      },
    });
    if (!comp) {
      throw new NotFoundException('Competition not found.');
    }

    const effectiveStatus = deriveEffectiveCompetitionStatus(
      {
        status: comp.status as CompetitionStatus,
        publishedAt: comp.publishedAt,
        cancelledAt: comp.cancelledAt,
        finalizedAt: comp.finalizedAt,
        registrationOpensAt: comp.registrationOpensAt,
        registrationClosesAt: comp.registrationClosesAt,
        startAt: comp.startAt,
        endAt: comp.endAt,
      },
      now,
    );

    const myPart = comp.participants[0] ?? null;
    if (!isAdmin) {
      if (effectiveStatus === CompetitionStatus.DRAFT) {
        throw new NotFoundException('Competition not found.');
      }
      if (
        comp.visibility === PrismaVisibility.PRIVATE &&
        !myPart &&
        comp.createdById !== viewerId
      ) {
        throw new ForbiddenException('This competition is private.');
      }
      if (
        comp.visibility === PrismaVisibility.FRIENDS_ONLY &&
        !myPart &&
        comp.createdById !== viewerId &&
        (!comp.createdById || !(await this.friendsService.areFriends(viewerId, comp.createdById)))
      ) {
        throw new ForbiddenException('This competition is restricted to friends.');
      }
    }

    const showProblems =
      isAdmin ||
      effectiveStatus === CompetitionStatus.LIVE ||
      effectiveStatus === CompetitionStatus.COMPLETED;

    const problems: CompetitionProblemItem[] = showProblems
      ? comp.problems.map((p) => {
          const myAttemptsForProb = comp.attempts.filter((a) => a.competitionProblemId === p.id);
          const accepted = myAttemptsForProb.find(
            (a) => a.resultStatus === PrismaAttemptStatus.ACCEPTED,
          );
          const latest = myAttemptsForProb[myAttemptsForProb.length - 1] ?? null;
          return {
            id: p.id,
            problemId: p.problemId,
            position: p.position,
            title: p.snapshotTitle,
            externalProblemKey: p.snapshotExternalKey,
            problemUrl: p.snapshotUrl,
            platform: p.snapshotPlatform as Platform,
            difficulty: p.snapshotDifficulty as Difficulty,
            points: p.points,
            penaltyMinutes: p.penaltyMinutes,
            myStatus: accepted
              ? CompetitionAttemptStatus.ACCEPTED
              : latest
                ? (latest.resultStatus as CompetitionAttemptStatus)
                : null,
            myAttemptsCount: myAttemptsForProb.length,
            myPointsAwarded: accepted ? p.points : 0,
          };
        })
      : [];

    const probTitleById = new Map(comp.problems.map((p) => [p.id, p]));
    const standingRow = comp.standings[0];

    return {
      ...this.mapSummary(
        comp,
        effectiveStatus,
        now,
        myPart ? (myPart.status as CompetitionParticipantStatus) : null,
      ),
      problems,
      myStanding: standingRow
        ? {
            rank: standingRow.rank,
            userId: standingRow.userId,
            username: standingRow.user.username,
            displayName: standingRow.user.displayName,
            avatar: standingRow.user.avatar,
            solvedCount: standingRow.solvedCount,
            totalPoints: standingRow.totalPoints,
            totalPenalty: standingRow.totalPenalty,
            lastAcceptedAt: standingRow.lastAcceptedAt
              ? standingRow.lastAcceptedAt.toISOString()
              : null,
            verificationCategory: standingRow.verificationCategory as CompletionVerificationStatus,
            verificationLabel:
              standingRow.verificationCategory === CompletionVerificationStatus.PLATFORM_VERIFIED
                ? 'Codeforces Official API Verified'
                : 'Honor System (Self-Reported)',
            isDisqualified: standingRow.isDisqualified,
            disqualifyReason: standingRow.disqualifyReason,
            isCurrentUser: true,
          }
        : null,
      myAttempts: comp.attempts.map((a) => {
        const cp = probTitleById.get(a.competitionProblemId);
        return {
          id: a.id,
          competitionProblemId: a.competitionProblemId,
          problemPosition: cp?.position ?? 0,
          problemTitle: cp?.snapshotTitle ?? 'Problem',
          platformSubmissionId: a.platformSubmissionId,
          verificationMethod: a.verificationMethod as VerificationMethod,
          verificationStrength: a.verificationStrength as CompletionVerificationStatus,
          resultStatus: a.resultStatus as CompetitionAttemptStatus,
          submittedAt: a.submittedAt.toISOString(),
          verifiedAt: a.verifiedAt ? a.verifiedAt.toISOString() : null,
          pointsAwarded: a.pointsAwarded,
          penaltyMinutes: a.penaltyMinutes,
        };
      }),
      publishedAt: comp.publishedAt?.toISOString() ?? null,
      cancelledAt: comp.cancelledAt?.toISOString() ?? null,
      finalizedAt: comp.finalizedAt?.toISOString() ?? null,
      cancelReason: comp.cancelReason,
    };
  }

  async registerParticipant(
    userId: string,
    competitionId: string,
    now = new Date(),
  ): Promise<{ status: CompetitionParticipantStatus; registeredAt: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isDemo: true, email: true, isCompetitionSuspended: true },
    });
    if (!user || user.isDemo || !user.email) {
      throw new ForbiddenException('Authenticated account required to register.');
    }
    if (user.isCompetitionSuspended) {
      throw new ForbiddenException('Competition participation is suspended for this account.');
    }

    const comp = await this.prisma.competition.findUnique({
      where: { id: competitionId },
    });
    if (!comp) {
      throw new NotFoundException('Competition not found.');
    }
    if (!comp.publishedAt || comp.status === PrismaCompetitionStatus.DRAFT) {
      throw new BadRequestException('Draft competitions are not open for registration.');
    }
    if (comp.cancelledAt || comp.status === PrismaCompetitionStatus.CANCELLED) {
      throw new BadRequestException('Cancelled competitions cannot accept registrations.');
    }

    const nowMs = now.getTime();
    if (nowMs < comp.registrationOpensAt.getTime() || nowMs > comp.registrationClosesAt.getTime()) {
      throw new BadRequestException(
        'Registration is not open during the current server UTC window.',
      );
    }

    if (
      comp.visibility === PrismaVisibility.FRIENDS_ONLY &&
      comp.createdById &&
      comp.createdById !== userId &&
      !(await this.friendsService.areFriends(userId, comp.createdById))
    ) {
      throw new ForbiddenException('Only friends of the organizer may register.');
    }

    if (
      comp.platform === PrismaPlatform.CODEFORCES &&
      comp.verificationPolicy === PrismaVerificationPolicy.CODEFORCES_VERIFIED
    ) {
      const cf = await this.prisma.platformAccount.findUnique({
        where: { userId_platform: { userId, platform: PrismaPlatform.CODEFORCES } },
      });
      if (!cf || cf.connectionStatus !== PrismaConnectionStatus.VERIFIED) {
        throw new BadRequestException(
          'Link and verify your Codeforces handle in Settings before registering for verified Codeforces contests.',
        );
      }
    }

    if (comp.roundNumber && comp.roundNumber > 1) {
      const qualified = await this.prisma.competitionParticipant.findUnique({
        where: { competitionId_userId: { competitionId, userId } },
      });
      if (!qualified) {
        throw new ForbiddenException(
          'Only players who qualified from the previous tournament round may participate in this round.',
        );
      }
    }

    const participant = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.competitionParticipant.findUnique({
        where: { competitionId_userId: { competitionId, userId } },
      });
      if (existing && existing.status !== PrismaParticipantStatus.WITHDRAWN) {
        throw new ConflictException('You are already registered for this competition.');
      }

      if (comp.maxParticipants !== null && comp.maxParticipants !== undefined) {
        const activeCount = await tx.competitionParticipant.count({
          where: {
            competitionId,
            status: { in: [PrismaParticipantStatus.REGISTERED, PrismaParticipantStatus.JOINED] },
          },
        });
        if (activeCount >= comp.maxParticipants) {
          throw new BadRequestException('This competition has reached maximum capacity.');
        }
      }

      if (existing && existing.status === PrismaParticipantStatus.WITHDRAWN) {
        return tx.competitionParticipant.update({
          where: { id: existing.id },
          data: { status: PrismaParticipantStatus.REGISTERED, registeredAt: now },
        });
      }

      return tx.competitionParticipant.create({
        data: {
          competitionId,
          userId,
          status: PrismaParticipantStatus.REGISTERED,
          registeredAt: now,
        },
      });
    });

    await this.notifications.createNotification({
      userId,
      type: UserNotificationType.COMPETITION_REGISTRATION_CONFIRMED,
      title: `Registration Confirmed: ${comp.title}`,
      message: `You are registered for ${comp.title} (${comp.startAt.toISOString()} UTC).`,
      payload: { competitionSlug: comp.slug },
      dedupeKey: `comp-reg:${comp.id}:${userId}`,
    });

    return {
      status: participant.status as CompetitionParticipantStatus,
      registeredAt: participant.registeredAt.toISOString(),
    };
  }

  async withdrawRegistration(
    userId: string,
    competitionId: string,
  ): Promise<{ withdrawn: boolean }> {
    const existing = await this.prisma.competitionParticipant.findUnique({
      where: { competitionId_userId: { competitionId, userId } },
    });
    if (!existing) {
      throw new NotFoundException('Registration record not found.');
    }
    await this.prisma.competitionParticipant.update({
      where: { id: existing.id },
      data: { status: PrismaParticipantStatus.WITHDRAWN },
    });
    return { withdrawn: true };
  }

  async joinCompetition(
    userId: string,
    competitionId: string,
    now = new Date(),
  ): Promise<{ joined: boolean }> {
    const comp = await this.prisma.competition.findUnique({ where: { id: competitionId } });
    if (!comp) {
      throw new NotFoundException('Competition not found.');
    }
    const effective = deriveEffectiveCompetitionStatus(
      {
        status: comp.status as CompetitionStatus,
        publishedAt: comp.publishedAt,
        cancelledAt: comp.cancelledAt,
        finalizedAt: comp.finalizedAt,
        registrationOpensAt: comp.registrationOpensAt,
        registrationClosesAt: comp.registrationClosesAt,
        startAt: comp.startAt,
        endAt: comp.endAt,
      },
      now,
    );
    if (effective !== CompetitionStatus.LIVE) {
      throw new BadRequestException('Competition can only be joined while LIVE.');
    }

    const participant = await this.prisma.competitionParticipant.findUnique({
      where: { competitionId_userId: { competitionId, userId } },
    });
    if (!participant || participant.status === PrismaParticipantStatus.WITHDRAWN) {
      throw new ForbiddenException('Register before joining this competition.');
    }
    if (participant.status === PrismaParticipantStatus.DISQUALIFIED) {
      throw new ForbiddenException('You have been disqualified from this competition.');
    }

    await this.prisma.competitionParticipant.update({
      where: { id: participant.id },
      data: { status: PrismaParticipantStatus.JOINED, joinedAt: participant.joinedAt ?? now },
    });
    await this.verificationService.recomputeStandings(competitionId);
    return { joined: true };
  }

  async getCompetitionResults(
    viewerId: string,
    competitionId: string,
  ): Promise<CompetitionResultSummary> {
    const comp = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: {
        tournament: { select: { id: true, slug: true, title: true } },
        attempts: true,
        participants: { where: { userId: viewerId } },
        _count: { select: { participants: true, problems: true } },
      },
    });
    if (!comp) {
      throw new NotFoundException('Competition not found.');
    }

    const now = new Date();
    const effective = deriveEffectiveCompetitionStatus(
      {
        status: comp.status as CompetitionStatus,
        publishedAt: comp.publishedAt,
        cancelledAt: comp.cancelledAt,
        finalizedAt: comp.finalizedAt,
        registrationOpensAt: comp.registrationOpensAt,
        registrationClosesAt: comp.registrationClosesAt,
        startAt: comp.startAt,
        endAt: comp.endAt,
      },
      now,
    );

    const leaderboard = await this.verificationService.getCompetitionLeaderboard(
      viewerId,
      competitionId,
      {
        page: 1,
        pageSize: 50,
      },
    );
    const allRows = [...leaderboard.entries, ...leaderboard.unrankedEntries];

    const rewardCount = await this.prisma.xPTransaction.count({
      where: { sourceCompetitionId: competitionId },
    });

    const myPart = comp.participants[0];
    return {
      competition: this.mapSummary(
        comp,
        effective,
        now,
        myPart ? (myPart.status as CompetitionParticipantStatus) : null,
      ),
      totalParticipants: comp._count.participants,
      verifiedSubmissionsCount: comp.attempts.filter(
        (a) =>
          a.resultStatus === PrismaAttemptStatus.ACCEPTED &&
          a.verificationStrength === CompletionVerificationStatus.PLATFORM_VERIFIED,
      ).length,
      selfReportedSubmissionsCount: comp.attempts.filter(
        (a) =>
          a.resultStatus === PrismaAttemptStatus.ACCEPTED &&
          a.verificationStrength === CompletionVerificationStatus.USER_CONFIRMED,
      ).length,
      podium: leaderboard.entries.slice(0, 3),
      myStanding: allRows.find((r) => r.userId === viewerId) ?? null,
      standings: allRows,
      rewardsAwardedCount: rewardCount,
    };
  }

  async listParticipantsAdmin(competitionId: string): Promise<AdminCompetitionParticipantEntry[]> {
    const rows = await this.prisma.competitionParticipant.findMany({
      where: { competitionId },
      include: {
        user: {
          select: { id: true, username: true, displayName: true, isCompetitionSuspended: true },
        },
      },
      orderBy: { registeredAt: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      username: r.user.username,
      displayName: r.user.displayName,
      status: r.status as CompetitionParticipantStatus,
      registeredAt: r.registeredAt.toISOString(),
      joinedAt: r.joinedAt?.toISOString() ?? null,
      isSuspended: r.user.isCompetitionSuspended,
    }));
  }

  async adminAdjustStanding(
    adminId: string,
    competitionId: string,
    input: AdminAdjustCompetitionStandingInput,
  ): Promise<CompetitionStandingRow[]> {
    const comp = await this.prisma.competition.findUnique({ where: { id: competitionId } });
    if (!comp) {
      throw new NotFoundException('Competition not found.');
    }

    const standing = await this.prisma.competitionStanding.findUnique({
      where: { competitionId_userId: { competitionId, userId: input.userId } },
    });
    if (!standing) {
      throw new NotFoundException('Participant standing not found in this competition.');
    }

    await this.prisma.$transaction(async (tx) => {
      if (input.isDisqualified !== undefined) {
        await tx.competitionParticipant.updateMany({
          where: { competitionId, userId: input.userId },
          data: {
            status: input.isDisqualified
              ? PrismaParticipantStatus.DISQUALIFIED
              : PrismaParticipantStatus.JOINED,
          },
        });
      }

      await tx.competitionStanding.update({
        where: { id: standing.id },
        data: {
          ...(input.totalPoints !== undefined ? { totalPoints: input.totalPoints } : {}),
          ...(input.solvedCount !== undefined ? { solvedCount: input.solvedCount } : {}),
          ...(input.totalPenalty !== undefined ? { totalPenalty: input.totalPenalty } : {}),
          ...(input.isDisqualified !== undefined
            ? { isDisqualified: input.isDisqualified, disqualifyReason: input.reason }
            : {}),
        },
      });

      const allStandings = await tx.competitionStanding.findMany({
        where: { competitionId },
      });
      const reranked = rankCompetitionStandings(allStandings);
      for (const item of reranked) {
        await tx.competitionStanding.update({
          where: { id: item.id },
          data: { rank: item.rank },
        });
      }

      await this.auditService.record(
        {
          actorId: adminId,
          action: 'COMPETITION_RESULT_AUDITED_CORRECTION',
          entityType: 'Competition',
          entityId: competitionId,
          summary: `Adjusted standing for user ${input.userId} in ${comp.title}: ${input.reason}`,
          metadata: {
            targetUserId: input.userId,
            previous: {
              totalPoints: standing.totalPoints,
              solvedCount: standing.solvedCount,
              totalPenalty: standing.totalPenalty,
              rank: standing.rank,
            },
            updated: {
              totalPoints: input.totalPoints ?? standing.totalPoints,
              solvedCount: input.solvedCount ?? standing.solvedCount,
              totalPenalty: input.totalPenalty ?? standing.totalPenalty,
              isDisqualified: input.isDisqualified ?? standing.isDisqualified,
            },
            reason: input.reason,
          },
        },
        tx,
      );
    });

    const board = await this.verificationService.getCompetitionLeaderboard(adminId, competitionId, {
      page: 1,
      pageSize: 50,
    });
    return [...board.entries, ...board.unrankedEntries];
  }

  private async ensureUniqueSlug(baseSlug: string): Promise<string> {
    let candidate = baseSlug;
    let suffix = 1;
    while (await this.prisma.competition.findUnique({ where: { slug: candidate } })) {
      candidate = `${baseSlug}-${suffix++}`;
    }
    return candidate;
  }

  private mapSummary(
    c: {
      id: string;
      title: string;
      slug: string;
      description: string;
      visibility: PrismaVisibility;
      startAt: Date;
      endAt: Date;
      registrationOpensAt: Date;
      registrationClosesAt: Date;
      durationMinutes: number;
      maxParticipants: number | null;
      platform: PrismaPlatform;
      verificationPolicy: PrismaVerificationPolicy;
      scoringConfig: unknown;
      rewardConfig: unknown;
      tournamentId: string | null;
      tournament?: { id: string; slug: string; title: string } | null;
      roundNumber: number | null;
      roundName: string | null;
      advanceCount: number | null;
      _count: { participants: number; problems: number };
    },
    effectiveStatus: CompetitionStatus,
    now: Date,
    myParticipantStatus: CompetitionParticipantStatus | null,
  ): CompetitionSummary {
    return {
      id: c.id,
      title: c.title,
      slug: c.slug,
      description: c.description,
      status: effectiveStatus,
      visibility: c.visibility as CompetitionVisibility,
      startAt: c.startAt.toISOString(),
      endAt: c.endAt.toISOString(),
      registrationOpensAt: c.registrationOpensAt.toISOString(),
      registrationClosesAt: c.registrationClosesAt.toISOString(),
      durationMinutes: c.durationMinutes,
      maxParticipants: c.maxParticipants,
      participantCount: c._count.participants,
      problemCount: c._count.problems,
      platform: c.platform as Platform,
      verificationPolicy: c.verificationPolicy as CompetitionVerificationPolicy,
      scoringConfig: c.scoringConfig as CompetitionScoringPolicy,
      rewardConfig: (c.rewardConfig as CompetitionRewardConfig | null) ?? null,
      tournamentId: c.tournamentId,
      tournamentSlug: c.tournament?.slug ?? null,
      tournamentTitle: c.tournament?.title ?? null,
      roundNumber: c.roundNumber,
      roundName: c.roundName,
      advanceCount: c.advanceCount,
      isRegistered:
        myParticipantStatus === CompetitionParticipantStatus.REGISTERED ||
        myParticipantStatus === CompetitionParticipantStatus.JOINED,
      myParticipantStatus,
      serverNow: now.toISOString(),
    };
  }
}
