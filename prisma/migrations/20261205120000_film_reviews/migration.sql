-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'PUBLISHED', 'FLAGGED', 'HIDDEN', 'DELETED');

-- CreateEnum
CREATE TYPE "PersonRole" AS ENUM ('DIRECTOR', 'WRITER', 'CAST');

-- CreateEnum
CREATE TYPE "ModerationMode" AS ENUM ('INHERIT', 'OPEN', 'APPROVE');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('SPAM', 'ABUSIVE', 'SPOILER', 'PERSONAL_INFO', 'OTHER');

-- AlterTable
ALTER TABLE "Film" ADD COLUMN     "moderationMode" "ModerationMode" NOT NULL DEFAULT 'INHERIT',
ADD COLUMN     "ratingCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "ratingDist" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "ratingSum" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reviewsEnabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "FilmPerson" (
    "id" TEXT NOT NULL,
    "filmId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "PersonRole" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "ratingCount" INTEGER NOT NULL DEFAULT 0,
    "ratingSum" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FilmPerson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "filmId" TEXT NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
    "rating" INTEGER NOT NULL,
    "title" TEXT,
    "body" TEXT,
    "spoiler" BOOLEAN NOT NULL DEFAULT false,
    "authorName" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "ipHash" TEXT,
    "networkKey" TEXT,
    "fingerprint" TEXT,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "keptAt" TIMESTAMP(3),
    "keptBy" TEXT,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "dislikeCount" INTEGER NOT NULL DEFAULT 0,
    "replyCount" INTEGER NOT NULL DEFAULT 0,
    "reportCount" INTEGER NOT NULL DEFAULT 0,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PersonRating" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,

    CONSTRAINT "PersonRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reply" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "replyToId" TEXT,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
    "isOfficial" BOOLEAN NOT NULL DEFAULT false,
    "authorName" TEXT NOT NULL,
    "tokenHash" TEXT,
    "ipHash" TEXT,
    "networkKey" TEXT,
    "body" TEXT NOT NULL,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "dislikeCount" INTEGER NOT NULL DEFAULT 0,
    "reportCount" INTEGER NOT NULL DEFAULT 0,
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Reply_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewVote" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "reviewId" TEXT,
    "replyId" TEXT,
    "voterHash" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewReport" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "reviewId" TEXT,
    "replyId" TEXT,
    "reason" "ReportReason" NOT NULL,
    "note" TEXT,
    "reporterHash" TEXT NOT NULL,
    "networkKey" TEXT,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VisitorBlock" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "reason" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VisitorBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModerationLog" (
    "id" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ModerationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewSettings" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "reviewsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "defaultModeration" "ModerationMode" NOT NULL DEFAULT 'OPEN',
    "showDislikes" BOOLEAN NOT NULL DEFAULT false,
    "minRatingsToShow" INTEGER NOT NULL DEFAULT 3,
    "allowLinks" BOOLEAN NOT NULL DEFAULT false,
    "autoHideReports" INTEGER NOT NULL DEFAULT 3,
    "blockedWords" TEXT[],
    "reservedNames" TEXT[],
    "rateLimits" JSONB NOT NULL,
    "reviewNotifyEmails" TEXT[],
    "deletedRetentionDays" INTEGER NOT NULL DEFAULT 30,
    "guidelinesText" TEXT NOT NULL,
    "studioName" TEXT NOT NULL DEFAULT 'Framecrest Studios',

    CONSTRAINT "ReviewSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewRate" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewRate_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "ReviewSpike" (
    "id" TEXT NOT NULL,
    "filmId" TEXT NOT NULL,
    "filmTitle" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewSpike_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FilmPerson_filmId_name_role_key" ON "FilmPerson"("filmId", "name", "role");

-- CreateIndex
CREATE INDEX "Review_filmId_status_createdAt_id_idx" ON "Review"("filmId", "status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Review_filmId_status_pinned_score_id_idx" ON "Review"("filmId", "status", "pinned", "score", "id");

-- CreateIndex
CREATE INDEX "Review_filmId_status_pinned_rating_id_idx" ON "Review"("filmId", "status", "pinned", "rating", "id");

-- CreateIndex
CREATE INDEX "Review_status_reportCount_idx" ON "Review"("status", "reportCount");

-- CreateIndex
CREATE INDEX "Review_filmId_fingerprint_idx" ON "Review"("filmId", "fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "Review_filmId_tokenHash_key" ON "Review"("filmId", "tokenHash");

-- CreateIndex
CREATE INDEX "PersonRating_personId_idx" ON "PersonRating"("personId");

-- CreateIndex
CREATE UNIQUE INDEX "PersonRating_reviewId_personId_key" ON "PersonRating"("reviewId", "personId");

-- CreateIndex
CREATE INDEX "Reply_reviewId_status_createdAt_id_idx" ON "Reply"("reviewId", "status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "ReviewVote_reviewId_idx" ON "ReviewVote"("reviewId");

-- CreateIndex
CREATE INDEX "ReviewVote_replyId_idx" ON "ReviewVote"("replyId");

-- CreateIndex
CREATE INDEX "ReviewVote_voterHash_idx" ON "ReviewVote"("voterHash");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewVote_kind_itemId_voterHash_key" ON "ReviewVote"("kind", "itemId", "voterHash");

-- CreateIndex
CREATE INDEX "ReviewReport_resolved_createdAt_idx" ON "ReviewReport"("resolved", "createdAt");

-- CreateIndex
CREATE INDEX "ReviewReport_reviewId_idx" ON "ReviewReport"("reviewId");

-- CreateIndex
CREATE INDEX "ReviewReport_replyId_idx" ON "ReviewReport"("replyId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewReport_kind_itemId_reporterHash_key" ON "ReviewReport"("kind", "itemId", "reporterHash");

-- CreateIndex
CREATE UNIQUE INDEX "VisitorBlock_kind_hash_key" ON "VisitorBlock"("kind", "hash");

-- CreateIndex
CREATE INDEX "ModerationLog_targetType_targetId_createdAt_idx" ON "ModerationLog"("targetType", "targetId", "createdAt");

-- CreateIndex
CREATE INDEX "ReviewRate_expiresAt_idx" ON "ReviewRate"("expiresAt");

-- CreateIndex
CREATE INDEX "ReviewSpike_resolved_createdAt_idx" ON "ReviewSpike"("resolved", "createdAt");

-- AddForeignKey
ALTER TABLE "FilmPerson" ADD CONSTRAINT "FilmPerson_filmId_fkey" FOREIGN KEY ("filmId") REFERENCES "Film"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_filmId_fkey" FOREIGN KEY ("filmId") REFERENCES "Film"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonRating" ADD CONSTRAINT "PersonRating_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonRating" ADD CONSTRAINT "PersonRating_personId_fkey" FOREIGN KEY ("personId") REFERENCES "FilmPerson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reply" ADD CONSTRAINT "Reply_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewVote" ADD CONSTRAINT "ReviewVote_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewVote" ADD CONSTRAINT "ReviewVote_replyId_fkey" FOREIGN KEY ("replyId") REFERENCES "Reply"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewReport" ADD CONSTRAINT "ReviewReport_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewReport" ADD CONSTRAINT "ReviewReport_replyId_fkey" FOREIGN KEY ("replyId") REFERENCES "Reply"("id") ON DELETE CASCADE ON UPDATE CASCADE;


CREATE UNIQUE INDEX "Review_one_pinned" ON "Review" ("filmId") WHERE "pinned";
