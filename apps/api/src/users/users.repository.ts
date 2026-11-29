import { Inject, Injectable } from '@nestjs/common';
import {
  CompletionVerificationStatus,
  LevelStatus,
  type Prisma,
  type ProfileVisibility,
  type User,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findUserById(userId: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id: userId } });
  }

  findUserByUsername(username: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { username } });
  }

  async getStatsCounts(
    userId: string,
  ): Promise<{ completedLevelsCount: number; problemsSolvedCount: number }> {
    const [completedLevelsCount, problemsSolvedCount] = await Promise.all([
      this.prisma.userLevelProgress.count({
        where: { userId, status: LevelStatus.COMPLETED },
      }),
      this.prisma.userProblemCompletion.count({
        where: {
          userId,
          verificationStatus: { not: CompletionVerificationStatus.REJECTED },
        },
      }),
    ]);

    return { completedLevelsCount, problemsSolvedCount };
  }

  async updateUserProfile(
    userId: string,
    data: {
      displayName?: string;
      username?: string;
      bio?: string | null;
      avatar?: string;
      avatarUrl?: string | null;
      avatarStorageKey?: string | null;
      timezone?: string;
      profileVisibility?: ProfileVisibility;
      showOnLeaderboard?: boolean;
      shareActivityFeed?: boolean;
      hiddenActivityTypesJson?: Prisma.InputJsonValue;
      notificationPrefsJson?: Prisma.InputJsonValue;
    },
  ): Promise<User> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data,
    });
    if (data.profileVisibility !== undefined || data.showOnLeaderboard !== undefined) {
      const metaDelegate = (
        this.prisma as unknown as {
          leaderboardMeta?: {
            updateMany: (arg: { data: { isDirty: boolean } }) => Promise<unknown>;
          };
        }
      ).leaderboardMeta;
      await metaDelegate?.updateMany({ data: { isDirty: true } });
    }
    return updated;
  }

  async loadDataExportRecords(userId: string) {
    const [
      platformAccounts,
      levelProgress,
      problemCompletions,
      xpTransactions,
      streak,
      userAchievements,
      friendships,
      competitionParticipants,
      notifications,
    ] = await Promise.all([
      this.prisma.platformAccount.findMany({ where: { userId } }),
      this.prisma.userLevelProgress.findMany({
        where: { userId },
        orderBy: { levelId: 'asc' },
      }),
      this.prisma.userProblemCompletion.findMany({
        where: { userId },
        include: { problem: { select: { title: true, platform: true, difficulty: true } } },
        orderBy: { solvedAt: 'desc' },
      }),
      this.prisma.xPTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      }),
      this.prisma.userStreak.findUnique({ where: { userId } }),
      this.prisma.userAchievement.findMany({
        where: { userId },
        include: { achievement: true },
        orderBy: { unlockedAt: 'desc' },
      }),
      this.prisma.friendship.findMany({
        where: { OR: [{ userAId: userId }, { userBId: userId }] },
        include: {
          userA: { select: { id: true, username: true, displayName: true } },
          userB: { select: { id: true, username: true, displayName: true } },
        },
      }),
      this.prisma.competitionParticipant.findMany({
        where: { userId },
        include: { competition: { select: { id: true, title: true } } },
        orderBy: { registeredAt: 'desc' },
      }),
      this.prisma.userNotification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 250,
      }),
    ]);

    return {
      platformAccounts,
      levelProgress,
      problemCompletions,
      xpTransactions,
      streak,
      userAchievements,
      friendships,
      competitionParticipants,
      notifications,
    };
  }
}
