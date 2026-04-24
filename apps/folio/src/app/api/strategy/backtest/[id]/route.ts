import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const run = await db.backtestRun.findFirst({
    where: { id, userId: session.user.id },
    include: {
      trades: { orderBy: { entryTime: "asc" } },
      equity: { orderBy: { barTime: "asc" } },
    },
  });
  if (!run) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({
    id: run.id,
    symbol: run.symbol,
    start: run.startTime.toISOString(),
    end: run.endTime.toISOString(),
    strategy: run.strategyKey,
    status: run.status,
    error_message: run.errorMessage,
    starting_capital: run.startingCapital.toString(),
    params: run.params ?? null,
    baseline_return: run.baselineReturn ? run.baselineReturn.toString() : null,
    baseline_pnl: run.baselinePnl ? run.baselinePnl.toString() : null,
    final_equity: run.finalEquity ? run.finalEquity.toString() : null,
    sharpe: run.sharpe,
    max_drawdown_pct: run.maxDrawdownPct,
    win_rate: run.winRate,
    profit_factor: run.profitFactor,
    trade_count: run.tradeCount,
    trades: run.trades.map((t) => ({
      entry_time: t.entryTime.toISOString(),
      exit_time: t.exitTime.toISOString(),
      side: t.side,
      entry_price: t.entryPrice.toString(),
      exit_price: t.exitPrice.toString(),
      size: t.size.toString(),
      pnl: t.pnl.toString(),
      fees: t.fees.toString(),
      entry_snapshot: t.entrySnapshot,
      exit_snapshot: t.exitSnapshot,
      exit_reason: t.exitReason ?? null,
    })),
    equity: run.equity.map((p) => ({
      bar_time: p.barTime.toISOString(),
      equity: p.equity.toString(),
      position: p.position,
    })),
  });
}
