-- AlterTable
ALTER TABLE "BacktestRun" ADD COLUMN     "baselinePnl" DECIMAL(65,30),
ADD COLUMN     "baselineReturn" DECIMAL(65,30);

-- AlterTable
ALTER TABLE "BacktestTrade" ADD COLUMN     "exitReason" TEXT;
