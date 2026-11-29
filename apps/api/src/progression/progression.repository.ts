import { Inject, Injectable } from '@nestjs/common';
import {
  ChallengeLaunchStatus,
  CompletionVerificationStatus,
  type ChallengeLaunch,
  type User,
  type UserLevelProgress,
  type UserProblemCompletion,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProgressionRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findUserById(userId: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id: userId } });
  }

  findUserLevelProgress(userId: string): Promise<UserLevelProgress[]> {
    return this.prisma.userLevelProgress.findMany({
      where: { userId },
    });
  }

  findUserProblemCompletions(userId: string): Promise<UserProblemCompletion[]> {
    return this.prisma.userProblemCompletion.findMany({
      where: {
        userId,
        verificationStatus: { not: CompletionVerificationStatus.REJECTED },
      },
    });
  }

  findActiveChallengeLaunches(userId: string): Promise<ChallengeLaunch[]> {
    return this.prisma.challengeLaunch.findMany({
      where: {
        userId,
        status: ChallengeLaunchStatus.ACTIVE,
        expiresAt: { gt: new Date() },
      },
      orderBy: { launchedAt: 'desc' },
    });
  }

  async findCatalogFromDatabase() {
    const [worlds, levels] = await Promise.all([
      this.prisma.world.findMany({
        orderBy: { startLevel: 'asc' },
      }),
      this.prisma.level.findMany({
        orderBy: { levelNumber: 'asc' },
        include: {
          publishedRevision: {
            include: {
              slots: {
                orderBy: { slotOrder: 'asc' },
                include: {
                  problem: {
                    include: {
                      topics: {
                        include: { topic: true },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    return { worlds, levels };
  }
}
