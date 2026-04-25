import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { db, Prisma } from "@/lib/db";

const BASE = process.env.STRATEGY_API_URL ?? "http://localhost:8001";

interface ExecuteRequestBody {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
  params?: Record<string, unknown>;
  groupId?: string;
}

interface ExecuteResponseBody {
  final_equity: string;
  sharpe: number;
  max_drawdown_pct: number;
  win_rate: number;
  profit_factor: number;
  trade_count: number;
  trades: Array<{
    entry_time: string;
    exit_time: string;
    side: string;
    entry_price: string;
    exit_price: string;
    size: string;
    pnl: string;
    fees: string;
    entry_snapshot: unknown | null;
    exit_snapshot: unknown | null;
    exit_reason: string | null;
  }>;
  equity: Array<{ bar_time: string; equity: string; position: string }>;
  baseline_return: string;
  baseline_pnl: string;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json()) as ExecuteRequestBody;

  const run = await db.backtestRun.create({
    data: {
      userId: session.user.id,
      symbol: body.symbol,
      startTime: new Date(body.start),
      endTime: new Date(body.end),
      strategyKey: body.strategy,
      startingCapital: body.starting_capital,
      status: "running",
      params: body.params !== undefined ? (body.params as Prisma.InputJsonValue) : undefined,
      groupId: body.groupId ?? (body as { sweepId?: string }).sweepId ?? null,  // accept both during the transition
    },
  });

  try {
    const r = await fetch(`${BASE}/api/backtest/execute`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const text = await r.text();
      await db.backtestRun.update({
        where: { id: run.id },
        data: { status: "error", errorMessage: text.slice(0, 500) },
      });
      return NextResponse.json({ id: run.id, status: "error" }, { status: 500 });
    }
    const result: ExecuteResponseBody = await r.json();

    await db.backtestTrade.createMany({
      data: result.trades.map((t) => ({
        runId: run.id,
        entryTime: new Date(t.entry_time),
        exitTime: new Date(t.exit_time),
        side: t.side,
        entryPrice: t.entry_price,
        exitPrice: t.exit_price,
        size: t.size,
        pnl: t.pnl,
        fees: t.fees,
        entrySnapshot: t.entry_snapshot ?? undefined,
        exitSnapshot: t.exit_snapshot ?? undefined,
        exitReason: t.exit_reason ?? null,
      })),
    });
    await db.backtestEquityPoint.createMany({
      data: result.equity.map((p) => ({
        runId: run.id,
        barTime: new Date(p.bar_time),
        equity: p.equity,
        position: p.position,
      })),
    });
    await db.backtestRun.update({
      where: { id: run.id },
      data: {
        status: "done",
        progressPct: 100,
        finalEquity: result.final_equity,
        sharpe: result.sharpe,
        maxDrawdownPct: result.max_drawdown_pct,
        winRate: result.win_rate,
        profitFactor: result.profit_factor,
        tradeCount: result.trade_count,
        baselineReturn: result.baseline_return,
        baselinePnl: result.baseline_pnl,
        completedAt: new Date(),
      },
    });

    return NextResponse.json({ id: run.id, status: "done" });
  } catch (e: unknown) {
    await db.backtestRun.update({
      where: { id: run.id },
      data: {
        status: "error",
        errorMessage: e instanceof Error ? e.message.slice(0, 500) : String(e).slice(0, 500),
      },
    });
    return NextResponse.json({ id: run.id, status: "error" }, { status: 500 });
  }
}

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const runs = await db.backtestRun.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json(
    runs.map((r) => ({
      id: r.id,
      symbol: r.symbol,
      start: r.startTime.toISOString(),
      end: r.endTime.toISOString(),
      strategy: r.strategyKey,
      status: r.status,
      final_equity: r.finalEquity ? r.finalEquity.toString() : null,
      sharpe: r.sharpe,
      created_at: r.createdAt.toISOString(),
    })),
  );
}
