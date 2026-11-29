import {
  ProfileVisibility,
  UserRole,
  computeXPTierProgress,
  getRankTitleForLevel,
  getWorldForLevel,
  type SocialActivityType,
  type UserProfile,
  type XPTierSummary,
} from '@codecrush/shared';
import type { User } from '@prisma/client';

export function mapUserToProfile(
  user: User,
  counts: { completedLevelsCount?: number; problemsSolvedCount: number; xpTier?: XPTierSummary },
): UserProfile {
  const completedLevels = counts.completedLevelsCount ?? user.completedLevels;
  const currentWorld = getWorldForLevel(user.currentLevel);
  const raw = user as unknown as Record<string, unknown>;

  return {
    id: user.id,
    username: user.username,
    email: user.email ?? '',
    emailVerified: Boolean(raw.emailVerifiedAt),
    pendingEmail: (raw.pendingEmail as string | null | undefined) ?? null,
    role: (user.role ?? UserRole.USER) as UserRole,
    displayName: user.displayName,
    avatar: user.avatar,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    totalXP: user.totalXP,
    currentLevel: user.currentLevel,
    completedLevels,
    problemsSolved: counts.problemsSolvedCount,
    currentWorldId: currentWorld.id,
    currentWorldName: currentWorld.name,
    progressPercentage: Math.round((completedLevels / 100) * 1000) / 10,
    streakDays: user.streakDays,
    rankTitle: getRankTitleForLevel(user.currentLevel),
    timezone: (raw.timezone as string | undefined) ?? 'Asia/Kolkata',
    dailyGoalTarget: (raw.dailyGoalTarget as number | undefined) ?? 1,
    gameCompletedAt: raw.gameCompletedAt ? (raw.gameCompletedAt as Date).toISOString() : null,
    xpTier: counts.xpTier ?? computeXPTierProgress(user.totalXP),
    profileVisibility:
      (raw.profileVisibility as ProfileVisibility | undefined) ?? ProfileVisibility.PUBLIC,
    showOnLeaderboard: (raw.showOnLeaderboard as boolean | undefined) ?? true,
    shareActivityFeed: (raw.shareActivityFeed as boolean | undefined) ?? true,
    hiddenActivityTypes: Array.isArray(raw.hiddenActivityTypesJson)
      ? (raw.hiddenActivityTypesJson as SocialActivityType[])
      : [],
    notificationPrefs:
      raw.notificationPrefsJson && typeof raw.notificationPrefsJson === 'object'
        ? (raw.notificationPrefsJson as Record<string, boolean>)
        : {},
    isCompetitionSuspended: Boolean(raw.isCompetitionSuspended),
    createdAt: user.createdAt.toISOString(),
  };
}
