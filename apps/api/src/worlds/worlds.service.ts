import { Inject, Injectable } from '@nestjs/common';
import type { World, WorldTheme } from '@codecrush/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class WorldsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findAll(): Promise<World[]> {
    const rows = await this.prisma.world.findMany({
      orderBy: { startLevel: 'asc' },
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      theme: row.theme as WorldTheme,
      startLevel: row.startLevel,
      endLevel: row.endLevel,
      subtitle: row.subtitle ?? undefined,
      badgeLabel: row.badgeLabel ?? undefined,
    }));
  }
}
