import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Platform } from '@prisma/client';
import type { AppEnv } from '../../../config/env.validation';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class CodeforcesRateLimiterService {
  private readonly logger = new Logger(CodeforcesRateLimiterService.name);
  private localTail: Promise<void> = Promise.resolve();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
  ) {}

  getMinIntervalMs(): number {
    return this.config.get('CODEFORCES_MIN_INTERVAL_MS', { infer: true });
  }

  /**
   * Coordinates outbound Codeforces API requests globally via PostgreSQL
   * row locking/atomic upsert when raw SQL is available, falling back cleanly
   * to Prisma delegate + in-process mutex for isolated stub testing.
   */
  async acquireRequestSlot(): Promise<{ scheduledAt: Date; waitedMs: number }> {
    const intervalMs = this.getMinIntervalMs();

    const reservation = await this.enqueueLocal(async () => {
      const scheduledAt = await this.reserveGlobalSlot(intervalMs);
      return scheduledAt;
    });

    const waitMs = Math.max(0, reservation.getTime() - Date.now());
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    return { scheduledAt: reservation, waitedMs: waitMs };
  }

  async applyRateLimitBackoff(backoffMs: number): Promise<void> {
    if (backoffMs <= 0) return;

    await this.enqueueLocal(async () => {
      const target = new Date(Date.now() + backoffMs);
      const hasRawExecute =
        typeof (this.prisma as { $executeRaw?: unknown }).$executeRaw === 'function' &&
        typeof (this.prisma as { $queryRaw?: unknown }).$queryRaw === 'function';

      if (hasRawExecute) {
        try {
          await this.prisma.$executeRaw`
            INSERT INTO "PlatformApiRateLimiter" ("platform", "nextAvailableAt", "consecutiveErrors", "updatedAt")
            VALUES ('CODEFORCES'::"Platform", ${target}, 1, CURRENT_TIMESTAMP)
            ON CONFLICT ("platform") DO UPDATE
            SET "nextAvailableAt" = GREATEST("PlatformApiRateLimiter"."nextAvailableAt", ${target}),
                "consecutiveErrors" = "PlatformApiRateLimiter"."consecutiveErrors" + 1,
                "updatedAt" = CURRENT_TIMESTAMP
          `;
          return;
        } catch (error) {
          this.logger.warn(
            `Global backoff fallback to delegate store: ${error instanceof Error ? error.message : 'unknown'}`,
          );
        }
      }

      const limiterDelegate = (
        this.prisma as unknown as {
          platformApiRateLimiter?: {
            findUnique: (
              args: unknown,
            ) => Promise<{ nextAvailableAt: Date; consecutiveErrors: number } | null>;
            upsert: (args: unknown) => Promise<unknown>;
          };
        }
      ).platformApiRateLimiter;

      if (limiterDelegate) {
        const current = await limiterDelegate.findUnique({
          where: { platform: Platform.CODEFORCES },
        });
        const nextDate =
          current && current.nextAvailableAt > target ? current.nextAvailableAt : target;
        await limiterDelegate.upsert({
          where: { platform: Platform.CODEFORCES },
          create: {
            platform: Platform.CODEFORCES,
            nextAvailableAt: nextDate,
            consecutiveErrors: 1,
          },
          update: {
            nextAvailableAt: nextDate,
            consecutiveErrors: (current?.consecutiveErrors ?? 0) + 1,
          },
        });
      }
    });
  }

  private enqueueLocal<T>(task: () => Promise<T>): Promise<T> {
    const run = this.localTail.then(task);
    this.localTail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async reserveGlobalSlot(intervalMs: number): Promise<Date> {
    const hasRawSql =
      typeof (this.prisma as { $queryRaw?: unknown }).$queryRaw === 'function' &&
      typeof (this.prisma as { $executeRaw?: unknown }).$executeRaw === 'function';

    if (hasRawSql) {
      try {
        const rows = await this.prisma.$queryRaw<Array<{ scheduledAt: Date | null }>>`
          INSERT INTO "PlatformApiRateLimiter" ("platform", "nextAvailableAt", "lastRequestAt", "totalRequests", "updatedAt")
          VALUES (
            'CODEFORCES'::"Platform",
            CURRENT_TIMESTAMP + (${intervalMs} * INTERVAL '1 millisecond'),
            CURRENT_TIMESTAMP,
            1,
            CURRENT_TIMESTAMP
          )
          ON CONFLICT ("platform") DO UPDATE
          SET
            "lastRequestAt" = GREATEST(CURRENT_TIMESTAMP, "PlatformApiRateLimiter"."nextAvailableAt"),
            "nextAvailableAt" = GREATEST(CURRENT_TIMESTAMP, "PlatformApiRateLimiter"."nextAvailableAt") + (${intervalMs} * INTERVAL '1 millisecond'),
            "totalRequests" = "PlatformApiRateLimiter"."totalRequests" + 1,
            "consecutiveErrors" = 0,
            "updatedAt" = CURRENT_TIMESTAMP
          RETURNING "lastRequestAt" AS "scheduledAt"
        `;
        const scheduled = rows[0]?.scheduledAt;
        if (scheduled instanceof Date) {
          return scheduled;
        }
      } catch (error) {
        // Only fall back when running under an in-memory stub without SQL engine; log in dev/prod.
        this.logger.debug(
          `Using Prisma delegate coordinator path: ${error instanceof Error ? error.message : 'stub'}`,
        );
      }
    }

    const limiterDelegate = (
      this.prisma as unknown as {
        platformApiRateLimiter?: {
          findUnique: (args: unknown) => Promise<{
            nextAvailableAt: Date;
            totalRequests: number;
          } | null>;
          upsert: (args: unknown) => Promise<unknown>;
        };
      }
    ).platformApiRateLimiter;

    const now = new Date();
    if (!limiterDelegate) {
      return now;
    }

    const existing = await limiterDelegate.findUnique({
      where: { platform: Platform.CODEFORCES },
    });

    const scheduledAt =
      existing && existing.nextAvailableAt.getTime() > now.getTime()
        ? new Date(existing.nextAvailableAt.getTime())
        : now;
    const nextAvailableAt = new Date(scheduledAt.getTime() + intervalMs);

    await limiterDelegate.upsert({
      where: { platform: Platform.CODEFORCES },
      create: {
        platform: Platform.CODEFORCES,
        nextAvailableAt,
        lastRequestAt: scheduledAt,
        totalRequests: 1,
        consecutiveErrors: 0,
      },
      update: {
        nextAvailableAt,
        lastRequestAt: scheduledAt,
        totalRequests: (existing?.totalRequests ?? 0) + 1,
        consecutiveErrors: 0,
      },
    });

    return scheduledAt;
  }
}
