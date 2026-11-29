import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongoClient, type Db } from 'mongodb';
import type { AppEnv } from '../config/env.validation';

function sanitizeMongoMessage(message: string): string {
  return message.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, 'mongodb://[REDACTED]');
}

@Injectable()
export class MongoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MongoService.name);
  private client: MongoClient | null = null;
  private readonly uri: string | undefined;
  private readonly dbName: string;

  constructor(@Inject(ConfigService) config: ConfigService<AppEnv, true>) {
    const rawUri = config.get('MONGODB_URI', { infer: true });
    this.uri = rawUri && rawUri.trim().length > 0 ? rawUri.trim() : undefined;
    this.dbName = config.get('MONGODB_DB_NAME', { infer: true });
  }

  async onModuleInit(): Promise<void> {
    if (!this.uri) {
      this.logger.log('MONGODB_URI not configured; MongoDB companion connection skipped.');
      return;
    }

    try {
      this.client = new MongoClient(this.uri, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
      });
      await this.client.connect();
      await this.client.db(this.dbName).command({ ping: 1 });
      this.logger.log(`Connected to MongoDB Atlas database "${this.dbName}"`);
    } catch (error) {
      const msg = error instanceof Error ? sanitizeMongoMessage(error.message) : 'Connection error';
      this.logger.warn(`MongoDB Atlas unavailable at startup: ${msg}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
    }
  }

  getClient(): MongoClient | null {
    return this.client;
  }

  getDatabase(): Db | null {
    return this.client ? this.client.db(this.dbName) : null;
  }

  async checkConnection(): Promise<{
    status: 'up' | 'down' | 'not_configured';
    latencyMs?: number;
    message?: string;
  }> {
    if (!this.uri) {
      return { status: 'not_configured' };
    }

    const start = Date.now();
    try {
      if (!this.client) {
        this.client = new MongoClient(this.uri, {
          serverSelectionTimeoutMS: 5000,
          connectTimeoutMS: 5000,
        });
        await this.client.connect();
      }
      await this.client.db(this.dbName).command({ ping: 1 });
      return {
        status: 'up',
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      return {
        status: 'down',
        message:
          error instanceof Error ? sanitizeMongoMessage(error.message) : 'MongoDB ping failed',
      };
    }
  }
}
