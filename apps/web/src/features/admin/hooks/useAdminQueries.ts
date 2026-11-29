import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateProblemInput,
  CreateTopicInput,
  ImportProblemsCommitInput,
  ImportProblemsValidateInput,
  PublishLevelInput,
  SaveLevelDraftInput,
  UpdateProblemInput,
  UpdateTopicInput,
} from '@codecrush/shared';
import {
  archiveAdminProblem,
  commitProblemImport,
  createAdminProblem,
  createAdminTopic,
  fetchAdminAuditLogs,
  fetchAdminCompletions,
  fetchAdminDashboard,
  fetchAdminLevelDetail,
  fetchAdminLevels,
  fetchAdminProblems,
  fetchAdminTopics,
  publishAdminLevel,
  rejectAdminCompletion,
  saveAdminLevelDraft,
  updateAdminProblem,
  updateAdminTopic,
  validateProblemImport,
  type AdminProblemsQuery,
} from '@/lib/api';

export const ADMIN_KEYS = {
  dashboard: ['admin', 'dashboard'] as const,
  problems: (query: AdminProblemsQuery) => ['admin', 'problems', query] as const,
  levels: (query: { worldId?: string; publishedState?: string; search?: string }) =>
    ['admin', 'levels', query] as const,
  levelDetail: (levelId: string) => ['admin', 'level', levelId] as const,
  topics: ['admin', 'topics'] as const,
  auditLogs: (query: { page?: number; entityType?: string }) =>
    ['admin', 'audit-logs', query] as const,
};

export function useAdminDashboardQuery() {
  return useQuery({
    queryKey: ADMIN_KEYS.dashboard,
    queryFn: fetchAdminDashboard,
  });
}

export function useAdminProblemsQuery(query: AdminProblemsQuery, enabled = true) {
  return useQuery({
    queryKey: ADMIN_KEYS.problems(query),
    queryFn: () => fetchAdminProblems(query),
    enabled,
  });
}

export function useAdminLevelsQuery(
  query: {
    worldId?: string;
    publishedState?: 'all' | 'published' | 'unpublished' | 'has_draft';
    search?: string;
  } = {},
) {
  return useQuery({
    queryKey: ADMIN_KEYS.levels(query),
    queryFn: () => fetchAdminLevels(query),
  });
}

export function useAdminLevelDetailQuery(levelId: string) {
  return useQuery({
    queryKey: ADMIN_KEYS.levelDetail(levelId),
    queryFn: () => fetchAdminLevelDetail(levelId),
    enabled: Boolean(levelId),
  });
}

export function useAdminTopicsQuery() {
  return useQuery({
    queryKey: ADMIN_KEYS.topics,
    queryFn: fetchAdminTopics,
  });
}

export function useAdminAuditLogsQuery(query: {
  page?: number;
  pageSize?: number;
  entityType?: string;
}) {
  return useQuery({
    queryKey: ADMIN_KEYS.auditLogs(query),
    queryFn: () => fetchAdminAuditLogs(query),
  });
}

export function useCreateProblemMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProblemInput) => createAdminProblem(input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin', 'problems'] }),
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard }),
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.topics }),
      ]);
    },
  });
}

export function useUpdateProblemMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateProblemInput }) =>
      updateAdminProblem(id, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin', 'problems'] }),
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard }),
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.topics }),
        qc.invalidateQueries({ queryKey: ['admin', 'level'] }),
      ]);
    },
  });
}

export function useArchiveProblemMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      archiveAdminProblem(id, isActive),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin', 'problems'] }),
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard }),
        qc.invalidateQueries({ queryKey: ['admin', 'level'] }),
      ]);
    },
  });
}

export function useValidateImportMutation() {
  return useMutation({
    mutationFn: (input: ImportProblemsValidateInput) => validateProblemImport(input),
  });
}

export function useCommitImportMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ImportProblemsCommitInput) => commitProblemImport(input),
    onSuccess: async (data) => {
      if (!data.dryRun) {
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['admin', 'problems'] }),
          qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard }),
          qc.invalidateQueries({ queryKey: ADMIN_KEYS.topics }),
          qc.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
        ]);
      }
    },
  });
}

export function useSaveLevelDraftMutation(levelId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveLevelDraftInput) => saveAdminLevelDraft(levelId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.levelDetail(levelId) }),
        qc.invalidateQueries({ queryKey: ['admin', 'levels'] }),
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard }),
      ]);
    },
  });
}

export function usePublishLevelMutation(levelId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PublishLevelInput) => publishAdminLevel(levelId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.levelDetail(levelId) }),
        qc.invalidateQueries({ queryKey: ['admin', 'levels'] }),
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard }),
        qc.invalidateQueries({ queryKey: ['progression'] }),
        qc.invalidateQueries({ queryKey: ['levels'] }),
      ]);
    },
  });
}

export function useCreateTopicMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTopicInput) => createAdminTopic(input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.topics }),
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard }),
      ]);
    },
  });
}

export function useUpdateTopicMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTopicInput }) =>
      updateAdminTopic(id, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ADMIN_KEYS.topics }),
        qc.invalidateQueries({ queryKey: ['admin', 'problems'] }),
      ]);
    },
  });
}

export function useAdminCompletionsQuery(query: {
  page?: number;
  pageSize?: number;
  platform?: string;
  verificationStatus?: string;
  verificationMethod?: string;
  search?: string;
}) {
  return useQuery({
    queryKey: ['admin', 'completions', query],
    queryFn: () => fetchAdminCompletions(query),
  });
}

export function useRejectAdminCompletionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ completionId, reason }: { completionId: string; reason: string }) =>
      rejectAdminCompletion(completionId, reason),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin', 'completions'] }),
        qc.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
        qc.invalidateQueries({ queryKey: ['progression'] }),
      ]);
    },
  });
}
