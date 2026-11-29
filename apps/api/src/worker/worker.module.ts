import { Module } from '@nestjs/common';
import { CompetitionsModule } from '../competitions/competitions.module';
import { LeaderboardsModule } from '../leaderboards/leaderboards.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WorkerJobsService } from './worker-jobs.service';

@Module({
  imports: [LeaderboardsModule, CompetitionsModule, NotificationsModule],
  providers: [WorkerJobsService],
  exports: [WorkerJobsService],
})
export class WorkerModule {}
