-- AlterTable
ALTER TABLE "Account" ADD COLUMN     "initialSetupAt" TIMESTAMP(3);

-- Backfill: mark dime-style accounts as already-confirmed when all three
-- balances are present (Save initial + subBalances.usd + subBalances.fcd),
-- so existing users don't get thrown back into initial setup.
UPDATE "Account"
SET "initialSetupAt" = NOW()
WHERE "initialBalance" > 0
  AND "subBalances" IS NOT NULL
  AND "subBalances" ? 'usd'
  AND "subBalances" ? 'fcd';
