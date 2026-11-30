import type {
  AchievementCategory,
  ChallengeLaunchStatus,
  CompetitionAttemptStatus,
  CompetitionParticipantStatus,
  CompetitionStatus,
  CompetitionVerificationPolicy,
  CompetitionVisibility,
  CompletionVerificationStatus,
  Difficulty,
  ExternalSubmissionVerdict,
  FriendRequestStatus,
  ImportBatchStatus,
  ImportRowStatus,
  ImportSourceFormat,
  LeaderboardCategory,
  LevelStatus,
  ModerationReportStatus,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  ProblemChallengeState,
  ProblemSlotState,
  ProfileVisibility,
  ReconciliationDiscrepancyStatus,
  RevisionStatus,
  SocialActivityType,
  TournamentStatus,
  UserNotificationType,
  UserRole,
  VerificationMethod,
  WorldTheme,
  XPTransactionType,
} from './enums';

export interface User {
  id: string;
  username: string;
  avatar: string;
  totalXP: number;
  currentLevel: number;
  completedLevels: number;
  role?: UserRole;
  email?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  streakDays?: number;
  rankTitle?: string;
  createdAt?: string;
}

export interface UserProfile extends User {
  email: string;
  emailVerified?: boolean;
  pendingEmail?: string | null;
  role: UserRole;
  problemsSolved: number;
  currentWorldId: string;
  currentWorldName: string;
  progressPercentage: number;
  createdAt: string;
  timezone?: string;
  dailyGoalTarget?: number;
  gameCompletedAt?: string | null;
  xpTier?: XPTierSummary;
  profileVisibility?: ProfileVisibility;
  showOnLeaderboard?: boolean;
  shareActivityFeed?: boolean;
  hiddenActivityTypes?: SocialActivityType[];
  notificationPrefs?: Record<string, boolean>;
  isCompetitionSuspended?: boolean;
}

export interface AuthSessionResponse {
  accessToken: string;
  user: UserProfile;
}

export interface World {
  id: string;
  name: string;
  description: string;
  theme: WorldTheme;
  startLevel: number;
  endLevel: number;
  subtitle?: string;
  badgeLabel?: string;
}

export interface TopicSummary {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  problemCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CatalogProblem {
  id: string;
  platform: Platform;
  title: string;
  externalProblemKey: string;
  problemUrl: string;
  difficulty: Difficulty;
  topics: TopicSummary[];
  platformRating?: number | null;
  description?: string | null;
  isActive: boolean;
  assignedLevelsCount?: number;
  assignedLevelNumbers?: number[];
  createdAt: string;
  updatedAt: string;
}

export interface Problem {
  id: string;
  title: string;
  platform: Platform;
  externalProblemId: string;
  externalProblemKey?: string;
  difficulty: Difficulty;
  externalUrl: string;
  problemUrl?: string;
  platformRating?: number | null;
  order?: number;
  topicTags?: string[];
  slotState?: ProblemSlotState;
  isCompleted?: boolean;
  challengeState?: ProblemChallengeState;
  verificationMethod?: VerificationMethod | null;
  verificationStatus?: CompletionVerificationStatus | null;
  activeLaunchId?: string | null;
  activeLaunchExpiresAt?: string | null;
}

export interface Level {
  id: string;
  levelNumber: number;
  worldId: string;
  title: string;
  description?: string;
  difficulty: Difficulty;
  status: LevelStatus;
  problems: Problem[];
  stars: number;
  isMilestone?: boolean;
  isCurrent?: boolean;
  isPublished?: boolean;
  publishedRevisionNumber?: number;
  completedProblemCount?: number;
  xpReward?: number;
  focusTopic?: string;
}

export interface WorldProgressSummary {
  worldId: string;
  completedCount: number;
  totalCount: number;
  earnedStars: number;
  maxStars: number;
  isUnlocked: boolean;
  isCompleted: boolean;
}

export interface AuthenticatedProgressionResponse {
  user: UserProfile;
  worlds: World[];
  levels: Level[];
  worldSummaries: WorldProgressSummary[];
  totalStarsEarned: number;
  maxTotalStars: number;
  xpSummary?: XPTierSummary;
  streakSummary?: StreakSummary;
  dailyGoal?: DailyGoalResponse;
  pendingCelebrations?: RewardNotificationSummary[];
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface NormalizedImportProblemPayload {
  platform: Platform;
  title: string;
  externalProblemKey: string;
  problemUrl: string;
  difficulty: Difficulty;
  topics: string[];
  platformRating: number | null;
  description: string | null;
}

export interface ImportRowPreview {
  rowNumber: number;
  status: ImportRowStatus;
  raw: Record<string, unknown>;
  normalized?: NormalizedImportProblemPayload;
  errors: string[];
  warnings: string[];
}

export interface ImportErrorReportEntry {
  rowNumber: number;
  status: ImportRowStatus;
  platform?: string;
  externalProblemKey?: string;
  title?: string;
  errors: string[];
  warnings: string[];
}

export interface ImportValidationSummary {
  batchId: string;
  fileName: string;
  format: ImportSourceFormat;
  status: ImportBatchStatus;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  warningCount: number;
  previewRows: ImportRowPreview[];
  errors: ImportErrorReportEntry[];
  createdAt: string;
}

export interface ImportCommitResult {
  batchId: string;
  status: ImportBatchStatus;
  dryRun: boolean;
  importedCount: number;
  skippedCount: number;
  invalidRows: number;
  duplicateRows: number;
  committedAt?: string | null;
}

export interface LevelRevisionSlot {
  id?: string;
  slotOrder: number;
  problemId: string;
  problem: CatalogProblem;
}

export interface LevelAdvisoryWarning {
  code: 'DIFFICULTY_SPIKE' | 'LOW_TOPIC_DIVERSITY' | 'CROSS_LEVEL_REUSE' | 'INACTIVE_PROBLEM';
  severity: 'warning';
  message: string;
  problemId?: string;
  slotOrder?: number;
  relatedLevelNumbers?: number[];
}

export interface LevelRevisionSummary {
  id: string;
  levelId: string;
  revisionNumber: number;
  status: RevisionStatus;
  title: string;
  description?: string | null;
  difficulty: Difficulty;
  focusTopic?: string | null;
  xpReward: number;
  isMilestone: boolean;
  changeNote?: string | null;
  createdById?: string | null;
  createdByUsername?: string | null;
  publishedById?: string | null;
  publishedByUsername?: string | null;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  slots: LevelRevisionSlot[];
}

export interface AdminLevelSummary {
  id: string;
  levelNumber: number;
  worldId: string;
  worldName: string;
  title: string;
  description?: string | null;
  difficulty: Difficulty;
  focusTopic?: string | null;
  xpReward: number;
  isMilestone: boolean;
  isPublished: boolean;
  publishedSlotCount: number;
  draftSlotCount: number;
  hasUnpublishedChanges: boolean;
  publishedRevisionNumber?: number | null;
  draftRevisionNumber?: number | null;
  updatedAt: string;
}

export interface AdminLevelDetail {
  level: AdminLevelSummary;
  publishedRevision: LevelRevisionSummary | null;
  draftRevision: LevelRevisionSummary | null;
  revisions: LevelRevisionSummary[];
  warnings: LevelAdvisoryWarning[];
}

export interface AdminDashboardStats {
  totalProblems: number;
  activeProblems: number;
  archivedProblems: number;
  leetcodeProblems: number;
  codeforcesProblems: number;
  totalLevels: number;
  publishedLevels: number;
  incompleteLevels: number;
  draftLevelsWithChanges: number;
  totalTopics: number;
  recentAuditLogs: AdminAuditLogEntry[];
}

export interface AdminAuditLogEntry {
  id: string;
  actorId?: string | null;
  actorUsername?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface PlatformAccountSummary {
  id: string | null;
  platform: Platform;
  platformUsername: string | null;
  normalizedUsername: string | null;
  connectionStatus: PlatformConnectionStatus;
  profileUrl: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  currentRating: number | null;
  maximumRating: number | null;
  currentRank: string | null;
  maximumRank: string | null;
  lastOnlineAt: string | null;
  lastProfileSyncAt: string | null;
  lastSyncStatus: PlatformSyncStatus;
  lastSuccessfulApiAt: string | null;
  lastFailedApiAt: string | null;
  lastErrorCategory: string | null;
  lastErrorMessage: string | null;
  contestCount: number;
}

export interface PlatformAccountsResponse {
  accounts: PlatformAccountSummary[];
  leetcode: PlatformAccountSummary;
  codeforces: PlatformAccountSummary;
}

export interface CodeforcesRatingPoint {
  contestId: number;
  contestName: string;
  rank: number;
  oldRating: number;
  newRating: number;
  ratingUpdateTimeSeconds: number;
  ratedAt: string;
}

export interface CodeforcesRatingHistoryResponse {
  handle: string | null;
  connectionStatus: PlatformConnectionStatus;
  contestCount: number;
  currentRating: number | null;
  maximumRating: number | null;
  currentRank: string | null;
  maximumRank: string | null;
  lastProfileSyncAt: string | null;
  cached: boolean;
  history: CodeforcesRatingPoint[];
}

export interface PlatformIntegrationStatusResponse {
  platform: Platform;
  connectionStatus: PlatformConnectionStatus;
  platformUsername: string | null;
  lastSyncStatus: PlatformSyncStatus;
  lastProfileSyncAt: string | null;
  lastSuccessfulApiAt: string | null;
  lastFailedApiAt: string | null;
  lastErrorCategory: string | null;
  lastErrorMessage: string | null;
}

/**
 * Phase 5 Preparation Contracts (interface definitions only in Phase 4).
 * Automated submission tracking and extension pairing are deferred to Phase 5.
 */
export interface ExternalSubmissionEventContract {
  platform: Platform;
  platformUsername: string;
  externalProblemKey: string;
  externalSubmissionId: string;
  verdict: ExternalSubmissionVerdict;
  submittedAt: string;
  platformAccountId: string;
}

export interface ExtensionPairingSessionContract {
  pairingSessionId: string;
  userId: string;
  extensionId: string;
  pairedAt: string;
  expiresAt: string;
  linkedPlatforms: Array<{
    platform: Platform;
    platformAccountId: string;
    platformUsername: string;
    connectionStatus: PlatformConnectionStatus;
  }>;
}

export interface ExtensionAccountVerificationClaimContract {
  platform: Platform;
  detectedUsername: string;
  pairingSessionId: string;
  observedAt: string;
}

export interface DemoProgressionState {
  user: User;
  currentLevel: number;
  completedLevelNumbers: number[];
  starsByLevel: Record<number, number>;
  completedProblemIdsByLevel: Record<number, string[]>;
  isDemoMode: true;
}

export type ThemeMode = 'light' | 'dark';
export type MapDirection = 'top-to-bottom' | 'bottom-to-top';

export interface GameSettings {
  themeMode: ThemeMode;
  soundEnabled: boolean;
  reducedMotion: boolean;
  mapDirection: MapDirection;
  showLockedHints: boolean;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded' | 'error';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: {
    status: 'up' | 'down';
    latencyMs?: number;
    message?: string;
  };
  mongodb?: {
    status: 'up' | 'down' | 'not_configured';
    latencyMs?: number;
    message?: string;
  };
}

export interface ChallengeLaunchSummary {
  id: string;
  userId: string;
  problemId: string;
  levelId: string;
  levelRevisionId: string;
  levelNumber: number;
  platform: Platform;
  externalProblemKey: string;
  externalUrl: string;
  status: ChallengeLaunchStatus;
  launchedAt: string;
  expiresAt: string;
}

export interface CodeforcesSubmissionSyncResponse {
  syncedAt: string;
  handle: string;
  processedSubmissions: number;
  matchedCompletions: number;
  newlyVerifiedAccount: boolean;
  cursorSubmissionId: string | null;
  pagesFetched: number;
  warnings: string[];
}

export interface LeetCodeSubmissionSyncResponse {
  syncedAt: string;
  handle: string;
  processedSubmissions: number;
  matchedCompletions: number;
  newlyVerifiedAccount: boolean;
  warnings: string[];
}

export interface ExtensionPairingCodeResponse {
  pairingCode: string;
  expiresAt: string;
  ttlSeconds: number;
}

export interface ExtensionUserSummary {
  id: string;
  username: string;
  displayName: string | null;
  leetcodeUsername: string | null;
  leetcodeConnectionStatus: PlatformConnectionStatus;
}

export interface ExtensionExchangeResponse {
  accessToken: string;
  refreshToken: string;
  installationId: string;
  expiresAt: string;
  user: ExtensionUserSummary;
}

export interface ExtensionInstallationSummary {
  id: string;
  installationId: string;
  deviceName: string | null;
  lastUsedAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface ExtensionStatusResponse {
  connected: boolean;
  installationCount: number;
  activeInstallations: ExtensionInstallationSummary[];
  linkedLeetCodeUsername: string | null;
  linkedLeetCodeStatus: PlatformConnectionStatus;
  user?: ExtensionUserSummary;
}

export interface ExtensionActiveChallenge {
  launchId: string;
  problemId: string;
  problemTitle: string;
  externalProblemKey: string;
  problemUrl: string;
  difficulty: Difficulty;
  levelId: string;
  levelNumber: number;
  levelTitle: string;
  worldId: string;
  worldName: string;
  launchedAt: string;
  expiresAt: string;
  status: ChallengeLaunchStatus;
  alreadyCompleted: boolean;
}

export interface ProblemCompletionSummary {
  id: string;
  userId: string;
  problemId: string;
  problemTitle: string;
  externalProblemKey: string;
  levelId: string | null;
  levelNumber: number | null;
  levelRevisionId: string | null;
  platform: Platform | null;
  platformSubmissionId: string | null;
  challengeLaunchId: string | null;
  verificationMethod: VerificationMethod | null;
  verificationStatus: CompletionVerificationStatus;
  submittedAt: string | null;
  verifiedAt: string | null;
  solvedAt: string;
}

export interface AdminCompletionAuditEntry extends ProblemCompletionSummary {
  username: string;
  launchedAt: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface XPTierConfig {
  name: string;
  minXP: number;
}

export interface StarThresholdConfig {
  minCompleted: number;
  stars: number;
}

export interface StreakMilestoneConfig {
  days: number;
  bonusXP: number;
  achievementCode: string;
}

export interface XPTierSummary {
  totalXP: number;
  currentTierName: string;
  currentTierMinXP: number;
  nextTierName: string | null;
  nextTierMinXP: number | null;
  xpIntoCurrentTier: number;
  xpNeededForNextTier: number;
  tierProgressPercent: number;
}

export interface XPBreakdownEntry {
  transactionType: XPTransactionType;
  totalAmount: number;
  transactionCount: number;
}

export interface XPTransactionEntry {
  id: string;
  userId: string;
  amount: number;
  transactionType: XPTransactionType;
  idempotencyKey: string;
  sourceCompletionId: string | null;
  sourceLevelId: string | null;
  sourceAchievementId: string | null;
  sourceCompetitionId?: string | null;
  reversedTransactionId: string | null;
  description: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface RewardsSummaryResponse {
  totalXP: number;
  tier: XPTierSummary;
  breakdown: XPBreakdownEntry[];
  recentTransactions: XPTransactionEntry[];
  dailyGoal: DailyGoalResponse;
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: string | null;
  timezone: string;
  todayLocalDate: string;
  isTodayActive: boolean;
  nextMilestoneDays: number | null;
  nextMilestoneBonusXP: number | null;
}

export interface DailyActivityEntry {
  activityDate: string;
  completedProblems: number;
  xpEarned: number;
  goalTarget: number;
  goalCompleted: boolean;
}

export interface DailyGoalResponse {
  target: number;
  allowedTargets: number[];
  completedToday: number;
  goalCompleted: boolean;
  timezone: string;
  todayLocalDate: string;
  bonusXP: number;
}

export interface ActivityOverviewResponse {
  streak: StreakSummary;
  dailyGoal: DailyGoalResponse;
  calendar: DailyActivityEntry[];
  recentDays: DailyActivityEntry[];
}

export interface AchievementItem {
  id: string;
  code: string;
  name: string;
  description: string;
  iconKey: string;
  category: AchievementCategory;
  targetValue: number;
  rewardXP: number;
  isActive: boolean;
  displayOrder: number;
  progress: number;
  isUnlocked: boolean;
  unlockedAt: string | null;
  revokedAt: string | null;
}

export interface AchievementsResponse {
  unlockedCount: number;
  totalCount: number;
  totalAchievementXP: number;
  achievements: AchievementItem[];
}

export interface RewardNotificationSummary {
  id: string;
  eventKey: string;
  levelId: string | null;
  levelNumber: number | null;
  starsEarned: number;
  xpAwarded: number;
  levelBonusXP: number;
  unlockedNextLevelNumber: number | null;
  unlockedAchievements: Array<{ code: string; name: string; rewardXP: number }>;
  isGameCompleted: boolean;
  createdAt: string;
}

export interface GamificationConfigSummary {
  id: string;
  easyProblemXP: number;
  mediumProblemXP: number;
  hardProblemXP: number;
  levelCompletionBonusXP: number;
  dailyFirstCompletionXP: number;
  dailyGoalBonusXP: number;
  dailyGoalOptions: number[];
  streakMilestones: StreakMilestoneConfig[];
  xpTiers: XPTierConfig[];
  starThresholds: StarThresholdConfig[];
  updatedById?: string | null;
  updatedAt: string;
}

export interface ProgressionDiscrepancyEntry {
  id: string;
  userId: string;
  username?: string;
  levelId: string;
  levelNumber?: number | null;
  completionId: string | null;
  reason: string;
  status: ReconciliationDiscrepancyStatus;
  resolvedById: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface UserReconciliationReport {
  userId: string;
  username: string;
  persistedTotalXP: number;
  ledgerSumXP: number;
  discrepancyXP: number;
  completedProblemsCount: number;
  completedLevelsCount: number;
  currentLevel: number;
  currentStreak: number;
  longestStreak: number;
  openDiscrepancies: ProgressionDiscrepancyEntry[];
}

export type RelationshipStatus =
  'SELF' | 'FRIEND' | 'PENDING_SENT' | 'PENDING_RECEIVED' | 'BLOCKED' | 'BLOCKED_BY' | 'NONE';

export interface PlayerSearchResult {
  userId: string;
  username: string;
  displayName: string | null;
  avatar: string;
  avatarUrl: string | null;
  currentLevel: number;
  totalXP: number;
  tierName: string;
  profileVisibility: ProfileVisibility;
  relationship: RelationshipStatus;
  friendRequestId: string | null;
}

export interface FriendEntry {
  friendshipId: string;
  userId: string;
  username: string;
  displayName: string | null;
  avatar: string;
  avatarUrl: string | null;
  currentLevel: number;
  totalXP: number;
  tierName: string;
  currentStreak: number;
  profileVisibility: ProfileVisibility;
  connectedSince: string;
}

export interface FriendRequestEntry {
  id: string;
  status: FriendRequestStatus;
  direction: 'INCOMING' | 'OUTGOING';
  user: {
    userId: string;
    username: string;
    displayName: string | null;
    avatar: string;
    avatarUrl: string | null;
    currentLevel: number;
    tierName: string;
  };
  createdAt: string;
  respondedAt: string | null;
}

export interface BlockedUserEntry {
  blockId: string;
  userId: string;
  username: string;
  displayName: string | null;
  avatar: string;
  blockedAt: string;
}

export interface PublicAchievementHighlight {
  code: string;
  name: string;
  iconKey: string;
  unlockedAt: string | null;
}

export interface PublicPlatformBadge {
  platform: Platform;
  username: string;
  profileUrl: string;
  verificationLabel: string;
  currentRating: number | null;
  maximumRating: number | null;
  currentRank: string | null;
}

export interface SocialActivityEntry {
  id: string;
  userId: string;
  username: string;
  displayName: string | null;
  avatar: string;
  eventType: SocialActivityType;
  title: string;
  description: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface PublicPlayerProfile {
  username: string;
  displayName: string | null;
  avatar: string;
  avatarUrl: string | null;
  bio: string | null;
  joinedAt: string;
  profileVisibility: ProfileVisibility;
  isAccessible: boolean;
  restrictionReason?: string;
  relationship: RelationshipStatus;
  friendRequestId: string | null;
  stats: {
    totalXP: number;
    tierName: string;
    currentLevel: number;
    completedLevels: number;
    totalStars: number;
    problemsSolved: number;
    currentStreak: number;
    longestStreak: number;
  } | null;
  achievements: PublicAchievementHighlight[];
  platforms: PublicPlatformBadge[];
  recentActivity: SocialActivityEntry[];
}

export interface LeaderboardEntry {
  rank: number;
  previousRank: number | null;
  rankDelta: number | null;
  userId: string;
  username: string;
  displayName: string | null;
  avatar: string;
  avatarUrl: string | null;
  score: number;
  scoreLabel: string;
  totalXP: number;
  weeklyXP?: number;
  currentLevel: number;
  completedLevels: number;
  problemsSolved: number;
  totalStars: number;
  currentStreak: number;
  longestStreak: number;
  tierName: string;
  achievementHighlights: PublicAchievementHighlight[];
  isCurrentUser: boolean;
}

export interface LeaderboardSelfRank {
  category: LeaderboardCategory;
  rank: number | null;
  score: number;
  totalEligible: number;
  isOptedOut: boolean;
  entry: LeaderboardEntry | null;
}

export interface LeaderboardResponse {
  category: LeaderboardCategory;
  periodStart: string | null;
  periodEnd: string | null;
  weekKey: string | null;
  lastComputedAt: string | null;
  entries: LeaderboardEntry[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  currentUserRank: LeaderboardSelfRank | null;
}

export interface CompetitionScoringPolicy {
  wrongSubmissionPenaltyMinutes: number;
  timePenaltyMode: 'ICPC' | 'NONE';
}

export interface CompetitionRewardConfig {
  participationXP: number;
  top3BonusXP: [number, number, number];
  top10BonusXP: number;
  championBadgeCode?: string | null;
  requireOfficialVerificationForPrizes: boolean;
}

export interface CompetitionProblemItem {
  id: string;
  problemId: string;
  position: number;
  title: string;
  externalProblemKey: string;
  problemUrl: string;
  platform: Platform;
  difficulty: Difficulty;
  points: number;
  penaltyMinutes: number;
  myStatus?: CompetitionAttemptStatus | null;
  myAttemptsCount?: number;
  myPointsAwarded?: number;
}

export interface CompetitionSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  status: CompetitionStatus;
  visibility: CompetitionVisibility;
  startAt: string;
  endAt: string;
  registrationOpensAt: string;
  registrationClosesAt: string;
  durationMinutes: number;
  maxParticipants: number | null;
  participantCount: number;
  problemCount: number;
  platform: Platform;
  verificationPolicy: CompetitionVerificationPolicy;
  scoringConfig: CompetitionScoringPolicy;
  rewardConfig: CompetitionRewardConfig | null;
  tournamentId: string | null;
  tournamentSlug?: string | null;
  tournamentTitle?: string | null;
  roundNumber: number | null;
  roundName: string | null;
  advanceCount: number | null;
  isRegistered: boolean;
  myParticipantStatus: CompetitionParticipantStatus | null;
  serverNow: string;
}

export interface CompetitionAttemptEntry {
  id: string;
  competitionProblemId: string;
  problemPosition: number;
  problemTitle: string;
  platformSubmissionId: string | null;
  verificationMethod: VerificationMethod;
  verificationStrength: CompletionVerificationStatus;
  resultStatus: CompetitionAttemptStatus;
  submittedAt: string;
  verifiedAt: string | null;
  pointsAwarded: number;
  penaltyMinutes: number;
}

export interface CompetitionStandingRow {
  rank: number;
  userId: string;
  username: string;
  displayName: string | null;
  avatar: string;
  solvedCount: number;
  totalPoints: number;
  totalPenalty: number;
  lastAcceptedAt: string | null;
  verificationCategory: CompletionVerificationStatus;
  verificationLabel: string;
  isDisqualified: boolean;
  disqualifyReason: string | null;
  isCurrentUser: boolean;
}

export interface CompetitionDetail extends CompetitionSummary {
  problems: CompetitionProblemItem[];
  myStanding: CompetitionStandingRow | null;
  myAttempts: CompetitionAttemptEntry[];
  publishedAt: string | null;
  cancelledAt: string | null;
  finalizedAt: string | null;
  cancelReason: string | null;
}

export interface CompetitionLeaderboardResponse {
  competitionId: string;
  slug: string;
  status: CompetitionStatus;
  verificationPolicy: CompetitionVerificationPolicy;
  serverNow: string;
  entries: CompetitionStandingRow[];
  unrankedEntries: CompetitionStandingRow[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CompetitionResultSummary {
  competition: CompetitionSummary;
  totalParticipants: number;
  verifiedSubmissionsCount: number;
  selfReportedSubmissionsCount: number;
  podium: CompetitionStandingRow[];
  myStanding: CompetitionStandingRow | null;
  standings: CompetitionStandingRow[];
  rewardsAwardedCount: number;
}

export interface TournamentRoundSummary {
  id: string;
  title: string;
  slug: string;
  roundNumber: number;
  roundName: string;
  status: CompetitionStatus;
  startAt: string;
  endAt: string;
  advanceCount: number | null;
  participantCount: number;
  isQualifiedForUser: boolean;
}

export interface TournamentSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  status: TournamentStatus;
  visibility: CompetitionVisibility;
  platform: Platform;
  verificationPolicy: CompetitionVerificationPolicy;
  roundsCount: number;
  championUsername: string | null;
  createdAt: string;
}

export interface TournamentDetail extends TournamentSummary {
  rounds: TournamentRoundSummary[];
  advancementRule: Record<string, unknown> | null;
  rewardConfig: CompetitionRewardConfig | null;
  publishedAt: string | null;
  finalizedAt: string | null;
}

export interface UserNotificationEntry {
  id: string;
  type: UserNotificationType;
  title: string;
  message: string;
  payload: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationsResponse {
  unreadCount: number;
  items: UserNotificationEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminCompetitionParticipantEntry {
  id: string;
  userId: string;
  username: string;
  displayName: string | null;
  status: CompetitionParticipantStatus;
  registeredAt: string;
  joinedAt: string | null;
  isSuspended: boolean;
}

export interface ModerationReportEntry {
  id: string;
  reporterUsername: string;
  reportedUserId: string;
  reportedUsername: string;
  reportedProfileVisibility: ProfileVisibility;
  isCompetitionSuspended: boolean;
  competitionId: string | null;
  category: string;
  reason: string;
  status: ModerationReportStatus;
  resolutionNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface UserSessionSummary {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  userAgent: string | null;
  ipPrefix: string | null;
  isCurrent: boolean;
}

export interface EmailDeliveryStatus {
  configured: boolean;
  sent: boolean;
  provider: 'none' | 'console' | 'ses';
  note?: string;
}

export interface AccountActionAckResponse {
  accepted: boolean;
  message: string;
  emailDelivery: EmailDeliveryStatus;
}

export interface UserDataExportBundle {
  exportedAt: string;
  profile: UserProfile;
  platformAccounts: Array<{
    platform: Platform;
    username: string | null;
    connectionStatus: PlatformConnectionStatus;
    profileUrl: string | null;
    displayName: string | null;
    avatarUrl: string | null;
    currentRating: number | null;
    maximumRating: number | null;
    currentRank: string | null;
    maximumRank: string | null;
    contestCount: number;
    lastOnlineAt: string | null;
    lastProfileSyncAt: string | null;
    lastSubmissionSyncAt: string | null;
    lastSyncStatus: PlatformSyncStatus;
    lastErrorMessage: string | null;
    verifiedAt: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  levelProgress: Array<{
    levelId: string;
    status: LevelStatus;
    stars: number;
    completedAt: string | null;
  }>;
  problemCompletions: Array<{
    id: string;
    problemId: string;
    problemTitle: string;
    platform: Platform;
    difficulty: Difficulty;
    verificationStatus: CompletionVerificationStatus;
    verificationMethod: VerificationMethod;
    solvedAt: string;
    submittedAt: string | null;
    verifiedAt: string | null;
  }>;
  xpTransactions: Array<{
    id: string;
    amount: number;
    transactionType: XPTransactionType;
    description: string;
    sourceLevelId: string | null;
    sourceCompletionId: string | null;
    sourceAchievementId: string | null;
    createdAt: string;
  }>;
  streak: {
    currentStreak: number;
    longestStreak: number;
    lastActivityDate: string | null;
    timezone: string;
  } | null;
  achievements: Array<{
    id: string;
    code: string;
    name: string;
    description: string;
    iconKey: string;
    category: AchievementCategory;
    targetValue: number;
    rewardXP: number;
    progress: number;
    isUnlocked: boolean;
    unlockedAt: string | null;
  }>;
  friends: Array<{
    username: string;
    displayName: string | null;
    connectedSince: string;
  }>;
  competitions: Array<{
    competitionId: string;
    competitionTitle: string;
    status: CompetitionParticipantStatus;
    registeredAt: string;
    joinedAt: string | null;
  }>;
  notifications: UserNotificationEntry[];
}
