-- AlterTable
ALTER TABLE "Film" ADD COLUMN     "featured" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Film_published_featured_sortOrder_idx" ON "Film"("published", "featured", "sortOrder");
