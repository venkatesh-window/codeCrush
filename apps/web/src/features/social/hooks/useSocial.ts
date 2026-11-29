import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdminAdjustCompetitionStandingInput,
  AdminModerateUserInput,
  AdvanceTournamentRoundInput,
  ConfirmLeetCodeCompetitionInput,
  CreateCompetitionInput,
  CreateModerationReportInput,
  CreateTournamentInput,
  LeaderboardCategory,
  ResolveModerationReportInput,
  SendFriendRequestInput,
  UpdateCompetitionInput,
} from '@codecrush/shared';
import {
  acceptFriendRequest,
  adjustAdminCompetitionStanding,
  advanceAdminTournamentRound,
  blockUser,
  cancelAdminCompetition,
  cancelFriendRequest,
  confirmCompetitionLeetCode,
  createAdminCompetition,
  createAdminTournament,
  createModerationReport,
  declineFriendRequest,
  fetchAdminCompetitionDetail,
  fetchAdminCompetitionParticipants,
  fetchAdminCompetitionStandings,
  fetchAdminCompetitions,
  fetchAdminSocialReports,
  fetchAdminTournamentDetail,
  fetchAdminTournaments,
  fetchBlockedUsers,
  fetchCompetitionDetail,
  fetchCompetitionResults,
  fetchCompetitionStandings,
  fetchCompetitions,
  fetchFriends,
  fetchFriendsLeaderboard,
  fetchGlobalLeaderboard,
  fetchIncomingFriendRequests,
  fetchNotifications,
  fetchNotificationsUnreadCount,
  fetchOutgoingFriendRequests,
  fetchPublicPlayerProfile,
  fetchSocialActivityFeed,
  fetchTournamentDetail,
  fetchTournamentRoundStandings,
  fetchTournaments,
  fetchWeeklyLeaderboard,
  finalizeAdminCompetition,
  finalizeAdminTournament,
  joinCompetition,
  markAllNotificationsRead,
  markNotificationRead,
  moderateAdminSocialUser,
  publishAdminCompetition,
  publishAdminTournament,
  rebuildAdminLeaderboards,
  registerForCompetition,
  removeFriend,
  resolveAdminSocialReport,
  searchPlayers,
  sendFriendRequest,
  syncCompetitionCodeforces,
  unblockUser,
  updateAdminCompetition,
  withdrawFromCompetition,
} from '@/lib/api';

export const SOCIAL_KEYS = {
  friends: ['social', 'friends'] as const,
  incoming: ['social', 'requests', 'incoming'] as const,
  outgoing: ['social', 'requests', 'outgoing'] as const,
  blocks: ['social', 'blocks'] as const,
  search: (q: string, page: number) => ['social', 'search', q, page] as const,
  profile: (username: string) => ['social', 'profile', username] as const,
  activity: (page: number) => ['social', 'activity', page] as const,
  globalLeaderboard: (metric: LeaderboardCategory, page: number) =>
    ['leaderboards', 'global', metric, page] as const,
  weeklyLeaderboard: (weekOffset: number, page: number) =>
    ['leaderboards', 'weekly', weekOffset, page] as const,
  friendsLeaderboard: (metric: 'WEEKLY_XP' | 'GLOBAL_XP', page: number) =>
    ['leaderboards', 'friends', metric, page] as const,
  competitions: ['competitions', 'list'] as const,
  competition: (slug: string) => ['competitions', 'detail', slug] as const,
  competitionStandings: (id: string, page: number) =>
    ['competitions', 'standings', id, page] as const,
  competitionResults: (id: string) => ['competitions', 'results', id] as const,
  tournaments: ['tournaments', 'list'] as const,
  tournament: (slug: string) => ['tournaments', 'detail', slug] as const,
  tournamentStandings: (id: string, roundId?: string) =>
    ['tournaments', 'standings', id, roundId ?? 'latest'] as const,
  notifications: (page: number, unreadOnly: boolean) =>
    ['notifications', 'list', page, unreadOnly] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
  adminCompetitions: ['admin', 'competitions'] as const,
  adminCompetitionDetail: (id: string) => ['admin', 'competitions', id] as const,
  adminCompetitionParticipants: (id: string) =>
    ['admin', 'competitions', id, 'participants'] as const,
  adminCompetitionStandings: (id: string) => ['admin', 'competitions', id, 'standings'] as const,
  adminTournaments: ['admin', 'tournaments'] as const,
  adminTournamentDetail: (id: string) => ['admin', 'tournaments', id] as const,
  adminReports: ['admin', 'social', 'reports'] as const,
};

export function useFriendsQuery(enabled = true) {
  return useQuery({ queryKey: SOCIAL_KEYS.friends, queryFn: fetchFriends, enabled });
}

export function useIncomingRequestsQuery(enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.incoming,
    queryFn: fetchIncomingFriendRequests,
    enabled,
  });
}

export function useOutgoingRequestsQuery(enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.outgoing,
    queryFn: fetchOutgoingFriendRequests,
    enabled,
  });
}

export function useBlockedUsersQuery(enabled = true) {
  return useQuery({ queryKey: SOCIAL_KEYS.blocks, queryFn: fetchBlockedUsers, enabled });
}

export function usePlayerSearchQuery(q: string, page = 1, enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.search(q, page),
    queryFn: () => searchPlayers(q, page, 20),
    enabled,
  });
}

export function usePublicPlayerProfileQuery(username: string, enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.profile(username),
    queryFn: () => fetchPublicPlayerProfile(username),
    enabled: enabled && Boolean(username),
  });
}

export function useSocialActivityFeedQuery(page = 1, enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.activity(page),
    queryFn: () => fetchSocialActivityFeed(page, 20),
    enabled,
  });
}

export function useSendFriendRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SendFriendRequestInput) => sendFriendRequest(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['social'] });
    },
  });
}

export function useAcceptFriendRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => acceptFriendRequest(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['social'] });
      await qc.invalidateQueries({ queryKey: ['leaderboards', 'friends'] });
    },
  });
}

export function useDeclineFriendRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => declineFriendRequest(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['social'] });
    },
  });
}

export function useCancelFriendRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cancelFriendRequest(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['social'] });
    },
  });
}

export function useRemoveFriendMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (friendId: string) => removeFriend(friendId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['social'] });
      await qc.invalidateQueries({ queryKey: ['leaderboards', 'friends'] });
    },
  });
}

export function useBlockUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => blockUser(userId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['social'] });
      await qc.invalidateQueries({ queryKey: ['leaderboards'] });
    },
  });
}

export function useUnblockUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => unblockUser(userId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['social'] });
      await qc.invalidateQueries({ queryKey: ['leaderboards'] });
    },
  });
}

export function useCreateReportMutation() {
  return useMutation({
    mutationFn: (input: CreateModerationReportInput) => createModerationReport(input),
  });
}

// Leaderboards
export function useGlobalLeaderboardQuery(metric: LeaderboardCategory, page = 1, enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.globalLeaderboard(metric, page),
    queryFn: () => fetchGlobalLeaderboard(metric, page, 20),
    enabled,
  });
}

export function useWeeklyLeaderboardQuery(weekOffset = 0, page = 1, enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.weeklyLeaderboard(weekOffset, page),
    queryFn: () => fetchWeeklyLeaderboard(weekOffset, page, 20),
    enabled,
  });
}

export function useFriendsLeaderboardQuery(
  metric: 'WEEKLY_XP' | 'GLOBAL_XP' = 'WEEKLY_XP',
  page = 1,
  enabled = true,
) {
  return useQuery({
    queryKey: SOCIAL_KEYS.friendsLeaderboard(metric, page),
    queryFn: () => fetchFriendsLeaderboard(metric, page, 20),
    enabled,
  });
}

// Competitions
export function useCompetitionsQuery(enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.competitions,
    queryFn: () => fetchCompetitions(),
    enabled,
  });
}

export function useCompetitionDetailQuery(slug: string, enabled = true, isLive = false) {
  return useQuery({
    queryKey: SOCIAL_KEYS.competition(slug),
    queryFn: () => fetchCompetitionDetail(slug),
    enabled: enabled && Boolean(slug),
    refetchInterval: isLive ? 25_000 : false,
  });
}

export function useCompetitionStandingsQuery(id: string, page = 1, enabled = true, isLive = false) {
  return useQuery({
    queryKey: SOCIAL_KEYS.competitionStandings(id, page),
    queryFn: () => fetchCompetitionStandings(id, page, 25),
    enabled: enabled && Boolean(id),
    refetchInterval: isLive ? 25_000 : false,
  });
}

export function useCompetitionResultsQuery(id: string, enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.competitionResults(id),
    queryFn: () => fetchCompetitionResults(id),
    enabled: enabled && Boolean(id),
  });
}

export function useRegisterCompetitionMutation(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => registerForCompetition(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.competitions });
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.competition(slug) });
      await qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useWithdrawCompetitionMutation(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => withdrawFromCompetition(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.competitions });
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.competition(slug) });
    },
  });
}

export function useJoinCompetitionMutation(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => joinCompetition(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.competition(slug) });
    },
  });
}

export function useSyncCompetitionCodeforcesMutation(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => syncCompetitionCodeforces(id),
    onSuccess: async (_, id) => {
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.competition(slug) });
      await qc.invalidateQueries({ queryKey: ['competitions', 'standings', id] });
    },
  });
}

export function useConfirmCompetitionLeetCodeMutation(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ConfirmLeetCodeCompetitionInput }) =>
      confirmCompetitionLeetCode(id, input),
    onSuccess: async (_, { id }) => {
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.competition(slug) });
      await qc.invalidateQueries({ queryKey: ['competitions', 'standings', id] });
    },
  });
}

// Tournaments
export function useTournamentsQuery(enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.tournaments,
    queryFn: fetchTournaments,
    enabled,
  });
}

export function useTournamentDetailQuery(slug: string, enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.tournament(slug),
    queryFn: () => fetchTournamentDetail(slug),
    enabled: enabled && Boolean(slug),
  });
}

export function useTournamentRoundStandingsQuery(id: string, roundId?: string, enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.tournamentStandings(id, roundId),
    queryFn: () => fetchTournamentRoundStandings(id, roundId),
    enabled: enabled && Boolean(id),
  });
}

// Notifications
export function useNotificationsQuery(page = 1, unreadOnly = false, enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.notifications(page, unreadOnly),
    queryFn: () => fetchNotifications(page, 20, unreadOnly),
    enabled,
  });
}

export function useNotificationsUnreadCountQuery(enabled = true) {
  return useQuery({
    queryKey: SOCIAL_KEYS.unreadCount,
    queryFn: fetchNotificationsUnreadCount,
    enabled,
    refetchInterval: enabled ? 30_000 : false,
  });
}

export function useMarkNotificationReadMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

// Admin hooks
export function useAdminCompetitionsQuery() {
  return useQuery({ queryKey: SOCIAL_KEYS.adminCompetitions, queryFn: fetchAdminCompetitions });
}

export function useAdminCompetitionDetailQuery(id: string) {
  return useQuery({
    queryKey: SOCIAL_KEYS.adminCompetitionDetail(id),
    queryFn: () => fetchAdminCompetitionDetail(id),
    enabled: Boolean(id),
  });
}

export function useAdminCompetitionParticipantsQuery(id: string) {
  return useQuery({
    queryKey: SOCIAL_KEYS.adminCompetitionParticipants(id),
    queryFn: () => fetchAdminCompetitionParticipants(id),
    enabled: Boolean(id),
  });
}

export function useAdminCompetitionStandingsQuery(id: string) {
  return useQuery({
    queryKey: SOCIAL_KEYS.adminCompetitionStandings(id),
    queryFn: () => fetchAdminCompetitionStandings(id),
    enabled: Boolean(id),
  });
}

export function useCreateAdminCompetitionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCompetitionInput) => createAdminCompetition(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'competitions'] });
      await qc.invalidateQueries({ queryKey: ['competitions'] });
    },
  });
}

export function useUpdateAdminCompetitionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCompetitionInput }) =>
      updateAdminCompetition(id, input),
    onSuccess: async (_, { id }) => {
      await qc.invalidateQueries({ queryKey: ['admin', 'competitions'] });
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.adminCompetitionDetail(id) });
    },
  });
}

export function usePublishAdminCompetitionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => publishAdminCompetition(id),
    onSuccess: async (_, id) => {
      await qc.invalidateQueries({ queryKey: ['admin', 'competitions'] });
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.adminCompetitionDetail(id) });
      await qc.invalidateQueries({ queryKey: ['competitions'] });
    },
  });
}

export function useCancelAdminCompetitionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      cancelAdminCompetition(id, reason),
    onSuccess: async (_, { id }) => {
      await qc.invalidateQueries({ queryKey: ['admin', 'competitions'] });
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.adminCompetitionDetail(id) });
      await qc.invalidateQueries({ queryKey: ['competitions'] });
    },
  });
}

export function useFinalizeAdminCompetitionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => finalizeAdminCompetition(id),
    onSuccess: async (_, id) => {
      await qc.invalidateQueries({ queryKey: ['admin', 'competitions'] });
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.adminCompetitionDetail(id) });
      await qc.invalidateQueries({ queryKey: ['competitions'] });
      await qc.invalidateQueries({ queryKey: ['leaderboards'] });
    },
  });
}

export function useAdjustAdminStandingMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: AdminAdjustCompetitionStandingInput }) =>
      adjustAdminCompetitionStanding(id, input),
    onSuccess: async (_, { id }) => {
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.adminCompetitionStandings(id) });
    },
  });
}

export function useAdminTournamentsQuery() {
  return useQuery({ queryKey: SOCIAL_KEYS.adminTournaments, queryFn: fetchAdminTournaments });
}

export function useAdminTournamentDetailQuery(id: string) {
  return useQuery({
    queryKey: SOCIAL_KEYS.adminTournamentDetail(id),
    queryFn: () => fetchAdminTournamentDetail(id),
    enabled: Boolean(id),
  });
}

export function useCreateAdminTournamentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTournamentInput) => createAdminTournament(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'tournaments'] });
      await qc.invalidateQueries({ queryKey: ['tournaments'] });
    },
  });
}

export function usePublishAdminTournamentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => publishAdminTournament(id),
    onSuccess: async (_, id) => {
      await qc.invalidateQueries({ queryKey: ['admin', 'tournaments'] });
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.adminTournamentDetail(id) });
      await qc.invalidateQueries({ queryKey: ['tournaments'] });
    },
  });
}

export function useAdvanceAdminTournamentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: AdvanceTournamentRoundInput }) =>
      advanceAdminTournamentRound(id, input),
    onSuccess: async (_, { id }) => {
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.adminTournamentDetail(id) });
    },
  });
}

export function useFinalizeAdminTournamentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, championUserId }: { id: string; championUserId?: string }) =>
      finalizeAdminTournament(id, championUserId),
    onSuccess: async (_, { id }) => {
      await qc.invalidateQueries({ queryKey: ['admin', 'tournaments'] });
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.adminTournamentDetail(id) });
      await qc.invalidateQueries({ queryKey: ['tournaments'] });
    },
  });
}

export function useAdminSocialReportsQuery() {
  return useQuery({ queryKey: SOCIAL_KEYS.adminReports, queryFn: fetchAdminSocialReports });
}

export function useResolveAdminReportMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ResolveModerationReportInput }) =>
      resolveAdminSocialReport(id, input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.adminReports });
    },
  });
}

export function useModerateAdminUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: AdminModerateUserInput }) =>
      moderateAdminSocialUser(userId, input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: SOCIAL_KEYS.adminReports });
      await qc.invalidateQueries({ queryKey: ['leaderboards'] });
    },
  });
}

export function useRebuildLeaderboardsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: rebuildAdminLeaderboards,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['leaderboards'] });
    },
  });
}
