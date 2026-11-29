import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Platform as PrismaPlatform,
  PlatformConnectionStatus as PrismaConnectionStatus,
  PlatformSyncStatus as PrismaSyncStatus,
  type CodeforcesProfileCache,
  type Prisma,
} from '@prisma/client';
import {
  Platform,
  PlatformConnectionStatus,
  buildPlatformProfileUrl,
  normalizePlatformUsername,
  validateCodeforcesHandle,
  type CodeforcesRatingHistoryResponse,
  type CodeforcesRatingPoint,
  type PlatformAccountSummary,
} from '@codecrush/shared';
import type { AppEnv } from '../../../config/env.validation';
import { PrismaService } from '../../../prisma/prisma.service';
import { mapPlatformAccountToSummary } from '../../platforms.mapper';
import type { PlatformAdapter } from '../platform-adapter.interface';
import { CodeforcesClient, CodeforcesClientError } from './codeforces.client';
import {
  mapCodeforcesRatingHistory,
  mapCodeforcesUser,
  type MappedCodeforcesProfile,
} from './codeforces.mapper';

@Injectable()
export class CodeforcesAdapter implements PlatformAdapter {
  readonly platform = Platform.CODEFORCES;
  readonly capabilities = {
    publicProfileSync: true,
    ratingHistory: true,
    futureSubmissionTracking: true,
  } as const;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
    @Inject(CodeforcesClient) private readonly client: CodeforcesClient,
  ) {}

  normalizeUsername(rawUsername: string): string {
    return normalizePlatformUsername(Platform.CODEFORCES, rawUsername);
  }

  validateUsername(rawUsername: string): string | null {
    return validateCodeforcesHandle(rawUsername);
  }

  buildProfileUrl(username: string): string {
    return buildPlatformProfileUrl(Platform.CODEFORCES, username);
  }

  async associateAccount(userId: string, rawHandle: string): Promise<PlatformAccountSummary> {
    const validationErr = this.validateUsername(rawHandle);
    if (validationErr) {
      throw new BadRequestException(validationErr);
    }

    const trimmed = rawHandle.trim();
    const normalized = this.normalizeUsername(trimmed);
    const existing = await this.prisma.platformAccount.findUnique({
      where: { userId_platform: { userId, platform: PrismaPlatform.CODEFORCES } },
    });

    const resolved = await this.fetchOrGetCachedProfileAndRating(
      trimmed,
      normalized,
      false,
      userId,
    );

    const now = new Date();
    const account = await this.prisma.platformAccount.upsert({
      where: { userId_platform: { userId, platform: PrismaPlatform.CODEFORCES } },
      create: {
        userId,
        platform: PrismaPlatform.CODEFORCES,
        platformUsername: resolved.profile.handle,
        normalizedUsername: resolved.profile.normalizedHandle,
        // Handle lookup confirms existence only, never ownership.
        connectionStatus: PrismaConnectionStatus.LINKED_UNVERIFIED,
        profileUrl: this.buildProfileUrl(resolved.profile.handle),
        displayName: resolved.profile.displayName,
        avatarUrl: resolved.profile.avatarUrl,
        currentRating: resolved.profile.currentRating,
        maximumRating: resolved.profile.maximumRating,
        currentRank: resolved.profile.currentRank,
        maximumRank: resolved.profile.maximumRank,
        lastOnlineAt: resolved.profile.lastOnlineAt,
        lastProfileSyncAt: resolved.fetchedAt,
        lastSyncStatus: PrismaSyncStatus.SUCCESS,
        lastSuccessfulApiAt: resolved.fetchedAt,
        lastFailedApiAt: existing?.lastFailedApiAt ?? null,
        lastErrorCategory: null,
        lastErrorMessage: null,
      },
      update: {
        platformUsername: resolved.profile.handle,
        normalizedUsername: resolved.profile.normalizedHandle,
        // Changing or re-linking a handle resets ownership verification cleanly.
        connectionStatus: PrismaConnectionStatus.LINKED_UNVERIFIED,
        profileUrl: this.buildProfileUrl(resolved.profile.handle),
        displayName: resolved.profile.displayName,
        avatarUrl: resolved.profile.avatarUrl,
        currentRating: resolved.profile.currentRating,
        maximumRating: resolved.profile.maximumRating,
        currentRank: resolved.profile.currentRank,
        maximumRank: resolved.profile.maximumRank,
        lastOnlineAt: resolved.profile.lastOnlineAt,
        lastProfileSyncAt: resolved.fetchedAt,
        lastSyncStatus: PrismaSyncStatus.SUCCESS,
        lastSuccessfulApiAt: now,
        lastErrorCategory: null,
        lastErrorMessage: null,
        lastProcessedSubmissionId: null,
        lastSubmissionSyncAt: null,
        verifiedAt: null,
      },
    });

    return mapPlatformAccountToSummary(account, Platform.CODEFORCES, resolved.history.length);
  }

  async syncAccount(userId: string): Promise<PlatformAccountSummary> {
    const existing = await this.prisma.platformAccount.findUnique({
      where: { userId_platform: { userId, platform: PrismaPlatform.CODEFORCES } },
    });

    if (
      !existing ||
      existing.connectionStatus === PrismaConnectionStatus.DISCONNECTED ||
      !existing.platformUsername
    ) {
      throw new NotFoundException('No active Codeforces account is linked to your profile.');
    }

    const resolved = await this.fetchOrGetCachedProfileAndRating(
      existing.platformUsername,
      existing.normalizedUsername,
      true,
      userId,
    );

    const updated = await this.prisma.platformAccount.update({
      where: { id: existing.id },
      data: {
        platformUsername: resolved.profile.handle,
        normalizedUsername: resolved.profile.normalizedHandle,
        profileUrl: this.buildProfileUrl(resolved.profile.handle),
        displayName: resolved.profile.displayName,
        avatarUrl: resolved.profile.avatarUrl,
        currentRating: resolved.profile.currentRating,
        maximumRating: resolved.profile.maximumRating,
        currentRank: resolved.profile.currentRank,
        maximumRank: resolved.profile.maximumRank,
        lastOnlineAt: resolved.profile.lastOnlineAt,
        lastProfileSyncAt: resolved.fetchedAt,
        lastSyncStatus: PrismaSyncStatus.SUCCESS,
        lastSuccessfulApiAt: resolved.fetchedAt,
        lastErrorCategory: null,
        lastErrorMessage: null,
      },
    });

    return mapPlatformAccountToSummary(updated, Platform.CODEFORCES, resolved.history.length);
  }

  async getRatingHistory(userId: string): Promise<CodeforcesRatingHistoryResponse> {
    const account = await this.prisma.platformAccount.findUnique({
      where: { userId_platform: { userId, platform: PrismaPlatform.CODEFORCES } },
    });

    if (
      !account ||
      account.connectionStatus === PrismaConnectionStatus.DISCONNECTED ||
      !account.platformUsername
    ) {
      return {
        handle: null,
        connectionStatus:
          (account?.connectionStatus as PlatformConnectionStatus) ??
          PlatformConnectionStatus.NOT_CONNECTED,
        contestCount: 0,
        currentRating: null,
        maximumRating: null,
        currentRank: null,
        maximumRank: null,
        lastProfileSyncAt: null,
        cached: false,
        history: [],
      };
    }

    const cache = await this.prisma.codeforcesProfileCache.findUnique({
      where: { normalizedHandle: account.normalizedUsername },
    });
    const now = Date.now();
    const ratingValid =
      cache &&
      !cache.isInvalidHandle &&
      cache.ratingExpiresAt &&
      cache.ratingExpiresAt.getTime() > now &&
      Array.isArray(cache.ratingHistoryJson);

    if (ratingValid) {
      const history = cache.ratingHistoryJson as unknown as CodeforcesRatingPoint[];
      return {
        handle: account.platformUsername,
        connectionStatus: account.connectionStatus as PlatformConnectionStatus,
        contestCount: history.length,
        currentRating: account.currentRating,
        maximumRating: account.maximumRating,
        currentRank: account.currentRank,
        maximumRank: account.maximumRank,
        lastProfileSyncAt:
          account.lastProfileSyncAt?.toISOString() ?? cache.fetchedAt.toISOString(),
        cached: true,
        history,
      };
    }

    const resolved = await this.fetchOrGetCachedProfileAndRating(
      account.platformUsername,
      account.normalizedUsername,
      false,
      userId,
    );

    return {
      handle: resolved.profile.handle,
      connectionStatus: account.connectionStatus as PlatformConnectionStatus,
      contestCount: resolved.history.length,
      currentRating: resolved.profile.currentRating,
      maximumRating: resolved.profile.maximumRating,
      currentRank: resolved.profile.currentRank,
      maximumRank: resolved.profile.maximumRank,
      lastProfileSyncAt: resolved.fetchedAt.toISOString(),
      cached: resolved.fromCache,
      history: resolved.history,
    };
  }

  private async fetchOrGetCachedProfileAndRating(
    handle: string,
    normalizedHandle: string,
    forceRefresh: boolean,
    userId: string,
  ): Promise<{
    profile: MappedCodeforcesProfile;
    history: CodeforcesRatingPoint[];
    fetchedAt: Date;
    fromCache: boolean;
  }> {
    const existingCache = await this.prisma.codeforcesProfileCache.findUnique({
      where: { normalizedHandle },
    });

    const nowMs = Date.now();

    if (!forceRefresh && existingCache) {
      if (
        existingCache.isInvalidHandle &&
        existingCache.negativeExpiresAt &&
        existingCache.negativeExpiresAt.getTime() > nowMs
      ) {
        await this.recordFailureOnExistingAccount(
          userId,
          'INVALID_HANDLE',
          `Codeforces handle "${handle}" was not found (cached).`,
        );
        throw new BadRequestException(`Codeforces handle "${handle}" does not exist.`);
      }

      if (
        !existingCache.isInvalidHandle &&
        existingCache.profileExpiresAt.getTime() > nowMs &&
        existingCache.ratingExpiresAt &&
        existingCache.ratingExpiresAt.getTime() > nowMs
      ) {
        const cachedHistory = Array.isArray(existingCache.ratingHistoryJson)
          ? (existingCache.ratingHistoryJson as unknown as CodeforcesRatingPoint[])
          : [];
        return {
          profile: {
            handle: existingCache.handle,
            normalizedHandle: existingCache.normalizedHandle,
            displayName: existingCache.displayName,
            avatarUrl: existingCache.avatarUrl,
            currentRating: existingCache.currentRating,
            maximumRating: existingCache.maximumRating,
            currentRank: existingCache.currentRank,
            maximumRank: existingCache.maximumRank,
            lastOnlineAt: existingCache.lastOnlineAt,
          },
          history: cachedHistory,
          fetchedAt: existingCache.fetchedAt,
          fromCache: true,
        };
      }
    }

    try {
      const apiUser = await this.client.getUserInfo(handle);
      const profile = mapCodeforcesUser(apiUser);
      const ratingChanges = await this.client.getUserRating(profile.handle);
      const history = mapCodeforcesRatingHistory(ratingChanges);

      const now = new Date();
      const profileTtlMs = this.config.get('CODEFORCES_PROFILE_CACHE_TTL_MS', { infer: true });
      const ratingTtlMs = this.config.get('CODEFORCES_RATING_CACHE_TTL_MS', { infer: true });

      const cached = await this.prisma.codeforcesProfileCache.upsert({
        where: { normalizedHandle: profile.normalizedHandle },
        create: {
          normalizedHandle: profile.normalizedHandle,
          handle: profile.handle,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
          currentRating: profile.currentRating,
          maximumRating: profile.maximumRating,
          currentRank: profile.currentRank,
          maximumRank: profile.maximumRank,
          lastOnlineAt: profile.lastOnlineAt,
          contestCount: history.length,
          ratingHistoryJson: history as unknown as Prisma.InputJsonValue,
          isInvalidHandle: false,
          lastErrorCategory: null,
          fetchedAt: now,
          profileExpiresAt: new Date(now.getTime() + profileTtlMs),
          ratingExpiresAt: new Date(now.getTime() + ratingTtlMs),
          negativeExpiresAt: null,
        },
        update: {
          handle: profile.handle,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
          currentRating: profile.currentRating,
          maximumRating: profile.maximumRating,
          currentRank: profile.currentRank,
          maximumRank: profile.maximumRank,
          lastOnlineAt: profile.lastOnlineAt,
          contestCount: history.length,
          ratingHistoryJson: history as unknown as Prisma.InputJsonValue,
          isInvalidHandle: false,
          lastErrorCategory: null,
          fetchedAt: now,
          profileExpiresAt: new Date(now.getTime() + profileTtlMs),
          ratingExpiresAt: new Date(now.getTime() + ratingTtlMs),
          negativeExpiresAt: null,
        },
      });

      return {
        profile,
        history,
        fetchedAt: cached.fetchedAt,
        fromCache: false,
      };
    } catch (error) {
      await this.handleCodeforcesFailure(error, handle, normalizedHandle, userId, existingCache);
      throw error;
    }
  }

  private async handleCodeforcesFailure(
    error: unknown,
    handle: string,
    normalizedHandle: string,
    userId: string,
    existingCache: CodeforcesProfileCache | null,
  ): Promise<never> {
    if (error instanceof CodeforcesClientError) {
      const now = new Date();
      if (error.category === 'INVALID_HANDLE') {
        const negativeTtlMs = this.config.get('CODEFORCES_NEGATIVE_CACHE_TTL_MS', { infer: true });
        await this.prisma.codeforcesProfileCache.upsert({
          where: { normalizedHandle },
          create: {
            normalizedHandle,
            handle,
            contestCount: 0,
            isInvalidHandle: true,
            lastErrorCategory: error.category,
            fetchedAt: now,
            profileExpiresAt: now,
            negativeExpiresAt: new Date(now.getTime() + negativeTtlMs),
          },
          update: {
            isInvalidHandle: true,
            lastErrorCategory: error.category,
            fetchedAt: now,
            negativeExpiresAt: new Date(now.getTime() + negativeTtlMs),
          },
        });
        await this.recordFailureOnExistingAccount(
          userId,
          error.category,
          error.message,
          existingCache ? undefined : undefined,
        );
        throw new BadRequestException(`Codeforces handle "${handle}" does not exist.`);
      }

      await this.recordFailureOnExistingAccount(userId, error.category, error.message);

      if (error.category === 'RATE_LIMITED') {
        throw new HttpException(error.message, HttpStatus.TOO_MANY_REQUESTS);
      }
      if (error.category === 'TIMEOUT') {
        throw new HttpException(error.message, HttpStatus.GATEWAY_TIMEOUT);
      }
      throw new ServiceUnavailableException(error.message);
    }

    await this.recordFailureOnExistingAccount(
      userId,
      'UPSTREAM_UNAVAILABLE',
      'Unable to query Codeforces API.',
    );
    throw new ServiceUnavailableException('Unable to query Codeforces API.');
  }

  private async recordFailureOnExistingAccount(
    userId: string,
    category: string,
    message: string,
    connectionOverride?: PrismaConnectionStatus,
  ): Promise<void> {
    const existing = await this.prisma.platformAccount.findUnique({
      where: { userId_platform: { userId, platform: PrismaPlatform.CODEFORCES } },
    });
    if (!existing) return;

    const syncStatus =
      category === 'INVALID_HANDLE'
        ? PrismaSyncStatus.INVALID_HANDLE
        : category === 'RATE_LIMITED'
          ? PrismaSyncStatus.RATE_LIMITED
          : PrismaSyncStatus.FAILED;

    const nextConnectionStatus =
      connectionOverride ??
      (category === 'INVALID_HANDLE' &&
      existing.connectionStatus !== PrismaConnectionStatus.DISCONNECTED
        ? PrismaConnectionStatus.NEEDS_RECONNECT
        : existing.connectionStatus);

    await this.prisma.platformAccount.update({
      where: { id: existing.id },
      data: {
        lastFailedApiAt: new Date(),
        lastSyncStatus: syncStatus,
        lastErrorCategory: category,
        lastErrorMessage: message,
        connectionStatus: nextConnectionStatus,
      },
    });
  }
}
