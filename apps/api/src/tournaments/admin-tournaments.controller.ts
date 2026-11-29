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
  AdvanceTournamentRoundSchema,
  CreateTournamentSchema,
  FinalizeTournamentSchema,
  UpdateTournamentSchema,
  UserRole,
  type AdvanceTournamentRoundInput,
  type CreateTournamentInput,
  type FinalizeTournamentInput,
  type TournamentDetail,
  type TournamentSummary,
  type UpdateTournamentInput,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { TournamentsService } from './tournaments.service';

@Controller({
  path: 'admin/tournaments',
  version: '1',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminTournamentsController {
  constructor(
    @Inject(TournamentsService) private readonly tournamentsService: TournamentsService,
  ) {}

  @Get()
  listAll(@CurrentUser() admin: AuthenticatedRequestUser): Promise<TournamentSummary[]> {
    return this.tournamentsService.listTournaments(admin.id, true);
  }

  @Get(':id')
  getOne(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<TournamentDetail> {
    return this.tournamentsService.getTournamentDetailById(admin.id, id, true);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(CreateTournamentSchema)) body: CreateTournamentInput,
  ): Promise<TournamentDetail> {
    return this.tournamentsService.createTournament(admin.id, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateTournamentSchema)) body: UpdateTournamentInput,
  ): Promise<TournamentDetail> {
    return this.tournamentsService.updateTournament(admin.id, id, body);
  }

  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  publish(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
  ): Promise<TournamentDetail> {
    return this.tournamentsService.publishTournament(admin.id, id);
  }

  @Post(':id/advance')
  @HttpCode(HttpStatus.OK)
  advance(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(AdvanceTournamentRoundSchema)) body: AdvanceTournamentRoundInput,
  ): Promise<{ promotedUserIds: string[]; skippedReasons: string[] }> {
    return this.tournamentsService.advanceRound(admin.id, id, body);
  }

  @Post(':id/finalize')
  @HttpCode(HttpStatus.OK)
  finalize(
    @CurrentUser() admin: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(FinalizeTournamentSchema)) body: FinalizeTournamentInput,
  ): Promise<TournamentDetail> {
    return this.tournamentsService.finalizeTournament(admin.id, id, body.championUserId);
  }
}
