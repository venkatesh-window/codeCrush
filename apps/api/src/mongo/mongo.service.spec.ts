import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { MongoService } from './mongo.service';

describe('MongoService', () => {
  it('reports not_configured when MONGODB_URI is absent', async () => {
    const configMock = {
      get: vi.fn((key: string) => {
        if (key === 'MONGODB_URI') return undefined;
        if (key === 'MONGODB_DB_NAME') return 'codecrush';
        return undefined;
      }),
    } as unknown as ConfigService;

    const service = new MongoService(configMock as never);
    const status = await service.checkConnection();

    expect(status).toEqual({ status: 'not_configured' });
    expect(service.getClient()).toBeNull();
    expect(service.getDatabase()).toBeNull();
  });
});
