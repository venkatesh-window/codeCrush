import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { type AppEnv, validateEnv } from './config/env.validation';
import { CompetitionsModule } from './competitions/competitions.module';
import { EmailModule } from './email/email.module';
import { ExtensionsModule } from './extensions/extensions.module';
import { GamificationModule } from './gamification/gamification.module';
import { HealthModule } from './health/health.module';
import { ImportsModule } from './imports/imports.module';
import { LeaderboardsModule } from './leaderboards/leaderboards.module';
import { LevelRevisionsModule } from './level-revisions/level-revisions.module';
import { LevelsModule } from './levels/levels.module';
import { MongoModule } from './mongo/mongo.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PlatformsModule } from './platforms/platforms.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProblemsModule } from './problems/problems.module';
import { ProgressionModule } from './progression/progression.module';
import { SocialModule } from './social/social.module';
import { StorageModule } from './storage/storage.module';
import { SubmissionsModule } from './submissions/submissions.module';
import { TournamentsModule } from './tournaments/tournaments.module';
import { UsersModule } from './users/users.module';
import { WorkerModule } from './worker/worker.module';
import { WorldsModule } from './worlds/worlds.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: ['.env', '../../.env'],
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) => [
        {
          name: 'default',
          ttl: 60000,
          limit: 120,
        },
        {
          name: 'auth',
          ttl: config.get('AUTH_RATE_LIMIT_TTL_MS', { infer: true }),
          limit: config.get('AUTH_RATE_LIMIT_MAX', { infer: true }),
          skipIf: (context) => {
            const req = context.switchToHttp().getRequest<{ path?: string; url?: string }>();
            const requestPath = (req?.path ?? req?.url ?? '').split('?')[0] ?? '';
            return !/^\/(?:api\/v1\/)?(?:auth(?:\/|$)|users\/me\/delete$)/.test(requestPath);
          },
        },
      ],
    }),
    PrismaModule,
    MongoModule,
    EmailModule,
    StorageModule,
    AuditModule,
    HealthModule,
    WorldsModule,
    LevelsModule,
    AuthModule,
    UsersModule,
    ProgressionModule,
    ProblemsModule,
    ImportsModule,
    LevelRevisionsModule,
    AdminModule,
    PlatformsModule,
    SubmissionsModule,
    ExtensionsModule,
    GamificationModule,
    NotificationsModule,
    SocialModule,
    LeaderboardsModule,
    CompetitionsModule,
    TournamentsModule,
    WorkerModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
