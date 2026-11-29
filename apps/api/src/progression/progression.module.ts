import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GamificationModule } from '../gamification/gamification.module';
import { ProgressionController } from './progression.controller';
import { ProgressionRepository } from './progression.repository';
import { ProgressionService } from './progression.service';

@Module({
  imports: [AuthModule, GamificationModule],
  controllers: [ProgressionController],
  providers: [ProgressionRepository, ProgressionService],
  exports: [ProgressionService],
})
export class ProgressionModule {}
