import { Controller, Get, Inject, Param, ParseIntPipe, Query } from '@nestjs/common';
import type { Level } from '@codecrush/shared';
import { LevelsService } from './levels.service';

@Controller({
  path: 'levels',
  version: '1',
})
export class LevelsController {
  constructor(@Inject(LevelsService) private readonly levelsService: LevelsService) {}

  @Get()
  findAll(@Query('worldId') worldId?: string): Promise<Level[]> {
    return this.levelsService.findAll(worldId);
  }

  @Get(':levelNumber')
  findOne(@Param('levelNumber', ParseIntPipe) levelNumber: number): Promise<Level> {
    return this.levelsService.findByLevelNumber(levelNumber);
  }
}
