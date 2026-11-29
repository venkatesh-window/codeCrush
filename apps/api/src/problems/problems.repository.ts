import { Inject, Injectable } from '@nestjs/common';
import { Difficulty, Platform, type Prisma } from '@prisma/client';
import { normalizeTopicName, normalizeTopicSlug } from '@codecrush/shared';
import { PrismaService } from '../prisma/prisma.service';
import type { ProblemRecordWithTopics } from './problems.mapper';

export const PROBLEM_WITH_TOPICS_INCLUDE = {
  topics: {
    include: {
      topic: true,
    },
  },
  revisionSlots: {
    include: {
      revision: {
        include: {
          level: {
            select: { levelNumber: true },
          },
          publishedFor: {
            select: { id: true },
          },
          draftFor: {
            select: { id: true },
          },
        },
      },
    },
  },
} as const;

export interface ProblemListFilter {
  search?: string;
  platform?: Platform;
  difficulty?: Difficulty;
  topic?: string;
  isActive?: boolean;
  unassignedOnly?: boolean;
  sortBy?: 'createdAt' | 'title' | 'difficulty' | 'platformRating' | 'platform';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

@Injectable()
export class ProblemsRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  buildWhereClause(filter: ProblemListFilter): Prisma.ProblemWhereInput {
    const where: Prisma.ProblemWhereInput = {};
    if (filter.isActive !== undefined) {
      where.isActive = filter.isActive;
    }
    if (filter.platform) {
      where.platform = filter.platform;
    }
    if (filter.difficulty) {
      where.difficulty = filter.difficulty;
    }
    if (filter.topic) {
      const slug = normalizeTopicSlug(filter.topic);
      where.topics = {
        some: {
          topic: {
            OR: [{ slug }, { name: { equals: filter.topic.trim(), mode: 'insensitive' } }],
          },
        },
      };
    }
    if (filter.search) {
      const query = filter.search.trim();
      if (query.length > 0) {
        where.OR = [
          { title: { contains: query, mode: 'insensitive' } },
          { externalProblemKey: { contains: query, mode: 'insensitive' } },
        ];
      }
    }
    if (filter.unassignedOnly) {
      where.revisionSlots = {
        none: {
          revision: {
            OR: [{ publishedFor: { isNot: null } }, { draftFor: { isNot: null } }],
          },
        },
      };
    }
    return where;
  }

  async findManyPaginated(filter: ProblemListFilter): Promise<{
    total: number;
    rows: ProblemRecordWithTopics[];
    page: number;
    pageSize: number;
  }> {
    const page = Math.max(1, filter.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filter.pageSize ?? 20));
    const where = this.buildWhereClause(filter);
    const sortBy = filter.sortBy ?? 'createdAt';
    const sortOrder = filter.sortOrder ?? 'desc';
    const orderBy: Prisma.ProblemOrderByWithRelationInput = { [sortBy]: sortOrder };

    const [total, rows] = await Promise.all([
      this.prisma.problem.count({ where }),
      this.prisma.problem.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: PROBLEM_WITH_TOPICS_INCLUDE,
      }),
    ]);

    return { total, rows: rows as ProblemRecordWithTopics[], page, pageSize };
  }

  async findAllForExport(filter: ProblemListFilter): Promise<ProblemRecordWithTopics[]> {
    const where = this.buildWhereClause(filter);
    const rows = await this.prisma.problem.findMany({
      where,
      orderBy: [{ platform: 'asc' }, { externalProblemKey: 'asc' }],
      include: PROBLEM_WITH_TOPICS_INCLUDE,
    });
    return rows as ProblemRecordWithTopics[];
  }

  async findById(id: string): Promise<ProblemRecordWithTopics | null> {
    const row = await this.prisma.problem.findUnique({
      where: { id },
      include: PROBLEM_WITH_TOPICS_INCLUDE,
    });
    return row as ProblemRecordWithTopics | null;
  }

  findByPlatformKey(platform: Platform, externalProblemKey: string) {
    return this.prisma.problem.findUnique({
      where: {
        platform_externalProblemKey: {
          platform,
          externalProblemKey,
        },
      },
    });
  }

  async resolveTopicIds(
    tx: Pick<Prisma.TransactionClient, 'topic'>,
    topicNames: readonly string[],
  ): Promise<string[]> {
    const topicIds: string[] = [];
    const seenSlugs = new Set<string>();

    for (const rawName of topicNames) {
      const normalizedName = normalizeTopicName(rawName);
      const slug = normalizeTopicSlug(normalizedName);
      if (!slug || seenSlugs.has(slug)) continue;
      seenSlugs.add(slug);

      const topic = await tx.topic.upsert({
        where: { slug },
        update: {},
        create: {
          name: normalizedName,
          slug,
        },
      });
      topicIds.push(topic.id);
    }

    return topicIds;
  }
}
