-- CreateEnum
CREATE TYPE "XPTransactionType" AS ENUM ('PROBLEM_COMPLETION', 'LEVEL_COMPLETION', 'DAILY_ACTIVITY', 'STREAK_MILESTONE', 'ACHIEVEMENT_REWARD', 'ADMIN_ADJUSTMENT', 'REVERSAL');

-- CreateEnum
CREATE TYPE "AchievementCategory" AS ENUM ('PROBLEMS', 'LEVELS', 'WORLDS', 'STREAKS', 'PLATFORMS', 'XP', 'MASTERY');

-- CreateEnum
CREATE TYPE "ReconciliationDiscrepancyStatus" AS ENUM ('OPEN', 'RESOLVED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "dailyGoalTarget" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "gameCompletedAt" TIMESTAMP(3),
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata';

-- CreateTable
CREATE TABLE "GamificationConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "easyProblemXP" INTEGER NOT NULL DEFAULT 10,
    "mediumProblemXP" INTEGER NOT NULL DEFAULT 20,
    "hardProblemXP" INTEGER NOT NULL DEFAULT 30,
    "levelCompletionBonusXP" INTEGER NOT NULL DEFAULT 25,
    "dailyFirstCompletionXP" INTEGER NOT NULL DEFAULT 5,
    "dailyGoalBonusXP" INTEGER NOT NULL DEFAULT 5,
    "dailyGoalOptionsJson" JSONB NOT NULL,
    "streakMilestonesJson" JSONB NOT NULL,
    "xpTiersJson" JSONB NOT NULL,
    "starThresholdsJson" JSONB NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GamificationConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XPTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "transactionType" "XPTransactionType" NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "sourceCompletionId" TEXT,
    "sourceLevelId" TEXT,
    "sourceAchievementId" TEXT,
    "reversedTransactionId" TEXT,
    "description" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "XPTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserStreak" (
    "userId" TEXT NOT NULL,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "lastActivityDate" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserStreak_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "DailyActivity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "activityDate" TEXT NOT NULL,
    "completedProblems" INTEGER NOT NULL DEFAULT 0,
    "xpEarned" INTEGER NOT NULL DEFAULT 0,
    "goalTarget" INTEGER NOT NULL DEFAULT 1,
    "goalCompleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Achievement" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "iconKey" TEXT NOT NULL,
    "category" "AchievementCategory" NOT NULL,
    "targetValue" INTEGER NOT NULL,
    "rewardXP" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Achievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserAchievement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "achievementId" TEXT NOT NULL,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "isUnlocked" BOOLEAN NOT NULL DEFAULT false,
    "unlockedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserAchievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardNotification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "levelId" TEXT,
    "levelNumber" INTEGER,
    "starsEarned" INTEGER NOT NULL DEFAULT 0,
    "xpAwarded" INTEGER NOT NULL DEFAULT 0,
    "levelBonusXP" INTEGER NOT NULL DEFAULT 0,
    "unlockedNextLevelNumber" INTEGER,
    "unlockedAchievementsJson" JSONB,
    "isGameCompleted" BOOLEAN NOT NULL DEFAULT false,
    "dismissedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RewardNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressionDiscrepancy" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "levelId" TEXT NOT NULL,
    "completionId" TEXT,
    "reason" TEXT NOT NULL,
    "status" "ReconciliationDiscrepancyStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProgressionDiscrepancy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "XPTransaction_idempotencyKey_key" ON "XPTransaction"("idempotencyKey");

-- CreateIndex
CREATE INDEX "XPTransaction_userId_createdAt_idx" ON "XPTransaction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "XPTransaction_sourceCompletionId_idx" ON "XPTransaction"("sourceCompletionId");

-- CreateIndex
CREATE INDEX "XPTransaction_sourceLevelId_idx" ON "XPTransaction"("sourceLevelId");

-- CreateIndex
CREATE INDEX "XPTransaction_reversedTransactionId_idx" ON "XPTransaction"("reversedTransactionId");

-- CreateIndex
CREATE INDEX "DailyActivity_userId_activityDate_idx" ON "DailyActivity"("userId", "activityDate");

-- CreateIndex
CREATE UNIQUE INDEX "DailyActivity_userId_activityDate_key" ON "DailyActivity"("userId", "activityDate");

-- CreateIndex
CREATE UNIQUE INDEX "Achievement_code_key" ON "Achievement"("code");

-- CreateIndex
CREATE INDEX "Achievement_isActive_displayOrder_idx" ON "Achievement"("isActive", "displayOrder");

-- CreateIndex
CREATE INDEX "UserAchievement_userId_isUnlocked_idx" ON "UserAchievement"("userId", "isUnlocked");

-- CreateIndex
CREATE UNIQUE INDEX "UserAchievement_userId_achievementId_key" ON "UserAchievement"("userId", "achievementId");

-- CreateIndex
CREATE UNIQUE INDEX "RewardNotification_eventKey_key" ON "RewardNotification"("eventKey");

-- CreateIndex
CREATE INDEX "RewardNotification_userId_dismissedAt_createdAt_idx" ON "RewardNotification"("userId", "dismissedAt", "createdAt");

-- CreateIndex
CREATE INDEX "ProgressionDiscrepancy_userId_status_idx" ON "ProgressionDiscrepancy"("userId", "status");

-- CreateIndex
CREATE INDEX "ProgressionDiscrepancy_status_createdAt_idx" ON "ProgressionDiscrepancy"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "XPTransaction" ADD CONSTRAINT "XPTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStreak" ADD CONSTRAINT "UserStreak_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyActivity" ADD CONSTRAINT "DailyActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserAchievement" ADD CONSTRAINT "UserAchievement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserAchievement" ADD CONSTRAINT "UserAchievement_achievementId_fkey" FOREIGN KEY ("achievementId") REFERENCES "Achievement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RewardNotification" ADD CONSTRAINT "RewardNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressionDiscrepancy" ADD CONSTRAINT "ProgressionDiscrepancy_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressionDiscrepancy" ADD CONSTRAINT "ProgressionDiscrepancy_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE CASCADE ON UPDATE CASCADE;
