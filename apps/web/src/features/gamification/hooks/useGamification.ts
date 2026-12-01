import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AUTH_QUERY_KEYS } from '@/features/auth/hooks/useAuth';
import type {
  AdminAdjustXPInput,
  UpdateAchievementDefinitionInput,
  UpdateGamificationConfigInput,
} from '@codecrush/shared';
import {
  adjustAdminUserXP,
  dismissRewardNotification,
  fetchAchievements,
  fetchActivityOverview,
  fetchAdminAchievements,
  fetchAdminDiscrepancies,
  fetchAdminGamificationConfig,
  fetchAdminUserReconciliation,
  fetchDailyGoal,
  fetchRewardsLedger,
  fetchRewardsSummary,
  fetchStreaks,
  fetchXPSummary,
  reconcileAdminUser,
  resolveAdminDiscrepancy,
  updateAdminAchievement,
  updateAdminGamificationConfig,
  updateDailyGoal,
  updateUserTimezone,
} from '@/lib/api';

export const GAMIFICATION_KEYS = {
  rewardsSummary: ['gamification', 'rewards', 'summary'] as const,
  rewardsLedger: (query: { page?: number; pageSize?: number; transactionType?: string }) =>
    ['gamification', 'rewards', 'ledger', query] as const,
  xp: ['gamification', 'xp'] as const,
  achievements: ['gamification', 'achievements'] as const,
  streaks: ['gamification', 'streaks'] as const,
  activity: (days: number) => ['gamification', 'activity', days] as const,
  dailyGoal: ['gamification', 'daily-goal'] as const,
  adminConfig: ['admin', 'gamification', 'config'] as const,
  adminAchievements: ['admin', 'gamification', 'achievements'] as const,
  adminDiscrepancies: ['admin', 'gamification', 'discrepancies'] as const,
  adminReconcile: (userId: string) => ['admin', 'gamification', 'reconcile', userId] as const,
};

export function useRewardsSummaryQuery(enabled = true) {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.rewardsSummary,
    queryFn: fetchRewardsSummary,
    enabled,
  });
}

export function useRewardsLedgerQuery(
  query: { page?: number; pageSize?: number; transactionType?: string } = {},
  enabled = true,
) {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.rewardsLedger(query),
    queryFn: () => fetchRewardsLedger(query),
    enabled,
  });
}

export function useXPSummaryQuery(enabled = true) {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.xp,
    queryFn: fetchXPSummary,
    enabled,
  });
}

export function useAchievementsQuery(enabled = true) {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.achievements,
    queryFn: fetchAchievements,
    enabled,
  });
}

export function useStreaksQuery(enabled = true) {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.streaks,
    queryFn: fetchStreaks,
    enabled,
  });
}

export function useActivityOverviewQuery(days = 90, enabled = true) {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.activity(days),
    queryFn: () => fetchActivityOverview(days),
    enabled,
  });
}

export function useDailyGoalQuery(enabled = true) {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.dailyGoal,
    queryFn: fetchDailyGoal,
    enabled,
  });
}

export function useUpdateDailyGoalMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dailyGoalTarget: number) => updateDailyGoal(dailyGoalTarget),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['gamification'] }),
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression }),
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.profile }),
      ]);
    },
  });
}

export function useUpdateTimezoneMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (timezone: string) => updateUserTimezone(timezone),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['gamification'] }),
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression }),
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.profile }),
      ]);
    },
  });
}

export function useDismissNotificationMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) => dismissRewardNotification(notificationId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression });
    },
  });
}

export function useAdminGamificationConfigQuery() {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.adminConfig,
    queryFn: fetchAdminGamificationConfig,
  });
}

export function useUpdateAdminGamificationConfigMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateGamificationConfigInput) => updateAdminGamificationConfig(input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: GAMIFICATION_KEYS.adminConfig }),
        qc.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useAdminAchievementsQuery() {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.adminAchievements,
    queryFn: fetchAdminAchievements,
  });
}

export function useUpdateAdminAchievementMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateAchievementDefinitionInput }) =>
      updateAdminAchievement(id, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: GAMIFICATION_KEYS.adminAchievements }),
        qc.invalidateQueries({ queryKey: ['gamification', 'achievements'] }),
        qc.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useAdjustAdminUserXPMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AdminAdjustXPInput) => adjustAdminUserXP(input),
    onSuccess: async (_data, vars) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: GAMIFICATION_KEYS.adminReconcile(vars.userId) }),
        qc.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useAdminUserReconciliationQuery(userId: string) {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.adminReconcile(userId),
    queryFn: () => fetchAdminUserReconciliation(userId),
    enabled: userId.trim().length > 0,
  });
}

export function useReconcileAdminUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => reconcileAdminUser(userId),
    onSuccess: async (_data, userId) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: GAMIFICATION_KEYS.adminReconcile(userId) }),
        qc.invalidateQueries({ queryKey: GAMIFICATION_KEYS.adminDiscrepancies }),
        qc.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useAdminDiscrepanciesQuery() {
  return useQuery({
    queryKey: GAMIFICATION_KEYS.adminDiscrepancies,
    queryFn: fetchAdminDiscrepancies,
  });
}

export function useResolveAdminDiscrepancyMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, resolutionNote }: { id: string; resolutionNote?: string }) =>
      resolveAdminDiscrepancy(id, resolutionNote),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: GAMIFICATION_KEYS.adminDiscrepancies }),
        qc.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}
