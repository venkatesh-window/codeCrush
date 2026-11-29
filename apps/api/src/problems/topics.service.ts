import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CreateTopicSchema,
  UpdateTopicSchema,
  normalizeTopicSlug,
  type CreateTopicInput,
  type TopicSummary,
  type UpdateTopicInput,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TopicsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly auditService: AuditService,
  ) {}

  async listTopics(): Promise<TopicSummary[]> {
    const rows = await this.prisma.topic.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { problems: true },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      problemCount: row._count.problems,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  async createTopic(actorId: string, rawInput: CreateTopicInput): Promise<TopicSummary> {
    const parsed = CreateTopicSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    }

    const name = parsed.data.name;
    const slug = normalizeTopicSlug(name);
    if (!slug) {
      throw new BadRequestException(['Topic name must include alphanumeric characters']);
    }

    const existing = await this.prisma.topic.findFirst({
      where: { OR: [{ slug }, { name }] },
    });
    if (existing) {
      throw new ConflictException(`Topic "${name}" already exists.`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const topic = await tx.topic.create({
        data: {
          name,
          slug,
          description: parsed.data.description ?? null,
        },
      });

      await this.auditService.record(
        {
          actorId,
          action: 'TOPIC_CREATED',
          entityType: 'TOPIC',
          entityId: topic.id,
          summary: `Created topic "${topic.name}" (${topic.slug})`,
        },
        tx,
      );

      return topic;
    });

    return {
      id: created.id,
      name: created.name,
      slug: created.slug,
      description: created.description,
      problemCount: 0,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateTopic(
    actorId: string,
    topicId: string,
    rawInput: UpdateTopicInput,
  ): Promise<TopicSummary> {
    const parsed = UpdateTopicSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    }

    const existing = await this.prisma.topic.findUnique({ where: { id: topicId } });
    if (!existing) {
      throw new NotFoundException('Topic not found');
    }

    const nextName = parsed.data.name ?? existing.name;
    const nextSlug = normalizeTopicSlug(nextName);
    if (!nextSlug) {
      throw new BadRequestException(['Topic name must include alphanumeric characters']);
    }

    const collision = await this.prisma.topic.findFirst({
      where: {
        id: { not: topicId },
        OR: [{ slug: nextSlug }, { name: nextName }],
      },
    });
    if (collision) {
      throw new ConflictException(`Topic "${nextName}" collides with an existing topic.`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const topic = await tx.topic.update({
        where: { id: topicId },
        data: {
          name: nextName,
          slug: nextSlug,
          description:
            parsed.data.description !== undefined ? parsed.data.description : existing.description,
        },
        include: {
          _count: { select: { problems: true } },
        },
      });

      await this.auditService.record(
        {
          actorId,
          action: 'TOPIC_UPDATED',
          entityType: 'TOPIC',
          entityId: topic.id,
          summary: `Updated topic "${topic.name}" (${topic.slug})`,
        },
        tx,
      );

      return topic;
    });

    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      description: updated.description,
      problemCount: updated._count.problems,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }
}
