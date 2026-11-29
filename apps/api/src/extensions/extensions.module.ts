import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { GamificationModule } from '../gamification/gamification.module';
import { ExtensionsController } from './extensions.controller';
import { ExtensionsService } from './extensions.service';
import { ExtensionAuthGuard } from './guards/extension-auth.guard';
import { JwtOrExtensionAuthGuard } from './guards/jwt-or-extension-auth.guard';

@Module({
  imports: [JwtModule.register({}), AuthModule, AuditModule, GamificationModule],
  controllers: [ExtensionsController],
  providers: [ExtensionsService, ExtensionAuthGuard, JwtOrExtensionAuthGuard],
  exports: [ExtensionsService, ExtensionAuthGuard],
})
export class ExtensionsModule {}
