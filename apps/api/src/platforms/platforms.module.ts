import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CodeforcesRateLimiterService } from './adapters/codeforces/codeforces-rate-limiter.service';
import { CodeforcesAdapter } from './adapters/codeforces/codeforces.adapter';
import { CodeforcesClient } from './adapters/codeforces/codeforces.client';
import { LeetCodeAdapter } from './adapters/leetcode/leetcode.adapter';
import { LeetCodeClient } from './adapters/leetcode/leetcode.client';
import { PlatformRegistry } from './adapters/platform-registry';
import { PlatformsController } from './platforms.controller';
import { PlatformsService } from './platforms.service';

@Module({
  imports: [AuthModule],
  controllers: [PlatformsController],
  providers: [
    CodeforcesRateLimiterService,
    CodeforcesClient,
    CodeforcesAdapter,
    LeetCodeClient,
    LeetCodeAdapter,
    PlatformRegistry,
    PlatformsService,
  ],
  exports: [
    PlatformsService,
    PlatformRegistry,
    CodeforcesClient,
    CodeforcesRateLimiterService,
    LeetCodeClient,
  ],
})
export class PlatformsModule {}
