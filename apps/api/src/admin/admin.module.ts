import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { ImportsModule } from '../imports/imports.module';
import { LeaderboardsModule } from '../leaderboards/leaderboards.module';
import { LevelRevisionsModule } from '../level-revisions/level-revisions.module';
import { ProblemsModule } from '../problems/problems.module';
import { SubmissionsModule } from '../submissions/submissions.module';
import { AdminSocialController } from './admin-social.controller';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [
    AuthModule,
    AuditModule,
    ProblemsModule,
    ImportsModule,
    LevelRevisionsModule,
    SubmissionsModule,
    LeaderboardsModule,
  ],
  controllers: [AdminController, AdminSocialController],
  providers: [AdminService],
})
export class AdminModule {}
