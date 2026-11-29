import {
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  type PlatformAccountSummary,
  type PlatformIntegrationStatusResponse,
} from '@codecrush/shared';
import type { PlatformAccount } from '@prisma/client';

export function buildEmptyPlatformAccountSummary(platform: Platform): PlatformAccountSummary {
  return {
    id: null,
    platform,
    platformUsername: null,
    normalizedUsername: null,
    connectionStatus: PlatformConnectionStatus.NOT_CONNECTED,
    profileUrl: null,
    displayName: null,
    avatarUrl: null,
    currentRating: null,
    maximumRating: null,
    currentRank: null,
    maximumRank: null,
    lastOnlineAt: null,
    lastProfileSyncAt: null,
    lastSyncStatus: PlatformSyncStatus.NEVER_SYNCED,
    lastSuccessfulApiAt: null,
    lastFailedApiAt: null,
    lastErrorCategory: null,
    lastErrorMessage: null,
    contestCount: 0,
  };
}

export function mapPlatformAccountToSummary(
  row: PlatformAccount | null | undefined,
  platform: Platform,
  contestCount = 0,
): PlatformAccountSummary {
  if (!row) {
    return buildEmptyPlatformAccountSummary(platform);
  }

  const isDisconnected = row.connectionStatus === PlatformConnectionStatus.DISCONNECTED;

  return {
    id: row.id,
    platform: row.platform as Platform,
    platformUsername: isDisconnected || !row.platformUsername ? null : row.platformUsername,
    normalizedUsername: isDisconnected || !row.normalizedUsername ? null : row.normalizedUsername,
    connectionStatus: row.connectionStatus as PlatformConnectionStatus,
    profileUrl: isDisconnected || !row.profileUrl ? null : row.profileUrl,
    displayName: isDisconnected ? null : row.displayName,
    avatarUrl: isDisconnected ? null : row.avatarUrl,
    currentRating: isDisconnected ? null : row.currentRating,
    maximumRating: isDisconnected ? null : row.maximumRating,
    currentRank: isDisconnected ? null : row.currentRank,
    maximumRank: isDisconnected ? null : row.maximumRank,
    lastOnlineAt: isDisconnected || !row.lastOnlineAt ? null : row.lastOnlineAt.toISOString(),
    lastProfileSyncAt: row.lastProfileSyncAt ? row.lastProfileSyncAt.toISOString() : null,
    lastSyncStatus: row.lastSyncStatus as PlatformSyncStatus,
    lastSuccessfulApiAt: row.lastSuccessfulApiAt ? row.lastSuccessfulApiAt.toISOString() : null,
    lastFailedApiAt: row.lastFailedApiAt ? row.lastFailedApiAt.toISOString() : null,
    lastErrorCategory: row.lastErrorCategory,
    lastErrorMessage: row.lastErrorMessage,
    contestCount: isDisconnected ? 0 : contestCount,
  };
}

export function mapAccountSummaryToStatus(
  summary: PlatformAccountSummary,
): PlatformIntegrationStatusResponse {
  return {
    platform: summary.platform,
    connectionStatus: summary.connectionStatus,
    platformUsername: summary.platformUsername,
    lastSyncStatus: summary.lastSyncStatus,
    lastProfileSyncAt: summary.lastProfileSyncAt,
    lastSuccessfulApiAt: summary.lastSuccessfulApiAt,
    lastFailedApiAt: summary.lastFailedApiAt,
    lastErrorCategory: summary.lastErrorCategory,
    lastErrorMessage: summary.lastErrorMessage,
  };
}
