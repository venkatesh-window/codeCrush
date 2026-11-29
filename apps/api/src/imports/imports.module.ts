import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ProblemsModule } from '../problems/problems.module';
import { ImportsService } from './imports.service';

@Module({
  imports: [AuditModule, ProblemsModule],
  providers: [ImportsService],
  exports: [ImportsService],
})
export class ImportsModule {}
