import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { HealthCheckResponse } from '@codecrush/shared';
import type { AppEnv } from '../config/env.validation';
import { MongoService } from '../mongo/mongo.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HealthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
    @Optional() @Inject(MongoService) private readonly mongo?: MongoService,
  ) {}

  async getHealthStatus(): Promise<{ httpStatus: number; body: HealthCheckResponse }> {
    const [database, mongodb] = await Promise.all([
      this.prisma.checkConnection(),
      this.mongo
        ? this.mongo.checkConnection()
        : Promise.resolve({ status: 'not_configured' as const }),
    ]);

    const isHealthy = database.status === 'up';

    const body: HealthCheckResponse = {
      status: isHealthy ? 'ok' : 'degraded',
      service: 'codecrush-api',
      version: '0.1.0',
      environment: this.config.get('NODE_ENV', { infer: true }),
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      database,
      mongodb,
    };

    return {
      httpStatus: isHealthy ? 200 : 503,
      body,
    };
  }
}
