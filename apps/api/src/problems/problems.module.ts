import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ProblemsController } from './problems.controller';
import { ProblemsRepository } from './problems.repository';
import { ProblemsService } from './problems.service';
import { TopicsService } from './topics.service';

@Module({
  imports: [AuditModule],
  controllers: [ProblemsController],
  providers: [ProblemsRepository, ProblemsService, TopicsService],
  exports: [ProblemsRepository, ProblemsService, TopicsService],
})
export class ProblemsModule {}
