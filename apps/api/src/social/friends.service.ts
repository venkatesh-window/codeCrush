import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  FriendRequestStatus as PrismaFriendRequestStatus,
  ProfileVisibility as PrismaProfileVisibility,
} from '@prisma/client';
import {
  FriendRequestStatus,
  ProfileVisibility,
  UserNotificationType,
  canonicalFriendPair,
  computeXPTierProgress,
  type BlockedUserEntry,
  type FriendEntry,
  type FriendRequestEntry,
  type PlayerSearchResult,
  type RelationshipStatus,
  type SendFriendRequestInput,
} from '@codecrush/shared';
import { GamificationRepository } from '../gamification/gamification.repository';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FriendsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(GamificationRepository) private readonly gamificationRepo: GamificationRepository,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async getBlockedUserIdsSet(userId: string): Promise<Set<string>> {
    const blocks = await this.prisma.userBlock.findMany({
      where: {
        OR: [{ blockerId: userId }, { blockedId: userId }],
      },
      select: { blockerId: true, blockedId: true },
    });
    const set = new Set<string>();
    for (const b of blocks) {
      if (b.blockerId !== userId) set.add(b.blockerId);
      if (b.blockedId !== userId) set.add(b.blockedId);
    }
    return set;
  }

  async isBlockedPair(userA: string, userB: string): Promise<boolean> {
    if (userA === userB) return false;
    const hit = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
      select: { id: true },
    });
    return Boolean(hit);
  }

  async getAcceptedFriendIds(userId: string): Promise<string[]> {
    const [friendships, blockedSet] = await Promise.all([
      this.prisma.friendship.findMany({
        where: {
          OR: [{ userAId: userId }, { userBId: userId }],
        },
        select: { userAId: true, userBId: true },
      }),
      this.getBlockedUserIdsSet(userId),
    ]);

    return friendships
      .map((f) => (f.userAId === userId ? f.userBId : f.userAId))
      .filter((id) => !blockedSet.has(id));
  }

  async areFriends(userA: string, userB: string): Promise<boolean> {
    if (userA === userB) return false;
    const [a, b] = canonicalFriendPair(userA, userB);
    const existing = await this.prisma.friendship.findUnique({
      where: { userAId_userBId: { userAId: a, userBId: b } },
      select: { id: true },
    });
    return Boolean(existing);
  }

  async searchPlayers(
    viewerId: string,
    query: string,
    page = 1,
    pageSize = 20,
  ): Promise<{ items: PlayerSearchResult[]; total: number }> {
    const normalized = query.trim();
    const safePage = Math.max(1, page);
    const safeSize = Math.min(30, Math.max(1, pageSize));
    const [blockedIds, friendIds, pendingRequests, config] = await Promise.all([
      this.getBlockedUserIdsSet(viewerId),
      this.getAcceptedFriendIds(viewerId),
      this.prisma.friendRequest.findMany({
        where: {
          status: PrismaFriendRequestStatus.PENDING,
          OR: [{ senderId: viewerId }, { receiverId: viewerId }],
        },
        select: { id: true, senderId: true, receiverId: true },
      }),
      this.gamificationRepo.getOrInitConfig(),
    ]);

    const friendSet = new Set(friendIds);
    const excludedIds = [...blockedIds, viewerId];

    const where = {
      isDemo: false,
      email: { not: null },
      id: { notIn: excludedIds },
      ...(normalized
        ? {
            OR: [
              { username: { contains: normalized, mode: 'insensitive' as const } },
              { displayName: { contains: normalized, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ totalXP: 'desc' }, { username: 'asc' }],
        skip: (safePage - 1) * safeSize,
        take: safeSize,
        select: {
          id: true,
          username: true,
          displayName: true,
          avatar: true,
          avatarUrl: true,
          currentLevel: true,
          totalXP: true,
          profileVisibility: true,
        },
      }),
    ]);

    const items: PlayerSearchResult[] = users.map((u) => {
      let relationship: RelationshipStatus = 'NONE';
      let friendRequestId: string | null = null;
      if (friendSet.has(u.id)) {
        relationship = 'FRIEND';
      } else {
        const sent = pendingRequests.find((r) => r.senderId === viewerId && r.receiverId === u.id);
        const received = pendingRequests.find(
          (r) => r.senderId === u.id && r.receiverId === viewerId,
        );
        if (sent) {
          relationship = 'PENDING_SENT';
          friendRequestId = sent.id;
        } else if (received) {
          relationship = 'PENDING_RECEIVED';
          friendRequestId = received.id;
        }
      }

      const tier = computeXPTierProgress(u.totalXP, config.xpTiers);
      const isPrivate = u.profileVisibility === PrismaProfileVisibility.PRIVATE;

      return {
        userId: u.id,
        username: u.username,
        displayName: isPrivate ? null : u.displayName,
        avatar: u.avatar,
        avatarUrl: isPrivate ? null : u.avatarUrl,
        currentLevel: isPrivate ? 0 : u.currentLevel,
        totalXP: isPrivate ? 0 : u.totalXP,
        tierName: isPrivate ? 'Private' : tier.currentTierName,
        profileVisibility: u.profileVisibility as ProfileVisibility,
        relationship,
        friendRequestId,
      };
    });

    return { items, total };
  }

  async sendFriendRequest(
    senderId: string,
    input: SendFriendRequestInput,
  ): Promise<FriendRequestEntry> {
    const sender = await this.prisma.user.findUnique({
      where: { id: senderId },
      select: { id: true, username: true, displayName: true, isDemo: true, email: true },
    });
    if (!sender || sender.isDemo || !sender.email) {
      throw new UnauthorizedException('Authenticated user account not found.');
    }

    const target = input.targetUserId
      ? await this.prisma.user.findUnique({ where: { id: input.targetUserId } })
      : await this.prisma.user.findFirst({
          where: {
            username: { equals: input.username?.trim() ?? '', mode: 'insensitive' },
            isDemo: false,
          },
        });

    if (!target || target.isDemo || !target.email) {
      throw new NotFoundException('Target player account not found.');
    }
    if (target.id === sender.id) {
      throw new BadRequestException('You cannot send a friend request to yourself.');
    }

    const config = await this.gamificationRepo.getOrInitConfig();
    const requestRow = await this.prisma.$transaction(async (tx) => {
      const blocked = await tx.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: sender.id, blockedId: target.id },
            { blockerId: target.id, blockedId: sender.id },
          ],
        },
      });
      if (blocked) {
        throw new ForbiddenException('Friend interaction is blocked between these accounts.');
      }

      const [userAId, userBId] = canonicalFriendPair(sender.id, target.id);
      const existingFriend = await tx.friendship.findUnique({
        where: { userAId_userBId: { userAId, userBId } },
      });
      if (existingFriend) {
        throw new ConflictException('You are already friends with this player.');
      }

      const existingPending = await tx.friendRequest.findFirst({
        where: {
          status: PrismaFriendRequestStatus.PENDING,
          OR: [
            { senderId: sender.id, receiverId: target.id },
            { senderId: target.id, receiverId: sender.id },
          ],
        },
      });
      if (existingPending) {
        if (existingPending.senderId === sender.id) {
          throw new ConflictException('A friend request to this player is already pending.');
        }
        throw new ConflictException(
          'This player already sent you a pending request. Check your incoming requests.',
        );
      }

      return tx.friendRequest.create({
        data: {
          senderId: sender.id,
          receiverId: target.id,
          status: PrismaFriendRequestStatus.PENDING,
        },
      });
    });

    await this.notifications.createNotification({
      userId: target.id,
      type: UserNotificationType.FRIEND_REQUEST_RECEIVED,
      title: 'New Friend Request',
      message: `${sender.displayName ?? `@${sender.username}`} (@${sender.username}) sent you a friend request.`,
      payload: { friendRequestId: requestRow.id, senderUsername: sender.username },
      dedupeKey: `friend-req:${requestRow.id}`,
    });

    const tier = computeXPTierProgress(target.totalXP, config.xpTiers);
    return {
      id: requestRow.id,
      status: FriendRequestStatus.PENDING,
      direction: 'OUTGOING',
      user: {
        userId: target.id,
        username: target.username,
        displayName: target.displayName,
        avatar: target.avatar,
        avatarUrl: target.avatarUrl,
        currentLevel: target.currentLevel,
        tierName: tier.currentTierName,
      },
      createdAt: requestRow.createdAt.toISOString(),
      respondedAt: null,
    };
  }

  async acceptFriendRequest(userId: string, requestId: string): Promise<FriendEntry> {
    const config = await this.gamificationRepo.getOrInitConfig();
    const result = await this.prisma.$transaction(async (tx) => {
      const req = await tx.friendRequest.findUnique({
        where: { id: requestId },
        include: {
          sender: true,
          receiver: true,
        },
      });
      if (!req) {
        throw new NotFoundException('Friend request not found.');
      }
      if (req.receiverId !== userId) {
        throw new ForbiddenException('Only the request recipient can accept this friend request.');
      }
      if (req.status !== PrismaFriendRequestStatus.PENDING) {
        throw new BadRequestException(
          `This friend request is already ${req.status.toLowerCase()}.`,
        );
      }

      const blocked = await tx.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: req.senderId, blockedId: req.receiverId },
            { blockerId: req.receiverId, blockedId: req.senderId },
          ],
        },
      });
      if (blocked) {
        throw new ForbiddenException('Cannot accept request while a user block is active.');
      }

      const now = new Date();
      await tx.friendRequest.update({
        where: { id: req.id },
        data: { status: PrismaFriendRequestStatus.ACCEPTED, respondedAt: now },
      });

      // Cancel any stray pending request in the reverse direction if one existed.
      await tx.friendRequest.updateMany({
        where: {
          senderId: req.receiverId,
          receiverId: req.senderId,
          status: PrismaFriendRequestStatus.PENDING,
        },
        data: { status: PrismaFriendRequestStatus.CANCELLED, respondedAt: now },
      });

      const [userAId, userBId] = canonicalFriendPair(req.senderId, req.receiverId);
      const friendship = await tx.friendship.upsert({
        where: { userAId_userBId: { userAId, userBId } },
        update: {},
        create: { userAId, userBId },
      });

      return { req, friendship };
    });

    await this.notifications.createNotification({
      userId: result.req.senderId,
      type: UserNotificationType.FRIEND_REQUEST_ACCEPTED,
      title: 'Friend Request Accepted',
      message: `${result.req.receiver.displayName ?? `@${result.req.receiver.username}`} accepted your friend request.`,
      payload: {
        friendshipId: result.friendship.id,
        username: result.req.receiver.username,
      },
      dedupeKey: `friend-acc:${result.req.id}`,
    });

    const sender = result.req.sender;
    const tier = computeXPTierProgress(sender.totalXP, config.xpTiers);
    return {
      friendshipId: result.friendship.id,
      userId: sender.id,
      username: sender.username,
      displayName: sender.displayName,
      avatar: sender.avatar,
      avatarUrl: sender.avatarUrl,
      currentLevel: sender.currentLevel,
      totalXP: sender.totalXP,
      tierName: tier.currentTierName,
      currentStreak: sender.streakDays,
      profileVisibility: sender.profileVisibility as ProfileVisibility,
      connectedSince: result.friendship.createdAt.toISOString(),
    };
  }

  async declineFriendRequest(
    userId: string,
    requestId: string,
  ): Promise<{ status: FriendRequestStatus }> {
    const req = await this.prisma.friendRequest.findUnique({ where: { id: requestId } });
    if (!req) {
      throw new NotFoundException('Friend request not found.');
    }
    if (req.receiverId !== userId) {
      throw new ForbiddenException('Only the request recipient can decline this friend request.');
    }
    if (req.status !== PrismaFriendRequestStatus.PENDING) {
      throw new BadRequestException(`This friend request is already ${req.status.toLowerCase()}.`);
    }

    await this.prisma.friendRequest.update({
      where: { id: req.id },
      data: {
        status: PrismaFriendRequestStatus.DECLINED,
        respondedAt: new Date(),
      },
    });
    return { status: FriendRequestStatus.DECLINED };
  }

  async cancelFriendRequest(
    userId: string,
    requestId: string,
  ): Promise<{ status: FriendRequestStatus }> {
    const req = await this.prisma.friendRequest.findUnique({ where: { id: requestId } });
    if (!req) {
      throw new NotFoundException('Friend request not found.');
    }
    if (req.senderId !== userId) {
      throw new ForbiddenException('Only the sender can cancel this outgoing friend request.');
    }
    if (req.status !== PrismaFriendRequestStatus.PENDING) {
      throw new BadRequestException(`This friend request is already ${req.status.toLowerCase()}.`);
    }

    await this.prisma.friendRequest.update({
      where: { id: req.id },
      data: {
        status: PrismaFriendRequestStatus.CANCELLED,
        respondedAt: new Date(),
      },
    });
    return { status: FriendRequestStatus.CANCELLED };
  }

  async removeFriend(userId: string, friendId: string): Promise<{ removed: boolean }> {
    if (userId === friendId) {
      throw new BadRequestException('Invalid friend ID.');
    }
    const [userAId, userBId] = canonicalFriendPair(userId, friendId);
    const existing = await this.prisma.friendship.findUnique({
      where: { userAId_userBId: { userAId, userBId } },
    });
    if (!existing) {
      throw new NotFoundException('Friendship does not exist.');
    }

    // Only delete the social link; historical XP, completions, and levels remain intact.
    await this.prisma.friendship.delete({
      where: { id: existing.id },
    });
    return { removed: true };
  }

  async blockUser(blockerId: string, targetUserId: string): Promise<{ blocked: boolean }> {
    if (blockerId === targetUserId) {
      throw new BadRequestException('You cannot block yourself.');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, isDemo: true },
    });
    if (!target || target.isDemo) {
      throw new NotFoundException('User not found.');
    }

    const [userAId, userBId] = canonicalFriendPair(blockerId, targetUserId);
    await this.prisma.$transaction(async (tx) => {
      await tx.userBlock.upsert({
        where: { blockerId_blockedId: { blockerId, blockedId: targetUserId } },
        update: {},
        create: { blockerId, blockedId: targetUserId },
      });

      await tx.friendship.deleteMany({
        where: { userAId, userBId },
      });

      await tx.friendRequest.updateMany({
        where: {
          status: PrismaFriendRequestStatus.PENDING,
          OR: [
            { senderId: blockerId, receiverId: targetUserId },
            { senderId: targetUserId, receiverId: blockerId },
          ],
        },
        data: {
          status: PrismaFriendRequestStatus.CANCELLED,
          respondedAt: new Date(),
        },
      });
    });

    return { blocked: true };
  }

  async unblockUser(blockerId: string, targetUserId: string): Promise<{ unblocked: boolean }> {
    await this.prisma.userBlock.deleteMany({
      where: { blockerId, blockedId: targetUserId },
    });
    return { unblocked: true };
  }

  async listFriends(userId: string): Promise<FriendEntry[]> {
    const [friendships, blockedIds, config] = await Promise.all([
      this.prisma.friendship.findMany({
        where: {
          OR: [{ userAId: userId }, { userBId: userId }],
        },
        include: {
          userA: {
            include: { userStreak: { select: { currentStreak: true } } },
          },
          userB: {
            include: { userStreak: { select: { currentStreak: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.getBlockedUserIdsSet(userId),
      this.gamificationRepo.getOrInitConfig(),
    ]);

    const entries: FriendEntry[] = [];
    for (const row of friendships) {
      const friend = row.userAId === userId ? row.userB : row.userA;
      if (friend.isDemo || blockedIds.has(friend.id)) continue;
      const tier = computeXPTierProgress(friend.totalXP, config.xpTiers);
      const isPrivate = friend.profileVisibility === PrismaProfileVisibility.PRIVATE;
      entries.push({
        friendshipId: row.id,
        userId: friend.id,
        username: friend.username,
        displayName: isPrivate ? null : friend.displayName,
        avatar: friend.avatar,
        avatarUrl: isPrivate ? null : friend.avatarUrl,
        currentLevel: isPrivate ? 0 : friend.currentLevel,
        totalXP: isPrivate ? 0 : friend.totalXP,
        tierName: isPrivate ? 'Private' : tier.currentTierName,
        currentStreak: isPrivate ? 0 : (friend.userStreak?.currentStreak ?? friend.streakDays),
        profileVisibility: friend.profileVisibility as ProfileVisibility,
        connectedSince: row.createdAt.toISOString(),
      });
    }
    return entries;
  }

  async listIncomingRequests(userId: string): Promise<FriendRequestEntry[]> {
    const [rows, config] = await Promise.all([
      this.prisma.friendRequest.findMany({
        where: { receiverId: userId, status: PrismaFriendRequestStatus.PENDING },
        include: { sender: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.gamificationRepo.getOrInitConfig(),
    ]);

    return rows.map((row) => ({
      id: row.id,
      status: FriendRequestStatus.PENDING,
      direction: 'INCOMING',
      user: {
        userId: row.sender.id,
        username: row.sender.username,
        displayName: row.sender.displayName,
        avatar: row.sender.avatar,
        avatarUrl: row.sender.avatarUrl,
        currentLevel: row.sender.currentLevel,
        tierName: computeXPTierProgress(row.sender.totalXP, config.xpTiers).currentTierName,
      },
      createdAt: row.createdAt.toISOString(),
      respondedAt: null,
    }));
  }

  async listOutgoingRequests(userId: string): Promise<FriendRequestEntry[]> {
    const [rows, config] = await Promise.all([
      this.prisma.friendRequest.findMany({
        where: { senderId: userId, status: PrismaFriendRequestStatus.PENDING },
        include: { receiver: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.gamificationRepo.getOrInitConfig(),
    ]);

    return rows.map((row) => ({
      id: row.id,
      status: FriendRequestStatus.PENDING,
      direction: 'OUTGOING',
      user: {
        userId: row.receiver.id,
        username: row.receiver.username,
        displayName: row.receiver.displayName,
        avatar: row.receiver.avatar,
        avatarUrl: row.receiver.avatarUrl,
        currentLevel: row.receiver.currentLevel,
        tierName: computeXPTierProgress(row.receiver.totalXP, config.xpTiers).currentTierName,
      },
      createdAt: row.createdAt.toISOString(),
      respondedAt: null,
    }));
  }

  async listBlockedUsers(userId: string): Promise<BlockedUserEntry[]> {
    const rows = await this.prisma.userBlock.findMany({
      where: { blockerId: userId },
      include: { blocked: true },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((row) => ({
      blockId: row.id,
      userId: row.blocked.id,
      username: row.blocked.username,
      displayName: row.blocked.displayName,
      avatar: row.blocked.avatar,
      blockedAt: row.createdAt.toISOString(),
    }));
  }
}
