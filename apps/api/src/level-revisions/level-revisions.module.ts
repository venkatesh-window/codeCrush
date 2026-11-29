import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { GamificationModule } from '../gamification/gamification.module';
import { LevelRevisionsService } from './level-revisions.service';

@Module({
  imports: [AuditModule, GamificationModule],
  providers: [LevelRevisionsService],
  exports: [LevelRevisionsService],
})
export class LevelRevisionsModule {}
