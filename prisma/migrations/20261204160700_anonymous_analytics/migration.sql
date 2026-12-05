CREATE TABLE "AnalyticsEvent" (
  "id" BIGSERIAL PRIMARY KEY,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "type" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "filmSlug" TEXT,
  "visitor" TEXT,
  "referrer" TEXT NOT NULL,
  "utmSource" TEXT,
  "utmMedium" TEXT,
  "utmCampaign" TEXT,
  "country" TEXT,
  "device" TEXT NOT NULL,
  "browser" TEXT NOT NULL,
  "os" TEXT NOT NULL,
  "screen" TEXT,
  "extra" TEXT
);
CREATE INDEX "AnalyticsEvent_createdAt_idx" ON "AnalyticsEvent" ("createdAt");
CREATE INDEX "AnalyticsEvent_type_createdAt_idx" ON "AnalyticsEvent" ("type", "createdAt");
CREATE INDEX "AnalyticsEvent_filmSlug_createdAt_idx" ON "AnalyticsEvent" ("filmSlug", "createdAt");

CREATE TABLE "AnalyticsDaily" (
  "date" DATE NOT NULL,
  "dimension" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "filmSlug" TEXT NOT NULL DEFAULT '',
  "views" INTEGER NOT NULL,
  "visitors" INTEGER NOT NULL,
  "visits" INTEGER NOT NULL,
  "opens" INTEGER NOT NULL,
  "trailers" INTEGER NOT NULL,
  "watches" INTEGER NOT NULL,
  "contacts" INTEGER NOT NULL,
  "events" INTEGER NOT NULL,
  PRIMARY KEY ("date", "dimension", "key", "filmSlug")
);

CREATE TABLE "AnalyticsRollupDay" ("date" DATE PRIMARY KEY);
