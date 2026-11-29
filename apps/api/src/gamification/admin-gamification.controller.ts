import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AdminAdjustXPSchema,
  ResolveDiscrepancySchema,
  UpdateAchievementDefinitionSchema,
  UpdateGamificationConfigSchema,
  UserRole,
  type AchievementItem,
  type AdminAdjustXPInput,
  type GamificationConfigSummary,
  type ProgressionDiscrepancyEntry,
  type ResolveDiscrepancyInput,
  type UpdateAchievementDefinitionInput,
  type UpdateGamificationConfigInput,
  type UserReconciliationReport,
  type XPTransactionEntry,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { GamificationService } from './gamification.service';

@Controller({
  path: 'admin/gamification',
  version: '1',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminGamificationController {
  constructor(
    @Inject(GamificationService) private readonly gamificationService: GamificationService,
  ) {}

  @Get('config')
  getConfig(): Promise<GamificationConfigSummary> {
    return this.gamificationService.getAdminConfig();
  }

  @Patch('config')
  updateConfig(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(UpdateGamificationConfigSchema))
    body: UpdateGamificationConfigInput,
  ): Promise<GamificationConfigSummary> {
    return this.gamificationService.updateAdminConfig(admin.id, body);
  }

  @Get('achievements')
  listAchievements(): Promise<AchievementItem[]> {
    return this.gamificationService.listAdminAchievements();
  }

  @Patch('achievements/:id')
  updateAchievement(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateAchievementDefinitionSchema))
    body: UpdateAchievementDefinitionInput,
  ): Promise<AchievementItem> {
    return this.gamificationService.updateAdminAchievement(admin.id, id, body);
  }

  @Post('adjust-xp')
  @HttpCode(HttpStatus.OK)
  adjustUserXP(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(AdminAdjustXPSchema)) body: AdminAdjustXPInput,
  ): Promise<XPTransactionEntry> {
    return this.gamificationService.adjustUserXP(admin.id, body);
  }

  @Get('users/:userId/reconciliation')
  getUserReconciliation(@Param('userId') userId: string): Promise<UserReconciliationReport> {
    return this.gamificationService.getUserReconciliationReport(userId);
  }

  @Post('reconcile/:userId')
  @HttpCode(HttpStatus.OK)
  reconcileUser(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('userId') userId: string,
  ): Promise<UserReconciliationReport> {
    return this.gamificationService.reconcileUserAccount(admin.id, userId);
  }

  @Get('discrepancies')
  listOpenDiscrepancies(): Promise<ProgressionDiscrepancyEntry[]> {
    return this.gamificationService.listOpenDiscrepancies();
  }

  @Post('discrepancies/:id/resolve')
  @HttpCode(HttpStatus.OK)
  resolveDiscrepancy(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ResolveDiscrepancySchema)) body: ResolveDiscrepancyInput,
  ): Promise<ProgressionDiscrepancyEntry> {
    return this.gamificationService.resolveDiscrepancy(admin.id, id, body.resolutionNote);
  }
}
