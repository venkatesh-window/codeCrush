import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { validateEnv } from '../config/env.validation';
import { MongoService } from '../mongo/mongo.service';
import { PrismaService } from '../prisma/prisma.service';
import { HealthService } from './health.service';

describe('HealthService & env validation', () => {
  it('returns status ok and HTTP 200 when database check succeeds', async () => {
    const prismaMock = {
      checkConnection: vi.fn().mockResolvedValue({ status: 'up', latencyMs: 3 }),
    } as unknown as PrismaService;
    const mongoMock = {
      checkConnection: vi.fn().mockResolvedValue({ status: 'up', latencyMs: 12 }),
    } as unknown as MongoService;
    const configMock = {
      get: vi.fn().mockReturnValue('test'),
    } as unknown as ConfigService;

    const service = new HealthService(prismaMock, configMock as never, mongoMock);
    const result = await service.getHealthStatus();

    expect(result.httpStatus).toBe(200);
    expect(result.body.status).toBe('ok');
    expect(result.body.database.status).toBe('up');
    expect(result.body.database.latencyMs).toBe(3);
    expect(result.body.mongodb?.status).toBe('up');
  });

  it('returns status degraded and HTTP 503 when database is down', async () => {
    const prismaMock = {
      checkConnection: vi.fn().mockResolvedValue({ status: 'down', message: 'Connection refused' }),
    } as unknown as PrismaService;
    const configMock = {
      get: vi.fn().mockReturnValue('development'),
    } as unknown as ConfigService;

    const service = new HealthService(prismaMock, configMock as never);
    const result = await service.getHealthStatus();

    expect(result.httpStatus).toBe(503);
    expect(result.body.status).toBe('degraded');
    expect(result.body.database.status).toBe('down');
  });

  it('validates environment variables with defaults', () => {
    const env = validateEnv({});
    expect(env.API_PORT).toBe(3001);
    expect(env.NODE_ENV).toBe('development');
    expect(env.CORS_ORIGIN).toBe('http://localhost:5173');
  });
});
