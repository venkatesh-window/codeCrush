import { CompetitionStatus } from '../enums';

export function canonicalFriendPair(userIdA: string, userIdB: string): [string, string] {
  return userIdA < userIdB ? [userIdA, userIdB] : [userIdB, userIdA];
}

export interface IsoUtcWeekWindow {
  weekKey: string;
  weekStart: Date;
  weekEnd: Date;
}

/**
 * Returns the ISO-8601 UTC week boundaries: Monday 00:00:00.000 UTC through Sunday 23:59:59.999 UTC.
 */
export function getIsoUtcWeekWindow(referenceDate: Date = new Date()): IsoUtcWeekWindow {
  const utcDay = referenceDate.getUTCDay(); // 0 (Sun) .. 6 (Sat)
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;

  const weekStart = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate() + diffToMonday,
      0,
      0,
      0,
      0,
    ),
  );

  const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);

  // Thursday in current week determines ISO week-year & week number
  const thursday = new Date(weekStart.getTime() + 3 * 24 * 60 * 60 * 1000);
  const isoYear = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(isoYear, 0, 4, 0, 0, 0, 0));
  const jan4Day = jan4.getUTCDay() === 0 ? 7 : jan4.getUTCDay();
  const week1Monday = new Date(jan4.getTime() - (jan4Day - 1) * 24 * 60 * 60 * 1000);
  const weekNumber =
    Math.floor((weekStart.getTime() - week1Monday.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1;

  return {
    weekKey: `${isoYear}-W${String(weekNumber).padStart(2, '0')}`,
    weekStart,
    weekEnd,
  };
}

export interface RankableLeaderboardCandidate {
  userId: string;
  score: number;
  totalXP: number;
  completedLevels: number;
  problemsSolved: number;
  scoreReachedAt: Date;
}

export interface RankedLeaderboardCandidate extends RankableLeaderboardCandidate {
  rank: number;
}

/**
 * Deterministic leaderboard ranking:
 * 1. Higher metric score (for XP leaderboards this equals all-time or weekly XP)
 * 2. Higher totalXP
 * 3. More completed levels
 * 4. More completed problems
 * 5. Earlier timestamp reaching that score
 * 6. Stable userId tie-break
 */
export function rankLeaderboardCandidates<T extends RankableLeaderboardCandidate>(
  candidates: readonly T[],
): Array<T & { rank: number }> {
  const sorted = [...candidates].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.totalXP !== a.totalXP) return b.totalXP - a.totalXP;
    if (b.completedLevels !== a.completedLevels) return b.completedLevels - a.completedLevels;
    if (b.problemsSolved !== a.problemsSolved) return b.problemsSolved - a.problemsSolved;
    const timeDiff = a.scoreReachedAt.getTime() - b.scoreReachedAt.getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.userId.localeCompare(b.userId);
  });

  return sorted.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

export interface CompetitionScoringPolicyConfig {
  wrongSubmissionPenaltyMinutes: number;
  timePenaltyMode: 'ICPC' | 'NONE';
  maxWrongPenaltyMinutesPerProblem?: number;
}

export interface RankableCompetitionStanding {
  userId: string;
  totalPoints: number;
  solvedCount: number;
  totalPenalty: number;
  lastAcceptedAt: Date | null;
  isDisqualified?: boolean;
}

/**
 * Competition standings tie-breaks:
 * 1. Non-disqualified before disqualified
 * 2. Higher totalPoints
 * 3. Greater solvedCount
 * 4. Lower totalPenalty
 * 5. Earlier lastAcceptedAt
 * 6. Stable userId
 */
export function rankCompetitionStandings<T extends RankableCompetitionStanding>(
  standings: readonly T[],
): Array<T & { rank: number }> {
  const sorted = [...standings].sort((a, b) => {
    const disqA = a.isDisqualified ? 1 : 0;
    const disqB = b.isDisqualified ? 1 : 0;
    if (disqA !== disqB) return disqA - disqB;
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.solvedCount !== a.solvedCount) return b.solvedCount - a.solvedCount;
    if (a.totalPenalty !== b.totalPenalty) return a.totalPenalty - b.totalPenalty;

    const aTime = a.lastAcceptedAt ? a.lastAcceptedAt.getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.lastAcceptedAt ? b.lastAcceptedAt.getTime() : Number.MAX_SAFE_INTEGER;
    if (aTime !== bTime) return aTime - bTime;

    return a.userId.localeCompare(b.userId);
  });

  return sorted.map((row, idx) => ({
    ...row,
    rank: row.isDisqualified ? 0 : idx + 1,
  }));
}

/**
 * Computes effective competition lifecycle state using server UTC timestamps.
 */
export function deriveEffectiveCompetitionStatus(
  input: {
    status: CompetitionStatus;
    publishedAt: Date | null;
    cancelledAt: Date | null;
    finalizedAt: Date | null;
    registrationOpensAt: Date;
    registrationClosesAt: Date;
    startAt: Date;
    endAt: Date;
  },
  now: Date = new Date(),
): CompetitionStatus {
  if (input.status === CompetitionStatus.CANCELLED || input.cancelledAt) {
    return CompetitionStatus.CANCELLED;
  }
  if (input.status === CompetitionStatus.COMPLETED || input.finalizedAt) {
    return CompetitionStatus.COMPLETED;
  }
  if (input.status === CompetitionStatus.DRAFT && !input.publishedAt) {
    return CompetitionStatus.DRAFT;
  }

  const nowMs = now.getTime();
  if (nowMs >= input.endAt.getTime()) {
    return CompetitionStatus.COMPLETED;
  }
  if (nowMs >= input.startAt.getTime()) {
    return CompetitionStatus.LIVE;
  }
  if (
    nowMs >= input.registrationOpensAt.getTime() &&
    nowMs <= input.registrationClosesAt.getTime()
  ) {
    return CompetitionStatus.REGISTRATION_OPEN;
  }
  return CompetitionStatus.SCHEDULED;
}

export function slugifyCompetitionTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}
