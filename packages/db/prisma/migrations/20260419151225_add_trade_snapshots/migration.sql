-- AlterTable
ALTER TABLE "BacktestTrade" ADD COLUMN     "entrySnapshot" JSONB,
ADD COLUMN     "exitSnapshot" JSONB;
