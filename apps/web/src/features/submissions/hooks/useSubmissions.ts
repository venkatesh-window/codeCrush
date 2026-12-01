import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AUTH_QUERY_KEYS } from '@/features/auth/hooks/useAuth';
import {
  confirmWebLeetCodeChallenge,
  createChallengeLaunch,
  createExtensionPairingCode,
  fetchActiveChallengeLaunches,
  fetchExtensionStatus,
  revokeAllExtensions,
  syncCodeforcesSubmissions,
  syncLeetCodeSubmissions,
} from '@/lib/api';

export const SUBMISSION_KEYS = {
  activeLaunches: ['challenges', 'launches', 'active'] as const,
  extensionStatus: ['extensions', 'status'] as const,
};

export function useActiveChallengeLaunchesQuery(enabled = true) {
  return useQuery({
    queryKey: SUBMISSION_KEYS.activeLaunches,
    queryFn: fetchActiveChallengeLaunches,
    enabled,
  });
}

export function useCreateChallengeLaunchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ levelId, problemId }: { levelId: string; problemId: string }) =>
      createChallengeLaunch(levelId, problemId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression }),
        qc.invalidateQueries({ queryKey: SUBMISSION_KEYS.activeLaunches }),
      ]);
    },
  });
}

export function useSyncCodeforcesSubmissionsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => syncCodeforcesSubmissions(),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression }),
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.profile }),
        qc.invalidateQueries({ queryKey: ['platforms'] }),
        qc.invalidateQueries({ queryKey: ['gamification'] }),
        qc.invalidateQueries({ queryKey: SUBMISSION_KEYS.activeLaunches }),
      ]);
    },
  });
}

export function useSyncLeetCodeSubmissionsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => syncLeetCodeSubmissions(),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression }),
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.profile }),
        qc.invalidateQueries({ queryKey: ['platforms'] }),
        qc.invalidateQueries({ queryKey: ['gamification'] }),
        qc.invalidateQueries({ queryKey: SUBMISSION_KEYS.activeLaunches }),
      ]);
    },
  });
}

export function useConfirmWebLeetCodeMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (launchId: string) => confirmWebLeetCodeChallenge(launchId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression }),
        qc.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.profile }),
        qc.invalidateQueries({ queryKey: ['gamification'] }),
        qc.invalidateQueries({ queryKey: SUBMISSION_KEYS.activeLaunches }),
      ]);
    },
  });
}

export function useExtensionStatusQuery(enabled = true) {
  return useQuery({
    queryKey: SUBMISSION_KEYS.extensionStatus,
    queryFn: fetchExtensionStatus,
    enabled,
  });
}

export function useCreateExtensionPairingCodeMutation() {
  return useMutation({
    mutationFn: () => createExtensionPairingCode(),
  });
}

export function useRevokeAllExtensionsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => revokeAllExtensions(),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['extensions'] });
    },
  });
}
