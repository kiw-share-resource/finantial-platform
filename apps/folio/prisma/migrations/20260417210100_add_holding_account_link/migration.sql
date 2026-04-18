-- AlterTable
ALTER TABLE "Holding" ADD COLUMN     "accountId" TEXT;

-- Backfill accountId: link each holding to the first non-cash/credit/bank
-- account the user has on that platform (best-effort: dime/investment accounts).
UPDATE "Holding" h
SET "accountId" = a.id
FROM "Account" a
WHERE a."userId" = h."userId"
  AND a."platformId" = h."platformId"
  AND a."type" NOT IN ('cash', 'credit', 'bank')
  AND a.id = (
    SELECT a2.id FROM "Account" a2
    WHERE a2."userId" = h."userId"
      AND a2."platformId" = h."platformId"
      AND a2."type" NOT IN ('cash', 'credit', 'bank')
    ORDER BY a2."createdAt" ASC
    LIMIT 1
  );

-- CreateIndex
CREATE INDEX "Holding_accountId_idx" ON "Holding"("accountId");

-- AddForeignKey
ALTER TABLE "Holding" ADD CONSTRAINT "Holding_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
