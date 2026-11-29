import { DEFAULT_STAR_THRESHOLDS, DEFAULT_TIMEZONE, DEFAULT_XP_TIERS } from './config';
import type { StarThresholdConfig, XPTierConfig, XPTierSummary } from '../types';

export function isValidIanaTimeZone(timeZone: string): boolean {
  const trimmed = timeZone.trim();
  if (!trimmed) return false;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimeZone(rawTimeZone: string | null | undefined): string {
  if (rawTimeZone && isValidIanaTimeZone(rawTimeZone)) {
    return rawTimeZone.trim();
  }
  return DEFAULT_TIMEZONE;
}

/**
 * Formats a UTC Date into an ISO calendar date string (YYYY-MM-DD) in the target IANA timezone.
 */
export function getLocalDateString(date: Date, rawTimeZone: string): string {
  const timeZone = normalizeTimeZone(rawTimeZone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Adds whole calendar days to a YYYY-MM-DD string using DST-free UTC date math.
 */
export function addCalendarDays(dateStr: string, deltaDays: number): string {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function calculateConsecutiveStreaks(
  activeDates: readonly string[],
  todayLocalDate: string,
): {
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: string | null;
  isTodayActive: boolean;
} {
  const uniqueSorted = [...new Set(activeDates.filter(Boolean))].sort();
  if (uniqueSorted.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      lastActivityDate: null,
      isTodayActive: false,
    };
  }

  let longestStreak = 1;
  let running = 1;
  for (let i = 1; i < uniqueSorted.length; i += 1) {
    if (addCalendarDays(uniqueSorted[i - 1]!, 1) === uniqueSorted[i]) {
      running += 1;
      if (running > longestStreak) {
        longestStreak = running;
      }
    } else {
      running = 1;
    }
  }

  const activeSet = new Set(uniqueSorted);
  const isTodayActive = activeSet.has(todayLocalDate);
  const yesterdayLocalDate = addCalendarDays(todayLocalDate, -1);
  const anchorDate = isTodayActive
    ? todayLocalDate
    : activeSet.has(yesterdayLocalDate)
      ? yesterdayLocalDate
      : null;

  let currentStreak = 0;
  if (anchorDate) {
    let cursor = anchorDate;
    while (activeSet.has(cursor)) {
      currentStreak += 1;
      cursor = addCalendarDays(cursor, -1);
    }
  }

  return {
    currentStreak,
    longestStreak,
    lastActivityDate: uniqueSorted[uniqueSorted.length - 1] ?? null,
    isTodayActive,
  };
}

export function computeXPTierProgress(
  totalXP: number,
  tiers: readonly XPTierConfig[] = DEFAULT_XP_TIERS,
): XPTierSummary {
  const safeXP = Math.max(0, Math.trunc(totalXP));
  const sortedTiers = [...tiers].sort((a, b) => a.minXP - b.minXP);
  const fallback: XPTierConfig = sortedTiers[0] ?? { name: 'Adventurer', minXP: 0 };

  let currentIndex = 0;
  for (let i = 0; i < sortedTiers.length; i += 1) {
    if (safeXP >= sortedTiers[i]!.minXP) {
      currentIndex = i;
    }
  }

  const currentTier = sortedTiers[currentIndex] ?? fallback;
  const nextTier = sortedTiers[currentIndex + 1] ?? null;
  const xpIntoCurrentTier = Math.max(0, safeXP - currentTier.minXP);

  if (!nextTier) {
    return {
      totalXP: safeXP,
      currentTierName: currentTier.name,
      currentTierMinXP: currentTier.minXP,
      nextTierName: null,
      nextTierMinXP: null,
      xpIntoCurrentTier,
      xpNeededForNextTier: 0,
      tierProgressPercent: 100,
    };
  }

  const span = Math.max(1, nextTier.minXP - currentTier.minXP);
  const xpNeededForNextTier = Math.max(0, nextTier.minXP - safeXP);
  const tierProgressPercent = Math.min(
    100,
    Math.max(0, Math.round((xpIntoCurrentTier / span) * 100)),
  );

  return {
    totalXP: safeXP,
    currentTierName: currentTier.name,
    currentTierMinXP: currentTier.minXP,
    nextTierName: nextTier.name,
    nextTierMinXP: nextTier.minXP,
    xpIntoCurrentTier,
    xpNeededForNextTier,
    tierProgressPercent,
  };
}

export function computeStarsForCompletionCount(
  completedCount: number,
  thresholds: readonly StarThresholdConfig[] = DEFAULT_STAR_THRESHOLDS,
): number {
  const clamped = Math.max(0, Math.min(6, Math.trunc(completedCount)));
  const sorted = [...thresholds].sort((a, b) => a.minCompleted - b.minCompleted);
  let earned = 0;
  for (const rule of sorted) {
    if (clamped >= rule.minCompleted) {
      earned = Math.max(earned, Math.min(3, Math.max(0, Math.trunc(rule.stars))));
    }
  }
  return earned;
}
