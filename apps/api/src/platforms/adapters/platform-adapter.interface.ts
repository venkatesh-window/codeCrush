import type {
  CodeforcesRatingHistoryResponse,
  Platform,
  PlatformAccountSummary,
} from '@codecrush/shared';

export interface PlatformAdapterCapabilities {
  publicProfileSync: boolean;
  ratingHistory: boolean;
  futureSubmissionTracking: boolean;
}

export interface PlatformAdapter {
  readonly platform: Platform;
  readonly capabilities: PlatformAdapterCapabilities;
  normalizeUsername(rawUsername: string): string;
  validateUsername(rawUsername: string): string | null;
  buildProfileUrl(username: string): string;
  associateAccount(userId: string, rawUsername: string): Promise<PlatformAccountSummary>;
  syncAccount?(userId: string): Promise<PlatformAccountSummary>;
  getRatingHistory?(userId: string): Promise<CodeforcesRatingHistoryResponse>;
}
