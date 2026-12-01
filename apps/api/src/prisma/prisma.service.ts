import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import type { AppEnv } from '../config/env.validation';

function sanitizeDbMessage(message: string): string {
  return message.replace(/(postgresql|postgres):\/\/[^\s]+/gi, 'postgresql://[REDACTED]');
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly slowQueryThresholdMs: number;

  constructor(@Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>) {
    const slowThreshold = config?.get('SLOW_QUERY_THRESHOLD_MS', { infer: true }) ?? 200;
    const enableQueryEvents = process.env['NODE_ENV'] !== 'test';
    super({
      ...(enableQueryEvents ? { log: [{ emit: 'event', level: 'query' }] } : {}),
      transactionOptions: {
        maxWait: 15_000,
        timeout: 45_000,
      },
    });
    this.slowQueryThresholdMs = slowThreshold;

    if (enableQueryEvents) {
      (
        this as unknown as {
          $on: (
            event: 'query',
            cb: (e: { duration: number; query: string; target: string }) => void,
          ) => void;
        }
      ).$on('query', (event) => {
        if (event.duration >= this.slowQueryThresholdMs) {
          const command = event.query.trim().split(/\s+/).slice(0, 4).join(' ');
          this.logger.warn(
            JSON.stringify({
              event: 'prisma_slow_query',
              durationMs: event.duration,
              statementPreview: command,
              target: event.target,
            }),
          );
        }
      });
    }
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      this.logger.log(JSON.stringify({ event: 'postgres_connected' }));
    } catch (error) {
      const message =
        error instanceof Error ? sanitizeDbMessage(error.message) : 'Unknown connection error';
      this.logger.warn(
        JSON.stringify({
          event: 'postgres_connection_deferred',
          message,
        }),
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  async checkConnection(): Promise<{
    status: 'up' | 'down';
    latencyMs?: number;
    message?: string;
  }> {
    const start = Date.now();
    try {
      await this.$queryRaw`SELECT 1`;
      return {
        status: 'up',
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      const rawMessage =
        error instanceof Error ? sanitizeDbMessage(error.message) : 'Database connection failed';
      const conciseLine =
        rawMessage
          .split('\n')
          .map((line) => line.trim())
          .find((line) => line.length > 0 && !line.startsWith('Invalid `prisma.')) ??
        'Database connection failed';

      return {
        status: 'down',
        message: conciseLine,
      };
    }
  }

  /**
   * Executes `fn` only if a PostgreSQL session advisory lock is acquired.
   * Ensures multi-instance ECS tasks do not execute scheduled maintenance concurrently.
   */
  async tryWithAdvisoryLock(
    lockKey: string,
    fn: () => Promise<void>,
  ): Promise<{ acquired: boolean }> {
    const rows = await this.$queryRaw<Array<{ acquired: boolean }>>`
      SELECT pg_try_advisory_lock(hashtext(${lockKey})) AS "acquired"
    `;
    const acquired = Boolean(rows[0]?.acquired);
    if (!acquired) {
      return { acquired: false };
    }

    try {
      await fn();
      return { acquired: true };
    } finally {
      try {
        await this.$queryRaw`SELECT pg_advisory_unlock(hashtext(${lockKey}))`;
      } catch (unlockErr) {
        this.logger.warn(
          JSON.stringify({
            event: 'advisory_unlock_failed',
            lockKey,
            error: unlockErr instanceof Error ? unlockErr.message : 'Unlock error',
          }),
        );
      }
    }
  }
}
