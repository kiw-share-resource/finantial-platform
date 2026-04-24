-- AlterTable
ALTER TABLE "BacktestRun" ADD COLUMN     "sweepId" TEXT;

-- CreateTable
CREATE TABLE "BacktestSweep" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT,
    "symbol" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "strategyKey" TEXT NOT NULL,
    "startingCapital" DECIMAL(65,30) NOT NULL,
    "axes" JSONB NOT NULL,
    "status" TEXT NOT NULL,
    "completedCount" INTEGER NOT NULL DEFAULT 0,
    "totalCount" INTEGER NOT NULL,
    "parentSweepId" TEXT,
    "rationale" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "BacktestSweep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BacktestSweep_userId_createdAt_idx" ON "BacktestSweep"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "BacktestRun_sweepId_idx" ON "BacktestRun"("sweepId");

-- AddForeignKey
ALTER TABLE "BacktestRun" ADD CONSTRAINT "BacktestRun_sweepId_fkey" FOREIGN KEY ("sweepId") REFERENCES "BacktestSweep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BacktestSweep" ADD CONSTRAINT "BacktestSweep_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BacktestSweep" ADD CONSTRAINT "BacktestSweep_parentSweepId_fkey" FOREIGN KEY ("parentSweepId") REFERENCES "BacktestSweep"("id") ON DELETE SET NULL ON UPDATE CASCADE;
