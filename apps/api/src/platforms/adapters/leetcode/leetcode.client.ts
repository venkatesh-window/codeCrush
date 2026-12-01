import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../../config/env.validation';

export type LeetCodeErrorCategory =
  | 'INVALID_HANDLE'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'UPSTREAM_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'MALFORMED_RESPONSE';

export class LeetCodeClientError extends Error {
  readonly category: LeetCodeErrorCategory;
  readonly httpStatus: number;
  readonly retryable: boolean;

  constructor(
    category: LeetCodeErrorCategory,
    message: string,
    httpStatus = 503,
    retryable = false,
  ) {
    super(message);
    this.name = 'LeetCodeClientError';
    this.category = category;
    this.httpStatus = httpStatus;
    this.retryable = retryable;
  }
}

export interface LeetCodeUserProfile {
  username: string;
  realName: string | null;
  avatarUrl: string | null;
  ranking: number | null;
}

export interface LeetCodeAcceptedSubmission {
  id: string;
  title: string;
  titleSlug: string;
  timestampSeconds: number;
}

export interface LeetCodeRecentAcceptedResult {
  profile: LeetCodeUserProfile;
  submissions: LeetCodeAcceptedSubmission[];
}

interface LeetCodeGraphqlPayload {
  data?: {
    matchedUser?: {
      username?: string;
      profile?: {
        realName?: string | null;
        userAvatar?: string | null;
        ranking?: number | null;
      } | null;
    } | null;
    recentAcSubmissionList?: Array<{
      id?: string | number;
      title?: string;
      titleSlug?: string;
      timestamp?: string | number;
    }> | null;
  };
  errors?: Array<{ message?: string }>;
}

const RECENT_ACCEPTED_QUERY = `
  query getRecentAcceptedSubmissions($username: String!, $limit: Int!) {
    matchedUser(username: $username) {
      username
      profile {
        realName
        userAvatar
        ranking
      }
    }
    recentAcSubmissionList(username: $username, limit: $limit) {
      id
      title
      titleSlug
      timestamp
    }
  }
`;

const CSRF_CACHE_TTL_MS = 15 * 60 * 1000;
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) CodeCrush/1.0 Safari/537.36';

function extractCsrfCookie(headers?: Headers | null): string | null {
  if (!headers) return null;
  const withGetSetCookie = headers as Headers & { getSetCookie?: () => string[] };
  const cookieList =
    typeof withGetSetCookie.getSetCookie === 'function'
      ? withGetSetCookie.getSetCookie()
      : [headers.get('set-cookie') ?? ''];
  for (const rawCookie of cookieList) {
    const match = rawCookie.match(/csrftoken=([^;\s,]+)/i);
    if (match?.[1]) {
      return match[1];
    }
  }
  return null;
}

function normalizeSafeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore non-URL avatar strings from upstream profiles.
  }
  return null;
}

@Injectable()
export class LeetCodeClient {
  private readonly logger = new Logger(LeetCodeClient.name);
  private nextSlotAvailableAtMs = 0;
  private cachedCsrf: { token: string; expiresAtMs: number } | null = null;

  constructor(@Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>) {}

  async getUserRecentAccepted(
    username: string,
    limit?: number,
  ): Promise<LeetCodeRecentAcceptedResult> {
    const trimmedHandle = username.trim();
    const configuredLimit = this.config.get('LEETCODE_SUBMISSION_LIMIT', { infer: true });
    const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit ?? configuredLimit)));
    const endpoint = this.config.get('LEETCODE_GRAPHQL_URL', { infer: true });

    let response = await this.executeGraphqlRequest(endpoint, trimmedHandle, safeLimit, false);
    if (response.status === 403 || response.status === 499) {
      // Refresh cached CSRF cookie once when LeetCode rotates tokens or rejects stale headers.
      this.cachedCsrf = null;
      response = await this.executeGraphqlRequest(endpoint, trimmedHandle, safeLimit, true);
    }

    if (response.status === 429) {
      throw new LeetCodeClientError(
        'RATE_LIMITED',
        'LeetCode public API rate limit reached. Retry shortly or use Confirm Solved.',
        429,
        true,
      );
    }

    if (response.status === 403 || response.status === 499 || response.status >= 500) {
      throw new LeetCodeClientError(
        'UPSTREAM_UNAVAILABLE',
        `LeetCode verification service is temporarily unavailable (HTTP ${response.status}). You can use Confirm Solved in the level dialog instead.`,
        503,
        true,
      );
    }

    let payload: LeetCodeGraphqlPayload | null = null;
    try {
      payload = (await response.json()) as LeetCodeGraphqlPayload;
    } catch {
      throw new LeetCodeClientError(
        'MALFORMED_RESPONSE',
        `LeetCode API returned an unexpected HTTP ${response.status} response.`,
        503,
        true,
      );
    }

    if (!response.ok && (!payload || (!payload.data && payload.errors?.length))) {
      const upstreamMsg = payload?.errors?.[0]?.message || `HTTP ${response.status}`;
      throw new LeetCodeClientError(
        'UPSTREAM_UNAVAILABLE',
        `LeetCode GraphQL query failed: ${upstreamMsg}`,
        503,
        true,
      );
    }

    const matchedUser = payload?.data?.matchedUser;
    if (matchedUser === null) {
      throw new LeetCodeClientError(
        'INVALID_HANDLE',
        `LeetCode username "${trimmedHandle}" was not found.`,
        400,
        false,
      );
    }

    if (!matchedUser || typeof matchedUser.username !== 'string') {
      const errMsg = payload?.errors?.[0]?.message;
      if (errMsg && /not found|does not exist/i.test(errMsg)) {
        throw new LeetCodeClientError(
          'INVALID_HANDLE',
          `LeetCode username "${trimmedHandle}" was not found.`,
          400,
          false,
        );
      }
      throw new LeetCodeClientError(
        'MALFORMED_RESPONSE',
        errMsg || 'Malformed response returned by LeetCode API.',
        503,
        true,
      );
    }

    const rawSubmissions = Array.isArray(payload.data?.recentAcSubmissionList)
      ? payload.data.recentAcSubmissionList
      : [];

    const submissions: LeetCodeAcceptedSubmission[] = [];
    for (const entry of rawSubmissions) {
      if (!entry || typeof entry !== 'object') continue;
      const id = entry.id !== undefined && entry.id !== null ? String(entry.id).trim() : '';
      const titleSlug =
        typeof entry.titleSlug === 'string' ? entry.titleSlug.trim().toLowerCase() : '';
      const timestampSeconds = Number(entry.timestamp);
      if (!id || !titleSlug || !Number.isFinite(timestampSeconds) || timestampSeconds <= 0) {
        continue;
      }

      submissions.push({
        id,
        title:
          typeof entry.title === 'string' && entry.title.trim() ? entry.title.trim() : titleSlug,
        titleSlug,
        timestampSeconds: Math.trunc(timestampSeconds),
      });
    }

    const rankingRaw = matchedUser.profile?.ranking;
    const profile: LeetCodeUserProfile = {
      username: matchedUser.username.trim(),
      realName:
        typeof matchedUser.profile?.realName === 'string' &&
        matchedUser.profile.realName.trim().length > 0
          ? matchedUser.profile.realName.trim()
          : null,
      avatarUrl: normalizeSafeAvatarUrl(matchedUser.profile?.userAvatar),
      ranking:
        typeof rankingRaw === 'number' && Number.isFinite(rankingRaw) && rankingRaw > 0
          ? Math.trunc(rankingRaw)
          : null,
    };

    return { profile, submissions };
  }

  private async acquireSpacingSlot(): Promise<void> {
    const minIntervalMs = this.config.get('LEETCODE_MIN_INTERVAL_MS', { infer: true });
    if (minIntervalMs <= 0) return;

    const now = Date.now();
    const waitMs = Math.max(0, this.nextSlotAvailableAtMs - now);
    this.nextSlotAvailableAtMs = Math.max(now, this.nextSlotAvailableAtMs) + minIntervalMs;
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  private async ensureCsrfToken(endpoint: string, forceRefresh: boolean): Promise<string | null> {
    const now = Date.now();
    if (!forceRefresh && this.cachedCsrf && this.cachedCsrf.expiresAtMs > now) {
      return this.cachedCsrf.token;
    }

    const timeoutMs = this.config.get('LEETCODE_TIMEOUT_MS', { infer: true });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          'Accept-Language': 'en-US,en;q=0.9',
          Referer: 'https://leetcode.com',
        },
        signal: controller.signal,
      });
      let token = extractCsrfCookie(res.headers);
      if (!token && endpoint.includes('/graphql')) {
        const homeUrl = endpoint.replace(/\/graphql\/?$/, '/');
        const homeRes = await fetch(homeUrl, {
          method: 'GET',
          headers: {
            'User-Agent': DEFAULT_USER_AGENT,
            'Accept-Language': 'en-US,en;q=0.9',
          },
          signal: controller.signal,
        });
        token = extractCsrfCookie(homeRes.headers);
      }
      if (token) {
        this.cachedCsrf = { token, expiresAtMs: now + CSRF_CACHE_TTL_MS };
        return token;
      }
    } catch (err) {
      this.logger.debug(
        `Unable to prefetch LeetCode CSRF token: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
    } finally {
      clearTimeout(timer);
    }

    return null;
  }

  private async executeGraphqlRequest(
    endpoint: string,
    username: string,
    limit: number,
    forceCsrfRefresh: boolean,
  ): Promise<Response> {
    await this.acquireSpacingSlot();

    const csrfToken = await this.ensureCsrfToken(endpoint, forceCsrfRefresh);
    const timeoutMs = this.config.get('LEETCODE_TIMEOUT_MS', { infer: true });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      return await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Accept-Language': 'en-US,en;q=0.9',
          Referer: 'https://leetcode.com',
          Origin: 'https://leetcode.com',
          'User-Agent': DEFAULT_USER_AGENT,
          ...(csrfToken
            ? {
                'x-csrftoken': csrfToken,
                Cookie: `csrftoken=${csrfToken}`,
              }
            : {}),
        },
        body: JSON.stringify({
          query: RECENT_ACCEPTED_QUERY,
          variables: { username, limit },
        }),
        signal: controller.signal,
      });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (isAbort) {
        throw new LeetCodeClientError(
          'TIMEOUT',
          'LeetCode API request timed out. Please retry shortly or use Confirm Solved.',
          504,
          true,
        );
      }
      throw new LeetCodeClientError(
        'NETWORK_ERROR',
        'Unable to reach LeetCode verification service right now.',
        503,
        true,
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
