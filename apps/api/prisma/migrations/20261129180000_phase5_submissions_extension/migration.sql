-- CreateEnum
CREATE TYPE "ChallengeLaunchStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VerificationMethod" AS ENUM ('CODEFORCES_API', 'LEETCODE_USER_CONFIRMATION');

-- CreateEnum
CREATE TYPE "CompletionVerificationStatus" AS ENUM ('PLATFORM_VERIFIED', 'USER_CONFIRMED', 'REJECTED');

-- AlterTable
ALTER TABLE "UserProblemCompletion" ADD COLUMN     "challengeLaunchId" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "levelId" TEXT,
ADD COLUMN     "levelRevisionId" TEXT,
ADD COLUMN     "metadataJson" JSONB,
ADD COLUMN     "platform" "Platform",
ADD COLUMN     "platformSubmissionId" TEXT,
ADD COLUMN     "submittedAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "verificationMethod" "VerificationMethod",
ADD COLUMN     "verificationStatus" "CompletionVerificationStatus" NOT NULL DEFAULT 'PLATFORM_VERIFIED',
ADD COLUMN     "verifiedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PlatformAccount" ADD COLUMN     "lastProcessedSubmissionId" BIGINT,
ADD COLUMN     "lastSubmissionSyncAt" TIMESTAMP(3),
ADD COLUMN     "verifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ChallengeLaunch" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "levelId" TEXT NOT NULL,
    "levelRevisionId" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "externalProblemKey" TEXT NOT NULL,
    "launchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "status" "ChallengeLaunchStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChallengeLaunch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtensionPairingCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExtensionPairingCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtensionSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "installationId" TEXT NOT NULL,
    "deviceName" TEXT,
    "refreshTokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExtensionSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChallengeLaunch_userId_status_expiresAt_idx" ON "ChallengeLaunch"("userId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "ChallengeLaunch_userId_platform_externalProblemKey_status_idx" ON "ChallengeLaunch"("userId", "platform", "externalProblemKey", "status");

-- CreateIndex
CREATE INDEX "ChallengeLaunch_levelId_levelRevisionId_idx" ON "ChallengeLaunch"("levelId", "levelRevisionId");

-- CreateIndex
CREATE UNIQUE INDEX "ExtensionPairingCode_codeHash_key" ON "ExtensionPairingCode"("codeHash");

-- CreateIndex
CREATE INDEX "ExtensionPairingCode_userId_expiresAt_idx" ON "ExtensionPairingCode"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "ExtensionSession_userId_revokedAt_idx" ON "ExtensionSession"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "ExtensionSession_expiresAt_idx" ON "ExtensionSession"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExtensionSession_userId_installationId_key" ON "ExtensionSession"("userId", "installationId");

-- CreateIndex
CREATE INDEX "UserProblemCompletion_userId_verificationStatus_idx" ON "UserProblemCompletion"("userId", "verificationStatus");

-- CreateIndex
CREATE INDEX "UserProblemCompletion_challengeLaunchId_idx" ON "UserProblemCompletion"("challengeLaunchId");

-- CreateIndex
CREATE UNIQUE INDEX "UserProblemCompletion_platform_platformSubmissionId_key" ON "UserProblemCompletion"("platform", "platformSubmissionId");

-- AddForeignKey
ALTER TABLE "ChallengeLaunch" ADD CONSTRAINT "ChallengeLaunch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChallengeLaunch" ADD CONSTRAINT "ChallengeLaunch_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChallengeLaunch" ADD CONSTRAINT "ChallengeLaunch_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChallengeLaunch" ADD CONSTRAINT "ChallengeLaunch_levelRevisionId_fkey" FOREIGN KEY ("levelRevisionId") REFERENCES "LevelRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserProblemCompletion" ADD CONSTRAINT "UserProblemCompletion_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserProblemCompletion" ADD CONSTRAINT "UserProblemCompletion_levelRevisionId_fkey" FOREIGN KEY ("levelRevisionId") REFERENCES "LevelRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserProblemCompletion" ADD CONSTRAINT "UserProblemCompletion_challengeLaunchId_fkey" FOREIGN KEY ("challengeLaunchId") REFERENCES "ChallengeLaunch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtensionPairingCode" ADD CONSTRAINT "ExtensionPairingCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtensionSession" ADD CONSTRAINT "ExtensionSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
