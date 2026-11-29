import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GamificationModule } from '../gamification/gamification.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { FriendsService } from './friends.service';
import { SocialProfilesService } from './social-profiles.service';
import { SocialController } from './social.controller';

@Module({
  imports: [AuthModule, GamificationModule, NotificationsModule],
  controllers: [SocialController],
  providers: [FriendsService, SocialProfilesService],
  exports: [FriendsService, SocialProfilesService],
})
export class SocialModule {}
