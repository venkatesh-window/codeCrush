import {
  HealthCheckResponseSchema,
  type AccountActionAckResponse,
  type AchievementItem,
  type AchievementsResponse,
  type ActivityOverviewResponse,
  type AdminAdjustCompetitionStandingInput,
  type AdminAdjustXPInput,
  type AdminAuditLogEntry,
  type AdminCompetitionParticipantEntry,
  type AdminCompletionAuditEntry,
  type AdminDashboardStats,
  type AdminLevelDetail,
  type AdminLevelSummary,
  type AdminModerateUserInput,
  type AdvanceTournamentRoundInput,
  type AuthenticatedProgressionResponse,
  type AuthSessionResponse,
  type BlockedUserEntry,
  type CatalogProblem,
  type ChallengeLaunchSummary,
  type CodeforcesRatingHistoryResponse,
  type CodeforcesSubmissionSyncResponse,
  type CompetitionDetail,
  type CompetitionLeaderboardResponse,
  type CompetitionParticipantStatus,
  type CompetitionResultSummary,
  type CompetitionStandingRow,
  type CompetitionSummary,
  type ConfirmEmailChangeInput,
  type ConfirmLeetCodeCompetitionInput,
  type CreateCompetitionInput,
  type CreateModerationReportInput,
  type CreateProblemInput,
  type CreateTopicInput,
  type CreateTournamentInput,
  type DailyGoalResponse,
  type DeleteAccountInput,
  type Difficulty,
  type ExtensionPairingCodeResponse,
  type ExtensionStatusResponse,
  type ForgotPasswordInput,
  type FriendEntry,
  type FriendRequestEntry,
  type FriendRequestStatus,
  type GamificationConfigSummary,
  type HealthCheckResponse,
  type ImportCommitResult,
  type ImportErrorReportEntry,
  type ImportProblemsCommitInput,
  type ImportProblemsValidateInput,
  type ImportValidationSummary,
  type LeaderboardCategory,
  type LeaderboardResponse,
  type LeaderboardSelfRank,
  type LeetCodeSubmissionSyncResponse,
  type LevelRevisionSummary,
  type LoginInput,
  type ModerationReportEntry,
  type NotificationsResponse,
  type PaginatedResponse,
  type Platform,
  type PlatformAccountSummary,
  type PlatformAccountsResponse,
  type PlatformIntegrationStatusResponse,
  type PlayerSearchResult,
  type ProblemCompletionSummary,
  type ProgressionDiscrepancyEntry,
  type PublicPlayerProfile,
  type PublishLevelInput,
  type RegisterInput,
  type RequestEmailChangeInput,
  type ResetPasswordInput,
  type ResolveModerationReportInput,
  type RewardsSummaryResponse,
  type SaveLevelDraftInput,
  type SendFriendRequestInput,
  type SocialActivityEntry,
  type StreakSummary,
  type TopicSummary,
  type TournamentDetail,
  type TournamentSummary,
  type UpdateAchievementDefinitionInput,
  type UpdateCompetitionInput,
  type UpdateGamificationConfigInput,
  type UpdateProblemInput,
  type UpdateProfileInput,
  type UpdateTopicInput,
  type UpdateTournamentInput,
  type UserDataExportBundle,
  type UserNotificationEntry,
  type UserProfile,
  type UserReconciliationReport,
  type UserSessionSummary,
  type VerifyEmailTokenInput,
  type XPTierSummary,
  type XPTransactionEntry,
} from '@codecrush/shared';
import { API_BASE_URL, apiRequest, apiTextRequest } from './apiClient';

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      qs.set(key, String(val));
    }
  }
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

export async function fetchBackendHealth(signal?: AbortSignal): Promise<HealthCheckResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  const data: unknown = await response.json();
  return HealthCheckResponseSchema.parse(data);
}

export function registerAccount(input: RegisterInput): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>('/api/v1/auth/register', {
    method: 'POST',
    skipAuth: true,
    skipAuthRefresh: true,
    body: JSON.stringify(input),
  });
}

export function loginAccount(input: LoginInput): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>('/api/v1/auth/login', {
    method: 'POST',
    skipAuth: true,
    skipAuthRefresh: true,
    body: JSON.stringify(input),
  });
}

export function logoutAccount(): Promise<{ success: boolean }> {
  return apiRequest<{ success: boolean }>('/api/v1/auth/logout', {
    method: 'POST',
    skipAuth: true,
    skipAuthRefresh: true,
    headers: { 'X-Requested-With': 'CodeCrush' },
  });
}

export function fetchAuthMe(): Promise<UserProfile> {
  return apiRequest<UserProfile>('/api/v1/auth/me', { method: 'GET' });
}

export function fetchMyProfile(): Promise<UserProfile> {
  return apiRequest<UserProfile>('/api/v1/users/me', { method: 'GET' });
}

export function updateMyProfile(input: UpdateProfileInput): Promise<UserProfile> {
  return apiRequest<UserProfile>('/api/v1/users/me', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function uploadMyAvatar(file: File): Promise<UserProfile> {
  const formData = new FormData();
  formData.append('file', file);
  return apiRequest<UserProfile>('/api/v1/users/me/avatar', {
    method: 'POST',
    body: formData,
  });
}

export function removeMyUploadedAvatar(): Promise<UserProfile> {
  return apiRequest<UserProfile>('/api/v1/users/me/avatar', { method: 'DELETE' });
}

export function fetchMyProgression(): Promise<AuthenticatedProgressionResponse> {
  return apiRequest<AuthenticatedProgressionResponse>('/api/v1/progression/me', { method: 'GET' });
}

export interface AdminProblemsQuery {
  search?: string;
  platform?: Platform | '';
  difficulty?: Difficulty | '';
  topic?: string;
  isActive?: 'all' | 'true' | 'false';
  unassignedOnly?: boolean;
  sortBy?: 'createdAt' | 'title' | 'difficulty' | 'platformRating' | 'platform';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export function fetchAdminDashboard(): Promise<AdminDashboardStats> {
  return apiRequest<AdminDashboardStats>('/api/v1/admin/dashboard', { method: 'GET' });
}

export function fetchAdminProblems(
  query: AdminProblemsQuery = {},
): Promise<PaginatedResponse<CatalogProblem>> {
  const qs = buildQuery({
    search: query.search,
    platform: query.platform || undefined,
    difficulty: query.difficulty || undefined,
    topic: query.topic || undefined,
    isActive: query.isActive && query.isActive !== 'all' ? query.isActive : undefined,
    unassignedOnly: query.unassignedOnly ? 'true' : undefined,
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
    page: query.page,
    pageSize: query.pageSize,
  });
  return apiRequest<PaginatedResponse<CatalogProblem>>(`/api/v1/admin/problems${qs}`, {
    method: 'GET',
  });
}

export function exportAdminProblemsCsv(query: AdminProblemsQuery = {}): Promise<string> {
  const qs = buildQuery({
    search: query.search,
    platform: query.platform || undefined,
    difficulty: query.difficulty || undefined,
    topic: query.topic || undefined,
    isActive: query.isActive && query.isActive !== 'all' ? query.isActive : undefined,
  });
  return apiTextRequest(`/api/v1/admin/problems/export${qs}`, { method: 'GET' });
}

export function createAdminProblem(input: CreateProblemInput): Promise<CatalogProblem> {
  return apiRequest<CatalogProblem>('/api/v1/admin/problems', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAdminProblem(id: string, input: UpdateProblemInput): Promise<CatalogProblem> {
  return apiRequest<CatalogProblem>(`/api/v1/admin/problems/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function archiveAdminProblem(id: string, isActive: boolean): Promise<CatalogProblem> {
  return apiRequest<CatalogProblem>(`/api/v1/admin/problems/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
    body: JSON.stringify({ isActive }),
  });
}

export function validateProblemImport(
  input: ImportProblemsValidateInput,
): Promise<ImportValidationSummary> {
  return apiRequest<ImportValidationSummary>('/api/v1/admin/imports/problems/validate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function commitProblemImport(input: ImportProblemsCommitInput): Promise<ImportCommitResult> {
  return apiRequest<ImportCommitResult>('/api/v1/admin/imports/problems/commit', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchImportErrorReportJson(batchId: string): Promise<{
  format: 'json';
  batchId: string;
  fileName: string;
  errors: ImportErrorReportEntry[];
}> {
  return apiRequest(`/api/v1/admin/imports/${encodeURIComponent(batchId)}/report?format=json`, {
    method: 'GET',
  });
}

export function fetchImportErrorReportCsv(batchId: string): Promise<string> {
  return apiTextRequest(`/api/v1/admin/imports/${encodeURIComponent(batchId)}/report?format=csv`, {
    method: 'GET',
  });
}

export function fetchAdminLevels(
  query: {
    worldId?: string;
    publishedState?: 'all' | 'published' | 'unpublished' | 'has_draft';
    search?: string;
  } = {},
): Promise<AdminLevelSummary[]> {
  const qs = buildQuery({
    worldId: query.worldId || undefined,
    publishedState:
      query.publishedState && query.publishedState !== 'all' ? query.publishedState : undefined,
    search: query.search,
  });
  return apiRequest<AdminLevelSummary[]>(`/api/v1/admin/levels${qs}`, { method: 'GET' });
}

export function fetchAdminLevelDetail(levelId: string): Promise<AdminLevelDetail> {
  return apiRequest<AdminLevelDetail>(`/api/v1/admin/levels/${encodeURIComponent(levelId)}`, {
    method: 'GET',
  });
}

export function saveAdminLevelDraft(
  levelId: string,
  input: SaveLevelDraftInput,
): Promise<AdminLevelDetail> {
  return apiRequest<AdminLevelDetail>(`/api/v1/admin/levels/${encodeURIComponent(levelId)}/draft`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function publishAdminLevel(
  levelId: string,
  input: PublishLevelInput = { confirmWarnings: true },
): Promise<AdminLevelDetail> {
  return apiRequest<AdminLevelDetail>(
    `/api/v1/admin/levels/${encodeURIComponent(levelId)}/publish`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export function fetchAdminLevelRevisions(levelId: string): Promise<LevelRevisionSummary[]> {
  return apiRequest<LevelRevisionSummary[]>(
    `/api/v1/admin/levels/${encodeURIComponent(levelId)}/revisions`,
    { method: 'GET' },
  );
}

export function fetchAdminTopics(): Promise<TopicSummary[]> {
  return apiRequest<TopicSummary[]>('/api/v1/admin/topics', { method: 'GET' });
}

export function createAdminTopic(input: CreateTopicInput): Promise<TopicSummary> {
  return apiRequest<TopicSummary>('/api/v1/admin/topics', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAdminTopic(id: string, input: UpdateTopicInput): Promise<TopicSummary> {
  return apiRequest<TopicSummary>(`/api/v1/admin/topics/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function fetchAdminAuditLogs(
  query: {
    page?: number;
    pageSize?: number;
    entityType?: string;
  } = {},
): Promise<PaginatedResponse<AdminAuditLogEntry>> {
  const qs = buildQuery({
    page: query.page,
    pageSize: query.pageSize,
    entityType: query.entityType || undefined,
  });
  return apiRequest<PaginatedResponse<AdminAuditLogEntry>>(`/api/v1/admin/audit-logs${qs}`, {
    method: 'GET',
  });
}

export function fetchPlatformAccounts(): Promise<PlatformAccountsResponse> {
  return apiRequest<PlatformAccountsResponse>('/api/v1/platforms/accounts', {
    method: 'GET',
  });
}

export function connectLeetCodeAccount(username: string): Promise<PlatformAccountSummary> {
  return apiRequest<PlatformAccountSummary>('/api/v1/platforms/accounts/leetcode', {
    method: 'POST',
    body: JSON.stringify({ username }),
  });
}

export function connectCodeforcesAccount(handle: string): Promise<PlatformAccountSummary> {
  return apiRequest<PlatformAccountSummary>('/api/v1/platforms/accounts/codeforces', {
    method: 'POST',
    body: JSON.stringify({ handle }),
  });
}

export function syncCodeforcesAccount(): Promise<PlatformAccountSummary> {
  return apiRequest<PlatformAccountSummary>('/api/v1/platforms/accounts/codeforces/sync', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function fetchCodeforcesRatingHistory(): Promise<CodeforcesRatingHistoryResponse> {
  return apiRequest<CodeforcesRatingHistoryResponse>(
    '/api/v1/platforms/accounts/codeforces/rating',
    {
      method: 'GET',
    },
  );
}

export function fetchPlatformIntegrationStatus(
  platform: Platform,
): Promise<PlatformIntegrationStatusResponse> {
  return apiRequest<PlatformIntegrationStatusResponse>(
    `/api/v1/platforms/accounts/${encodeURIComponent(platform)}/status`,
    { method: 'GET' },
  );
}

export function disconnectPlatformAccount(platform: Platform): Promise<PlatformAccountSummary> {
  return apiRequest<PlatformAccountSummary>(
    `/api/v1/platforms/accounts/${encodeURIComponent(platform)}`,
    { method: 'DELETE' },
  );
}

export function createChallengeLaunch(
  levelId: string,
  problemId: string,
): Promise<ChallengeLaunchSummary> {
  return apiRequest<ChallengeLaunchSummary>('/api/v1/challenges/launches', {
    method: 'POST',
    body: JSON.stringify({ levelId, problemId }),
  });
}

export function fetchActiveChallengeLaunches(): Promise<ChallengeLaunchSummary[]> {
  return apiRequest<ChallengeLaunchSummary[]>('/api/v1/challenges/launches/active', {
    method: 'GET',
  });
}

export function fetchUserProblemCompletions(): Promise<ProblemCompletionSummary[]> {
  return apiRequest<ProblemCompletionSummary[]>('/api/v1/challenges/completions', {
    method: 'GET',
  });
}

export function syncCodeforcesSubmissions(): Promise<CodeforcesSubmissionSyncResponse> {
  return apiRequest<CodeforcesSubmissionSyncResponse>('/api/v1/challenges/codeforces/sync', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function syncLeetCodeSubmissions(): Promise<LeetCodeSubmissionSyncResponse> {
  return apiRequest<LeetCodeSubmissionSyncResponse>('/api/v1/challenges/leetcode/sync', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function confirmWebLeetCodeChallenge(launchId: string): Promise<ProblemCompletionSummary> {
  return apiRequest<ProblemCompletionSummary>('/api/v1/challenges/leetcode/confirm', {
    method: 'POST',
    body: JSON.stringify({ launchId }),
  });
}

export function createExtensionPairingCode(): Promise<ExtensionPairingCodeResponse> {
  return apiRequest<ExtensionPairingCodeResponse>('/api/v1/extensions/pairing-codes', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function fetchExtensionStatus(): Promise<ExtensionStatusResponse> {
  return apiRequest<ExtensionStatusResponse>('/api/v1/extensions/status', {
    method: 'GET',
  });
}

export function revokeAllExtensions(): Promise<{ revokedCount: number }> {
  return apiRequest<{ revokedCount: number }>('/api/v1/extensions/revoke-all', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function fetchAdminCompletions(
  query: {
    page?: number;
    pageSize?: number;
    platform?: string;
    verificationStatus?: string;
    verificationMethod?: string;
    search?: string;
  } = {},
): Promise<PaginatedResponse<AdminCompletionAuditEntry>> {
  const qs = buildQuery({
    page: query.page,
    pageSize: query.pageSize,
    platform: query.platform || undefined,
    verificationStatus: query.verificationStatus || undefined,
    verificationMethod: query.verificationMethod || undefined,
    search: query.search,
  });
  return apiRequest<PaginatedResponse<AdminCompletionAuditEntry>>(
    `/api/v1/admin/completions${qs}`,
    { method: 'GET' },
  );
}

export function rejectAdminCompletion(
  completionId: string,
  reason: string,
): Promise<AdminCompletionAuditEntry> {
  return apiRequest<AdminCompletionAuditEntry>(
    `/api/v1/admin/completions/${encodeURIComponent(completionId)}/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );
}

export function fetchRewardsSummary(): Promise<RewardsSummaryResponse> {
  return apiRequest<RewardsSummaryResponse>('/api/v1/gamification/rewards/summary', {
    method: 'GET',
  });
}

export function fetchRewardsLedger(
  query: { page?: number; pageSize?: number; transactionType?: string } = {},
): Promise<PaginatedResponse<XPTransactionEntry>> {
  const qs = buildQuery({
    page: query.page,
    pageSize: query.pageSize,
    transactionType: query.transactionType || undefined,
  });
  return apiRequest<PaginatedResponse<XPTransactionEntry>>(
    `/api/v1/gamification/rewards/ledger${qs}`,
    { method: 'GET' },
  );
}

export function fetchXPSummary(): Promise<XPTierSummary> {
  return apiRequest<XPTierSummary>('/api/v1/gamification/xp', { method: 'GET' });
}

export function fetchAchievements(): Promise<AchievementsResponse> {
  return apiRequest<AchievementsResponse>('/api/v1/gamification/achievements', { method: 'GET' });
}

export function fetchAchievementByCode(code: string): Promise<AchievementItem> {
  return apiRequest<AchievementItem>(
    `/api/v1/gamification/achievements/${encodeURIComponent(code)}`,
    { method: 'GET' },
  );
}

export function fetchStreaks(): Promise<StreakSummary> {
  return apiRequest<StreakSummary>('/api/v1/gamification/streaks', { method: 'GET' });
}

export function fetchActivityOverview(days = 90): Promise<ActivityOverviewResponse> {
  return apiRequest<ActivityOverviewResponse>(`/api/v1/gamification/activity?days=${days}`, {
    method: 'GET',
  });
}

export function fetchDailyGoal(): Promise<DailyGoalResponse> {
  return apiRequest<DailyGoalResponse>('/api/v1/gamification/daily-goal', { method: 'GET' });
}

export function updateDailyGoal(dailyGoalTarget: number): Promise<DailyGoalResponse> {
  return apiRequest<DailyGoalResponse>('/api/v1/gamification/daily-goal', {
    method: 'PATCH',
    body: JSON.stringify({ dailyGoalTarget }),
  });
}

export function updateUserTimezone(timezone: string): Promise<StreakSummary> {
  return apiRequest<StreakSummary>('/api/v1/gamification/timezone', {
    method: 'PATCH',
    body: JSON.stringify({ timezone }),
  });
}

export function dismissRewardNotification(notificationId: string): Promise<{ dismissed: boolean }> {
  return apiRequest<{ dismissed: boolean }>(
    `/api/v1/gamification/notifications/${encodeURIComponent(notificationId)}/dismiss`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );
}

export function fetchAdminGamificationConfig(): Promise<GamificationConfigSummary> {
  return apiRequest<GamificationConfigSummary>('/api/v1/admin/gamification/config', {
    method: 'GET',
  });
}

export function updateAdminGamificationConfig(
  input: UpdateGamificationConfigInput,
): Promise<GamificationConfigSummary> {
  return apiRequest<GamificationConfigSummary>('/api/v1/admin/gamification/config', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function fetchAdminAchievements(): Promise<AchievementItem[]> {
  return apiRequest<AchievementItem[]>('/api/v1/admin/gamification/achievements', {
    method: 'GET',
  });
}

export function updateAdminAchievement(
  id: string,
  input: UpdateAchievementDefinitionInput,
): Promise<AchievementItem> {
  return apiRequest<AchievementItem>(
    `/api/v1/admin/gamification/achievements/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
}

export function adjustAdminUserXP(input: AdminAdjustXPInput): Promise<XPTransactionEntry> {
  return apiRequest<XPTransactionEntry>('/api/v1/admin/gamification/adjust-xp', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchAdminUserReconciliation(userId: string): Promise<UserReconciliationReport> {
  return apiRequest<UserReconciliationReport>(
    `/api/v1/admin/gamification/users/${encodeURIComponent(userId)}/reconciliation`,
    { method: 'GET' },
  );
}

export function reconcileAdminUser(userId: string): Promise<UserReconciliationReport> {
  return apiRequest<UserReconciliationReport>(
    `/api/v1/admin/gamification/reconcile/${encodeURIComponent(userId)}`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );
}

export function fetchAdminDiscrepancies(): Promise<ProgressionDiscrepancyEntry[]> {
  return apiRequest<ProgressionDiscrepancyEntry[]>('/api/v1/admin/gamification/discrepancies', {
    method: 'GET',
  });
}

export function resolveAdminDiscrepancy(
  id: string,
  resolutionNote?: string,
): Promise<ProgressionDiscrepancyEntry> {
  return apiRequest<ProgressionDiscrepancyEntry>(
    `/api/v1/admin/gamification/discrepancies/${encodeURIComponent(id)}/resolve`,
    {
      method: 'POST',
      body: JSON.stringify({ resolutionNote }),
    },
  );
}

// Phase 7: Social & Friends
export function fetchFriends(): Promise<FriendEntry[]> {
  return apiRequest<FriendEntry[]>('/api/v1/social/friends', { method: 'GET' });
}

export function fetchIncomingFriendRequests(): Promise<FriendRequestEntry[]> {
  return apiRequest<FriendRequestEntry[]>('/api/v1/social/friends/requests/incoming', {
    method: 'GET',
  });
}

export function fetchOutgoingFriendRequests(): Promise<FriendRequestEntry[]> {
  return apiRequest<FriendRequestEntry[]>('/api/v1/social/friends/requests/outgoing', {
    method: 'GET',
  });
}

export function searchPlayers(
  q: string,
  page = 1,
  pageSize = 20,
): Promise<{ items: PlayerSearchResult[]; total: number }> {
  return apiRequest<{ items: PlayerSearchResult[]; total: number }>(
    `/api/v1/social/users/search${buildQuery({ q, page, pageSize })}`,
    { method: 'GET' },
  );
}

export function sendFriendRequest(input: SendFriendRequestInput): Promise<FriendRequestEntry> {
  return apiRequest<FriendRequestEntry>('/api/v1/social/friends/requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function acceptFriendRequest(id: string): Promise<FriendEntry> {
  return apiRequest<FriendEntry>(
    `/api/v1/social/friends/requests/${encodeURIComponent(id)}/accept`,
    { method: 'POST', body: JSON.stringify({}) },
  );
}

export function declineFriendRequest(id: string): Promise<{ status: FriendRequestStatus }> {
  return apiRequest<{ status: FriendRequestStatus }>(
    `/api/v1/social/friends/requests/${encodeURIComponent(id)}/decline`,
    { method: 'POST', body: JSON.stringify({}) },
  );
}

export function cancelFriendRequest(id: string): Promise<{ status: FriendRequestStatus }> {
  return apiRequest<{ status: FriendRequestStatus }>(
    `/api/v1/social/friends/requests/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}

export function removeFriend(friendId: string): Promise<{ removed: boolean }> {
  return apiRequest<{ removed: boolean }>(
    `/api/v1/social/friends/${encodeURIComponent(friendId)}`,
    { method: 'DELETE' },
  );
}

export function fetchBlockedUsers(): Promise<BlockedUserEntry[]> {
  return apiRequest<BlockedUserEntry[]>('/api/v1/social/blocks', { method: 'GET' });
}

export function blockUser(userId: string): Promise<{ blocked: boolean }> {
  return apiRequest<{ blocked: boolean }>(`/api/v1/social/blocks/${encodeURIComponent(userId)}`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function unblockUser(userId: string): Promise<{ unblocked: boolean }> {
  return apiRequest<{ unblocked: boolean }>(`/api/v1/social/blocks/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}

export function fetchPublicPlayerProfile(username: string): Promise<PublicPlayerProfile> {
  return apiRequest<PublicPlayerProfile>(`/api/v1/social/users/${encodeURIComponent(username)}`, {
    method: 'GET',
  });
}

export function fetchSocialActivityFeed(
  page = 1,
  pageSize = 20,
): Promise<PaginatedResponse<SocialActivityEntry>> {
  return apiRequest<PaginatedResponse<SocialActivityEntry>>(
    `/api/v1/social/activity${buildQuery({ page, pageSize })}`,
    { method: 'GET' },
  );
}

export function createModerationReport(
  input: CreateModerationReportInput,
): Promise<{ id: string; status: string }> {
  return apiRequest<{ id: string; status: string }>('/api/v1/social/reports', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

// Leaderboards
export function fetchGlobalLeaderboard(
  metric?: LeaderboardCategory,
  page = 1,
  pageSize = 20,
): Promise<LeaderboardResponse> {
  return apiRequest<LeaderboardResponse>(
    `/api/v1/leaderboards/global${buildQuery({ metric, page, pageSize })}`,
    { method: 'GET' },
  );
}

export function fetchWeeklyLeaderboard(
  weekOffset = 0,
  page = 1,
  pageSize = 20,
): Promise<LeaderboardResponse> {
  return apiRequest<LeaderboardResponse>(
    `/api/v1/leaderboards/weekly${buildQuery({ weekOffset, page, pageSize })}`,
    { method: 'GET' },
  );
}

export function fetchFriendsLeaderboard(
  metric: 'WEEKLY_XP' | 'GLOBAL_XP' = 'WEEKLY_XP',
  page = 1,
  pageSize = 20,
): Promise<LeaderboardResponse> {
  return apiRequest<LeaderboardResponse>(
    `/api/v1/leaderboards/friends${buildQuery({ metric, page, pageSize })}`,
    { method: 'GET' },
  );
}

export function fetchMyLeaderboardRank(
  category: LeaderboardCategory,
): Promise<LeaderboardSelfRank> {
  return apiRequest<LeaderboardSelfRank>(
    `/api/v1/leaderboards/${encodeURIComponent(category)}/me`,
    { method: 'GET' },
  );
}

// Competitions & Tournaments
export function fetchCompetitions(
  params: {
    status?: string;
    visibility?: string;
  } = {},
): Promise<CompetitionSummary[]> {
  return apiRequest<CompetitionSummary[]>(`/api/v1/competitions${buildQuery(params)}`, {
    method: 'GET',
  });
}

export function fetchCompetitionDetail(slug: string): Promise<CompetitionDetail> {
  return apiRequest<CompetitionDetail>(`/api/v1/competitions/${encodeURIComponent(slug)}`, {
    method: 'GET',
  });
}

export function registerForCompetition(
  id: string,
): Promise<{ status: CompetitionParticipantStatus; registeredAt: string }> {
  return apiRequest<{ status: CompetitionParticipantStatus; registeredAt: string }>(
    `/api/v1/competitions/${encodeURIComponent(id)}/register`,
    { method: 'POST', body: JSON.stringify({}) },
  );
}

export function withdrawFromCompetition(id: string): Promise<{ withdrawn: boolean }> {
  return apiRequest<{ withdrawn: boolean }>(
    `/api/v1/competitions/${encodeURIComponent(id)}/register`,
    { method: 'DELETE' },
  );
}

export function joinCompetition(id: string): Promise<{ joined: boolean }> {
  return apiRequest<{ joined: boolean }>(`/api/v1/competitions/${encodeURIComponent(id)}/join`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function syncCompetitionCodeforces(
  id: string,
): Promise<{ newAttemptsCount: number; standing: CompetitionStandingRow | null }> {
  return apiRequest<{ newAttemptsCount: number; standing: CompetitionStandingRow | null }>(
    `/api/v1/competitions/${encodeURIComponent(id)}/codeforces/sync`,
    { method: 'POST', body: JSON.stringify({}) },
  );
}

export function confirmCompetitionLeetCode(
  id: string,
  input: ConfirmLeetCodeCompetitionInput,
): Promise<{ standing: CompetitionStandingRow | null }> {
  return apiRequest<{ standing: CompetitionStandingRow | null }>(
    `/api/v1/competitions/${encodeURIComponent(id)}/leetcode/confirm`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export function fetchCompetitionStandings(
  id: string,
  page = 1,
  pageSize = 25,
): Promise<CompetitionLeaderboardResponse> {
  return apiRequest<CompetitionLeaderboardResponse>(
    `/api/v1/competitions/${encodeURIComponent(id)}/standings${buildQuery({ page, pageSize })}`,
    { method: 'GET' },
  );
}

export function fetchCompetitionResults(id: string): Promise<CompetitionResultSummary> {
  return apiRequest<CompetitionResultSummary>(
    `/api/v1/competitions/${encodeURIComponent(id)}/results`,
    { method: 'GET' },
  );
}

export function fetchTournaments(): Promise<TournamentSummary[]> {
  return apiRequest<TournamentSummary[]>('/api/v1/tournaments', { method: 'GET' });
}

export function fetchTournamentDetail(slug: string): Promise<TournamentDetail> {
  return apiRequest<TournamentDetail>(`/api/v1/tournaments/${encodeURIComponent(slug)}`, {
    method: 'GET',
  });
}

export function fetchTournamentRoundStandings(
  id: string,
  roundId?: string,
  page = 1,
  pageSize = 25,
): Promise<CompetitionLeaderboardResponse> {
  return apiRequest<CompetitionLeaderboardResponse>(
    `/api/v1/tournaments/${encodeURIComponent(id)}/standings${buildQuery({ roundId, page, pageSize })}`,
    { method: 'GET' },
  );
}

// Notifications
export function fetchNotifications(
  page = 1,
  pageSize = 20,
  unreadOnly = false,
): Promise<NotificationsResponse> {
  return apiRequest<NotificationsResponse>(
    `/api/v1/notifications${buildQuery({ page, pageSize, unreadOnly: unreadOnly || undefined })}`,
    { method: 'GET' },
  );
}

export function fetchNotificationsUnreadCount(): Promise<{ unreadCount: number }> {
  return apiRequest<{ unreadCount: number }>('/api/v1/notifications/unread-count', {
    method: 'GET',
  });
}

export function markNotificationRead(id: string): Promise<UserNotificationEntry> {
  return apiRequest<UserNotificationEntry>(`/api/v1/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
    body: JSON.stringify({}),
  });
}

export function markAllNotificationsRead(): Promise<{ updatedCount: number }> {
  return apiRequest<{ updatedCount: number }>('/api/v1/notifications/read-all', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

// Admin Competitions, Tournaments & Moderation
export function fetchAdminCompetitions(): Promise<CompetitionSummary[]> {
  return apiRequest<CompetitionSummary[]>('/api/v1/admin/competitions', { method: 'GET' });
}

export function fetchAdminCompetitionDetail(id: string): Promise<CompetitionDetail> {
  return apiRequest<CompetitionDetail>(`/api/v1/admin/competitions/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}

export function createAdminCompetition(input: CreateCompetitionInput): Promise<CompetitionDetail> {
  return apiRequest<CompetitionDetail>('/api/v1/admin/competitions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAdminCompetition(
  id: string,
  input: UpdateCompetitionInput,
): Promise<CompetitionDetail> {
  return apiRequest<CompetitionDetail>(`/api/v1/admin/competitions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function publishAdminCompetition(id: string): Promise<CompetitionDetail> {
  return apiRequest<CompetitionDetail>(
    `/api/v1/admin/competitions/${encodeURIComponent(id)}/publish`,
    { method: 'POST', body: JSON.stringify({}) },
  );
}

export function cancelAdminCompetition(id: string, reason: string): Promise<CompetitionDetail> {
  return apiRequest<CompetitionDetail>(
    `/api/v1/admin/competitions/${encodeURIComponent(id)}/cancel`,
    { method: 'POST', body: JSON.stringify({ reason }) },
  );
}

export function finalizeAdminCompetition(
  id: string,
): Promise<{ standings: CompetitionStandingRow[]; rewardsAwardedCount: number }> {
  return apiRequest<{ standings: CompetitionStandingRow[]; rewardsAwardedCount: number }>(
    `/api/v1/admin/competitions/${encodeURIComponent(id)}/finalize`,
    { method: 'POST', body: JSON.stringify({}) },
  );
}

export function fetchAdminCompetitionParticipants(
  id: string,
): Promise<AdminCompetitionParticipantEntry[]> {
  return apiRequest<AdminCompetitionParticipantEntry[]>(
    `/api/v1/admin/competitions/${encodeURIComponent(id)}/participants`,
    { method: 'GET' },
  );
}

export function fetchAdminCompetitionStandings(
  id: string,
): Promise<CompetitionLeaderboardResponse> {
  return apiRequest<CompetitionLeaderboardResponse>(
    `/api/v1/admin/competitions/${encodeURIComponent(id)}/standings`,
    { method: 'GET' },
  );
}

export function adjustAdminCompetitionStanding(
  id: string,
  input: AdminAdjustCompetitionStandingInput,
): Promise<CompetitionStandingRow[]> {
  return apiRequest<CompetitionStandingRow[]>(
    `/api/v1/admin/competitions/${encodeURIComponent(id)}/standings/adjust`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export function fetchAdminTournaments(): Promise<TournamentSummary[]> {
  return apiRequest<TournamentSummary[]>('/api/v1/admin/tournaments', { method: 'GET' });
}

export function fetchAdminTournamentDetail(id: string): Promise<TournamentDetail> {
  return apiRequest<TournamentDetail>(`/api/v1/admin/tournaments/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}

export function createAdminTournament(input: CreateTournamentInput): Promise<TournamentDetail> {
  return apiRequest<TournamentDetail>('/api/v1/admin/tournaments', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAdminTournament(
  id: string,
  input: UpdateTournamentInput,
): Promise<TournamentDetail> {
  return apiRequest<TournamentDetail>(`/api/v1/admin/tournaments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function publishAdminTournament(id: string): Promise<TournamentDetail> {
  return apiRequest<TournamentDetail>(
    `/api/v1/admin/tournaments/${encodeURIComponent(id)}/publish`,
    { method: 'POST', body: JSON.stringify({}) },
  );
}

export function advanceAdminTournamentRound(
  id: string,
  input: AdvanceTournamentRoundInput,
): Promise<{ promotedUserIds: string[]; skippedReasons: string[] }> {
  return apiRequest<{ promotedUserIds: string[]; skippedReasons: string[] }>(
    `/api/v1/admin/tournaments/${encodeURIComponent(id)}/advance`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export function finalizeAdminTournament(
  id: string,
  championUserId?: string,
): Promise<TournamentDetail> {
  return apiRequest<TournamentDetail>(
    `/api/v1/admin/tournaments/${encodeURIComponent(id)}/finalize`,
    { method: 'POST', body: JSON.stringify({ championUserId }) },
  );
}

export function fetchAdminSocialReports(): Promise<ModerationReportEntry[]> {
  return apiRequest<ModerationReportEntry[]>('/api/v1/admin/social/reports', { method: 'GET' });
}

export function resolveAdminSocialReport(
  id: string,
  input: ResolveModerationReportInput,
): Promise<ModerationReportEntry> {
  return apiRequest<ModerationReportEntry>(
    `/api/v1/admin/social/reports/${encodeURIComponent(id)}/resolve`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export function moderateAdminSocialUser(
  userId: string,
  input: AdminModerateUserInput,
): Promise<{ updated: boolean }> {
  return apiRequest<{ updated: boolean }>(
    `/api/v1/admin/social/users/${encodeURIComponent(userId)}/moderate`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export function rebuildAdminLeaderboards(): Promise<{
  rebuilt: Array<{ snapshotKey: string; totalEligiblePlayers: number; lastComputedAt: string }>;
}> {
  return apiRequest('/api/v1/admin/leaderboards/rebuild', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

// Phase 8 Auth Hardening & Account Privacy Management
export function forgotPasswordAccount(
  input: ForgotPasswordInput,
): Promise<AccountActionAckResponse> {
  return apiRequest<AccountActionAckResponse>('/api/v1/auth/forgot-password', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify(input),
  });
}

export function resetPasswordAccount(input: ResetPasswordInput): Promise<{ reset: boolean }> {
  return apiRequest<{ reset: boolean }>('/api/v1/auth/reset-password', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify(input),
  });
}

export function verifyEmailAccount(input: VerifyEmailTokenInput): Promise<{ verified: boolean }> {
  return apiRequest<{ verified: boolean }>('/api/v1/auth/verify-email', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify(input),
  });
}

export function resendEmailVerification(): Promise<AccountActionAckResponse> {
  return apiRequest<AccountActionAckResponse>('/api/v1/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function requestAccountEmailChange(
  input: RequestEmailChangeInput,
): Promise<AccountActionAckResponse> {
  return apiRequest<AccountActionAckResponse>('/api/v1/auth/email-change/request', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function confirmAccountEmailChange(
  input: ConfirmEmailChangeInput,
): Promise<{ updated: boolean }> {
  return apiRequest<{ updated: boolean }>('/api/v1/auth/email-change/confirm', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify(input),
  });
}

export function fetchActiveAuthSessions(): Promise<UserSessionSummary[]> {
  return apiRequest<UserSessionSummary[]>('/api/v1/auth/sessions', { method: 'GET' });
}

export function revokeAuthSession(sessionId: string): Promise<{ revoked: boolean }> {
  return apiRequest<{ revoked: boolean }>(
    `/api/v1/auth/sessions/${encodeURIComponent(sessionId)}`,
    { method: 'DELETE' },
  );
}

export function revokeOtherAuthSessions(): Promise<{ revokedCount: number }> {
  return apiRequest<{ revokedCount: number }>('/api/v1/auth/sessions/revoke-others', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function exportMyAccountData(): Promise<UserDataExportBundle> {
  return apiRequest<UserDataExportBundle>('/api/v1/users/me/export', { method: 'GET' });
}

export function deleteMyAccount(input: DeleteAccountInput): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>('/api/v1/users/me/delete', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
