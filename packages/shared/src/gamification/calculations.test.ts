import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GAMIFICATION_CONFIG,
  UpdateGamificationConfigSchema,
  addCalendarDays,
  calculateConsecutiveStreaks,
  computeStarsForCompletionCount,
  computeXPTierProgress,
  getLocalDateString,
  isValidIanaTimeZone,
} from '../index';

describe('Phase 6 pure gamification calculations & validation', () => {
  it('computes 0..3 stars accurately for 0 through 6 problem completions', () => {
    expect(computeStarsForCompletionCount(0)).toBe(0);
    expect(computeStarsForCompletionCount(1)).toBe(0);
    expect(computeStarsForCompletionCount(2)).toBe(1);
    expect(computeStarsForCompletionCount(3)).toBe(1);
    expect(computeStarsForCompletionCount(4)).toBe(2);
    expect(computeStarsForCompletionCount(5)).toBe(2);
    expect(computeStarsForCompletionCount(6)).toBe(3);
  });

  it('computes cumulative XP tier progress accurately', () => {
    const t0 = computeXPTierProgress(0);
    expect(t0.currentTierName).toBe('Adventurer');
    expect(t0.nextTierName).toBe('Explorer');
    expect(t0.xpNeededForNextTier).toBe(250);
    expect(t0.tierProgressPercent).toBe(0);

    const mid = computeXPTierProgress(500);
    expect(mid.currentTierName).toBe('Explorer');
    expect(mid.nextTierName).toBe('Challenger');
    expect(mid.xpIntoCurrentTier).toBe(250);
    expect(mid.xpNeededForNextTier).toBe(250);
    expect(mid.tierProgressPercent).toBe(50);

    const max = computeXPTierProgress(6500);
    expect(max.currentTierName).toBe('Grandmaster');
    expect(max.nextTierName).toBeNull();
    expect(max.tierProgressPercent).toBe(100);
  });

  it('handles IANA timezone conversion, midnight boundaries, DST transitions, and streak counting', () => {
    expect(isValidIanaTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidIanaTimeZone('America/New_York')).toBe(true);
    expect(isValidIanaTimeZone('Mars/Olympus')).toBe(false);

    // 2026-11-29T18:29:59Z is 2026-11-29 23:59:59 IST (Asia/Kolkata = UTC+5:30)
    // 2026-11-29T18:30:01Z is 2026-11-30 00:00:01 IST
    expect(getLocalDateString(new Date('2026-11-29T18:29:59Z'), 'Asia/Kolkata')).toBe('2026-11-29');
    expect(getLocalDateString(new Date('2026-11-29T18:30:01Z'), 'Asia/Kolkata')).toBe('2026-11-30');

    // US DST transition weekend (2026-03-08 spring forward, 2026-11-01 fall back)
    const dstStart = getLocalDateString(new Date('2026-03-08T12:00:00Z'), 'America/New_York');
    expect(dstStart).toBe('2026-03-08');
    expect(addCalendarDays(dstStart, 1)).toBe('2026-03-09');

    // Consecutive dates + duplicate day + missing gap behavior
    const streak3 = calculateConsecutiveStreaks(
      ['2026-11-27', '2026-11-28', '2026-11-28', '2026-11-29'],
      '2026-11-29',
    );
    expect(streak3.currentStreak).toBe(3);
    expect(streak3.longestStreak).toBe(3);
    expect(streak3.isTodayActive).toBe(true);

    // Still alive if active yesterday, broken if day skipped
    const activeYesterday = calculateConsecutiveStreaks(['2026-11-27', '2026-11-28'], '2026-11-29');
    expect(activeYesterday.currentStreak).toBe(2);
    expect(activeYesterday.isTodayActive).toBe(false);

    const broken = calculateConsecutiveStreaks(
      ['2026-11-25', '2026-11-26', '2026-11-27'],
      '2026-11-29',
    );
    expect(broken.currentStreak).toBe(0);
    expect(broken.longestStreak).toBe(3);
  });

  it('rejects negative XP and overlapping XP tier thresholds in config schema', () => {
    const valid = UpdateGamificationConfigSchema.safeParse({
      easyProblemXP: DEFAULT_GAMIFICATION_CONFIG.easyProblemXP,
      mediumProblemXP: DEFAULT_GAMIFICATION_CONFIG.mediumProblemXP,
      hardProblemXP: DEFAULT_GAMIFICATION_CONFIG.hardProblemXP,
      levelCompletionBonusXP: DEFAULT_GAMIFICATION_CONFIG.levelCompletionBonusXP,
      dailyFirstCompletionXP: DEFAULT_GAMIFICATION_CONFIG.dailyFirstCompletionXP,
      dailyGoalBonusXP: DEFAULT_GAMIFICATION_CONFIG.dailyGoalBonusXP,
      dailyGoalOptions: DEFAULT_GAMIFICATION_CONFIG.dailyGoalOptions,
      streakMilestones: DEFAULT_GAMIFICATION_CONFIG.streakMilestones,
      xpTiers: DEFAULT_GAMIFICATION_CONFIG.xpTiers,
      starThresholds: DEFAULT_GAMIFICATION_CONFIG.starThresholds,
    });
    expect(valid.success).toBe(true);

    const negativeXP = UpdateGamificationConfigSchema.safeParse({
      ...DEFAULT_GAMIFICATION_CONFIG,
      easyProblemXP: -5,
    });
    expect(negativeXP.success).toBe(false);

    const overlappingTiers = UpdateGamificationConfigSchema.safeParse({
      ...DEFAULT_GAMIFICATION_CONFIG,
      xpTiers: [
        { name: 'Adventurer', minXP: 0 },
        { name: 'Explorer', minXP: 250 },
        { name: 'DupTier', minXP: 250 },
      ],
    });
    expect(overlappingTiers.success).toBe(false);
  });
});
