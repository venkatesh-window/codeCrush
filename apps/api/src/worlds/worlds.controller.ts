import { Controller, Get, Inject } from '@nestjs/common';
import type { World } from '@codecrush/shared';
import { WorldsService } from './worlds.service';

@Controller({
  path: 'worlds',
  version: '1',
})
export class WorldsController {
  constructor(@Inject(WorldsService) private readonly worldsService: WorldsService) {}

  @Get()
  findAll(): Promise<World[]> {
    return this.worldsService.findAll();
  }
}
