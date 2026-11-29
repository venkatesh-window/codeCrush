-- Phase 7: Social & Competitive System (Additive Non-Destructive Migration)

-- Extend existing enums
ALTER TYPE "XPTransactionType" ADD VALUE IF NOT EXISTS 'COMPETITION_REWARD';
ALTER TYPE "AchievementCategory" ADD VALUE IF NOT EXISTS 'COMPETITION';

-- New enums
CREATE TYPE "ProfileVisibility" AS ENUM ('PUBLIC', 'FRIENDS_ONLY', 'PRIVATE');
CREATE TYPE "FriendRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED');
CREATE TYPE "SocialActivityType" AS ENUM (
  'LEVEL_COMPLETED',
  'ACHIEVEMENT_UNLOCKED',
  'XP_TIER_REACHED',
  'STREAK_MILESTONE',
  'WORLD_COMPLETED',
  'COMPETITION_FINISHED'
);
CREATE TYPE "CompetitionVisibility" AS ENUM ('PUBLIC', 'PRIVATE', 'FRIENDS_ONLY');
CREATE TYPE "CompetitionStatus" AS ENUM (
  'DRAFT',
  'SCHEDULED',
  'REGISTRATION_OPEN',
  'LIVE',
  'COMPLETED',
  'CANCELLED'
);
CREATE TYPE "CompetitionVerificationPolicy" AS ENUM (
  'CODEFORCES_VERIFIED',
  'LEETCODE_HONOR_SYSTEM',
  'UNRANKED_PRACTICE'
);
CREATE TYPE "CompetitionParticipantStatus" AS ENUM (
  'REGISTERED',
  'JOINED',
  'WITHDRAWN',
  'DISQUALIFIED'
);
CREATE TYPE "CompetitionAttemptStatus" AS ENUM (
  'PENDING',
  'ACCEPTED',
  'WRONG_ANSWER',
  'REJECTED'
);
CREATE TYPE "TournamentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'LIVE', 'COMPLETED', 'CANCELLED');
CREATE TYPE "UserNotificationType" AS ENUM (
  'FRIEND_REQUEST_RECEIVED',
  'FRIEND_REQUEST_ACCEPTED',
  'COMPETITION_PUBLISHED',
  'COMPETITION_REGISTRATION_CONFIRMED',
  'COMPETITION_STARTING_SOON',
  'COMPETITION_COMPLETED',
  'TOURNAMENT_ADVANCEMENT',
  'TOURNAMENT_RESULT_PUBLISHED',
  'ACHIEVEMENT_UNLOCKED',
  'FRIEND_MILESTONE'
);
CREATE TYPE "ModerationReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- Additive User columns
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "profileVisibility" "ProfileVisibility" NOT NULL DEFAULT 'PUBLIC',
  ADD COLUMN IF NOT EXISTS "showOnLeaderboard" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "shareActivityFeed" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "hiddenActivityTypesJson" JSONB,
  ADD COLUMN IF NOT EXISTS "notificationPrefsJson" JSONB,
  ADD COLUMN IF NOT EXISTS "isCompetitionSuspended" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "competitionSuspendedReason" TEXT;

CREATE INDEX IF NOT EXISTS "User_isDemo_showOnLeaderboard_totalXP_idx"
  ON "User"("isDemo", "showOnLeaderboard", "totalXP");

-- Additive XPTransaction column & indexes
ALTER TABLE "XPTransaction"
  ADD COLUMN IF NOT EXISTS "sourceCompetitionId" TEXT;

CREATE INDEX IF NOT EXISTS "XPTransaction_createdAt_idx" ON "XPTransaction"("createdAt");
CREATE INDEX IF NOT EXISTS "XPTransaction_sourceCompetitionId_idx" ON "XPTransaction"("sourceCompetitionId");

-- FriendRequest
CREATE TABLE IF NOT EXISTS "FriendRequest" (
  "id" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "receiverId" TEXT NOT NULL,
  "status" "FriendRequestStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "respondedAt" TIMESTAMP(3),
  CONSTRAINT "FriendRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FriendRequest_no_self_chk" CHECK ("senderId" <> "receiverId")
);

CREATE INDEX IF NOT EXISTS "FriendRequest_senderId_receiverId_status_idx" ON "FriendRequest"("senderId", "receiverId", "status");
CREATE INDEX IF NOT EXISTS "FriendRequest_receiverId_status_createdAt_idx" ON "FriendRequest"("receiverId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "FriendRequest_senderId_status_createdAt_idx" ON "FriendRequest"("senderId", "status", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "FriendRequest_pending_pair_key" ON "FriendRequest"("senderId", "receiverId") WHERE "status" = 'PENDING';

-- Friendship
CREATE TABLE IF NOT EXISTS "Friendship" (
  "id" TEXT NOT NULL,
  "userAId" TEXT NOT NULL,
  "userBId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Friendship_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Friendship_canonical_pair_chk" CHECK ("userAId" < "userBId")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Friendship_userAId_userBId_key" ON "Friendship"("userAId", "userBId");
CREATE INDEX IF NOT EXISTS "Friendship_userAId_idx" ON "Friendship"("userAId");
CREATE INDEX IF NOT EXISTS "Friendship_userBId_idx" ON "Friendship"("userBId");

-- UserBlock
CREATE TABLE IF NOT EXISTS "UserBlock" (
  "id" TEXT NOT NULL,
  "blockerId" TEXT NOT NULL,
  "blockedId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserBlock_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UserBlock_no_self_chk" CHECK ("blockerId" <> "blockedId")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserBlock_blockerId_blockedId_key" ON "UserBlock"("blockerId", "blockedId");
CREATE INDEX IF NOT EXISTS "UserBlock_blockedId_idx" ON "UserBlock"("blockedId");

-- SocialActivityEvent
CREATE TABLE IF NOT EXISTS "SocialActivityEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "eventType" "SocialActivityType" NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "metadata" JSONB,
  "idempotencyKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SocialActivityEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SocialActivityEvent_idempotencyKey_key" ON "SocialActivityEvent"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "SocialActivityEvent_userId_createdAt_idx" ON "SocialActivityEvent"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "SocialActivityEvent_eventType_createdAt_idx" ON "SocialActivityEvent"("eventType", "createdAt");

-- LeaderboardMeta
CREATE TABLE IF NOT EXISTS "LeaderboardMeta" (
  "category" TEXT NOT NULL,
  "isDirty" BOOLEAN NOT NULL DEFAULT true,
  "lastComputedAt" TIMESTAMP(3),
  "totalEligiblePlayers" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LeaderboardMeta_pkey" PRIMARY KEY ("category")
);

-- LeaderboardSnapshot
CREATE TABLE IF NOT EXISTS "LeaderboardSnapshot" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "totalXP" INTEGER NOT NULL,
  "completedLevels" INTEGER NOT NULL,
  "problemsSolved" INTEGER NOT NULL,
  "scoreReachedAt" TIMESTAMP(3) NOT NULL,
  "rank" INTEGER NOT NULL,
  "previousRank" INTEGER,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LeaderboardSnapshot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "LeaderboardSnapshot_category_userId_key" ON "LeaderboardSnapshot"("category", "userId");
CREATE INDEX IF NOT EXISTS "LeaderboardSnapshot_category_rank_idx" ON "LeaderboardSnapshot"("category", "rank");
CREATE INDEX IF NOT EXISTS "LeaderboardSnapshot_tiebreak_idx" ON "LeaderboardSnapshot"("category", "score", "completedLevels", "problemsSolved", "scoreReachedAt");

-- Tournament
CREATE TABLE IF NOT EXISTS "Tournament" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "status" "TournamentStatus" NOT NULL DEFAULT 'DRAFT',
  "visibility" "CompetitionVisibility" NOT NULL DEFAULT 'PUBLIC',
  "platform" "Platform" NOT NULL,
  "verificationPolicy" "CompetitionVerificationPolicy" NOT NULL,
  "advancementRuleJson" JSONB,
  "rewardConfigJson" JSONB,
  "championUserId" TEXT,
  "createdById" TEXT,
  "publishedAt" TIMESTAMP(3),
  "finalizedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Tournament_slug_key" ON "Tournament"("slug");
CREATE INDEX IF NOT EXISTS "Tournament_status_createdAt_idx" ON "Tournament"("status", "createdAt");

-- Competition
CREATE TABLE IF NOT EXISTS "Competition" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "status" "CompetitionStatus" NOT NULL DEFAULT 'DRAFT',
  "visibility" "CompetitionVisibility" NOT NULL DEFAULT 'PUBLIC',
  "startAt" TIMESTAMP(3) NOT NULL,
  "endAt" TIMESTAMP(3) NOT NULL,
  "registrationOpensAt" TIMESTAMP(3) NOT NULL,
  "registrationClosesAt" TIMESTAMP(3) NOT NULL,
  "durationMinutes" INTEGER NOT NULL,
  "maxParticipants" INTEGER,
  "platform" "Platform" NOT NULL,
  "verificationPolicy" "CompetitionVerificationPolicy" NOT NULL,
  "scoringConfig" JSONB NOT NULL,
  "rewardConfig" JSONB,
  "tournamentId" TEXT,
  "roundNumber" INTEGER,
  "roundName" TEXT,
  "advanceCount" INTEGER,
  "createdById" TEXT,
  "publishedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "finalizedAt" TIMESTAMP(3),
  "cancelReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Competition_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Competition_slug_key" ON "Competition"("slug");
CREATE INDEX IF NOT EXISTS "Competition_status_startAt_idx" ON "Competition"("status", "startAt");
CREATE INDEX IF NOT EXISTS "Competition_visibility_status_idx" ON "Competition"("visibility", "status");
CREATE INDEX IF NOT EXISTS "Competition_tournamentId_roundNumber_idx" ON "Competition"("tournamentId", "roundNumber");

-- CompetitionProblem
CREATE TABLE IF NOT EXISTS "CompetitionProblem" (
  "id" TEXT NOT NULL,
  "competitionId" TEXT NOT NULL,
  "problemId" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "points" INTEGER NOT NULL,
  "penaltyMinutes" INTEGER NOT NULL DEFAULT 10,
  "snapshotTitle" TEXT NOT NULL,
  "snapshotExternalKey" TEXT NOT NULL,
  "snapshotUrl" TEXT NOT NULL,
  "snapshotPlatform" "Platform" NOT NULL,
  "snapshotDifficulty" "Difficulty" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CompetitionProblem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CompetitionProblem_competitionId_problemId_key" ON "CompetitionProblem"("competitionId", "problemId");
CREATE UNIQUE INDEX IF NOT EXISTS "CompetitionProblem_competitionId_position_key" ON "CompetitionProblem"("competitionId", "position");
CREATE INDEX IF NOT EXISTS "CompetitionProblem_competitionId_idx" ON "CompetitionProblem"("competitionId");

-- CompetitionParticipant
CREATE TABLE IF NOT EXISTS "CompetitionParticipant" (
  "id" TEXT NOT NULL,
  "competitionId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "joinedAt" TIMESTAMP(3),
  "status" "CompetitionParticipantStatus" NOT NULL DEFAULT 'REGISTERED',
  CONSTRAINT "CompetitionParticipant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CompetitionParticipant_competitionId_userId_key" ON "CompetitionParticipant"("competitionId", "userId");
CREATE INDEX IF NOT EXISTS "CompetitionParticipant_competitionId_status_idx" ON "CompetitionParticipant"("competitionId", "status");
CREATE INDEX IF NOT EXISTS "CompetitionParticipant_userId_status_idx" ON "CompetitionParticipant"("userId", "status");

-- CompetitionAttempt
CREATE TABLE IF NOT EXISTS "CompetitionAttempt" (
  "id" TEXT NOT NULL,
  "competitionId" TEXT NOT NULL,
  "competitionProblemId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "platformSubmissionId" TEXT,
  "verificationMethod" "VerificationMethod" NOT NULL,
  "verificationStrength" "CompletionVerificationStatus" NOT NULL,
  "resultStatus" "CompetitionAttemptStatus" NOT NULL,
  "submittedAt" TIMESTAMP(3) NOT NULL,
  "verifiedAt" TIMESTAMP(3),
  "pointsAwarded" INTEGER NOT NULL DEFAULT 0,
  "penaltyMinutes" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CompetitionAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CompetitionAttempt_competitionId_platformSubmissionId_key" ON "CompetitionAttempt"("competitionId", "platformSubmissionId");
CREATE INDEX IF NOT EXISTS "CompetitionAttempt_competitionId_userId_competitionProblemId_idx" ON "CompetitionAttempt"("competitionId", "userId", "competitionProblemId");
CREATE INDEX IF NOT EXISTS "CompetitionAttempt_competitionId_submittedAt_idx" ON "CompetitionAttempt"("competitionId", "submittedAt");

-- CompetitionStanding
CREATE TABLE IF NOT EXISTS "CompetitionStanding" (
  "id" TEXT NOT NULL,
  "competitionId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "totalPoints" INTEGER NOT NULL DEFAULT 0,
  "solvedCount" INTEGER NOT NULL DEFAULT 0,
  "totalPenalty" INTEGER NOT NULL DEFAULT 0,
  "lastAcceptedAt" TIMESTAMP(3),
  "verificationCategory" "CompletionVerificationStatus" NOT NULL,
  "rank" INTEGER NOT NULL DEFAULT 0,
  "isDisqualified" BOOLEAN NOT NULL DEFAULT false,
  "disqualifyReason" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CompetitionStanding_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CompetitionStanding_competitionId_userId_key" ON "CompetitionStanding"("competitionId", "userId");
CREATE INDEX IF NOT EXISTS "CompetitionStanding_competitionId_rank_idx" ON "CompetitionStanding"("competitionId", "rank");
CREATE INDEX IF NOT EXISTS "CompetitionStanding_ranking_idx" ON "CompetitionStanding"("competitionId", "verificationCategory", "totalPoints", "solvedCount", "totalPenalty");

-- UserNotification
CREATE TABLE IF NOT EXISTS "UserNotification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "type" "UserNotificationType" NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "payload" JSONB,
  "dedupeKey" TEXT,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3),
  CONSTRAINT "UserNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserNotification_dedupeKey_key" ON "UserNotification"("dedupeKey");
CREATE INDEX IF NOT EXISTS "UserNotification_userId_isRead_createdAt_idx" ON "UserNotification"("userId", "isRead", "createdAt");
CREATE INDEX IF NOT EXISTS "UserNotification_userId_createdAt_idx" ON "UserNotification"("userId", "createdAt");

-- SocialModerationReport
CREATE TABLE IF NOT EXISTS "SocialModerationReport" (
  "id" TEXT NOT NULL,
  "reporterId" TEXT NOT NULL,
  "reportedUserId" TEXT NOT NULL,
  "competitionId" TEXT,
  "category" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "ModerationReportStatus" NOT NULL DEFAULT 'OPEN',
  "resolutionNote" TEXT,
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SocialModerationReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SocialModerationReport_status_createdAt_idx" ON "SocialModerationReport"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "SocialModerationReport_reportedUserId_idx" ON "SocialModerationReport"("reportedUserId");

-- Foreign Keys
ALTER TABLE "FriendRequest" ADD CONSTRAINT "FriendRequest_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FriendRequest" ADD CONSTRAINT "FriendRequest_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_userAId_fkey" FOREIGN KEY ("userAId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_userBId_fkey" FOREIGN KEY ("userBId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserBlock" ADD CONSTRAINT "UserBlock_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserBlock" ADD CONSTRAINT "UserBlock_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SocialActivityEvent" ADD CONSTRAINT "SocialActivityEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaderboardSnapshot" ADD CONSTRAINT "LeaderboardSnapshot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_championUserId_fkey" FOREIGN KEY ("championUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Competition" ADD CONSTRAINT "Competition_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Competition" ADD CONSTRAINT "Competition_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CompetitionProblem" ADD CONSTRAINT "CompetitionProblem_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompetitionProblem" ADD CONSTRAINT "CompetitionProblem_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompetitionParticipant" ADD CONSTRAINT "CompetitionParticipant_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompetitionParticipant" ADD CONSTRAINT "CompetitionParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompetitionAttempt" ADD CONSTRAINT "CompetitionAttempt_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompetitionAttempt" ADD CONSTRAINT "CompetitionAttempt_competitionProblemId_fkey" FOREIGN KEY ("competitionProblemId") REFERENCES "CompetitionProblem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompetitionAttempt" ADD CONSTRAINT "CompetitionAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompetitionStanding" ADD CONSTRAINT "CompetitionStanding_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompetitionStanding" ADD CONSTRAINT "CompetitionStanding_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserNotification" ADD CONSTRAINT "UserNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SocialModerationReport" ADD CONSTRAINT "SocialModerationReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SocialModerationReport" ADD CONSTRAINT "SocialModerationReport_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SocialModerationReport" ADD CONSTRAINT "SocialModerationReport_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE SET NULL ON UPDATE CASCADE;
