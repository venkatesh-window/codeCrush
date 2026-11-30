import { z } from 'zod';
import {
  CompetitionVerificationPolicy,
  CompetitionVisibility,
  Difficulty,
  ImportSourceFormat,
  LeaderboardCategory,
  LevelStatus,
  ModerationReportStatus,
  Platform,
  PlatformConnectionStatus,
  PlatformSyncStatus,
  ProblemSlotState,
  ProfileVisibility,
  SocialActivityType,
  UserRole,
  WorldTheme,
} from './enums';
import { isValidIanaTimeZone } from './gamification/calculations';
import { validateCodeforcesHandle, validateLeetCodeUsername } from './platforms/validation';
import {
  normalizeExternalProblemKey,
  normalizeTopicName,
  validateExternalProblemKey,
  validatePlatformProblemUrl,
} from './problems/validation';

export const UserRoleSchema = z.enum([UserRole.USER, UserRole.ADMIN]);
export const PlatformSchema = z.enum([Platform.LEETCODE, Platform.CODEFORCES]);
export const PlatformConnectionStatusSchema = z.enum([
  PlatformConnectionStatus.NOT_CONNECTED,
  PlatformConnectionStatus.LINKED_UNVERIFIED,
  PlatformConnectionStatus.VERIFIED,
  PlatformConnectionStatus.NEEDS_RECONNECT,
  PlatformConnectionStatus.DISCONNECTED,
]);
export const PlatformSyncStatusSchema = z.enum([
  PlatformSyncStatus.NEVER_SYNCED,
  PlatformSyncStatus.SUCCESS,
  PlatformSyncStatus.FAILED,
  PlatformSyncStatus.RATE_LIMITED,
  PlatformSyncStatus.INVALID_HANDLE,
]);
export const DifficultySchema = z.enum([Difficulty.EASY, Difficulty.MEDIUM, Difficulty.HARD]);
export const ImportSourceFormatSchema = z.enum([ImportSourceFormat.CSV, ImportSourceFormat.JSON]);
export const LevelStatusSchema = z.enum([
  LevelStatus.LOCKED,
  LevelStatus.UNLOCKED,
  LevelStatus.IN_PROGRESS,
  LevelStatus.COMPLETED,
  LevelStatus.CURRENT,
]);
export const WorldThemeSchema = z.enum([
  WorldTheme.VALLEY,
  WorldTheme.MOUNTAINS,
  WorldTheme.FOREST,
  WorldTheme.KINGDOM,
  WorldTheme.CASTLE,
]);
export const ProblemSlotStateSchema = z.enum([
  ProblemSlotState.LOCKED,
  ProblemSlotState.AVAILABLE,
  ProblemSlotState.COMPLETED,
]);

export const UsernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(24, 'Username must be at most 24 characters')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username may contain only letters, numbers, and underscores');

export const PasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[a-z]/, 'Password must include a lowercase letter')
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/[0-9]/, 'Password must include a number');

export const RegisterSchema = z
  .object({
    username: UsernameSchema,
    email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
    password: PasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const LoginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Please enter your email or username')
    .max(255, 'Identifier is too long'),
  password: z.string().min(1, 'Please enter your password').max(128),
});

export const ProfileVisibilitySchema = z.enum([
  ProfileVisibility.PUBLIC,
  ProfileVisibility.FRIENDS_ONLY,
  ProfileVisibility.PRIVATE,
]);

export const SocialActivityTypeSchema = z.enum([
  SocialActivityType.LEVEL_COMPLETED,
  SocialActivityType.ACHIEVEMENT_UNLOCKED,
  SocialActivityType.XP_TIER_REACHED,
  SocialActivityType.STREAK_MILESTONE,
  SocialActivityType.WORLD_COMPLETED,
  SocialActivityType.COMPETITION_FINISHED,
]);

export const LeaderboardCategorySchema = z.enum([
  LeaderboardCategory.GLOBAL_XP,
  LeaderboardCategory.WEEKLY_XP,
  LeaderboardCategory.FRIENDS,
  LeaderboardCategory.PROBLEMS_SOLVED,
  LeaderboardCategory.STARS,
  LeaderboardCategory.LONGEST_STREAK,
  LeaderboardCategory.CURRENT_STREAK,
  LeaderboardCategory.WORLD_COMPLETION,
]);

export const CompetitionVisibilitySchema = z.enum([
  CompetitionVisibility.PUBLIC,
  CompetitionVisibility.PRIVATE,
  CompetitionVisibility.FRIENDS_ONLY,
]);

export const CompetitionVerificationPolicySchema = z.enum([
  CompetitionVerificationPolicy.CODEFORCES_VERIFIED,
  CompetitionVerificationPolicy.LEETCODE_HONOR_SYSTEM,
  CompetitionVerificationPolicy.UNRANKED_PRACTICE,
]);

export const UpdateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Display name cannot be empty')
    .max(50, 'Display name must be at most 50 characters')
    .optional(),
  username: UsernameSchema.optional(),
  bio: z.string().trim().max(280, 'Bio must be at most 280 characters').nullable().optional(),
  avatar: z.string().trim().min(1).max(40).optional(),
  timezone: z
    .string()
    .trim()
    .refine(isValidIanaTimeZone, 'Invalid IANA timezone identifier')
    .optional(),
  profileVisibility: ProfileVisibilitySchema.optional(),
  showOnLeaderboard: z.boolean().optional(),
  shareActivityFeed: z.boolean().optional(),
  hiddenActivityTypes: z.array(SocialActivityTypeSchema).max(6).optional(),
  notificationPrefs: z.record(z.string(), z.boolean()).optional(),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

const TopicInputListSchema = z
  .array(z.string().trim().min(1, 'Topic name cannot be empty').max(60))
  .max(12, 'At most 12 topics per problem')
  .transform((topics) => {
    const deduped = new Map<string, string>();
    for (const raw of topics) {
      const normalized = normalizeTopicName(raw);
      if (normalized) {
        const key = normalized.toLowerCase();
        if (!deduped.has(key)) {
          deduped.set(key, normalized);
        }
      }
    }
    return [...deduped.values()];
  });

const BaseProblemInputSchema = z.object({
  platform: PlatformSchema,
  title: z
    .string()
    .trim()
    .min(2, 'Title must be at least 2 characters')
    .max(200, 'Title is too long'),
  externalProblemKey: z.string().trim().min(1, 'External problem key is required').max(120),
  problemUrl: z.string().trim().min(1, 'Problem URL is required').max(500),
  difficulty: DifficultySchema,
  platformRating: z
    .number()
    .int('Platform rating must be a whole number')
    .min(100, 'Platform rating must be at least 100')
    .max(5000, 'Platform rating must be at most 5000')
    .nullable()
    .optional(),
  description: z
    .string()
    .trim()
    .max(2000, 'Internal admin note must be at most 2000 characters')
    .nullable()
    .optional(),
  topics: TopicInputListSchema.default([]),
  isActive: z.boolean().optional(),
});

export const CreateProblemSchema = BaseProblemInputSchema.superRefine((data, ctx) => {
  const keyError = validateExternalProblemKey(data.platform, data.externalProblemKey);
  if (keyError) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['externalProblemKey'],
      message: keyError,
    });
  }

  const urlError = validatePlatformProblemUrl(data.platform, data.problemUrl);
  if (urlError) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['problemUrl'],
      message: urlError,
    });
  }
}).transform((data) => ({
  ...data,
  externalProblemKey: normalizeExternalProblemKey(data.platform, data.externalProblemKey),
  description: data.description && data.description.length > 0 ? data.description : null,
  platformRating: data.platformRating ?? null,
}));

export const UpdateProblemSchema = BaseProblemInputSchema.partial().superRefine((data, ctx) => {
  if (data.platform && data.externalProblemKey !== undefined) {
    const keyError = validateExternalProblemKey(data.platform, data.externalProblemKey);
    if (keyError) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['externalProblemKey'],
        message: keyError,
      });
    }
  }
  if (data.platform && data.problemUrl !== undefined) {
    const urlError = validatePlatformProblemUrl(data.platform, data.problemUrl);
    if (urlError) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['problemUrl'],
        message: urlError,
      });
    }
  }
});

export const CreateTopicSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Topic name must be at least 2 characters')
    .max(60, 'Topic name must be at most 60 characters')
    .transform(normalizeTopicName),
  description: z
    .string()
    .trim()
    .max(280, 'Topic description must be at most 280 characters')
    .nullable()
    .optional(),
});

export const UpdateTopicSchema = CreateTopicSchema.partial();

export const ImportProblemsValidateSchema = z.object({
  format: ImportSourceFormatSchema,
  fileName: z.string().trim().min(1).max(200),
  content: z
    .string()
    .min(1, 'Import file content cannot be empty')
    .max(2_000_000, 'Import payload exceeds 2 MB limit'),
});

export const ImportProblemsCommitSchema = z.object({
  batchId: z.string().trim().min(1, 'Batch ID is required'),
  dryRun: z.boolean().default(false),
});

export const SaveLevelDraftSchema = z
  .object({
    title: z.string().trim().min(2, 'Level title is required').max(120),
    description: z.string().trim().max(500).nullable().optional(),
    difficulty: DifficultySchema,
    focusTopic: z.string().trim().max(80).nullable().optional(),
    xpReward: z.number().int().min(50).max(5000).optional(),
    isMilestone: z.boolean().optional(),
    changeNote: z.string().trim().max(400).nullable().optional(),
    problemIds: z
      .array(z.string().trim().min(1))
      .max(6, 'A level may hold at most 6 problem slots'),
  })
  .superRefine((data, ctx) => {
    const uniqueIds = new Set(data.problemIds);
    if (uniqueIds.size !== data.problemIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['problemIds'],
        message: 'A level cannot assign the same problem more than once',
      });
    }
  });

export const PublishLevelSchema = z.object({
  revisionId: z.string().trim().min(1).optional(),
  changeNote: z.string().trim().max(400).nullable().optional(),
  confirmWarnings: z.boolean().default(false),
});

export type CreateProblemInput = z.infer<typeof CreateProblemSchema>;
export type UpdateProblemInput = z.infer<typeof UpdateProblemSchema>;
export type CreateTopicInput = z.infer<typeof CreateTopicSchema>;
export type UpdateTopicInput = z.infer<typeof UpdateTopicSchema>;
export type ImportProblemsValidateInput = z.infer<typeof ImportProblemsValidateSchema>;
export type ImportProblemsCommitInput = z.infer<typeof ImportProblemsCommitSchema>;
export type SaveLevelDraftInput = z.infer<typeof SaveLevelDraftSchema>;
export type PublishLevelInput = z.infer<typeof PublishLevelSchema>;

export const UserSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1).max(40),
  avatar: z.string().min(1),
  totalXP: z.number().int().nonnegative(),
  currentLevel: z.number().int().min(1).max(100),
  completedLevels: z.number().int().min(0).max(100),
  role: UserRoleSchema.optional(),
  email: z.string().email().nullable().optional(),
  displayName: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  bio: z.string().nullable().optional(),
  streakDays: z.number().int().nonnegative().optional(),
  rankTitle: z.string().optional(),
  createdAt: z.string().optional(),
});

export const UserProfileSchema = UserSchema.extend({
  email: z.string().email(),
  role: UserRoleSchema.default(UserRole.USER),
  problemsSolved: z.number().int().nonnegative(),
  currentWorldId: z.string().min(1),
  currentWorldName: z.string().min(1),
  progressPercentage: z.number().min(0).max(100),
  createdAt: z.string(),
});

export const WorldSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  theme: WorldThemeSchema,
  startLevel: z.number().int().min(1),
  endLevel: z.number().int().min(1),
  subtitle: z.string().optional(),
  badgeLabel: z.string().optional(),
});

export const ProblemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  platform: PlatformSchema,
  externalProblemId: z.string().min(1),
  externalProblemKey: z.string().min(1).optional(),
  difficulty: DifficultySchema,
  externalUrl: z.string().url(),
  problemUrl: z.string().url().optional(),
  platformRating: z.number().int().nullable().optional(),
  order: z.number().int().min(1).max(6).optional(),
  topicTags: z.array(z.string()).optional(),
  slotState: ProblemSlotStateSchema.optional(),
  isCompleted: z.boolean().optional(),
});

export const LevelSchema = z.object({
  id: z.string().min(1),
  levelNumber: z.number().int().min(1).max(100),
  worldId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  difficulty: DifficultySchema,
  status: LevelStatusSchema,
  problems: z.array(ProblemSchema).max(6),
  stars: z.number().int().min(0).max(3),
  isMilestone: z.boolean().optional(),
  isCurrent: z.boolean().optional(),
  isPublished: z.boolean().optional(),
  publishedRevisionNumber: z.number().int().positive().optional(),
  completedProblemCount: z.number().int().min(0).max(6).optional(),
  xpReward: z.number().int().positive().optional(),
  focusTopic: z.string().optional(),
});

export const GameSettingsSchema = z.object({
  themeMode: z.enum(['light', 'dark']),
  soundEnabled: z.boolean(),
  reducedMotion: z.boolean(),
  mapDirection: z.enum(['top-to-bottom', 'bottom-to-top']),
  showLockedHints: z.boolean(),
});

export const HealthCheckResponseSchema = z.object({
  status: z.enum(['ok', 'degraded', 'error']),
  service: z.string(),
  version: z.string(),
  environment: z.string(),
  timestamp: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  database: z.object({
    status: z.enum(['up', 'down']),
    latencyMs: z.number().nonnegative().optional(),
    message: z.string().optional(),
  }),
  mongodb: z
    .object({
      status: z.enum(['up', 'down', 'not_configured']),
      latencyMs: z.number().nonnegative().optional(),
      message: z.string().optional(),
    })
    .optional(),
});

export const ConnectLeetCodeSchema = z
  .object({
    username: z.string().trim().min(1, 'LeetCode username is required').max(64),
  })
  .superRefine((data, ctx) => {
    const err = validateLeetCodeUsername(data.username);
    if (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['username'],
        message: err,
      });
    }
  });

export const ConnectCodeforcesSchema = z
  .object({
    handle: z.string().trim().max(64).optional(),
    username: z.string().trim().max(64).optional(),
  })
  .superRefine((data, ctx) => {
    const candidate = data.handle ?? data.username ?? '';
    const err = validateCodeforcesHandle(candidate);
    if (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [data.handle !== undefined ? 'handle' : 'username'],
        message: err,
      });
    }
  })
  .transform((data) => ({
    handle: (data.handle ?? data.username)!.trim(),
  }));

export const PlatformParamSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .pipe(PlatformSchema);

export const CreateChallengeLaunchSchema = z.object({
  levelId: z.string().trim().min(1, 'Level ID is required'),
  problemId: z.string().trim().min(1, 'Problem ID is required'),
});

export const ExchangePairingCodeSchema = z.object({
  pairingCode: z
    .string()
    .trim()
    .min(6, 'Pairing code must be at least 6 characters')
    .max(32, 'Pairing code is too long'),
  installationId: z
    .string()
    .trim()
    .min(8, 'Installation identifier is invalid')
    .max(128, 'Installation identifier is too long'),
  deviceName: z.string().trim().max(80, 'Device name is too long').optional(),
});

export const ExtensionRefreshSchema = z.object({
  refreshToken: z.string().trim().min(20, 'Refresh token is required'),
  installationId: z.string().trim().min(8).max(128),
});

export const ExtensionLogoutSchema = z.object({
  refreshToken: z.string().trim().min(20).optional(),
  installationId: z.string().trim().min(8).max(128),
});

export const ConfirmLeetCodeCompletionSchema = z.object({
  launchId: z.string().trim().min(1, 'Challenge launch ID is required'),
  externalProblemKey: z
    .string()
    .trim()
    .min(1, 'Problem slug is required')
    .transform((s) => s.toLowerCase()),
  tabUrl: z.string().trim().min(1, 'Active tab URL is required').max(1000),
});

export const ConfirmWebLeetCodeCompletionSchema = z.object({
  launchId: z.string().trim().min(1, 'Challenge launch ID is required'),
});

export const RejectCompletionSchema = z.object({
  reason: z.string().trim().min(3, 'Rejection reason is required').max(300),
});

export const UpdateTimezoneSchema = z.object({
  timezone: z
    .string()
    .trim()
    .min(1, 'Timezone is required')
    .max(80)
    .refine(isValidIanaTimeZone, 'Timezone must be a valid IANA identifier (e.g., Asia/Kolkata)'),
});

export const UpdateDailyGoalSchema = z.object({
  dailyGoalTarget: z
    .number()
    .int('Daily goal target must be a whole number')
    .refine((n) => [1, 2, 3, 5].includes(n), 'Daily goal target must be 1, 2, 3, or 5 problems'),
});

export const XPTierConfigSchema = z.object({
  name: z.string().trim().min(2, 'Tier name is required').max(40),
  minXP: z.number().int().min(0, 'Tier XP threshold cannot be negative').max(1_000_000),
});

export const StarThresholdConfigSchema = z.object({
  minCompleted: z.number().int().min(1).max(6),
  stars: z.number().int().min(1).max(3),
});

export const StreakMilestoneConfigSchema = z.object({
  days: z.number().int().min(1, 'Milestone days must be at least 1').max(3650),
  bonusXP: z.number().int().min(0, 'Milestone XP cannot be negative').max(50_000),
  achievementCode: z.string().trim().min(2).max(64),
});

export const UpdateGamificationConfigSchema = z
  .object({
    easyProblemXP: z.number().int().min(0).max(5000),
    mediumProblemXP: z.number().int().min(0).max(5000),
    hardProblemXP: z.number().int().min(0).max(5000),
    levelCompletionBonusXP: z.number().int().min(0).max(10000),
    dailyFirstCompletionXP: z.number().int().min(0).max(5000),
    dailyGoalBonusXP: z.number().int().min(0).max(5000),
    dailyGoalOptions: z
      .array(z.number().int().min(1).max(20))
      .min(1, 'At least one daily goal option is required')
      .max(6),
    streakMilestones: z.array(StreakMilestoneConfigSchema).min(1).max(12),
    xpTiers: z.array(XPTierConfigSchema).min(1, 'At least one XP tier is required').max(12),
    starThresholds: z
      .array(StarThresholdConfigSchema)
      .length(3, 'Must define 1, 2, and 3 star thresholds'),
  })
  .superRefine((data, ctx) => {
    const sortedTiers = [...data.xpTiers].sort((a, b) => a.minXP - b.minXP);
    if (sortedTiers[0]?.minXP !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['xpTiers'],
        message: 'Base XP tier must start at 0 XP',
      });
    }
    const minXPSet = new Set<number>();
    const tierNameSet = new Set<string>();
    for (const tier of sortedTiers) {
      if (minXPSet.has(tier.minXP)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['xpTiers'],
          message: 'XP tier thresholds cannot overlap or repeat',
        });
        break;
      }
      const normName = tier.name.trim().toLowerCase();
      if (tierNameSet.has(normName)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['xpTiers'],
          message: 'XP tier names must be unique',
        });
        break;
      }
      minXPSet.add(tier.minXP);
      tierNameSet.add(normName);
    }

    const sortedStars = [...data.starThresholds].sort((a, b) => a.stars - b.stars);
    if (sortedStars[0]?.stars !== 1 || sortedStars[1]?.stars !== 2 || sortedStars[2]?.stars !== 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['starThresholds'],
        message: 'Star thresholds must cover 1, 2, and 3 stars cleanly',
      });
    } else if (!(
      sortedStars[0].minCompleted < sortedStars[1].minCompleted &&
      sortedStars[1].minCompleted < sortedStars[2].minCompleted &&
      sortedStars[2].minCompleted === 6
    )) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['starThresholds'],
        message:
          'Star thresholds must increase strictly (1 star < 2 stars < 3 stars) with 3 stars requiring all 6 problems',
      });
    }

    const daySet = new Set<number>();
    for (const milestone of data.streakMilestones) {
      if (daySet.has(milestone.days)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['streakMilestones'],
          message: 'Streak milestone day counts must be unique',
        });
        break;
      }
      daySet.add(milestone.days);
    }
  });

export const UpdateAchievementDefinitionSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().min(4).max(280).optional(),
  iconKey: z.string().trim().min(2).max(40).optional(),
  targetValue: z.number().int().min(1).max(100000).optional(),
  rewardXP: z.number().int().min(0).max(10000).optional(),
  isActive: z.boolean().optional(),
  displayOrder: z.number().int().min(0).max(500).optional(),
});

export const AdminAdjustXPSchema = z.object({
  userId: z.string().trim().min(1, 'User ID is required'),
  amount: z
    .number()
    .int('Adjustment XP must be an integer')
    .min(-100000)
    .max(100000)
    .refine((n) => n !== 0, 'Adjustment amount cannot be zero'),
  reason: z.string().trim().min(3, 'Adjustment reason is required').max(280),
});

export const ResolveDiscrepancySchema = z.object({
  resolutionNote: z.string().trim().min(3).max(280).optional(),
});

export type ConnectLeetCodeInput = z.infer<typeof ConnectLeetCodeSchema>;
export type ConnectCodeforcesInput = z.infer<typeof ConnectCodeforcesSchema>;
export type CreateChallengeLaunchInput = z.infer<typeof CreateChallengeLaunchSchema>;
export type ExchangePairingCodeInput = z.infer<typeof ExchangePairingCodeSchema>;
export type ExtensionRefreshInput = z.infer<typeof ExtensionRefreshSchema>;
export type ExtensionLogoutInput = z.infer<typeof ExtensionLogoutSchema>;
export type ConfirmLeetCodeCompletionInput = z.infer<typeof ConfirmLeetCodeCompletionSchema>;
export type ConfirmWebLeetCodeCompletionInput = z.infer<typeof ConfirmWebLeetCodeCompletionSchema>;
export type RejectCompletionInput = z.infer<typeof RejectCompletionSchema>;
export type UpdateTimezoneInput = z.infer<typeof UpdateTimezoneSchema>;
export type UpdateDailyGoalInput = z.infer<typeof UpdateDailyGoalSchema>;
export type UpdateGamificationConfigInput = z.infer<typeof UpdateGamificationConfigSchema>;
export type UpdateAchievementDefinitionInput = z.infer<typeof UpdateAchievementDefinitionSchema>;
export type AdminAdjustXPInput = z.infer<typeof AdminAdjustXPSchema>;
export type ResolveDiscrepancyInput = z.infer<typeof ResolveDiscrepancySchema>;

export const SendFriendRequestSchema = z
  .object({
    targetUserId: z.string().trim().min(1).optional(),
    username: UsernameSchema.optional(),
  })
  .refine((d) => Boolean(d.targetUserId || d.username), {
    message: 'Provide targetUserId or username',
  });

export const CreateModerationReportSchema = z.object({
  reportedUserId: z.string().trim().min(1, 'Reported user ID is required'),
  competitionId: z.string().trim().min(1).nullable().optional(),
  category: z.string().trim().min(2).max(40),
  reason: z.string().trim().min(5, 'Please provide details for this report').max(500),
});

export const ResolveModerationReportSchema = z.object({
  status: z.enum([ModerationReportStatus.RESOLVED, ModerationReportStatus.DISMISSED]),
  resolutionNote: z.string().trim().min(3).max(400),
  disablePublicProfile: z.boolean().optional(),
  suspendCompetitions: z.boolean().optional(),
});

export const AdminModerateUserSchema = z.object({
  profileVisibility: ProfileVisibilitySchema.optional(),
  showOnLeaderboard: z.boolean().optional(),
  isCompetitionSuspended: z.boolean().optional(),
  reason: z.string().trim().min(3, 'Moderation reason is required').max(400),
});

export const CompetitionProblemAssignmentSchema = z.object({
  problemId: z.string().trim().min(1, 'Problem ID is required'),
  points: z.number().int().min(10).max(5000),
  penaltyMinutes: z.number().int().min(0).max(120).default(10),
});

export const CompetitionScoringConfigSchema = z.object({
  wrongSubmissionPenaltyMinutes: z.number().int().min(0).max(60).default(10),
  timePenaltyMode: z.enum(['ICPC', 'NONE']).default('ICPC'),
});

export const CompetitionRewardConfigSchema = z.object({
  participationXP: z.number().int().min(0).max(1000).default(20),
  top3BonusXP: z
    .tuple([
      z.number().int().min(0).max(5000),
      z.number().int().min(0).max(5000),
      z.number().int().min(0).max(5000),
    ])
    .default([150, 100, 60]),
  top10BonusXP: z.number().int().min(0).max(2000).default(30),
  championBadgeCode: z.string().trim().max(60).nullable().optional(),
  requireOfficialVerificationForPrizes: z.boolean().default(true),
});

const BaseCompetitionSchema = z.object({
  title: z.string().trim().min(3, 'Competition title must be at least 3 characters').max(120),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .optional(),
  description: z.string().trim().min(5, 'Description is required').max(2000),
  visibility: CompetitionVisibilitySchema.default(CompetitionVisibility.PUBLIC),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  registrationOpensAt: z.string().datetime(),
  registrationClosesAt: z.string().datetime(),
  durationMinutes: z.number().int().min(5).max(10080),
  maxParticipants: z.number().int().min(2).max(100000).nullable().optional(),
  platform: PlatformSchema,
  verificationPolicy: CompetitionVerificationPolicySchema,
  scoringConfig: CompetitionScoringConfigSchema.default({
    wrongSubmissionPenaltyMinutes: 10,
    timePenaltyMode: 'ICPC',
  }),
  rewardConfig: CompetitionRewardConfigSchema.nullable().optional(),
  tournamentId: z.string().trim().min(1).nullable().optional(),
  roundNumber: z.number().int().min(1).max(20).nullable().optional(),
  roundName: z.string().trim().max(80).nullable().optional(),
  advanceCount: z.number().int().min(1).max(10000).nullable().optional(),
  problems: z
    .array(CompetitionProblemAssignmentSchema)
    .min(1, 'Assign at least 1 problem to the competition')
    .max(12, 'A competition may have at most 12 problems'),
});

export const CreateCompetitionSchema = BaseCompetitionSchema.superRefine((data, ctx) => {
  const startMs = Date.parse(data.startAt);
  const endMs = Date.parse(data.endAt);
  const regOpenMs = Date.parse(data.registrationOpensAt);
  const regCloseMs = Date.parse(data.registrationClosesAt);

  if (endMs <= startMs) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endAt'],
      message: 'Competition end time must be after start time',
    });
  }
  if (regCloseMs < regOpenMs) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['registrationClosesAt'],
      message: 'Registration closing time must be on or after opening time',
    });
  }
  if (
    data.platform === Platform.CODEFORCES &&
    data.verificationPolicy === CompetitionVerificationPolicy.LEETCODE_HONOR_SYSTEM
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['verificationPolicy'],
      message: 'Codeforces competitions cannot use the LeetCode honor system policy',
    });
  }
  if (
    data.platform === Platform.LEETCODE &&
    data.verificationPolicy === CompetitionVerificationPolicy.CODEFORCES_VERIFIED
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['verificationPolicy'],
      message: 'LeetCode competitions cannot claim official Codeforces API verification',
    });
  }
  const seenIds = new Set<string>();
  for (const p of data.problems) {
    if (seenIds.has(p.problemId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['problems'],
        message: 'A competition cannot assign the same problem twice',
      });
      break;
    }
    seenIds.add(p.problemId);
  }
});

export const UpdateCompetitionSchema = BaseCompetitionSchema.partial();

export const CancelCompetitionSchema = z.object({
  reason: z.string().trim().min(3, 'Cancellation reason is required').max(400),
});

export const AdminAdjustCompetitionStandingSchema = z.object({
  userId: z.string().trim().min(1),
  totalPoints: z.number().int().min(0).max(100000).optional(),
  solvedCount: z.number().int().min(0).max(12).optional(),
  totalPenalty: z.number().int().min(0).max(100000).optional(),
  isDisqualified: z.boolean().optional(),
  reason: z.string().trim().min(3, 'Audit reason is required').max(400),
});

export const ConfirmLeetCodeCompetitionSchema = z.object({
  competitionProblemId: z.string().trim().min(1),
  note: z.string().trim().max(240).optional(),
});

export const CreateTournamentSchema = z.object({
  title: z.string().trim().min(3).max(120),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .optional(),
  description: z.string().trim().min(5).max(2000),
  visibility: CompetitionVisibilitySchema.default(CompetitionVisibility.PUBLIC),
  platform: PlatformSchema,
  verificationPolicy: CompetitionVerificationPolicySchema,
  advancementRule: z.record(z.string(), z.unknown()).nullable().optional(),
  rewardConfig: CompetitionRewardConfigSchema.nullable().optional(),
});

export const UpdateTournamentSchema = CreateTournamentSchema.partial();

export const AdvanceTournamentRoundSchema = z.object({
  fromRoundCompetitionId: z.string().trim().min(1),
  toRoundCompetitionId: z.string().trim().min(1),
  topN: z.number().int().min(1).max(10000).optional(),
});

export const FinalizeTournamentSchema = z.object({
  championUserId: z.string().trim().min(1).optional(),
});

export type SendFriendRequestInput = z.infer<typeof SendFriendRequestSchema>;
export type CreateModerationReportInput = z.infer<typeof CreateModerationReportSchema>;
export type ResolveModerationReportInput = z.infer<typeof ResolveModerationReportSchema>;
export type AdminModerateUserInput = z.infer<typeof AdminModerateUserSchema>;
export type CreateCompetitionInput = z.infer<typeof CreateCompetitionSchema>;
export type UpdateCompetitionInput = z.infer<typeof UpdateCompetitionSchema>;
export type CancelCompetitionInput = z.infer<typeof CancelCompetitionSchema>;
export type AdminAdjustCompetitionStandingInput = z.infer<
  typeof AdminAdjustCompetitionStandingSchema
>;
export type ConfirmLeetCodeCompetitionInput = z.infer<typeof ConfirmLeetCodeCompetitionSchema>;
export type CreateTournamentInput = z.infer<typeof CreateTournamentSchema>;
export type UpdateTournamentInput = z.infer<typeof UpdateTournamentSchema>;
export type AdvanceTournamentRoundInput = z.infer<typeof AdvanceTournamentRoundSchema>;
export type FinalizeTournamentInput = z.infer<typeof FinalizeTournamentSchema>;

export const ForgotPasswordSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Please enter your email or username')
    .max(255, 'Identifier is too long'),
});

export const ResetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Reset token is invalid').max(256),
    password: PasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const VerifyEmailTokenSchema = z.object({
  token: z.string().trim().min(16, 'Verification token is invalid').max(256),
});

export const RequestEmailChangeSchema = z.object({
  newEmail: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  currentPassword: z.string().min(1, 'Current password is required').max(128),
});

export const ConfirmEmailChangeSchema = z.object({
  token: z.string().trim().min(16, 'Verification token is invalid').max(256),
});

export const DeleteAccountSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  confirmationText: z
    .string()
    .trim()
    .refine((v) => v === 'DELETE MY ACCOUNT', {
      message: 'Type DELETE MY ACCOUNT exactly to confirm account deletion.',
    }),
});

export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;
export type VerifyEmailTokenInput = z.infer<typeof VerifyEmailTokenSchema>;
export type RequestEmailChangeInput = z.infer<typeof RequestEmailChangeSchema>;
export type ConfirmEmailChangeInput = z.infer<typeof ConfirmEmailChangeSchema>;
export type DeleteAccountInput = z.infer<typeof DeleteAccountSchema>;
