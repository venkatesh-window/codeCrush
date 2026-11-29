import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import type { Difficulty, Platform } from '@prisma/client';
import type { CatalogProblem, PaginatedResponse } from '@codecrush/shared';
import { ProblemsService } from './problems.service';

@Controller({
  path: 'problems',
  version: '1',
})
export class ProblemsController {
  constructor(@Inject(ProblemsService) private readonly problemsService: ProblemsService) {}

  @Get()
  listActive(
    @Query('search') search?: string,
    @Query('platform') platform?: Platform,
    @Query('difficulty') difficulty?: Difficulty,
    @Query('topic') topic?: string,
    @Query('sortBy') sortBy?: 'createdAt' | 'title' | 'difficulty' | 'platformRating' | 'platform',
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PaginatedResponse<CatalogProblem>> {
    return this.problemsService.listPublicProblems({
      search,
      platform,
      difficulty,
      topic,
      sortBy,
      sortOrder,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<CatalogProblem> {
    return this.problemsService.getPublicProblemById(id);
  }
}
