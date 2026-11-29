import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { GamificationModule } from '../gamification/gamification.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PlatformsModule } from '../platforms/platforms.module';
import { SocialModule } from '../social/social.module';
import { AdminCompetitionsController } from './admin-competitions.controller';
import { CompetitionsVerificationService } from './competitions-verification.service';
import { CompetitionsController } from './competitions.controller';
import { CompetitionsService } from './competitions.service';

@Module({
  imports: [
    AuthModule,
    AuditModule,
    GamificationModule,
    NotificationsModule,
    PlatformsModule,
    SocialModule,
  ],
  controllers: [CompetitionsController, AdminCompetitionsController],
  providers: [CompetitionsService, CompetitionsVerificationService],
  exports: [CompetitionsService, CompetitionsVerificationService],
})
export class CompetitionsModule {}
