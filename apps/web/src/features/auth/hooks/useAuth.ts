import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import type {
  DeleteAccountInput,
  LoginInput,
  RegisterInput,
  RequestEmailChangeInput,
  UpdateProfileInput,
} from '@codecrush/shared';
import {
  deleteMyAccount,
  exportMyAccountData,
  fetchActiveAuthSessions,
  fetchMyProfile,
  fetchMyProgression,
  loginAccount,
  logoutAccount,
  registerAccount,
  removeMyUploadedAvatar,
  requestAccountEmailChange,
  resendEmailVerification,
  revokeAuthSession,
  revokeOtherAuthSessions,
  updateMyProfile,
  uploadMyAvatar,
} from '@/lib/api';
import { restoreSessionOnBoot } from '@/lib/apiClient';
import { useAuthStore } from '../store/authStore';

export const AUTH_QUERY_KEYS = {
  profile: ['user-profile'] as const,
  progression: ['user-progression'] as const,
};

export function useSessionRestore(enabled = true) {
  const status = useAuthStore((state) => state.status);

  useEffect(() => {
    if (!enabled) return;
    if (status === 'idle') {
      void restoreSessionOnBoot();
    }
  }, [enabled, status]);
}

export function useProfileQuery() {
  const status = useAuthStore((state) => state.status);
  const setUser = useAuthStore((state) => state.setUser);

  return useQuery({
    queryKey: AUTH_QUERY_KEYS.profile,
    queryFn: async () => {
      const profile = await fetchMyProfile();
      setUser(profile);
      return profile;
    },
    enabled: status === 'authenticated',
    staleTime: 30_000,
  });
}

export function useProgressionQuery() {
  const status = useAuthStore((state) => state.status);
  const setUser = useAuthStore((state) => state.setUser);

  return useQuery({
    queryKey: AUTH_QUERY_KEYS.progression,
    queryFn: async () => {
      const data = await fetchMyProgression();
      setUser(data.user);
      return data;
    },
    enabled: status === 'authenticated',
    staleTime: 30_000,
  });
}

export function useRegisterMutation() {
  const queryClient = useQueryClient();
  const setSession = useAuthStore((state) => state.setSession);

  return useMutation({
    mutationFn: (input: RegisterInput) => registerAccount(input),
    onSuccess: (session) => {
      setSession(session);
      queryClient.setQueryData(AUTH_QUERY_KEYS.profile, session.user);
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression });
    },
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  const setSession = useAuthStore((state) => state.setSession);

  return useMutation({
    mutationFn: (input: LoginInput) => loginAccount(input),
    onSuccess: (session) => {
      setSession(session);
      queryClient.setQueryData(AUTH_QUERY_KEYS.profile, session.user);
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression });
    },
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  const startLogout = useAuthStore((state) => state.startLogout);
  const clearSession = useAuthStore((state) => state.clearSession);
  const navigate = useNavigate();

  return useMutation({
    onMutate: () => {
      startLogout();
    },
    mutationFn: async () => {
      try {
        await logoutAccount();
      } catch {
        // Even if backend session already expired, clear local auth state cleanly.
      }
    },
    onSettled: () => {
      clearSession(true);
      queryClient.removeQueries({ queryKey: AUTH_QUERY_KEYS.profile });
      queryClient.removeQueries({ queryKey: AUTH_QUERY_KEYS.progression });
      navigate('/', { replace: true });
    },
  });
}

export function useUpdateProfileMutation() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);

  return useMutation({
    mutationFn: (input: UpdateProfileInput) => updateMyProfile(input),
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      queryClient.setQueryData(AUTH_QUERY_KEYS.profile, updatedUser);
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression });
    },
  });
}

export function useUploadAvatarMutation() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);

  return useMutation({
    mutationFn: (file: File) => uploadMyAvatar(file),
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      queryClient.setQueryData(AUTH_QUERY_KEYS.profile, updatedUser);
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression });
    },
  });
}

export function useRemoveAvatarMutation() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);

  return useMutation({
    mutationFn: () => removeMyUploadedAvatar(),
    onSuccess: (updatedUser) => {
      setUser(updatedUser);
      queryClient.setQueryData(AUTH_QUERY_KEYS.profile, updatedUser);
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.progression });
    },
  });
}

export function useActiveSessionsQuery(enabled = true) {
  const status = useAuthStore((state) => state.status);
  return useQuery({
    queryKey: ['auth-sessions'],
    queryFn: () => fetchActiveAuthSessions(),
    enabled: enabled && status === 'authenticated',
    staleTime: 15_000,
  });
}

export function useRevokeSessionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => revokeAuthSession(sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth-sessions'] });
    },
  });
}

export function useRevokeOtherSessionsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => revokeOtherAuthSessions(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth-sessions'] });
    },
  });
}

export function useResendVerificationMutation() {
  return useMutation({
    mutationFn: () => resendEmailVerification(),
  });
}

export function useRequestEmailChangeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RequestEmailChangeInput) => requestAccountEmailChange(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.profile });
    },
  });
}

export function useExportMyDataMutation() {
  return useMutation({
    mutationFn: () => exportMyAccountData(),
  });
}

export function useDeleteAccountMutation() {
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((state) => state.clearSession);
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (input: DeleteAccountInput) => deleteMyAccount(input),
    onSuccess: () => {
      clearSession(true);
      queryClient.clear();
      navigate('/', { replace: true });
    },
  });
}
