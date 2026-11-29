import { ValidationPipe, VersioningType, type INestApplication } from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { createRequestLoggerMiddleware } from './common/middleware/request-logger.middleware';
import type { AppEnv } from './config/env.validation';

const CHROME_EXTENSION_ORIGIN_REGEX = /^chrome-extension:\/\/[a-p]{32}$/;

const EXTENSION_TOKEN_CORS_PATHS = [
  '/api/v1/extensions/pair',
  '/api/v1/extensions/refresh',
  '/api/v1/extensions/logout',
  '/api/v1/extensions/status',
  '/api/v1/extensions/challenges/',
  '/api/v1/extensions/completions/',
];

export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<AppEnv, true>>(ConfigService);
  const isProduction = config.get('NODE_ENV', { infer: true }) === 'production';
  const trustProxy = config.get('TRUST_PROXY', { infer: true });
  const bodyLimit = config.get('REQUEST_BODY_LIMIT', { infer: true });
  const logLevel = config.get('LOG_LEVEL', { infer: true });
  const allowedExtIdsRaw = config.get('CHROME_EXTENSION_ALLOWED_IDS', { infer: true });

  const allowedExtOrigins = allowedExtIdsRaw
    ? new Set(
        allowedExtIdsRaw
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
          .map((id) => `chrome-extension://${id}`),
      )
    : null;

  const corsOrigins = new Set(
    config
      .get('CORS_ORIGIN', { infer: true })
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );

  const httpInstance = app.getHttpAdapter()?.getInstance?.() as
    { set?: (key: string, val: unknown) => void } | undefined;
  if (httpInstance?.set && trustProxy) {
    // Respect X-Forwarded-For behind AWS ALB so IP rate limits track callers rather than the ALB.
    httpInstance.set('trust proxy', 1);
  }
  if (httpInstance?.set) {
    httpInstance.set('x-powered-by', false);
  }

  app.use(createRequestLoggerMiddleware(logLevel));

  app.use(
    helmet({
      frameguard: { action: 'deny' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
        },
      },
      hsts: isProduction
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true,
          }
        : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(json({ limit: bodyLimit }));
  app.use(urlencoded({ extended: true, limit: bodyLimit }));
  app.use(cookieParser());

  app.enableCors(
    (
      req: { headers?: Record<string, string | string[] | undefined>; url?: string },
      callback: (error: Error | null, options: CorsOptions) => void,
    ) => {
      const rawOrigin = req.headers?.origin;
      const origin = typeof rawOrigin === 'string' ? rawOrigin.trim() : '';
      const rawPath = (req.url ?? '').split('?')[0] ?? '';

      if (!origin || corsOrigins.has(origin)) {
        callback(null, {
          origin: true,
          credentials: true,
          methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-Id'],
        });
        return;
      }

      const isAllowedExtensionOrigin = allowedExtOrigins
        ? allowedExtOrigins.has(origin)
        : CHROME_EXTENSION_ORIGIN_REGEX.test(origin);

      if (
        isAllowedExtensionOrigin &&
        EXTENSION_TOKEN_CORS_PATHS.some((prefix) => rawPath.startsWith(prefix))
      ) {
        // Extension-token endpoints use Bearer JWTs and must never accept browser auth cookies.
        callback(null, {
          origin: true,
          credentials: false,
          methods: ['GET', 'POST', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
        });
        return;
      }

      callback(null, { origin: false });
    },
  );

  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
}
