-- 1. Rename BacktestGroup → BacktestLaunch (preserves data)
ALTER TABLE "BacktestGroup" RENAME TO "BacktestLaunch";
ALTER TABLE "BacktestLaunch" RENAME CONSTRAINT "BacktestGroup_pkey" TO "BacktestLaunch_pkey";
ALTER TABLE "BacktestLaunch" RENAME CONSTRAINT "BacktestGroup_userId_fkey" TO "BacktestLaunch_userId_fkey";
ALTER TABLE "BacktestLaunch" RENAME CONSTRAINT "BacktestGroup_datasetId_fkey" TO "BacktestLaunch_datasetId_fkey";
ALTER TABLE "BacktestLaunch" RENAME CONSTRAINT "BacktestGroup_parentGroupId_fkey" TO "BacktestLaunch_parentLaunchId_fkey";
ALTER TABLE "BacktestLaunch" RENAME COLUMN "parentGroupId" TO "parentLaunchId";
ALTER INDEX "BacktestGroup_parentGroupId_idx" RENAME TO "BacktestLaunch_parentLaunchId_idx";
ALTER INDEX "BacktestGroup_datasetId_idx" RENAME TO "BacktestLaunch_datasetId_idx";
ALTER INDEX "BacktestGroup_userId_createdAt_idx" RENAME TO "BacktestLaunch_userId_createdAt_idx";

-- 2. Rename BacktestRun.groupId → launchId
ALTER TABLE "BacktestRun" RENAME COLUMN "groupId" TO "launchId";
ALTER TABLE "BacktestRun" RENAME CONSTRAINT "BacktestRun_groupId_fkey" TO "BacktestRun_launchId_fkey";
ALTER INDEX "BacktestRun_groupId_idx" RENAME TO "BacktestRun_launchId_idx";

-- 3. Create the new BacktestGroup table (folder)
CREATE TABLE "BacktestGroup" (
  "id"          TEXT NOT NULL PRIMARY KEY,
  "name"        TEXT NOT NULL,
  "description" TEXT,
  "userId"      TEXT NOT NULL,
  "strategyId"  TEXT NOT NULL,
  "datasetId"   TEXT,
  "symbol"      TEXT NOT NULL,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BacktestGroup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE,
  CONSTRAINT "BacktestGroup_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "Dataset"("id") ON DELETE SET NULL
);
CREATE INDEX "BacktestGroup_userId_createdAt_idx" ON "BacktestGroup"("userId", "createdAt");
CREATE INDEX "BacktestGroup_datasetId_idx" ON "BacktestGroup"("datasetId");

-- 4. Add BacktestLaunch.groupId column (nullable for backfill)
ALTER TABLE "BacktestLaunch" ADD COLUMN "groupId" TEXT;

-- 5. Backfill: synthesize one BacktestGroup row per existing launch
INSERT INTO "BacktestGroup" ("id", "name", "userId", "strategyId", "datasetId", "symbol", "createdAt", "updatedAt")
SELECT 'g_' || l."id",
       COALESCE(l."label", 'Group ' || substr(l."id", 1, 8)),
       l."userId",
       l."strategyKey",
       l."datasetId",
       l."symbol",
       l."createdAt",
       l."createdAt"
FROM "BacktestLaunch" l
WHERE l."groupId" IS NULL;

-- 6. Link launches to their synthesized group
UPDATE "BacktestLaunch" l
   SET "groupId" = 'g_' || l."id"
 WHERE l."groupId" IS NULL;

-- 7. Set BacktestLaunch.groupId NOT NULL + FK + index
ALTER TABLE "BacktestLaunch" ALTER COLUMN "groupId" SET NOT NULL;
ALTER TABLE "BacktestLaunch" ADD CONSTRAINT "BacktestLaunch_groupId_fkey"
  FOREIGN KEY ("groupId") REFERENCES "BacktestGroup"("id") ON DELETE CASCADE;
CREATE INDEX "BacktestLaunch_groupId_createdAt_idx" ON "BacktestLaunch"("groupId", "createdAt");
