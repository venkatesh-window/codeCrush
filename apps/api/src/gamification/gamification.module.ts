import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { AchievementsService } from './achievements/achievements.service';
import { AdminGamificationController } from './admin-gamification.controller';
import { GamificationEventHandler } from './events/gamification-event.handler';
import { GamificationController } from './gamification.controller';
import { GamificationRepository } from './gamification.repository';
import { GamificationService } from './gamification.service';
import { LevelUnlockService } from './progression/level-unlock.service';
import { StarsService } from './stars/stars.service';
import { ActivityService } from './streaks/activity.service';
import { StreaksService } from './streaks/streaks.service';
import { RewardLedgerService } from './xp/reward-ledger.service';
import { XPService } from './xp/xp.service';

@Module({
  imports: [AuthModule, AuditModule],
  controllers: [GamificationController, AdminGamificationController],
  providers: [
    GamificationRepository,
    RewardLedgerService,
    XPService,
    StarsService,
    ActivityService,
    StreaksService,
    LevelUnlockService,
    AchievementsService,
    GamificationEventHandler,
    GamificationService,
  ],
  exports: [
    GamificationRepository,
    RewardLedgerService,
    XPService,
    StarsService,
    ActivityService,
    StreaksService,
    LevelUnlockService,
    AchievementsService,
    GamificationEventHandler,
    GamificationService,
  ],
})
export class GamificationModule {}
