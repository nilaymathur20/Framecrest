-- CreateEnum
CREATE TYPE "ApplicationType" AS ENUM ('CREW', 'TEAM');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('NEW', 'IN_REVIEW', 'SHORTLISTED', 'CONTACTED', 'HIRED', 'REJECTED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "type" "ApplicationType" NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'NEW',
    "read" BOOLEAN NOT NULL DEFAULT false,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "primaryRole" TEXT NOT NULL,
    "experience" TEXT NOT NULL,
    "rating" INTEGER,
    "assignedTo" TEXT,
    "tags" TEXT[],
    "details" JSONB NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "emailHash" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "statusAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationNote" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationEvent" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "from" TEXT,
    "to" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HiringRole" (
    "id" TEXT NOT NULL,
    "type" "ApplicationType" NOT NULL,
    "name" TEXT NOT NULL,
    "fields" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "HiringRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HiringUpload" (
    "id" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "type" "ApplicationType" NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HiringUpload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HiringSettings" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "crewOpen" BOOLEAN NOT NULL DEFAULT false,
    "teamOpen" BOOLEAN NOT NULL DEFAULT false,
    "closedMessage" TEXT NOT NULL DEFAULT 'This application path is closed. Please check back for future openings.',
    "reviewers" TEXT[],
    "notifyEmails" TEXT[],
    "confirmEmailEnabled" BOOLEAN NOT NULL DEFAULT false,
    "confirmationText" TEXT NOT NULL DEFAULT 'We received your application. If your experience fits an upcoming project, we will contact you directly.',
    "retentionMonths" INTEGER NOT NULL DEFAULT 12,

    CONSTRAINT "HiringSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Application_ref_key" ON "Application"("ref");

-- CreateIndex
CREATE UNIQUE INDEX "Application_requestId_key" ON "Application"("requestId");

-- CreateIndex
CREATE INDEX "Application_type_status_createdAt_idx" ON "Application"("type", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Application_primaryRole_idx" ON "Application"("primaryRole");

-- CreateIndex
CREATE INDEX "Application_emailHash_createdAt_idx" ON "Application"("emailHash", "createdAt");

-- CreateIndex
CREATE INDEX "Application_status_statusAt_idx" ON "Application"("status", "statusAt");

-- CreateIndex
CREATE UNIQUE INDEX "Attachment_key_key" ON "Attachment"("key");

-- CreateIndex
CREATE INDEX "ApplicationNote_applicationId_createdAt_idx" ON "ApplicationNote"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX "ApplicationEvent_applicationId_createdAt_idx" ON "ApplicationEvent"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX "HiringRole_type_sortOrder_idx" ON "HiringRole"("type", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "HiringRole_type_name_key" ON "HiringRole"("type", "name");

-- CreateIndex
CREATE UNIQUE INDEX "HiringUpload_key_key" ON "HiringUpload"("key");

-- CreateIndex
CREATE INDEX "HiringUpload_createdAt_idx" ON "HiringUpload"("createdAt");

-- CreateIndex
CREATE INDEX "HiringUpload_session_idx" ON "HiringUpload"("session");

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationNote" ADD CONSTRAINT "ApplicationNote_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationEvent" ADD CONSTRAINT "ApplicationEvent_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;


CREATE SEQUENCE "HiringReference";
