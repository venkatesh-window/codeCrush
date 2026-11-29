import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Difficulty, LevelStatus, Platform } from '@codecrush/shared';
import { PrismaService } from '../prisma/prisma.service';
import { LevelsService } from './levels.service';

describe('LevelsService', () => {
  it('maps published level revision slots and hides unpublished draft levels', async () => {
    const prismaMock = {
      level: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'level-1',
          levelNumber: 1,
          worldId: 'world-1',
          title: 'Draft Title',
          description: null,
          difficulty: Difficulty.EASY,
          isMilestone: false,
          xpReward: 200,
          focusTopic: 'Arrays',
          isPublished: true,
          publishedRevision: {
            revisionNumber: 2,
            title: 'Pebble Crossing Published',
            description: 'Curated arrays opener',
            difficulty: Difficulty.EASY,
            isMilestone: false,
            xpReward: 250,
            focusTopic: 'Arrays & Hashing',
            slots: [
              {
                slotOrder: 1,
                problem: {
                  id: 'prob-1',
                  title: 'Two Sum',
                  platform: Platform.LEETCODE,
                  externalProblemKey: 'two-sum',
                  difficulty: Difficulty.EASY,
                  problemUrl: 'https://leetcode.com/problems/two-sum/',
                  platformRating: null,
                  isActive: true,
                  topics: [{ topic: { name: 'Arrays' } }, { topic: { name: 'Hash Table' } }],
                },
              },
            ],
          },
        }),
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'level-2',
            levelNumber: 2,
            worldId: 'world-1',
            title: 'Unpublished Draft',
            description: 'Draft only',
            difficulty: Difficulty.EASY,
            isMilestone: false,
            xpReward: 200,
            focusTopic: 'Strings',
            isPublished: false,
            publishedRevision: null,
          },
        ]),
      },
    } as unknown as PrismaService;

    const service = new LevelsService(prismaMock);
    const level = await service.findByLevelNumber(1);
    const allLevels = await service.findAll();

    expect(level.levelNumber).toBe(1);
    expect(level.isPublished).toBe(true);
    expect(level.publishedRevisionNumber).toBe(2);
    expect(level.title).toBe('Pebble Crossing Published');
    expect(level.status).toBe(LevelStatus.LOCKED);
    expect(level.problems).toHaveLength(1);
    expect(level.problems[0]?.externalProblemId).toBe('two-sum');
    expect(level.problems[0]?.topicTags).toEqual(['Arrays', 'Hash Table']);

    expect(allLevels[0]?.isPublished).toBe(false);
    expect(allLevels[0]?.problems).toEqual([]);
  });

  it('throws NotFoundException when level does not exist', async () => {
    const prismaMock = {
      level: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const service = new LevelsService(prismaMock);
    await expect(service.findByLevelNumber(999)).rejects.toBeInstanceOf(NotFoundException);
  });
});
