import { ArgumentsHost } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
  const originalNodeEnv = process.env['NODE_ENV'];

  afterEach(() => {
    process.env['NODE_ENV'] = originalNodeEnv;
  });

  it('maps Prisma P2028 transaction timeouts to 503 with an actionable retry message in production', () => {
    process.env['NODE_ENV'] = 'production';
    const filter = new HttpExceptionFilter();

    const jsonMock = vi.fn();
    const statusMock = vi.fn(() => ({ json: jsonMock }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status: statusMock }),
        getRequest: () => ({
          method: 'POST',
          originalUrl: '/api/v1/challenges/leetcode/sync',
          requestId: 'req-123',
        }),
      }),
    } as unknown as ArgumentsHost;

    const prismaTimeout = new Prisma.PrismaClientKnownRequestError(
      'Transaction already closed: A timeout occurred (5000 ms)',
      {
        code: 'P2028',
        clientVersion: '6.19.3',
      },
    );

    filter.catch(prismaTimeout, host);

    expect(statusMock).toHaveBeenCalledWith(503);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'The database took too long to save your progress. Please try again.',
        path: '/api/v1/challenges/leetcode/sync',
        requestId: 'req-123',
      }),
    );
  });
});
