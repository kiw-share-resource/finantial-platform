-- 1. Rename the table and indexes
ALTER TABLE "BacktestSweep" RENAME TO "BacktestGroup";
ALTER INDEX "BacktestSweep_pkey" RENAME TO "BacktestGroup_pkey";
ALTER INDEX "BacktestSweep_userId_createdAt_idx" RENAME TO "BacktestGroup_userId_createdAt_idx";

-- 2. Rename FK columns + constraint
ALTER TABLE "BacktestGroup" RENAME COLUMN "parentSweepId" TO "parentGroupId";
ALTER TABLE "BacktestGroup" RENAME CONSTRAINT "BacktestSweep_userId_fkey" TO "BacktestGroup_userId_fkey";
ALTER TABLE "BacktestGroup" RENAME CONSTRAINT "BacktestSweep_parentSweepId_fkey" TO "BacktestGroup_parentGroupId_fkey";

-- 3. Add new index for parent lookups
CREATE INDEX "BacktestGroup_parentGroupId_idx" ON "BacktestGroup"("parentGroupId");

-- 4. Add nullable columns: mode (filled by backfill), datasetId (FK)
ALTER TABLE "BacktestGroup" ADD COLUMN "mode" TEXT;
ALTER TABLE "BacktestGroup" ADD COLUMN "datasetId" TEXT;
ALTER TABLE "BacktestGroup" ADD CONSTRAINT "BacktestGroup_datasetId_fkey"
  FOREIGN KEY ("datasetId") REFERENCES "Dataset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "BacktestGroup_datasetId_idx" ON "BacktestGroup"("datasetId");

-- 5. Pre-existing groups are sweeps → mode='set'
UPDATE "BacktestGroup" SET "mode" = 'set' WHERE "mode" IS NULL;

-- 6. Rename BacktestRun column + index + FK constraint
ALTER TABLE "BacktestRun" RENAME COLUMN "sweepId" TO "groupId";
ALTER INDEX "BacktestRun_sweepId_idx" RENAME TO "BacktestRun_groupId_idx";
ALTER TABLE "BacktestRun" RENAME CONSTRAINT "BacktestRun_sweepId_fkey" TO "BacktestRun_groupId_fkey";

-- 7. Backfill: for each BacktestRun where groupId IS NULL, create a 1-cell BacktestGroup and link.
INSERT INTO "BacktestGroup"
  ("id", "userId", "label", "symbol", "startTime", "endTime", "strategyKey",
   "startingCapital", "axes", "status", "completedCount", "totalCount",
   "mode", "createdAt", "completedAt")
SELECT
  'bg_' || r."id",
  r."userId",
  'Legacy single run',
  r."symbol",
  r."startTime",
  r."endTime",
  r."strategyKey",
  r."startingCapital",
  COALESCE(
    (SELECT jsonb_object_agg(k, jsonb_build_array(v))
     FROM jsonb_each(r."params") AS x(k, v)
     WHERE jsonb_typeof(v) = 'number'),
    '{}'::jsonb
  ),
  'done',
  1,
  1,
  'single',
  r."createdAt",
  COALESCE(r."completedAt", r."createdAt")
FROM "BacktestRun" r
WHERE r."groupId" IS NULL;

UPDATE "BacktestRun" r
SET "groupId" = 'bg_' || r."id"
WHERE r."groupId" IS NULL;

-- 8. Make mode NOT NULL now that all rows have it
ALTER TABLE "BacktestGroup" ALTER COLUMN "mode" SET NOT NULL;
