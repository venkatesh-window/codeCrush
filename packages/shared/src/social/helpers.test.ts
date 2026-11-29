import { describe, expect, it } from 'vitest';
import { CompetitionStatus } from '../enums';
import {
  canonicalFriendPair,
  deriveEffectiveCompetitionStatus,
  getIsoUtcWeekWindow,
  rankCompetitionStandings,
  rankLeaderboardCandidates,
} from './helpers';

describe('Phase 7 social & competitive pure helpers', () => {
  it('orders friend pairs canonically regardless of input order', () => {
    expect(canonicalFriendPair('user-z', 'user-a')).toEqual(['user-a', 'user-z']);
    expect(canonicalFriendPair('user-a', 'user-z')).toEqual(['user-a', 'user-z']);
  });

  it('computes exact ISO Monday 00:00 UTC to Sunday 23:59:59.999 UTC week windows', () => {
    // 2026-11-29 is Sunday -> ISO week 2026-W48 runs Mon Nov 23 .. Sun Nov 29
    const sundayWindow = getIsoUtcWeekWindow(new Date('2026-11-29T18:30:00.000Z'));
    expect(sundayWindow.weekKey).toBe('2026-W48');
    expect(sundayWindow.weekStart.toISOString()).toBe('2026-11-23T00:00:00.000Z');
    expect(sundayWindow.weekEnd.toISOString()).toBe('2026-11-29T23:59:59.999Z');

    // Monday midnight flips cleanly into 2026-W49
    const mondayWindow = getIsoUtcWeekWindow(new Date('2026-11-30T00:00:00.000Z'));
    expect(mondayWindow.weekKey).toBe('2026-W49');
    expect(mondayWindow.weekStart.toISOString()).toBe('2026-11-30T00:00:00.000Z');
  });

  it('breaks leaderboard ties deterministically across score, XP, levels, problems, and earliest timestamp', () => {
    const ranked = rankLeaderboardCandidates([
      {
        userId: 'u-late',
        score: 300,
        totalXP: 300,
        completedLevels: 3,
        problemsSolved: 18,
        scoreReachedAt: new Date('2026-11-28T12:00:00Z'),
      },
      {
        userId: 'u-early',
        score: 300,
        totalXP: 300,
        completedLevels: 3,
        problemsSolved: 18,
        scoreReachedAt: new Date('2026-11-28T09:00:00Z'),
      },
      {
        userId: 'u-more-levels',
        score: 300,
        totalXP: 300,
        completedLevels: 4,
        problemsSolved: 18,
        scoreReachedAt: new Date('2026-11-29T00:00:00Z'),
      },
    ]);

    expect(ranked.map((r) => [r.userId, r.rank])).toEqual([
      ['u-more-levels', 1],
      ['u-early', 2],
      ['u-late', 3],
    ]);
  });

  it('ranks competition standings by points, solvedCount, lower penalty, and earlier accepted time', () => {
    const ranked = rankCompetitionStandings([
      {
        userId: 'p-slow',
        totalPoints: 300,
        solvedCount: 2,
        totalPenalty: 45,
        lastAcceptedAt: new Date('2026-11-28T11:00:00Z'),
      },
      {
        userId: 'p-fast',
        totalPoints: 300,
        solvedCount: 2,
        totalPenalty: 45,
        lastAcceptedAt: new Date('2026-11-28T10:30:00Z'),
      },
      {
        userId: 'p-low-penalty',
        totalPoints: 300,
        solvedCount: 2,
        totalPenalty: 25,
        lastAcceptedAt: new Date('2026-11-28T11:30:00Z'),
      },
      {
        userId: 'p-dq',
        totalPoints: 500,
        solvedCount: 3,
        totalPenalty: 10,
        lastAcceptedAt: new Date('2026-11-28T10:15:00Z'),
        isDisqualified: true,
      },
    ]);

    expect(ranked.map((r) => [r.userId, r.rank])).toEqual([
      ['p-low-penalty', 1],
      ['p-fast', 2],
      ['p-slow', 3],
      ['p-dq', 0],
    ]);
  });

  it('derives competition lifecycle strictly from server UTC boundaries', () => {
    const base = {
      status: CompetitionStatus.SCHEDULED,
      publishedAt: new Date('2026-11-25T00:00:00Z'),
      cancelledAt: null,
      finalizedAt: null,
      registrationOpensAt: new Date('2026-11-26T00:00:00Z'),
      registrationClosesAt: new Date('2026-11-28T09:59:00Z'),
      startAt: new Date('2026-11-28T10:00:00Z'),
      endAt: new Date('2026-11-28T12:00:00Z'),
    };

    expect(deriveEffectiveCompetitionStatus(base, new Date('2026-11-25T12:00:00Z'))).toBe(
      CompetitionStatus.SCHEDULED,
    );
    expect(deriveEffectiveCompetitionStatus(base, new Date('2026-11-27T12:00:00Z'))).toBe(
      CompetitionStatus.REGISTRATION_OPEN,
    );
    expect(deriveEffectiveCompetitionStatus(base, new Date('2026-11-28T10:30:00Z'))).toBe(
      CompetitionStatus.LIVE,
    );
    expect(deriveEffectiveCompetitionStatus(base, new Date('2026-11-28T12:00:00Z'))).toBe(
      CompetitionStatus.COMPLETED,
    );
    expect(
      deriveEffectiveCompetitionStatus(
        { ...base, status: CompetitionStatus.CANCELLED, cancelledAt: new Date() },
        new Date('2026-11-28T10:30:00Z'),
      ),
    ).toBe(CompetitionStatus.CANCELLED);
  });
});
