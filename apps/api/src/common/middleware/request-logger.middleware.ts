import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const CORRELATION_ID_REGEX = /^[a-zA-Z0-9._-]{8,64}$/;
const logger = new Logger('HTTP');

function sanitizePath(rawUrl: string): string {
  return (rawUrl || '/').split('?')[0] ?? '/';
}

function truncateIpPrefix(req: Request): string | null {
  const raw = (req.ip || req.socket?.remoteAddress || '').trim();
  if (!raw) return null;
  const cleaned = raw.startsWith('::ffff:') ? raw.slice(7) : raw;
  if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    }
  }
  if (cleaned.includes(':')) {
    return `${cleaned.split(':').slice(0, 3).join(':')}::/48`;
  }
  return null;
}

export function createRequestLoggerMiddleware(logLevel: 'debug' | 'info' | 'warn' | 'error') {
  return (
    req: Request & { requestId?: string; user?: { id?: string } },
    res: Response,
    next: NextFunction,
  ): void => {
    const incomingHeader = req.headers['x-request-id'] ?? req.headers['x-correlation-id'];
    const rawId = typeof incomingHeader === 'string' ? incomingHeader.trim() : '';
    const requestId = CORRELATION_ID_REGEX.test(rawId) ? rawId : randomUUID();

    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const startHr = process.hrtime.bigint();
    res.on('finish', () => {
      if (process.env['NODE_ENV'] === 'test') {
        return;
      }

      const pathOnly = sanitizePath(req.originalUrl || req.url);
      const statusCode = res.statusCode;
      const durationMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;

      // Keep health probe logs quiet unless unhealthy or debug logging enabled.
      if (pathOnly === '/api/v1/health' && statusCode < 400 && logLevel !== 'debug') {
        return;
      }

      const entry = {
        timestamp: new Date().toISOString(),
        requestId,
        method: req.method,
        path: pathOnly,
        statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
        userId: req.user?.id ?? null,
        ipPrefix: truncateIpPrefix(req),
      };

      if (statusCode >= 500) {
        logger.error(JSON.stringify(entry));
      } else if (statusCode === 401 || statusCode === 403 || statusCode === 429) {
        logger.warn(JSON.stringify({ ...entry, securitySignal: true }));
      } else if (logLevel === 'debug' || logLevel === 'info') {
        logger.log(JSON.stringify(entry));
      }
    });

    next();
  };
}
