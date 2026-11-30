import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { GamificationModule } from '../gamification/gamification.module';
import { PlatformsModule } from '../platforms/platforms.module';
import { ChallengesController } from './challenges.controller';
import { ChallengesService } from './challenges.service';
import { CodeforcesSubmissionsService } from './codeforces-submissions.service';
import { LeetCodeSubmissionsService } from './leetcode-submissions.service';
import { SubmissionsAdminService } from './submissions-admin.service';

@Module({
  imports: [AuthModule, AuditModule, PlatformsModule, GamificationModule],
  controllers: [ChallengesController],
  providers: [
    ChallengesService,
    CodeforcesSubmissionsService,
    LeetCodeSubmissionsService,
    SubmissionsAdminService,
  ],
  exports: [
    ChallengesService,
    CodeforcesSubmissionsService,
    LeetCodeSubmissionsService,
    SubmissionsAdminService,
  ],
})
export class SubmissionsModule {}
