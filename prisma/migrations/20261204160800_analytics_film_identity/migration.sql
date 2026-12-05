ALTER TABLE "AnalyticsEvent" ADD COLUMN "filmId" TEXT;
ALTER TABLE "AnalyticsDaily" RENAME COLUMN "filmSlug" TO "filmId";
CREATE INDEX "AnalyticsEvent_filmId_createdAt_idx" ON "AnalyticsEvent" ("filmId", "createdAt");
