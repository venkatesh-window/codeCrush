-- CreateEnum
CREATE TYPE "PlatformConnectionStatus" AS ENUM ('NOT_CONNECTED', 'LINKED_UNVERIFIED', 'VERIFIED', 'NEEDS_RECONNECT', 'DISCONNECTED');

-- CreateEnum
CREATE TYPE "PlatformSyncStatus" AS ENUM ('NEVER_SYNCED', 'SUCCESS', 'FAILED', 'RATE_LIMITED', 'INVALID_HANDLE');

-- CreateTable
CREATE TABLE "PlatformAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "platformUsername" TEXT NOT NULL,
    "normalizedUsername" TEXT NOT NULL,
    "connectionStatus" "PlatformConnectionStatus" NOT NULL DEFAULT 'LINKED_UNVERIFIED',
    "profileUrl" TEXT NOT NULL,
    "displayName" TEXT,
    "avatarUrl" TEXT,
    "currentRating" INTEGER,
    "maximumRating" INTEGER,
    "currentRank" TEXT,
    "maximumRank" TEXT,
    "lastOnlineAt" TIMESTAMP(3),
    "lastProfileSyncAt" TIMESTAMP(3),
    "lastSyncStatus" "PlatformSyncStatus" NOT NULL DEFAULT 'NEVER_SYNCED',
    "lastSuccessfulApiAt" TIMESTAMP(3),
    "lastFailedApiAt" TIMESTAMP(3),
    "lastErrorCategory" TEXT,
    "lastErrorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodeforcesProfileCache" (
    "normalizedHandle" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "displayName" TEXT,
    "avatarUrl" TEXT,
    "currentRating" INTEGER,
    "maximumRating" INTEGER,
    "currentRank" TEXT,
    "maximumRank" TEXT,
    "lastOnlineAt" TIMESTAMP(3),
    "contestCount" INTEGER NOT NULL DEFAULT 0,
    "ratingHistoryJson" JSONB,
    "isInvalidHandle" BOOLEAN NOT NULL DEFAULT false,
    "lastErrorCategory" TEXT,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "profileExpiresAt" TIMESTAMP(3) NOT NULL,
    "ratingExpiresAt" TIMESTAMP(3),
    "negativeExpiresAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CodeforcesProfileCache_pkey" PRIMARY KEY ("normalizedHandle")
);

-- CreateTable
CREATE TABLE "PlatformApiRateLimiter" (
    "platform" "Platform" NOT NULL,
    "nextAvailableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastRequestAt" TIMESTAMP(3),
    "totalRequests" INTEGER NOT NULL DEFAULT 0,
    "consecutiveErrors" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformApiRateLimiter_pkey" PRIMARY KEY ("platform")
);

-- CreateIndex
CREATE INDEX "PlatformAccount_platform_normalizedUsername_idx" ON "PlatformAccount"("platform", "normalizedUsername");

-- CreateIndex
CREATE INDEX "PlatformAccount_userId_idx" ON "PlatformAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformAccount_userId_platform_key" ON "PlatformAccount"("userId", "platform");

-- CreateIndex
CREATE INDEX "CodeforcesProfileCache_profileExpiresAt_idx" ON "CodeforcesProfileCache"("profileExpiresAt");

-- AddForeignKey
ALTER TABLE "PlatformAccount" ADD CONSTRAINT "PlatformAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
