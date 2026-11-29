import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  LevelStatus,
  ProblemSlotState,
  type Difficulty,
  type Level,
  type Platform,
} from '@codecrush/shared';
import { PrismaService } from '../prisma/prisma.service';

const PUBLISHED_REVISION_INCLUDE = {
  publishedRevision: {
    include: {
      slots: {
        orderBy: { slotOrder: 'asc' as const },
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
} as const;

type LevelWithPublishedRevision = {
  id: string;
  levelNumber: number;
  worldId: string;
  title: string;
  description: string | null;
  difficulty: string;
  isMilestone: boolean;
  xpReward: number;
  focusTopic: string | null;
  isPublished: boolean;
  publishedRevision: {
    revisionNumber: number;
    title: string;
    description: string | null;
    difficulty: string;
    isMilestone: boolean;
    xpReward: number;
    focusTopic: string | null;
    slots: Array<{
      slotOrder: number;
      problem: {
        id: string;
        title: string;
        platform: string;
        externalProblemKey: string;
        difficulty: string;
        problemUrl: string;
        platformRating: number | null;
        isActive: boolean;
        topics: Array<{ topic: { name: string } }>;
      };
    }>;
  } | null;
};

function mapPublishedLevel(row: LevelWithPublishedRevision): Level {
  const pub = row.isPublished ? row.publishedRevision : null;

  return {
    id: row.id,
    levelNumber: row.levelNumber,
    worldId: row.worldId,
    title: pub?.title ?? row.title,
    description: pub?.description ?? row.description ?? undefined,
    difficulty: (pub?.difficulty ?? row.difficulty) as Difficulty,
    status: LevelStatus.LOCKED,
    stars: 0,
    isMilestone: pub?.isMilestone ?? row.isMilestone,
    isPublished: Boolean(pub),
    publishedRevisionNumber: pub?.revisionNumber,
    xpReward: pub?.xpReward ?? row.xpReward,
    focusTopic: pub?.focusTopic ?? row.focusTopic ?? undefined,
    problems: pub
      ? pub.slots.map((slot) => ({
          id: slot.problem.id,
          title: slot.problem.title,
          platform: slot.problem.platform as Platform,
          externalProblemId: slot.problem.externalProblemKey,
          externalProblemKey: slot.problem.externalProblemKey,
          difficulty: slot.problem.difficulty as Difficulty,
          externalUrl: slot.problem.problemUrl,
          problemUrl: slot.problem.problemUrl,
          platformRating: slot.problem.platformRating,
          order: slot.slotOrder,
          topicTags: slot.problem.topics.map((pt) => pt.topic.name),
          slotState: ProblemSlotState.LOCKED,
          isCompleted: false,
        }))
      : [],
  };
}

@Injectable()
export class LevelsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findAll(worldId?: string): Promise<Level[]> {
    const rows = await this.prisma.level.findMany({
      where: worldId ? { worldId } : undefined,
      orderBy: { levelNumber: 'asc' },
      include: PUBLISHED_REVISION_INCLUDE,
    });

    return rows.map((row) => mapPublishedLevel(row as LevelWithPublishedRevision));
  }

  async findByLevelNumber(levelNumber: number): Promise<Level> {
    const row = await this.prisma.level.findUnique({
      where: { levelNumber },
      include: PUBLISHED_REVISION_INCLUDE,
    });

    if (!row) {
      throw new NotFoundException(`Level ${levelNumber} not found`);
    }

    return mapPublishedLevel(row as LevelWithPublishedRevision);
  }
}
