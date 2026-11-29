import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import type { AppEnv } from './config/env.validation';
import { WorkerJobsService } from './worker/worker-jobs.service';

async function bootstrapWorker(): Promise<void> {
  process.env['PROCESS_ROLE'] = process.env['PROCESS_ROLE'] ?? 'worker';
  const logger = new Logger('WorkerBootstrap');
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();

  const config = app.get<ConfigService<AppEnv, true>>(ConfigService);
  const workerJobs = app.get(WorkerJobsService);

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.log(JSON.stringify({ event: 'worker_shutdown_initiated', signal }));
    try {
      await app.close();
      logger.log(JSON.stringify({ event: 'worker_shutdown_completed' }));
      process.exit(0);
    } catch (error) {
      logger.error(
        JSON.stringify({
          event: 'worker_shutdown_failed',
          error: error instanceof Error ? error.message : 'Worker shutdown error',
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

  logger.log(
    JSON.stringify({
      event: 'worker_started',
      environment: config.get('APP_ENV', { infer: true }),
      intervalMs: config.get('WORKER_INTERVAL_MS', { infer: true }),
    }),
  );

  // Run an initial maintenance pass cleanly once startup settles.
  await workerJobs.executeSafeCycle();
}

void bootstrapWorker();
