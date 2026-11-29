import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Platform } from '@codecrush/shared';
import { CodeforcesAdapter } from './codeforces/codeforces.adapter';
import { LeetCodeAdapter } from './leetcode/leetcode.adapter';
import type { PlatformAdapter } from './platform-adapter.interface';

@Injectable()
export class PlatformRegistry {
  private readonly adapters: Map<Platform, PlatformAdapter>;

  constructor(
    @Inject(LeetCodeAdapter) leetcodeAdapter: LeetCodeAdapter,
    @Inject(CodeforcesAdapter) codeforcesAdapter: CodeforcesAdapter,
  ) {
    this.adapters = new Map<Platform, PlatformAdapter>([
      [Platform.LEETCODE, leetcodeAdapter],
      [Platform.CODEFORCES, codeforcesAdapter],
    ]);
  }

  getAdapter(platform: Platform): PlatformAdapter {
    const adapter = this.adapters.get(platform);
    if (!adapter) {
      throw new BadRequestException(`Unsupported platform "${platform}".`);
    }
    return adapter;
  }

  listSupportedPlatforms(): Platform[] {
    return [...this.adapters.keys()];
  }
}
