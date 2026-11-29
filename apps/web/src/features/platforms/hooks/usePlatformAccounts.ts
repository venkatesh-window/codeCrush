import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Platform } from '@codecrush/shared';
import {
  connectCodeforcesAccount,
  connectLeetCodeAccount,
  disconnectPlatformAccount,
  fetchCodeforcesRatingHistory,
  fetchPlatformAccounts,
  syncCodeforcesAccount,
} from '@/lib/api';

export const PLATFORM_KEYS = {
  accounts: ['platforms', 'accounts'] as const,
  codeforcesRating: ['platforms', 'codeforces', 'rating'] as const,
};

export function usePlatformAccountsQuery(enabled = true) {
  return useQuery({
    queryKey: PLATFORM_KEYS.accounts,
    queryFn: fetchPlatformAccounts,
    enabled,
  });
}

export function useCodeforcesRatingQuery(enabled = true) {
  return useQuery({
    queryKey: PLATFORM_KEYS.codeforcesRating,
    queryFn: fetchCodeforcesRatingHistory,
    enabled,
  });
}

export function useConnectLeetCodeMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (username: string) => connectLeetCodeAccount(username),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platforms'] });
    },
  });
}

export function useConnectCodeforcesMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (handle: string) => connectCodeforcesAccount(handle),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platforms'] });
    },
  });
}

export function useSyncCodeforcesMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => syncCodeforcesAccount(),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platforms'] });
    },
  });
}

export function useDisconnectPlatformMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (platform: Platform) => disconnectPlatformAccount(platform),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['platforms'] });
    },
  });
}
