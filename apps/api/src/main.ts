import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import type { AppEnv } from './config/env.validation';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });
  configureApp(app);

  const config = app.get<ConfigService<AppEnv, true>>(ConfigService);
  const port =
    config.get('PORT', { infer: true }) ?? config.get('API_PORT', { infer: true }) ?? 3001;

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.log(JSON.stringify({ event: 'api_shutdown_initiated', signal }));
    try {
      await app.close();
      logger.log(JSON.stringify({ event: 'api_shutdown_completed' }));
      process.exit(0);
    } catch (error) {
      logger.error(
        JSON.stringify({
          event: 'api_shutdown_failed',
          error: error instanceof Error ? error.message : 'Shutdown error',
        }),
      );
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  await app.listen(port, '0.0.0.0');
  logger.log(
    JSON.stringify({
      event: 'api_listening',
      port,
      environment: config.get('APP_ENV', { infer: true }),
      storageDriver: config.get('AVATAR_STORAGE_DRIVER', { infer: true }),
      emailProvider: config.get('EMAIL_PROVIDER', { infer: true }),
    }),
  );
}

void bootstrap();
