import { Controller, Get, Inject, Param, Query, UseGuards } from '@nestjs/common';
import type {
  CompetitionLeaderboardResponse,
  TournamentDetail,
  TournamentSummary,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TournamentsService } from './tournaments.service';

@Controller({
  path: 'tournaments',
  version: '1',
})
@UseGuards(JwtAuthGuard)
export class TournamentsController {
  constructor(
    @Inject(TournamentsService) private readonly tournamentsService: TournamentsService,
  ) {}

  @Get()
  listTournaments(@CurrentUser() user: AuthenticatedRequestUser): Promise<TournamentSummary[]> {
    return this.tournamentsService.listTournaments(user.id, false);
  }

  @Get(':slug')
  getTournament(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('slug') slug: string,
  ): Promise<TournamentDetail> {
    return this.tournamentsService.getTournamentDetailBySlug(user.id, slug);
  }

  @Get(':id/standings')
  getRoundStandings(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Param('id') id: string,
    @Query('roundId') roundId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<CompetitionLeaderboardResponse> {
    return this.tournamentsService.getTournamentRoundStandings(
      user.id,
      id,
      roundId,
      page ? Number(page) : 1,
      pageSize ? Number(pageSize) : 25,
    );
  }
}
