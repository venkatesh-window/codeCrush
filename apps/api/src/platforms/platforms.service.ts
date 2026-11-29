import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  Platform as PrismaPlatform,
  PlatformConnectionStatus as PrismaConnectionStatus,
} from '@prisma/client';
import {
  Platform,
  PlatformConnectionStatus,
  PlatformParamSchema,
  type CodeforcesRatingHistoryResponse,
  type PlatformAccountSummary,
  type PlatformAccountsResponse,
  type PlatformIntegrationStatusResponse,
} from '@codecrush/shared';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformRegistry } from './adapters/platform-registry';
import {
  buildEmptyPlatformAccountSummary,
  mapAccountSummaryToStatus,
  mapPlatformAccountToSummary,
} from './platforms.mapper';

@Injectable()
export class PlatformsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PlatformRegistry) private readonly registry: PlatformRegistry,
  ) {}

  parsePlatformParam(rawPlatform: string): Platform {
    const parsed = PlatformParamSchema.safeParse(rawPlatform);
    if (!parsed.success) {
      throw new BadRequestException(
        `Unsupported platform "${rawPlatform}". Supported platforms are LEETCODE and CODEFORCES.`,
      );
    }
    return parsed.data;
  }

  async listUserAccounts(userId: string): Promise<PlatformAccountsResponse> {
    const rows = await this.prisma.platformAccount.findMany({
      where: { userId },
    });

    const cfRow = rows.find((r) => r.platform === PrismaPlatform.CODEFORCES);
    let cfContestCount = 0;
    if (
      cfRow &&
      cfRow.connectionStatus !== PrismaConnectionStatus.DISCONNECTED &&
      cfRow.normalizedUsername
    ) {
      const cfCache = await this.prisma.codeforcesProfileCache.findUnique({
        where: { normalizedHandle: cfRow.normalizedUsername },
        select: { contestCount: true, isInvalidHandle: true },
      });
      if (cfCache && !cfCache.isInvalidHandle) {
        cfContestCount = cfCache.contestCount;
      }
    }

    const leetcode = mapPlatformAccountToSummary(
      rows.find((r) => r.platform === PrismaPlatform.LEETCODE),
      Platform.LEETCODE,
      0,
    );
    const codeforces = mapPlatformAccountToSummary(cfRow, Platform.CODEFORCES, cfContestCount);

    return {
      accounts: [leetcode, codeforces],
      leetcode,
      codeforces,
    };
  }

  connectLeetCode(userId: string, username: string): Promise<PlatformAccountSummary> {
    return this.registry.getAdapter(Platform.LEETCODE).associateAccount(userId, username);
  }

  connectCodeforces(userId: string, handle: string): Promise<PlatformAccountSummary> {
    return this.registry.getAdapter(Platform.CODEFORCES).associateAccount(userId, handle);
  }

  syncCodeforces(userId: string): Promise<PlatformAccountSummary> {
    const adapter = this.registry.getAdapter(Platform.CODEFORCES);
    if (!adapter.syncAccount) {
      throw new BadRequestException('Codeforces sync adapter is unavailable.');
    }
    return adapter.syncAccount(userId);
  }

  getCodeforcesRatingHistory(userId: string): Promise<CodeforcesRatingHistoryResponse> {
    const adapter = this.registry.getAdapter(Platform.CODEFORCES);
    if (!adapter.getRatingHistory) {
      throw new BadRequestException('Codeforces rating adapter is unavailable.');
    }
    return adapter.getRatingHistory(userId);
  }

  async getPlatformStatus(
    userId: string,
    rawPlatform: string,
  ): Promise<PlatformIntegrationStatusResponse> {
    const platform = this.parsePlatformParam(rawPlatform);
    const row = await this.prisma.platformAccount.findUnique({
      where: {
        userId_platform: {
          userId,
          platform: platform as PrismaPlatform,
        },
      },
    });
    const summary = mapPlatformAccountToSummary(row, platform, 0);
    return mapAccountSummaryToStatus(summary);
  }

  async disconnectPlatform(userId: string, rawPlatform: string): Promise<PlatformAccountSummary> {
    const platform = this.parsePlatformParam(rawPlatform);
    const existing = await this.prisma.platformAccount.findUnique({
      where: {
        userId_platform: {
          userId,
          platform: platform as PrismaPlatform,
        },
      },
    });

    if (!existing) {
      return {
        ...buildEmptyPlatformAccountSummary(platform),
        connectionStatus: PlatformConnectionStatus.DISCONNECTED,
      };
    }

    // Disconnecting clears linked credentials/metadata cleanly while leaving all
    // UserLevelProgress and UserProblemCompletion history untouched.
    const updated = await this.prisma.platformAccount.update({
      where: { id: existing.id },
      data: {
        platformUsername: '',
        normalizedUsername: '',
        connectionStatus: PrismaConnectionStatus.DISCONNECTED,
        profileUrl: '',
        displayName: null,
        avatarUrl: null,
        currentRating: null,
        maximumRating: null,
        currentRank: null,
        maximumRank: null,
        lastOnlineAt: null,
        lastProcessedSubmissionId: null,
        lastSubmissionSyncAt: null,
        verifiedAt: null,
      },
    });

    return mapPlatformAccountToSummary(updated, platform, 0);
  }
}
