-- CreateEnum
CREATE TYPE "AccountActionTokenPurpose" AS ENUM ('EMAIL_VERIFY', 'PASSWORD_RESET', 'EMAIL_CHANGE');

-- AlterTable: User additive Phase 8 verification, S3 avatar key, and account deletion lifecycle fields
ALTER TABLE "User"
ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN "pendingEmail" TEXT,
ADD COLUMN "avatarStorageKey" TEXT,
ADD COLUMN "deletionRequestedAt" TIMESTAMP(3),
ADD COLUMN "deletedAt" TIMESTAMP(3);

-- AlterTable: UserSession metadata for multi-session management
ALTER TABLE "UserSession"
ADD COLUMN "userAgent" TEXT,
ADD COLUMN "ipPrefix" TEXT;

-- CreateTable: AccountActionToken (hashed single-use tokens for verification, password reset, email change)
CREATE TABLE "AccountActionToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" "AccountActionTokenPurpose" NOT NULL,
    "targetEmail" TEXT,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountActionToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AccountActionToken_tokenHash_key" ON "AccountActionToken"("tokenHash");
CREATE INDEX "AccountActionToken_userId_purpose_consumedAt_idx" ON "AccountActionToken"("userId", "purpose", "consumedAt");
CREATE INDEX "AccountActionToken_expiresAt_idx" ON "AccountActionToken"("expiresAt");
CREATE INDEX "User_deletedAt_idx" ON "User"("deletedAt");
CREATE INDEX "UserProblemCompletion_verificationStatus_userId_solvedAt_idx" ON "UserProblemCompletion"("verificationStatus", "userId", "solvedAt");

-- AddForeignKey
ALTER TABLE "AccountActionToken"
ADD CONSTRAINT "AccountActionToken_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
