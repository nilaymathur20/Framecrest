CREATE TABLE "PublicAnalytics" (
  "day" DATE NOT NULL,
  "page" TEXT NOT NULL,
  "event" TEXT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("day", "page", "event")
);
