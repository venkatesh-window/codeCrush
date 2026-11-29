-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "RevisionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ImportSourceFormat" AS ENUM ('CSV', 'JSON');

-- CreateEnum
CREATE TYPE "ImportBatchStatus" AS ENUM ('VALIDATED', 'COMMITTED', 'FAILED');

-- DropForeignKey
ALTER TABLE "Problem" DROP CONSTRAINT "Problem_levelId_fkey";

-- DropForeignKey
ALTER TABLE "UserProblemCompletion" DROP CONSTRAINT "UserProblemCompletion_problemId_fkey";

-- DropIndex
DROP INDEX "Problem_platform_externalProblemId_idx";

-- DropIndex
DROP INDEX "Problem_levelId_orderIndex_key";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'USER';

-- AlterTable
ALTER TABLE "Level" ADD COLUMN     "description" TEXT,
ADD COLUMN     "draftRevisionId" TEXT,
ADD COLUMN     "isPublished" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "publishedRevisionId" TEXT;

-- AlterTable (rename existing identity columns cleanly to preserve existing rows)
ALTER TABLE "Problem" RENAME COLUMN "externalProblemId" TO "externalProblemKey";
ALTER TABLE "Problem" RENAME COLUMN "externalUrl" TO "problemUrl";
ALTER TABLE "Problem" DROP COLUMN "levelId",
DROP COLUMN "orderIndex",
DROP COLUMN "topicTags",
ADD COLUMN     "description" TEXT,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "platformRating" INTEGER;

-- AlterTable
ALTER TABLE "UserProblemCompletion" ADD COLUMN     "levelRevisionProblemId" TEXT;

-- CreateTable
CREATE TABLE "LevelRevision" (
    "id" TEXT NOT NULL,
    "levelId" TEXT NOT NULL,
    "revisionNumber" INTEGER NOT NULL,
    "status" "RevisionStatus" NOT NULL DEFAULT 'DRAFT',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "difficulty" "Difficulty" NOT NULL,
    "focusTopic" TEXT,
    "xpReward" INTEGER NOT NULL DEFAULT 200,
    "isMilestone" BOOLEAN NOT NULL DEFAULT false,
    "changeNote" TEXT,
    "createdById" TEXT,
    "publishedById" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LevelRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Topic" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProblemTopic" (
    "problemId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,

    CONSTRAINT "ProblemTopic_pkey" PRIMARY KEY ("problemId","topicId")
);

-- CreateTable
CREATE TABLE "LevelRevisionProblem" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "slotOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LevelRevisionProblem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProblemImportBatch" (
    "id" TEXT NOT NULL,
    "uploadedById" TEXT,
    "fileName" TEXT NOT NULL,
    "format" "ImportSourceFormat" NOT NULL,
    "status" "ImportBatchStatus" NOT NULL DEFAULT 'VALIDATED',
    "totalRows" INTEGER NOT NULL,
    "validRows" INTEGER NOT NULL,
    "invalidRows" INTEGER NOT NULL,
    "duplicateRows" INTEGER NOT NULL,
    "importedCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "warningCount" INTEGER NOT NULL DEFAULT 0,
    "previewJson" JSONB NOT NULL,
    "errorReportJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "committedAt" TIMESTAMP(3),

    CONSTRAINT "ProblemImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LevelRevision_levelId_status_idx" ON "LevelRevision"("levelId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LevelRevision_levelId_revisionNumber_key" ON "LevelRevision"("levelId", "revisionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_name_key" ON "Topic"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_slug_key" ON "Topic"("slug");

-- CreateIndex
CREATE INDEX "ProblemTopic_topicId_idx" ON "ProblemTopic"("topicId");

-- CreateIndex
CREATE INDEX "LevelRevisionProblem_problemId_idx" ON "LevelRevisionProblem"("problemId");

-- CreateIndex
CREATE UNIQUE INDEX "LevelRevisionProblem_revisionId_slotOrder_key" ON "LevelRevisionProblem"("revisionId", "slotOrder");

-- CreateIndex
CREATE UNIQUE INDEX "LevelRevisionProblem_revisionId_problemId_key" ON "LevelRevisionProblem"("revisionId", "problemId");

-- CreateIndex
CREATE INDEX "ProblemImportBatch_uploadedById_createdAt_idx" ON "ProblemImportBatch"("uploadedById", "createdAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_entityType_entityId_idx" ON "AdminAuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AdminAuditLog_createdAt_idx" ON "AdminAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE UNIQUE INDEX "Level_publishedRevisionId_key" ON "Level"("publishedRevisionId");

-- CreateIndex
CREATE UNIQUE INDEX "Level_draftRevisionId_key" ON "Level"("draftRevisionId");

-- CreateIndex
CREATE INDEX "Level_isPublished_idx" ON "Level"("isPublished");

-- CreateIndex
CREATE INDEX "Problem_platform_idx" ON "Problem"("platform");

-- CreateIndex
CREATE INDEX "Problem_difficulty_idx" ON "Problem"("difficulty");

-- CreateIndex
CREATE INDEX "Problem_isActive_platform_difficulty_idx" ON "Problem"("isActive", "platform", "difficulty");

-- CreateIndex
CREATE INDEX "Problem_title_idx" ON "Problem"("title");

-- CreateIndex
CREATE UNIQUE INDEX "Problem_platform_externalProblemKey_key" ON "Problem"("platform", "externalProblemKey");

-- CreateIndex
CREATE INDEX "UserProblemCompletion_levelRevisionProblemId_idx" ON "UserProblemCompletion"("levelRevisionProblemId");

-- AddForeignKey
ALTER TABLE "Level" ADD CONSTRAINT "Level_publishedRevisionId_fkey" FOREIGN KEY ("publishedRevisionId") REFERENCES "LevelRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Level" ADD CONSTRAINT "Level_draftRevisionId_fkey" FOREIGN KEY ("draftRevisionId") REFERENCES "LevelRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LevelRevision" ADD CONSTRAINT "LevelRevision_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LevelRevision" ADD CONSTRAINT "LevelRevision_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LevelRevision" ADD CONSTRAINT "LevelRevision_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProblemTopic" ADD CONSTRAINT "ProblemTopic_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProblemTopic" ADD CONSTRAINT "ProblemTopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LevelRevisionProblem" ADD CONSTRAINT "LevelRevisionProblem_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "LevelRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LevelRevisionProblem" ADD CONSTRAINT "LevelRevisionProblem_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProblemImportBatch" ADD CONSTRAINT "ProblemImportBatch_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserProblemCompletion" ADD CONSTRAINT "UserProblemCompletion_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserProblemCompletion" ADD CONSTRAINT "UserProblemCompletion_levelRevisionProblemId_fkey" FOREIGN KEY ("levelRevisionProblemId") REFERENCES "LevelRevisionProblem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
