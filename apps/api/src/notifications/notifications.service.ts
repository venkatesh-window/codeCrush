import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, UserNotificationType as PrismaUserNotificationType } from '@prisma/client';
import type {
  NotificationsResponse,
  UserNotificationEntry,
  UserNotificationType,
} from '@codecrush/shared';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateNotificationInput {
  userId: string;
  type: UserNotificationType;
  title: string;
  message: string;
  payload?: Record<string, unknown> | null;
  dedupeKey?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async createNotification(input: CreateNotificationInput): Promise<UserNotificationEntry | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        isDemo: true,
        notificationPrefsJson: true,
      },
    });
    if (!user || user.isDemo) {
      return null;
    }

    const prefs =
      user.notificationPrefsJson && typeof user.notificationPrefsJson === 'object'
        ? (user.notificationPrefsJson as Record<string, unknown>)
        : null;
    if (prefs && prefs[input.type] === false) {
      return null;
    }

    const prismaType = input.type as PrismaUserNotificationType;
    const payload = (input.payload ?? undefined) as Prisma.InputJsonValue | undefined;

    if (input.dedupeKey) {
      const existing = await this.prisma.userNotification.findUnique({
        where: { dedupeKey: input.dedupeKey },
      });
      if (existing) {
        return this.mapRow(existing);
      }
      const created = await this.prisma.userNotification.upsert({
        where: { dedupeKey: input.dedupeKey },
        update: {},
        create: {
          userId: input.userId,
          type: prismaType,
          title: input.title,
          message: input.message,
          payload,
          dedupeKey: input.dedupeKey,
        },
      });
      return this.mapRow(created);
    }

    const created = await this.prisma.userNotification.create({
      data: {
        userId: input.userId,
        type: prismaType,
        title: input.title,
        message: input.message,
        payload,
      },
    });
    return this.mapRow(created);
  }

  async createBulkNotifications(inputs: CreateNotificationInput[]): Promise<void> {
    for (const item of inputs) {
      await this.createNotification(item);
    }
  }

  async listUserNotifications(
    userId: string,
    params: { page?: number; pageSize?: number; unreadOnly?: boolean } = {},
  ): Promise<NotificationsResponse> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 20));
    const where = {
      userId,
      ...(params.unreadOnly ? { isRead: false } : {}),
    };

    const [unreadCount, total, rows] = await Promise.all([
      this.prisma.userNotification.count({
        where: { userId, isRead: false },
      }),
      this.prisma.userNotification.count({ where }),
      this.prisma.userNotification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      unreadCount,
      items: rows.map((row) => this.mapRow(row)),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async getUnreadCount(userId: string): Promise<{ unreadCount: number }> {
    const unreadCount = await this.prisma.userNotification.count({
      where: { userId, isRead: false },
    });
    return { unreadCount };
  }

  async markAsRead(userId: string, notificationId: string): Promise<UserNotificationEntry> {
    const existing = await this.prisma.userNotification.findUnique({
      where: { id: notificationId },
    });
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException('Notification not found.');
    }

    if (existing.isRead) {
      return this.mapRow(existing);
    }

    const updated = await this.prisma.userNotification.update({
      where: { id: existing.id },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });
    return this.mapRow(updated);
  }

  async markAllAsRead(userId: string): Promise<{ updatedCount: number }> {
    const result = await this.prisma.userNotification.updateMany({
      where: { userId, isRead: false },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });
    return { updatedCount: result.count };
  }

  private mapRow(row: {
    id: string;
    type: PrismaUserNotificationType;
    title: string;
    message: string;
    payload: unknown;
    isRead: boolean;
    createdAt: Date;
    readAt: Date | null;
  }): UserNotificationEntry {
    return {
      id: row.id,
      type: row.type as UserNotificationType,
      title: row.title,
      message: row.message,
      payload:
        row.payload && typeof row.payload === 'object'
          ? (row.payload as Record<string, unknown>)
          : null,
      isRead: row.isRead,
      createdAt: row.createdAt.toISOString(),
      readAt: row.readAt ? row.readAt.toISOString() : null,
    };
  }
}
