import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  Platform as PrismaPlatform,
  PlatformConnectionStatus as PrismaConnectionStatus,
  PlatformSyncStatus as PrismaSyncStatus,
} from '@prisma/client';
import {
  Platform,
  buildPlatformProfileUrl,
  normalizePlatformUsername,
  validateLeetCodeUsername,
  type PlatformAccountSummary,
} from '@codecrush/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { mapPlatformAccountToSummary } from '../../platforms.mapper';
import type { PlatformAdapter } from '../platform-adapter.interface';

/**
 * LeetCode integration intentionally stores only verified-format public username links
 * without scraping pages, cookies, passwords, or unsupported private GraphQL endpoints.
 * Ownership confirmation transitions in Phase 5 via the Chrome extension bridge.
 */
@Injectable()
export class LeetCodeAdapter implements PlatformAdapter {
  readonly platform = Platform.LEETCODE;
  readonly capabilities = {
    publicProfileSync: false,
    ratingHistory: false,
    futureSubmissionTracking: true,
  } as const;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  normalizeUsername(rawUsername: string): string {
    return normalizePlatformUsername(Platform.LEETCODE, rawUsername);
  }

  validateUsername(rawUsername: string): string | null {
    return validateLeetCodeUsername(rawUsername);
  }

  buildProfileUrl(username: string): string {
    return buildPlatformProfileUrl(Platform.LEETCODE, username);
  }

  async associateAccount(userId: string, rawUsername: string): Promise<PlatformAccountSummary> {
    const validationErr = this.validateUsername(rawUsername);
    if (validationErr) {
      throw new BadRequestException(validationErr);
    }

    const trimmed = rawUsername.trim();
    const normalized = this.normalizeUsername(trimmed);
    const profileUrl = this.buildProfileUrl(trimmed);

    const saved = await this.prisma.platformAccount.upsert({
      where: { userId_platform: { userId, platform: PrismaPlatform.LEETCODE } },
      create: {
        userId,
        platform: PrismaPlatform.LEETCODE,
        platformUsername: trimmed,
        normalizedUsername: normalized,
        connectionStatus: PrismaConnectionStatus.LINKED_UNVERIFIED,
        profileUrl,
        lastSyncStatus: PrismaSyncStatus.NEVER_SYNCED,
        lastErrorCategory: null,
        lastErrorMessage: null,
      },
      update: {
        platformUsername: trimmed,
        normalizedUsername: normalized,
        // Changing or updating username resets verification pending state cleanly.
        connectionStatus: PrismaConnectionStatus.LINKED_UNVERIFIED,
        profileUrl,
        lastErrorCategory: null,
        lastErrorMessage: null,
      },
    });

    return mapPlatformAccountToSummary(saved, Platform.LEETCODE, 0);
  }
}
