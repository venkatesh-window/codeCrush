import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../../config/env.validation';
import { CodeforcesRateLimiterService } from './codeforces-rate-limiter.service';
import type {
  CodeforcesApiRatingChange,
  CodeforcesApiSubmission,
  CodeforcesApiUser,
} from './codeforces.mapper';

export type CodeforcesErrorCategory =
  | 'INVALID_HANDLE'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'UPSTREAM_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'MALFORMED_RESPONSE';

export class CodeforcesClientError extends Error {
  readonly category: CodeforcesErrorCategory;
  readonly httpStatus: number;
  readonly retryable: boolean;

  constructor(
    category: CodeforcesErrorCategory,
    message: string,
    httpStatus = 503,
    retryable = false,
  ) {
    super(message);
    this.name = 'CodeforcesClientError';
    this.category = category;
    this.httpStatus = httpStatus;
    this.retryable = retryable;
  }
}

interface CodeforcesApiEnvelope<T> {
  status: 'OK' | 'FAILED';
  comment?: string;
  result?: T;
}

const MAX_ATTEMPTS = 3;

@Injectable()
export class CodeforcesClient {
  private readonly logger = new Logger(CodeforcesClient.name);

  constructor(
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
    @Inject(CodeforcesRateLimiterService)
    private readonly rateLimiter: CodeforcesRateLimiterService,
  ) {}

  async getUserInfo(handle: string): Promise<CodeforcesApiUser> {
    const encoded = encodeURIComponent(handle.trim());
    const users = await this.requestWithRetries<CodeforcesApiUser[]>(
      `/user.info?handles=${encoded}`,
      false,
    );
    const first = users[0];
    if (!first) {
      throw new CodeforcesClientError(
        'INVALID_HANDLE',
        `Codeforces handle "${handle}" was not found.`,
        400,
        false,
      );
    }
    return first;
  }

  async getUserRating(handle: string): Promise<CodeforcesApiRatingChange[]> {
    const encoded = encodeURIComponent(handle.trim());
    const history = await this.requestWithRetries<CodeforcesApiRatingChange[]>(
      `/user.rating?handle=${encoded}`,
      true,
    );
    return Array.isArray(history) ? history : [];
  }

  /**
   * Fetches official Codeforces submission metadata via GET /user.status.
   * Deliberately omits includeSources so submission source code is never downloaded.
   */
  async getUserStatus(handle: string, from = 1, count = 100): Promise<CodeforcesApiSubmission[]> {
    const encoded = encodeURIComponent(handle.trim());
    const safeFrom = Math.max(1, Math.trunc(from));
    const safeCount = Math.min(1000, Math.max(1, Math.trunc(count)));
    const submissions = await this.requestWithRetries<CodeforcesApiSubmission[]>(
      `/user.status?handle=${encoded}&from=${safeFrom}&count=${safeCount}`,
      false,
    );
    return Array.isArray(submissions) ? submissions : [];
  }

  private async requestWithRetries<T>(
    pathAndQuery: string,
    emptyRatingAllowed: boolean,
  ): Promise<T> {
    const baseUrl = this.config.get('CODEFORCES_API_BASE_URL', { infer: true }).replace(/\/$/, '');
    const timeoutMs = this.config.get('CODEFORCES_TIMEOUT_MS', { infer: true });
    const baseRetryDelayMs = this.config.get('CODEFORCES_RETRY_DELAY_MS', { infer: true });
    const rateLimitBackoffMs = this.config.get('CODEFORCES_RATE_LIMIT_BACKOFF_MS', { infer: true });

    let lastError: CodeforcesClientError | null = null;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      await this.rateLimiter.acquireRequestSlot();

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(`${baseUrl}${pathAndQuery}`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': 'CodeCrush-Platform-Client/1.0',
          },
          signal: controller.signal,
        });

        clearTimeout(timer);

        let body: CodeforcesApiEnvelope<T> | null = null;
        try {
          body = (await response.json()) as CodeforcesApiEnvelope<T>;
        } catch {
          if (response.status === 429) {
            throw new CodeforcesClientError(
              'RATE_LIMITED',
              'Codeforces API rate limit exceeded. Please retry shortly.',
              429,
              true,
            );
          }
          throw new CodeforcesClientError(
            response.status >= 500 ? 'UPSTREAM_UNAVAILABLE' : 'MALFORMED_RESPONSE',
            `Codeforces API returned HTTP ${response.status}.`,
            503,
            response.status >= 500,
          );
        }

        if (response.status === 429 || (body?.comment && /call limit/i.test(body.comment))) {
          await this.rateLimiter.applyRateLimitBackoff(rateLimitBackoffMs * attempt);
          throw new CodeforcesClientError(
            'RATE_LIMITED',
            'Codeforces API call limit reached. Outbound coordinator paused briefly.',
            429,
            true,
          );
        }

        if (body?.status === 'OK' && body.result !== undefined) {
          return body.result;
        }

        const comment = body?.comment ?? '';
        if (
          response.status === 400 ||
          /not found/i.test(comment) ||
          /no such user/i.test(comment)
        ) {
          throw new CodeforcesClientError(
            'INVALID_HANDLE',
            comment || 'Codeforces handle was not found.',
            400,
            false,
          );
        }

        if (emptyRatingAllowed && /rating.*not found/i.test(comment)) {
          return [] as unknown as T;
        }

        if (response.status >= 500) {
          throw new CodeforcesClientError(
            'UPSTREAM_UNAVAILABLE',
            `Codeforces service returned HTTP ${response.status}.`,
            503,
            true,
          );
        }

        throw new CodeforcesClientError(
          'MALFORMED_RESPONSE',
          comment || 'Unexpected response from Codeforces API.',
          502,
          false,
        );
      } catch (err) {
        clearTimeout(timer);

        let classified: CodeforcesClientError;
        if (err instanceof CodeforcesClientError) {
          classified = err;
        } else if (err instanceof Error && err.name === 'AbortError') {
          classified = new CodeforcesClientError(
            'TIMEOUT',
            'Codeforces API request timed out.',
            504,
            true,
          );
        } else {
          classified = new CodeforcesClientError(
            'NETWORK_ERROR',
            'Unable to reach Codeforces API.',
            503,
            true,
          );
        }

        lastError = classified;
        this.logger.warn(
          `Codeforces request failed (${classified.category}, attempt ${attempt}/${MAX_ATTEMPTS})`,
        );

        // Do not retry invalid usernames or non-retryable validation failures.
        if (!classified.retryable || attempt === MAX_ATTEMPTS) {
          throw classified;
        }

        const backoff = baseRetryDelayMs * 2 ** (attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, backoff));
      }
    }

    throw (
      lastError ??
      new CodeforcesClientError('UPSTREAM_UNAVAILABLE', 'Codeforces API unavailable.', 503, false)
    );
  }
}
