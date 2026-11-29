import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CompletionVerificationStatus as PrismaVerificationStatus,
  FriendRequestStatus as PrismaFriendRequestStatus,
  LevelStatus as PrismaLevelStatus,
  Platform as PrismaPlatform,
  PlatformConnectionStatus as PrismaConnectionStatus,
  ProfileVisibility as PrismaProfileVisibility,
} from '@prisma/client';
import {
  Platform,
  ProfileVisibility,
  SocialActivityType,
  computeXPTierProgress,
  type CreateModerationReportInput,
  type PaginatedResponse,
  type PublicPlatformBadge,
  type PublicPlayerProfile,
  type RelationshipStatus,
  type SocialActivityEntry,
} from '@codecrush/shared';
import { GamificationRepository } from '../gamification/gamification.repository';
import { PrismaService } from '../prisma/prisma.service';
import { FriendsService } from './friends.service';

@Injectable()
export class SocialProfilesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(FriendsService) private readonly friendsService: FriendsService,
    @Inject(GamificationRepository) private readonly gamificationRepo: GamificationRepository,
  ) {}

  async getPublicProfile(viewerId: string, username: string): Promise<PublicPlayerProfile> {
    const target = await this.prisma.user.findFirst({
      where: {
        username: { equals: username.trim(), mode: 'insensitive' },
        isDemo: false,
      },
      include: {
        userStreak: true,
        platformAccounts: true,
      },
    });

    if (!target || target.isDemo || !target.email) {
      throw new NotFoundException('Player profile not found.');
    }

    if (viewerId !== target.id && (await this.friendsService.isBlockedPair(viewerId, target.id))) {
      throw new ForbiddenException(
        'You cannot access this profile due to account blocking settings.',
      );
    }

    let relationship: RelationshipStatus = viewerId === target.id ? 'SELF' : 'NONE';
    let friendRequestId: string | null = null;

    if (viewerId !== target.id) {
      const [isFriend, pendingReq] = await Promise.all([
        this.friendsService.areFriends(viewerId, target.id),
        this.prisma.friendRequest.findFirst({
          where: {
            status: PrismaFriendRequestStatus.PENDING,
            OR: [
              { senderId: viewerId, receiverId: target.id },
              { senderId: target.id, receiverId: viewerId },
            ],
          },
          select: { id: true, senderId: true },
        }),
      ]);

      if (isFriend) {
        relationship = 'FRIEND';
      } else if (pendingReq) {
        relationship = pendingReq.senderId === viewerId ? 'PENDING_SENT' : 'PENDING_RECEIVED';
        friendRequestId = pendingReq.id;
      }
    }

    const visibility = target.profileVisibility as ProfileVisibility;
    const isSelf = viewerId === target.id;
    const isAllowedByVisibility =
      isSelf ||
      visibility === ProfileVisibility.PUBLIC ||
      (visibility === ProfileVisibility.FRIENDS_ONLY && relationship === 'FRIEND');

    if (!isAllowedByVisibility) {
      return {
        username: target.username,
        displayName: null,
        avatar: target.avatar,
        avatarUrl: null,
        bio: null,
        joinedAt: target.createdAt.toISOString(),
        profileVisibility: visibility,
        isAccessible: false,
        restrictionReason:
          visibility === ProfileVisibility.PRIVATE
            ? 'This player has set their profile to Private.'
            : 'This profile is only visible to accepted friends.',
        relationship,
        friendRequestId,
        stats: null,
        achievements: [],
        platforms: [],
        recentActivity: [],
      };
    }

    const [
      config,
      completedLevelsCount,
      problemsSolvedCount,
      levelProgressRows,
      unlockedAchievements,
      recentEvents,
    ] = await Promise.all([
      this.gamificationRepo.getOrInitConfig(),
      this.prisma.userLevelProgress.count({
        where: { userId: target.id, status: PrismaLevelStatus.COMPLETED },
      }),
      this.prisma.userProblemCompletion.count({
        where: {
          userId: target.id,
          verificationStatus: { not: PrismaVerificationStatus.REJECTED },
        },
      }),
      this.prisma.userLevelProgress.findMany({
        where: { userId: target.id },
        select: { stars: true },
      }),
      this.prisma.userAchievement.findMany({
        where: { userId: target.id, isUnlocked: true },
        include: { achievement: true },
        orderBy: { unlockedAt: 'desc' },
        take: 12,
      }),
      target.shareActivityFeed
        ? this.prisma.socialActivityEvent.findMany({
            where: { userId: target.id },
            orderBy: { createdAt: 'desc' },
            take: 15,
          })
        : Promise.resolve([]),
    ]);

    const totalStars = levelProgressRows.reduce((sum, r) => sum + r.stars, 0);
    const tier = computeXPTierProgress(target.totalXP, config.xpTiers);

    const hiddenTypes = new Set<string>(
      Array.isArray(target.hiddenActivityTypesJson)
        ? (target.hiddenActivityTypesJson as string[])
        : [],
    );

    const platforms: PublicPlatformBadge[] = target.platformAccounts
      .filter(
        (pa) =>
          pa.connectionStatus !== PrismaConnectionStatus.NOT_CONNECTED &&
          pa.connectionStatus !== PrismaConnectionStatus.DISCONNECTED,
      )
      .map((pa) => ({
        platform: pa.platform as Platform,
        username: pa.platformUsername,
        profileUrl: pa.profileUrl,
        verificationLabel:
          pa.platform === PrismaPlatform.CODEFORCES
            ? 'Codeforces Verified Handle'
            : 'LeetCode User-Linked',
        currentRating: pa.currentRating,
        maximumRating: pa.maximumRating,
        currentRank: pa.currentRank,
      }));

    return {
      username: target.username,
      displayName: target.displayName,
      avatar: target.avatar,
      avatarUrl: target.avatarUrl,
      bio: target.bio,
      joinedAt: target.createdAt.toISOString(),
      profileVisibility: visibility,
      isAccessible: true,
      relationship,
      friendRequestId,
      stats: {
        totalXP: target.totalXP,
        tierName: tier.currentTierName,
        currentLevel: target.currentLevel,
        completedLevels: completedLevelsCount,
        totalStars,
        problemsSolved: problemsSolvedCount,
        currentStreak: target.userStreak?.currentStreak ?? target.streakDays,
        longestStreak: target.userStreak?.longestStreak ?? target.streakDays,
      },
      achievements: unlockedAchievements.map((ua) => ({
        code: ua.achievement.code,
        name: ua.achievement.name,
        iconKey: ua.achievement.iconKey,
        unlockedAt: ua.unlockedAt ? ua.unlockedAt.toISOString() : null,
      })),
      platforms,
      recentActivity: recentEvents
        .filter((ev) => !hiddenTypes.has(ev.eventType))
        .slice(0, 10)
        .map((ev) => ({
          id: ev.id,
          userId: target.id,
          username: target.username,
          displayName: target.displayName,
          avatar: target.avatar,
          eventType: ev.eventType as SocialActivityType,
          title: ev.title,
          description: ev.description,
          metadata: (ev.metadata as Record<string, unknown> | null) ?? null,
          createdAt: ev.createdAt.toISOString(),
        })),
    };
  }

  async getFriendsActivityFeed(
    viewerId: string,
    params: { page?: number; pageSize?: number } = {},
  ): Promise<PaginatedResponse<SocialActivityEntry>> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(40, Math.max(1, params.pageSize ?? 20));
    const friendIds = await this.friendsService.getAcceptedFriendIds(viewerId);
    const candidateIds = [viewerId, ...friendIds];

    const eligibleUsers = await this.prisma.user.findMany({
      where: {
        id: { in: candidateIds },
        isDemo: false,
        shareActivityFeed: true,
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatar: true,
        profileVisibility: true,
        hiddenActivityTypesJson: true,
      },
    });

    const userMap = new Map(
      eligibleUsers
        .filter((u) => u.id === viewerId || u.profileVisibility !== PrismaProfileVisibility.PRIVATE)
        .map((u) => [u.id, u]),
    );

    const visibleIds = [...userMap.keys()];
    if (visibleIds.length === 0) {
      return { items: [], total: 0, page, pageSize, totalPages: 1 };
    }

    const rawEvents = await this.prisma.socialActivityEvent.findMany({
      where: { userId: { in: visibleIds } },
      orderBy: { createdAt: 'desc' },
      take: 250,
    });

    const filtered = rawEvents.filter((ev) => {
      const owner = userMap.get(ev.userId);
      if (!owner) return false;
      const hidden = Array.isArray(owner.hiddenActivityTypesJson)
        ? (owner.hiddenActivityTypesJson as string[])
        : [];
      return !hidden.includes(ev.eventType);
    });

    const total = filtered.length;
    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

    return {
      items: paged.map((ev) => {
        const owner = userMap.get(ev.userId)!;
        return {
          id: ev.id,
          userId: owner.id,
          username: owner.username,
          displayName: owner.displayName,
          avatar: owner.avatar,
          eventType: ev.eventType as SocialActivityType,
          title: ev.title,
          description: ev.description,
          metadata: (ev.metadata as Record<string, unknown> | null) ?? null,
          createdAt: ev.createdAt.toISOString(),
        };
      }),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async createModerationReport(
    reporterId: string,
    input: CreateModerationReportInput,
  ): Promise<{ id: string; status: string }> {
    const reported = await this.prisma.user.findUnique({
      where: { id: input.reportedUserId },
      select: { id: true, isDemo: true },
    });
    if (!reported || reported.isDemo) {
      throw new NotFoundException('Reported user not found.');
    }

    const row = await this.prisma.socialModerationReport.create({
      data: {
        reporterId,
        reportedUserId: input.reportedUserId,
        competitionId: input.competitionId ?? null,
        category: input.category,
        reason: input.reason,
      },
    });
    return { id: row.id, status: row.status };
  }
}
