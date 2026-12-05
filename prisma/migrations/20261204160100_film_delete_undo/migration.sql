CREATE TABLE "PendingFilmDeletion" (
  "id" TEXT PRIMARY KEY,
  "ids" TEXT[] NOT NULL,
  "executeAt" TIMESTAMPTZ NOT NULL
);
CREATE INDEX "PendingFilmDeletion_executeAt_idx" ON "PendingFilmDeletion" ("executeAt");
