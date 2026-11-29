import type { CatalogProblem, Difficulty, Platform, TopicSummary } from '@codecrush/shared';

export interface ProblemRecordWithTopics {
  id: string;
  platform: string;
  title: string;
  externalProblemKey: string;
  problemUrl: string;
  difficulty: string;
  platformRating: number | null;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  topics: Array<{
    topic: {
      id: string;
      name: string;
      slug: string;
      description: string | null;
      createdAt?: Date;
      updatedAt?: Date;
    };
  }>;
  revisionSlots?: Array<{
    revision: {
      level: {
        levelNumber: number;
      };
      publishedFor: { id: string } | null;
      draftFor: { id: string } | null;
    };
  }>;
}

export function mapProblemRecord(
  row: ProblemRecordWithTopics,
  options?: { includeAdminFields?: boolean },
): CatalogProblem {
  const includeAdminFields = options?.includeAdminFields ?? true;
  const topics: TopicSummary[] = row.topics.map(({ topic }) => ({
    id: topic.id,
    name: topic.name,
    slug: topic.slug,
    description: topic.description,
  }));

  const assignedLevelSet = new Set<number>();
  if (row.revisionSlots) {
    for (const slot of row.revisionSlots) {
      if (slot.revision.publishedFor || slot.revision.draftFor) {
        assignedLevelSet.add(slot.revision.level.levelNumber);
      }
    }
  }
  const assignedLevelNumbers = [...assignedLevelSet].sort((a, b) => a - b);

  return {
    id: row.id,
    platform: row.platform as Platform,
    title: row.title,
    externalProblemKey: row.externalProblemKey,
    problemUrl: row.problemUrl,
    difficulty: row.difficulty as Difficulty,
    topics,
    platformRating: row.platformRating,
    description: includeAdminFields ? row.description : undefined,
    isActive: row.isActive,
    assignedLevelsCount: assignedLevelNumbers.length,
    assignedLevelNumbers,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
