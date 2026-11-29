import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  Difficulty as PrismaDifficulty,
  RevisionStatus as PrismaRevisionStatus,
} from '@prisma/client';
import {
  Difficulty,
  PublishLevelSchema,
  RevisionStatus,
  SaveLevelDraftSchema,
  analyzeLevelSlotWarnings,
  validatePlatformProblemUrl,
  type AdminLevelDetail,
  type AdminLevelSummary,
  type LevelAdvisoryWarning,
  type LevelRevisionSlot,
  type LevelRevisionSummary,
  type Platform,
  type PublishLevelInput,
  type SaveLevelDraftInput,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import { GamificationEventHandler } from '../gamification/events/gamification-event.handler';
import { PrismaService } from '../prisma/prisma.service';
import { mapProblemRecord, type ProblemRecordWithTopics } from '../problems/problems.mapper';

const REVISION_INCLUDE = {
  createdBy: { select: { id: true, username: true } },
  publishedBy: { select: { id: true, username: true } },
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
} as const;

type RevisionRow = {
  id: string;
  levelId: string;
  revisionNumber: number;
  status: string;
  title: string;
  description: string | null;
  difficulty: string;
  focusTopic: string | null;
  xpReward: number;
  isMilestone: boolean;
  changeNote: string | null;
  createdById: string | null;
  createdBy: { id: string; username: string } | null;
  publishedById: string | null;
  publishedBy: { id: string; username: string } | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  slots: Array<{
    id: string;
    slotOrder: number;
    problemId: string;
    problem: ProblemRecordWithTopics;
  }>;
};

function mapRevision(row: RevisionRow): LevelRevisionSummary {
  const slots: LevelRevisionSlot[] = row.slots.map((slot) => ({
    id: slot.id,
    slotOrder: slot.slotOrder,
    problemId: slot.problemId,
    problem: mapProblemRecord(slot.problem, { includeAdminFields: true }),
  }));

  return {
    id: row.id,
    levelId: row.levelId,
    revisionNumber: row.revisionNumber,
    status: row.status as RevisionStatus,
    title: row.title,
    description: row.description,
    difficulty: row.difficulty as Difficulty,
    focusTopic: row.focusTopic,
    xpReward: row.xpReward,
    isMilestone: row.isMilestone,
    changeNote: row.changeNote,
    createdById: row.createdById,
    createdByUsername: row.createdBy?.username ?? null,
    publishedById: row.publishedById,
    publishedByUsername: row.publishedBy?.username ?? null,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    slots,
  };
}

@Injectable()
export class LevelRevisionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Inject(GamificationEventHandler)
    private readonly gamificationEvents: GamificationEventHandler,
  ) {}

  private async resolveLevelOrThrow(levelIdOrNumber: string) {
    const trimmed = levelIdOrNumber.trim();
    const numericMatch = /^\d+$/.test(trimmed);
    const level = await this.prisma.level.findFirst({
      where: numericMatch
        ? { OR: [{ id: trimmed }, { levelNumber: Number(trimmed) }] }
        : { id: trimmed },
      include: {
        world: { select: { id: true, name: true } },
        publishedRevision: { include: REVISION_INCLUDE },
        draftRevision: { include: REVISION_INCLUDE },
        revisions: {
          orderBy: { revisionNumber: 'desc' },
          include: REVISION_INCLUDE,
        },
      },
    });

    if (!level) {
      throw new NotFoundException(`Level "${levelIdOrNumber}" not found`);
    }
    return level;
  }

  private mapLevelSummary(row: {
    id: string;
    levelNumber: number;
    worldId: string;
    world: { name: string };
    title: string;
    description: string | null;
    difficulty: string;
    focusTopic: string | null;
    xpReward: number;
    isMilestone: boolean;
    isPublished: boolean;
    publishedRevision: { revisionNumber: number; slots: unknown[] } | null;
    draftRevision: { revisionNumber: number; slots: unknown[] } | null;
    updatedAt: Date;
  }): AdminLevelSummary {
    return {
      id: row.id,
      levelNumber: row.levelNumber,
      worldId: row.worldId,
      worldName: row.world.name,
      title: row.title,
      description: row.description,
      difficulty: row.difficulty as Difficulty,
      focusTopic: row.focusTopic,
      xpReward: row.xpReward,
      isMilestone: row.isMilestone,
      isPublished: row.isPublished,
      publishedSlotCount: row.publishedRevision?.slots.length ?? 0,
      draftSlotCount: row.draftRevision?.slots.length ?? 0,
      hasUnpublishedChanges: Boolean(row.draftRevision),
      publishedRevisionNumber: row.publishedRevision?.revisionNumber ?? null,
      draftRevisionNumber: row.draftRevision?.revisionNumber ?? null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listAdminLevels(filters: {
    worldId?: string;
    publishedState?: 'all' | 'published' | 'unpublished' | 'has_draft';
    search?: string;
  }): Promise<AdminLevelSummary[]> {
    const rows = await this.prisma.level.findMany({
      where: filters.worldId ? { worldId: filters.worldId } : undefined,
      orderBy: { levelNumber: 'asc' },
      include: {
        world: { select: { name: true } },
        publishedRevision: {
          select: { revisionNumber: true, slots: { select: { id: true } } },
        },
        draftRevision: {
          select: { revisionNumber: true, slots: { select: { id: true } } },
        },
      },
    });

    const mapped = rows.map((row) => this.mapLevelSummary(row as never));
    return mapped.filter((item) => {
      if (filters.publishedState === 'published' && !item.isPublished) return false;
      if (filters.publishedState === 'unpublished' && item.isPublished) return false;
      if (filters.publishedState === 'has_draft' && !item.hasUnpublishedChanges) return false;
      if (filters.search) {
        const q = filters.search.trim().toLowerCase();
        if (q.length > 0) {
          const matchesTitle = item.title.toLowerCase().includes(q);
          const matchesNumber =
            String(item.levelNumber) === q || `level ${item.levelNumber}`.includes(q);
          const matchesTopic = (item.focusTopic ?? '').toLowerCase().includes(q);
          if (!matchesTitle && !matchesNumber && !matchesTopic) return false;
        }
      }
      return true;
    });
  }

  private async computeWarningsForRevision(
    currentLevelId: string,
    slots: LevelRevisionSlot[],
  ): Promise<LevelAdvisoryWarning[]> {
    if (slots.length === 0) return [];

    const problemIds = slots.map((slot) => slot.problemId);
    const otherSlots = await this.prisma.levelRevisionProblem.findMany({
      where: {
        problemId: { in: problemIds },
        revision: {
          levelId: { not: currentLevelId },
          OR: [{ publishedFor: { isNot: null } }, { draftFor: { isNot: null } }],
        },
      },
      include: {
        revision: {
          include: {
            level: { select: { levelNumber: true } },
          },
        },
      },
    });

    const otherMap = new Map<string, Set<number>>();
    for (const row of otherSlots) {
      const set = otherMap.get(row.problemId) ?? new Set<number>();
      set.add(row.revision.level.levelNumber);
      otherMap.set(row.problemId, set);
    }

    const levelNumberMap = new Map<string, number[]>();
    for (const [problemId, set] of otherMap.entries()) {
      levelNumberMap.set(
        problemId,
        [...set].sort((a, b) => a - b),
      );
    }

    return analyzeLevelSlotWarnings(
      slots.map((slot) => ({
        slotOrder: slot.slotOrder,
        problem: {
          id: slot.problem.id,
          title: slot.problem.title,
          difficulty: slot.problem.difficulty,
          isActive: slot.problem.isActive,
          topics: slot.problem.topics.map((t) => ({ name: t.name, slug: t.slug })),
        },
      })),
      levelNumberMap,
    );
  }

  async getAdminLevelDetail(levelIdOrNumber: string): Promise<AdminLevelDetail> {
    const row = await this.resolveLevelOrThrow(levelIdOrNumber);
    const publishedRevision = row.publishedRevision
      ? mapRevision(row.publishedRevision as unknown as RevisionRow)
      : null;
    const draftRevision = row.draftRevision
      ? mapRevision(row.draftRevision as unknown as RevisionRow)
      : null;
    const revisions = row.revisions.map((rev) => mapRevision(rev as unknown as RevisionRow));
    const activePreviewSlots = draftRevision?.slots ?? publishedRevision?.slots ?? [];
    const warnings = await this.computeWarningsForRevision(row.id, activePreviewSlots);

    return {
      level: this.mapLevelSummary(row as never),
      publishedRevision,
      draftRevision,
      revisions,
      warnings,
    };
  }

  async saveDraft(
    actorId: string,
    levelIdOrNumber: string,
    rawInput: SaveLevelDraftInput,
  ): Promise<AdminLevelDetail> {
    const parsed = SaveLevelDraftSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    }

    const level = await this.resolveLevelOrThrow(levelIdOrNumber);
    const input = parsed.data;

    if (input.problemIds.length > 0) {
      const foundProblems = await this.prisma.problem.findMany({
        where: { id: { in: input.problemIds } },
        select: { id: true, title: true, isActive: true },
      });
      const byId = new Map(foundProblems.map((p) => [p.id, p]));
      const missingIds = input.problemIds.filter((id) => !byId.has(id));
      if (missingIds.length > 0) {
        throw new BadRequestException(`Unknown problem ID(s): ${missingIds.join(', ')}`);
      }
      const archivedProblems = foundProblems.filter((p) => !p.isActive);
      if (archivedProblems.length > 0) {
        throw new BadRequestException(
          `Cannot assign archived problem(s): ${archivedProblems.map((p) => p.title).join(', ')}`,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      let targetDraftId = level.draftRevisionId;

      if (targetDraftId) {
        await tx.levelRevisionProblem.deleteMany({ where: { revisionId: targetDraftId } });
        await tx.levelRevision.update({
          where: { id: targetDraftId },
          data: {
            title: input.title,
            description: input.description ?? null,
            difficulty: input.difficulty as PrismaDifficulty,
            focusTopic: input.focusTopic ?? null,
            xpReward: input.xpReward ?? level.xpReward,
            isMilestone: input.isMilestone ?? level.isMilestone,
            changeNote: input.changeNote ?? null,
          },
        });
      } else {
        const maxRev = level.revisions.reduce((max, rev) => Math.max(max, rev.revisionNumber), 0);
        const createdDraft = await tx.levelRevision.create({
          data: {
            levelId: level.id,
            revisionNumber: maxRev + 1,
            status: PrismaRevisionStatus.DRAFT,
            title: input.title,
            description: input.description ?? null,
            difficulty: input.difficulty as PrismaDifficulty,
            focusTopic: input.focusTopic ?? null,
            xpReward: input.xpReward ?? level.xpReward,
            isMilestone: input.isMilestone ?? level.isMilestone,
            changeNote: input.changeNote ?? null,
            createdById: actorId,
          },
        });
        targetDraftId = createdDraft.id;
        await tx.level.update({
          where: { id: level.id },
          data: { draftRevisionId: targetDraftId },
        });
      }

      if (input.problemIds.length > 0) {
        await tx.levelRevisionProblem.createMany({
          data: input.problemIds.map((problemId, index) => ({
            revisionId: targetDraftId!,
            problemId,
            slotOrder: index + 1,
          })),
        });
      }

      await this.auditService.record(
        {
          actorId,
          action: 'LEVEL_DRAFT_SAVED',
          entityType: 'LEVEL',
          entityId: level.id,
          summary: `Saved draft for Level ${level.levelNumber} ("${input.title}") with ${input.problemIds.length}/6 slots`,
        },
        tx,
      );
    });

    return this.getAdminLevelDetail(level.id);
  }

  async publishLevel(
    actorId: string,
    levelIdOrNumber: string,
    rawInput: PublishLevelInput,
  ): Promise<AdminLevelDetail> {
    const parsed = PublishLevelSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    }

    const level = await this.resolveLevelOrThrow(levelIdOrNumber);
    const input = parsed.data;

    const targetRevision = input.revisionId
      ? level.revisions.find((rev) => rev.id === input.revisionId)
      : level.draftRevision;

    if (!targetRevision) {
      throw new BadRequestException(
        'No draft revision ready to publish. Save a draft with 6 distinct active problems first.',
      );
    }

    if (targetRevision.slots.length !== 6) {
      throw new BadRequestException(
        `Level ${level.levelNumber} requires exactly 6 problem slots to publish (found ${targetRevision.slots.length}).`,
      );
    }

    const uniqueProblemIds = new Set(targetRevision.slots.map((slot) => slot.problemId));
    if (uniqueProblemIds.size !== 6) {
      throw new BadRequestException('Level cannot contain duplicate problem assignments.');
    }

    for (const slot of targetRevision.slots) {
      if (!slot.problem.isActive) {
        throw new BadRequestException(
          `Cannot publish archived problem in Slot ${slot.slotOrder}: "${slot.problem.title}".`,
        );
      }
      const urlErr = validatePlatformProblemUrl(
        slot.problem.platform as Platform,
        slot.problem.problemUrl,
      );
      if (urlErr) {
        throw new BadRequestException(`Slot ${slot.slotOrder} invalid URL: ${urlErr}`);
      }
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (level.publishedRevisionId && level.publishedRevisionId !== targetRevision.id) {
        await tx.levelRevision.update({
          where: { id: level.publishedRevisionId },
          data: { status: PrismaRevisionStatus.ARCHIVED },
        });
      }

      await tx.levelRevision.update({
        where: { id: targetRevision.id },
        data: {
          status: PrismaRevisionStatus.PUBLISHED,
          publishedById: actorId,
          publishedAt: now,
          changeNote: input.changeNote ?? targetRevision.changeNote ?? null,
        },
      });

      await tx.level.update({
        where: { id: level.id },
        data: {
          isPublished: true,
          publishedRevisionId: targetRevision.id,
          draftRevisionId:
            level.draftRevisionId === targetRevision.id ? null : level.draftRevisionId,
          title: targetRevision.title,
          description: targetRevision.description,
          difficulty: targetRevision.difficulty as PrismaDifficulty,
          focusTopic: targetRevision.focusTopic,
          xpReward: targetRevision.xpReward,
          isMilestone: targetRevision.isMilestone,
        },
      });

      await this.auditService.record(
        {
          actorId,
          action: 'LEVEL_REVISION_PUBLISHED',
          entityType: 'LEVEL',
          entityId: level.id,
          summary: `Published revision v${targetRevision.revisionNumber} of Level ${level.levelNumber} ("${targetRevision.title}")`,
          metadata: {
            revisionId: targetRevision.id,
            revisionNumber: targetRevision.revisionNumber,
            problemIds: targetRevision.slots.map((s) => s.problemId),
          },
        },
        tx,
      );

      await this.gamificationEvents.handleLevelRevisionPublishedInTx(tx, level.id, now);
    });

    return this.getAdminLevelDetail(level.id);
  }

  async listRevisions(levelIdOrNumber: string): Promise<LevelRevisionSummary[]> {
    const level = await this.resolveLevelOrThrow(levelIdOrNumber);
    return level.revisions.map((rev) => mapRevision(rev as unknown as RevisionRow));
  }
}
