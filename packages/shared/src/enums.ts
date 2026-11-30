export const UserRole = {
  USER: 'USER',
  ADMIN: 'ADMIN',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const Platform = {
  LEETCODE: 'LEETCODE',
  CODEFORCES: 'CODEFORCES',
} as const;
export type Platform = (typeof Platform)[keyof typeof Platform];

export const Difficulty = {
  EASY: 'EASY',
  MEDIUM: 'MEDIUM',
  HARD: 'HARD',
} as const;
export type Difficulty = (typeof Difficulty)[keyof typeof Difficulty];

export const LevelStatus = {
  LOCKED: 'LOCKED',
  UNLOCKED: 'UNLOCKED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CURRENT: 'CURRENT',
} as const;
export type LevelStatus = (typeof LevelStatus)[keyof typeof LevelStatus];

export const WorldTheme = {
  VALLEY: 'VALLEY',
  MOUNTAINS: 'MOUNTAINS',
  FOREST: 'FOREST',
  KINGDOM: 'KINGDOM',
  CASTLE: 'CASTLE',
} as const;
export type WorldTheme = (typeof WorldTheme)[keyof typeof WorldTheme];

export const ProblemSlotState = {
  LOCKED: 'LOCKED',
  AVAILABLE: 'AVAILABLE',
  COMPLETED: 'COMPLETED',
} as const;
export type ProblemSlotState = (typeof ProblemSlotState)[keyof typeof ProblemSlotState];

export const RevisionStatus = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  ARCHIVED: 'ARCHIVED',
} as const;
export type RevisionStatus = (typeof RevisionStatus)[keyof typeof RevisionStatus];

export const ImportSourceFormat = {
  CSV: 'CSV',
  JSON: 'JSON',
} as const;
export type ImportSourceFormat = (typeof ImportSourceFormat)[keyof typeof ImportSourceFormat];

export const ImportBatchStatus = {
  VALIDATED: 'VALIDATED',
  COMMITTED: 'COMMITTED',
  FAILED: 'FAILED',
} as const;
export type ImportBatchStatus = (typeof ImportBatchStatus)[keyof typeof ImportBatchStatus];

export const ImportRowStatus = {
  VALID: 'VALID',
  INVALID: 'INVALID',
  DUPLICATE_IN_FILE: 'DUPLICATE_IN_FILE',
  DUPLICATE_EXISTING: 'DUPLICATE_EXISTING',
} as const;
export type ImportRowStatus = (typeof ImportRowStatus)[keyof typeof ImportRowStatus];

export const PlatformConnectionStatus = {
  NOT_CONNECTED: 'NOT_CONNECTED',
  LINKED_UNVERIFIED: 'LINKED_UNVERIFIED',
  VERIFIED: 'VERIFIED',
  NEEDS_RECONNECT: 'NEEDS_RECONNECT',
  DISCONNECTED: 'DISCONNECTED',
} as const;
export type PlatformConnectionStatus =
  (typeof PlatformConnectionStatus)[keyof typeof PlatformConnectionStatus];

export const PlatformSyncStatus = {
  NEVER_SYNCED: 'NEVER_SYNCED',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
  RATE_LIMITED: 'RATE_LIMITED',
  INVALID_HANDLE: 'INVALID_HANDLE',
} as const;
export type PlatformSyncStatus = (typeof PlatformSyncStatus)[keyof typeof PlatformSyncStatus];

export const ExternalSubmissionVerdict = {
  ACCEPTED: 'ACCEPTED',
  WRONG_ANSWER: 'WRONG_ANSWER',
  TIME_LIMIT_EXCEEDED: 'TIME_LIMIT_EXCEEDED',
  MEMORY_LIMIT_EXCEEDED: 'MEMORY_LIMIT_EXCEEDED',
  RUNTIME_ERROR: 'RUNTIME_ERROR',
  COMPILATION_ERROR: 'COMPILATION_ERROR',
  OTHER: 'OTHER',
} as const;
export type ExternalSubmissionVerdict =
  (typeof ExternalSubmissionVerdict)[keyof typeof ExternalSubmissionVerdict];

export const ChallengeLaunchStatus = {
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED',
} as const;
export type ChallengeLaunchStatus =
  (typeof ChallengeLaunchStatus)[keyof typeof ChallengeLaunchStatus];

export const VerificationMethod = {
  CODEFORCES_API: 'CODEFORCES_API',
  LEETCODE_API: 'LEETCODE_API',
  LEETCODE_USER_CONFIRMATION: 'LEETCODE_USER_CONFIRMATION',
} as const;
export type VerificationMethod = (typeof VerificationMethod)[keyof typeof VerificationMethod];

export const CompletionVerificationStatus = {
  PLATFORM_VERIFIED: 'PLATFORM_VERIFIED',
  USER_CONFIRMED: 'USER_CONFIRMED',
  REJECTED: 'REJECTED',
} as const;
export type CompletionVerificationStatus =
  (typeof CompletionVerificationStatus)[keyof typeof CompletionVerificationStatus];

export const ProblemChallengeState = {
  NOT_STARTED: 'NOT_STARTED',
  CHALLENGE_ACTIVE: 'CHALLENGE_ACTIVE',
  PLATFORM_VERIFIED: 'PLATFORM_VERIFIED',
  USER_CONFIRMED: 'USER_CONFIRMED',
} as const;
export type ProblemChallengeState =
  (typeof ProblemChallengeState)[keyof typeof ProblemChallengeState];

export const XPTransactionType = {
  PROBLEM_COMPLETION: 'PROBLEM_COMPLETION',
  LEVEL_COMPLETION: 'LEVEL_COMPLETION',
  DAILY_ACTIVITY: 'DAILY_ACTIVITY',
  STREAK_MILESTONE: 'STREAK_MILESTONE',
  ACHIEVEMENT_REWARD: 'ACHIEVEMENT_REWARD',
  COMPETITION_REWARD: 'COMPETITION_REWARD',
  ADMIN_ADJUSTMENT: 'ADMIN_ADJUSTMENT',
  REVERSAL: 'REVERSAL',
} as const;
export type XPTransactionType = (typeof XPTransactionType)[keyof typeof XPTransactionType];

export const AchievementCategory = {
  PROBLEMS: 'PROBLEMS',
  LEVELS: 'LEVELS',
  WORLDS: 'WORLDS',
  STREAKS: 'STREAKS',
  PLATFORMS: 'PLATFORMS',
  XP: 'XP',
  MASTERY: 'MASTERY',
  COMPETITION: 'COMPETITION',
} as const;
export type AchievementCategory = (typeof AchievementCategory)[keyof typeof AchievementCategory];

export const ReconciliationDiscrepancyStatus = {
  OPEN: 'OPEN',
  RESOLVED: 'RESOLVED',
} as const;
export type ReconciliationDiscrepancyStatus =
  (typeof ReconciliationDiscrepancyStatus)[keyof typeof ReconciliationDiscrepancyStatus];

export const ProfileVisibility = {
  PUBLIC: 'PUBLIC',
  FRIENDS_ONLY: 'FRIENDS_ONLY',
  PRIVATE: 'PRIVATE',
} as const;
export type ProfileVisibility = (typeof ProfileVisibility)[keyof typeof ProfileVisibility];

export const FriendRequestStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  DECLINED: 'DECLINED',
  CANCELLED: 'CANCELLED',
} as const;
export type FriendRequestStatus = (typeof FriendRequestStatus)[keyof typeof FriendRequestStatus];

export const SocialActivityType = {
  LEVEL_COMPLETED: 'LEVEL_COMPLETED',
  ACHIEVEMENT_UNLOCKED: 'ACHIEVEMENT_UNLOCKED',
  XP_TIER_REACHED: 'XP_TIER_REACHED',
  STREAK_MILESTONE: 'STREAK_MILESTONE',
  WORLD_COMPLETED: 'WORLD_COMPLETED',
  COMPETITION_FINISHED: 'COMPETITION_FINISHED',
} as const;
export type SocialActivityType = (typeof SocialActivityType)[keyof typeof SocialActivityType];

export const LeaderboardCategory = {
  GLOBAL_XP: 'GLOBAL_XP',
  WEEKLY_XP: 'WEEKLY_XP',
  FRIENDS: 'FRIENDS',
  PROBLEMS_SOLVED: 'PROBLEMS_SOLVED',
  STARS: 'STARS',
  LONGEST_STREAK: 'LONGEST_STREAK',
  CURRENT_STREAK: 'CURRENT_STREAK',
  WORLD_COMPLETION: 'WORLD_COMPLETION',
} as const;
export type LeaderboardCategory = (typeof LeaderboardCategory)[keyof typeof LeaderboardCategory];

export const CompetitionVisibility = {
  PUBLIC: 'PUBLIC',
  PRIVATE: 'PRIVATE',
  FRIENDS_ONLY: 'FRIENDS_ONLY',
} as const;
export type CompetitionVisibility =
  (typeof CompetitionVisibility)[keyof typeof CompetitionVisibility];

export const CompetitionStatus = {
  DRAFT: 'DRAFT',
  SCHEDULED: 'SCHEDULED',
  REGISTRATION_OPEN: 'REGISTRATION_OPEN',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;
export type CompetitionStatus = (typeof CompetitionStatus)[keyof typeof CompetitionStatus];

export const CompetitionVerificationPolicy = {
  CODEFORCES_VERIFIED: 'CODEFORCES_VERIFIED',
  LEETCODE_HONOR_SYSTEM: 'LEETCODE_HONOR_SYSTEM',
  UNRANKED_PRACTICE: 'UNRANKED_PRACTICE',
} as const;
export type CompetitionVerificationPolicy =
  (typeof CompetitionVerificationPolicy)[keyof typeof CompetitionVerificationPolicy];

export const CompetitionParticipantStatus = {
  REGISTERED: 'REGISTERED',
  JOINED: 'JOINED',
  WITHDRAWN: 'WITHDRAWN',
  DISQUALIFIED: 'DISQUALIFIED',
} as const;
export type CompetitionParticipantStatus =
  (typeof CompetitionParticipantStatus)[keyof typeof CompetitionParticipantStatus];

export const CompetitionAttemptStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  WRONG_ANSWER: 'WRONG_ANSWER',
  REJECTED: 'REJECTED',
} as const;
export type CompetitionAttemptStatus =
  (typeof CompetitionAttemptStatus)[keyof typeof CompetitionAttemptStatus];

export const TournamentStatus = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;
export type TournamentStatus = (typeof TournamentStatus)[keyof typeof TournamentStatus];

export const UserNotificationType = {
  FRIEND_REQUEST_RECEIVED: 'FRIEND_REQUEST_RECEIVED',
  FRIEND_REQUEST_ACCEPTED: 'FRIEND_REQUEST_ACCEPTED',
  COMPETITION_PUBLISHED: 'COMPETITION_PUBLISHED',
  COMPETITION_REGISTRATION_CONFIRMED: 'COMPETITION_REGISTRATION_CONFIRMED',
  COMPETITION_STARTING_SOON: 'COMPETITION_STARTING_SOON',
  COMPETITION_COMPLETED: 'COMPETITION_COMPLETED',
  TOURNAMENT_ADVANCEMENT: 'TOURNAMENT_ADVANCEMENT',
  TOURNAMENT_RESULT_PUBLISHED: 'TOURNAMENT_RESULT_PUBLISHED',
  ACHIEVEMENT_UNLOCKED: 'ACHIEVEMENT_UNLOCKED',
  FRIEND_MILESTONE: 'FRIEND_MILESTONE',
} as const;
export type UserNotificationType = (typeof UserNotificationType)[keyof typeof UserNotificationType];

export const ModerationReportStatus = {
  OPEN: 'OPEN',
  RESOLVED: 'RESOLVED',
  DISMISSED: 'DISMISSED',
} as const;
export type ModerationReportStatus =
  (typeof ModerationReportStatus)[keyof typeof ModerationReportStatus];
