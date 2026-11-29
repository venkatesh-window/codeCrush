import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Difficulty, Platform } from '@prisma/client';
import {
  CreateProblemSchema,
  UpdateProblemSchema,
  formatCsvRow,
  normalizeExternalProblemKey,
  validateExternalProblemKey,
  validatePlatformProblemUrl,
  type CatalogProblem,
  type CreateProblemInput,
  type PaginatedResponse,
  type Platform as SharedPlatform,
  type UpdateProblemInput,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { mapProblemRecord } from './problems.mapper';
import {
  PROBLEM_WITH_TOPICS_INCLUDE,
  ProblemsRepository,
  type ProblemListFilter,
} from './problems.repository';

@Injectable()
export class ProblemsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ProblemsRepository) private readonly problemsRepository: ProblemsRepository,
    @Inject(AuditService) private readonly auditService: AuditService,
  ) {}

  async listPublicProblems(filter: ProblemListFilter): Promise<PaginatedResponse<CatalogProblem>> {
    const { total, rows, page, pageSize } = await this.problemsRepository.findManyPaginated({
      ...filter,
      isActive: true,
    });

    return {
      items: rows.map((row) => mapProblemRecord(row, { includeAdminFields: false })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async getPublicProblemById(id: string): Promise<CatalogProblem> {
    const row = await this.problemsRepository.findById(id);
    if (!row || !row.isActive) {
      throw new NotFoundException('Active problem not found');
    }
    return mapProblemRecord(row, { includeAdminFields: false });
  }

  async listAdminProblems(filter: ProblemListFilter): Promise<PaginatedResponse<CatalogProblem>> {
    const { total, rows, page, pageSize } = await this.problemsRepository.findManyPaginated(filter);
    return {
      items: rows.map((row) => mapProblemRecord(row, { includeAdminFields: true })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async createProblem(actorId: string, rawInput: CreateProblemInput): Promise<CatalogProblem> {
    const parsed = CreateProblemSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    }

    const input = parsed.data;
    const existing = await this.problemsRepository.findByPlatformKey(
      input.platform as Platform,
      input.externalProblemKey,
    );
    if (existing) {
      throw new ConflictException(
        `Problem ${input.platform} "${input.externalProblemKey}" already exists in the catalog.`,
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const topicIds = await this.problemsRepository.resolveTopicIds(tx, input.topics);

      const problem = await tx.problem.create({
        data: {
          platform: input.platform as Platform,
          title: input.title,
          externalProblemKey: input.externalProblemKey,
          problemUrl: input.problemUrl,
          difficulty: input.difficulty as Difficulty,
          platformRating: input.platformRating ?? null,
          description: input.description ?? null,
          isActive: input.isActive ?? true,
          topics:
            topicIds.length > 0
              ? {
                  create: topicIds.map((topicId) => ({ topicId })),
                }
              : undefined,
        },
        include: PROBLEM_WITH_TOPICS_INCLUDE,
      });

      await this.auditService.record(
        {
          actorId,
          action: 'PROBLEM_CREATED',
          entityType: 'PROBLEM',
          entityId: problem.id,
          summary: `Created ${problem.platform} problem "${problem.title}" (${problem.externalProblemKey})`,
        },
        tx,
      );

      return problem;
    });

    return mapProblemRecord(created as never, { includeAdminFields: true });
  }

  async updateProblem(
    actorId: string,
    problemId: string,
    rawInput: UpdateProblemInput,
  ): Promise<CatalogProblem> {
    const parsed = UpdateProblemSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    }

    const existing = await this.problemsRepository.findById(problemId);
    if (!existing) {
      throw new NotFoundException('Problem not found');
    }

    const input = parsed.data;
    const targetPlatform = (input.platform ?? existing.platform) as SharedPlatform;
    const rawKey = input.externalProblemKey ?? existing.externalProblemKey;
    const targetKey = normalizeExternalProblemKey(targetPlatform, rawKey);
    const targetUrl = input.problemUrl ?? existing.problemUrl;

    const keyError = validateExternalProblemKey(targetPlatform, targetKey);
    if (keyError) {
      throw new BadRequestException([keyError]);
    }
    const urlError = validatePlatformProblemUrl(targetPlatform, targetUrl);
    if (urlError) {
      throw new BadRequestException([urlError]);
    }

    if (targetPlatform !== existing.platform || targetKey !== existing.externalProblemKey) {
      const collision = await this.problemsRepository.findByPlatformKey(
        targetPlatform as Platform,
        targetKey,
      );
      if (collision && collision.id !== existing.id) {
        throw new ConflictException(
          `Problem ${targetPlatform} "${targetKey}" already exists in the catalog.`,
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.topics !== undefined) {
        await tx.problemTopic.deleteMany({ where: { problemId } });
        const topicIds = await this.problemsRepository.resolveTopicIds(tx, input.topics);
        if (topicIds.length > 0) {
          await tx.problemTopic.createMany({
            data: topicIds.map((topicId) => ({ problemId, topicId })),
            skipDuplicates: true,
          });
        }
      }

      const row = await tx.problem.update({
        where: { id: problemId },
        data: {
          platform: targetPlatform as Platform,
          externalProblemKey: targetKey,
          problemUrl: targetUrl,
          title: input.title ?? existing.title,
          difficulty: (input.difficulty ?? existing.difficulty) as Difficulty,
          platformRating:
            input.platformRating !== undefined ? input.platformRating : existing.platformRating,
          description:
            input.description !== undefined
              ? input.description && input.description.length > 0
                ? input.description
                : null
              : existing.description,
          isActive: input.isActive !== undefined ? input.isActive : existing.isActive,
        },
        include: PROBLEM_WITH_TOPICS_INCLUDE,
      });

      await this.auditService.record(
        {
          actorId,
          action: 'PROBLEM_UPDATED',
          entityType: 'PROBLEM',
          entityId: problemId,
          summary: `Updated ${row.platform} problem "${row.title}" (${row.externalProblemKey})`,
        },
        tx,
      );

      return row;
    });

    return mapProblemRecord(updated as never, { includeAdminFields: true });
  }

  async setArchiveState(
    actorId: string,
    problemId: string,
    isActive: boolean,
  ): Promise<CatalogProblem> {
    const existing = await this.problemsRepository.findById(problemId);
    if (!existing) {
      throw new NotFoundException('Problem not found');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.problem.update({
        where: { id: problemId },
        data: { isActive },
        include: PROBLEM_WITH_TOPICS_INCLUDE,
      });

      await this.auditService.record(
        {
          actorId,
          action: isActive ? 'PROBLEM_RESTORED' : 'PROBLEM_ARCHIVED',
          entityType: 'PROBLEM',
          entityId: problemId,
          summary: `${isActive ? 'Restored' : 'Archived'} ${row.platform} problem "${row.title}" (${row.externalProblemKey})`,
        },
        tx,
      );

      return row;
    });

    return mapProblemRecord(updated as never, { includeAdminFields: true });
  }

  async exportProblemsCsv(filter: ProblemListFilter): Promise<string> {
    const rows = await this.problemsRepository.findAllForExport(filter);
    const header = formatCsvRow([
      'platform',
      'title',
      'externalProblemKey',
      'problemUrl',
      'difficulty',
      'topics',
      'platformRating',
      'description',
      'isActive',
    ]);

    const lines = rows.map((row) =>
      formatCsvRow([
        row.platform,
        row.title,
        row.externalProblemKey,
        row.problemUrl,
        row.difficulty,
        row.topics.map((pt) => pt.topic.name).join('|'),
        row.platformRating ?? '',
        row.description ?? '',
        row.isActive,
      ]),
    );

    return [header, ...lines].join('\r\n');
  }
}
