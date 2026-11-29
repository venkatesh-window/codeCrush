import type { CodeforcesRatingPoint } from '@codecrush/shared';

export interface CodeforcesApiUser {
  handle: string;
  firstName?: string;
  lastName?: string;
  rating?: number;
  maxRating?: number;
  rank?: string;
  maxRank?: string;
  avatar?: string;
  titlePhoto?: string;
  lastOnlineTimeSeconds?: number;
}

export interface CodeforcesApiRatingChange {
  contestId: number;
  contestName: string;
  handle: string;
  rank: number;
  ratingUpdateTimeSeconds: number;
  oldRating: number;
  newRating: number;
}

export interface CodeforcesApiSubmissionProblem {
  contestId?: number;
  problemsetName?: string;
  index: string;
  name?: string;
  rating?: number;
  tags?: string[];
}

export interface CodeforcesApiSubmissionAuthor {
  contestId?: number;
  members?: Array<{ handle: string }>;
  participantType?: string;
}

export interface CodeforcesApiSubmission {
  id: number;
  contestId?: number;
  creationTimeSeconds: number;
  relativeTimeSeconds?: number;
  problem: CodeforcesApiSubmissionProblem;
  author?: CodeforcesApiSubmissionAuthor;
  programmingLanguage?: string;
  verdict?: string;
  testset?: string;
  passedTestCount?: number;
  timeConsumedMillis?: number;
  memoryConsumedBytes?: number;
}

export function buildCodeforcesProblemKey(
  problem: Pick<CodeforcesApiSubmissionProblem, 'contestId' | 'index'>,
  fallbackContestId?: number,
): string | null {
  const contestId = problem.contestId ?? fallbackContestId;
  const index = problem.index?.trim().toUpperCase();
  if (!contestId || !Number.isInteger(contestId) || contestId <= 0 || !index) {
    return null;
  }
  return `${contestId}:${index}`;
}

export interface MappedCodeforcesProfile {
  handle: string;
  normalizedHandle: string;
  displayName: string | null;
  avatarUrl: string | null;
  currentRating: number | null;
  maximumRating: number | null;
  currentRank: string | null;
  maximumRank: string | null;
  lastOnlineAt: Date | null;
}

export function normalizeCodeforcesAvatarUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('no-title') || trimmed.includes('no-avatar')) {
    return null;
  }
  const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    parsed.protocol = 'https:';
    return parsed.toString();
  } catch {
    return null;
  }
}

export function mapCodeforcesUser(user: CodeforcesApiUser): MappedCodeforcesProfile {
  const nameParts = [user.firstName?.trim(), user.lastName?.trim()].filter((part): part is string =>
    Boolean(part && part.length > 0),
  );
  const displayName = nameParts.length > 0 ? nameParts.join(' ') : null;

  return {
    handle: user.handle,
    normalizedHandle: user.handle.trim().toLowerCase(),
    displayName,
    avatarUrl: normalizeCodeforcesAvatarUrl(user.titlePhoto ?? user.avatar),
    currentRating: typeof user.rating === 'number' ? user.rating : null,
    maximumRating: typeof user.maxRating === 'number' ? user.maxRating : null,
    currentRank: user.rank?.trim() || null,
    maximumRank: user.maxRank?.trim() || null,
    lastOnlineAt:
      typeof user.lastOnlineTimeSeconds === 'number' && user.lastOnlineTimeSeconds > 0
        ? new Date(user.lastOnlineTimeSeconds * 1000)
        : null,
  };
}

export function mapCodeforcesRatingHistory(
  changes: readonly CodeforcesApiRatingChange[],
): CodeforcesRatingPoint[] {
  return [...changes]
    .sort((a, b) => a.ratingUpdateTimeSeconds - b.ratingUpdateTimeSeconds)
    .map((entry) => ({
      contestId: entry.contestId,
      contestName: entry.contestName,
      rank: entry.rank,
      oldRating: entry.oldRating,
      newRating: entry.newRating,
      ratingUpdateTimeSeconds: entry.ratingUpdateTimeSeconds,
      ratedAt: new Date(entry.ratingUpdateTimeSeconds * 1000).toISOString(),
    }));
}
