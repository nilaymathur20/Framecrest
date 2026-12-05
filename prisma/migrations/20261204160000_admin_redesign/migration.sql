ALTER TABLE "About" ADD COLUMN "heading" TEXT NOT NULL DEFAULT 'Framecrest Studios';
ALTER TABLE "Settings" ADD COLUMN "tagline" TEXT NOT NULL DEFAULT 'Original stories, brought to the screen.';

UPDATE "Film" SET "featured" = false
WHERE "featured" AND "id" NOT IN (
  SELECT "id" FROM "Film" WHERE "featured" ORDER BY "published" DESC, "updatedAt" DESC, "id" LIMIT 1
);
CREATE UNIQUE INDEX "Film_one_featured" ON "Film" ("featured") WHERE "featured";

CREATE TABLE "AdminMutation" (
  "id" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "result" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminMutation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AdminMutation_createdAt_idx" ON "AdminMutation" ("createdAt");
