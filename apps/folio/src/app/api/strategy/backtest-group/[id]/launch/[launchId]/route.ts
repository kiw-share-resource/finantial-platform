import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string; launchId: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id: groupId, launchId } = await ctx.params;

  const launch = await db.backtestLaunch.findFirst({
    where: { id: launchId, groupId, userId: session.user.id },
    include: {
      runs: { orderBy: { id: "asc" } },
      parent: { select: { id: true, label: true, mode: true } },
      group: { select: { id: true, name: true, strategyId: true, datasetId: true, symbol: true } },
    },
  });
  if (!launch) return NextResponse.json({ error: "not found" }, { status: 404 });

  return NextResponse.json({
    id: launch.id,
    group_id: launch.groupId,
    group: launch.group
      ? {
          id: launch.group.id,
          name: launch.group.name,
          strategy_id: launch.group.strategyId,
          dataset_id: launch.group.datasetId,
          symbol: launch.group.symbol,
        }
      : null,
    mode: launch.mode,
    status: launch.status,
    label: launch.label,
    rationale: launch.rationale,
    parent: launch.parent
      ? { id: launch.parent.id, label: launch.parent.label, mode: launch.parent.mode }
      : null,
    parent_launch_id: launch.parentLaunchId,
    starting_capital: launch.startingCapital,
    start: launch.startTime.toISOString(),
    end: launch.endTime.toISOString(),
    total_count: launch.totalCount,
    completed_count: launch.completedCount,
    axes: launch.axes,
    runs: launch.runs.map((r) => ({
      id: r.id,
      status: r.status,
      params: r.params,
      final_equity: r.finalEquity ?? null,
      sharpe: r.sharpe ?? null,
      max_drawdown_pct: r.maxDrawdownPct ?? null,
      win_rate: r.winRate ?? null,
      profit_factor: r.profitFactor ?? null,
      trade_count: r.tradeCount ?? null,
    })),
    created_at: launch.createdAt.toISOString(),
  });
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string; launchId: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id: groupId, launchId } = await ctx.params;

  let body: { status?: string; completed_count?: number };
  try {
    body = (await req.json()) as { status?: string; completed_count?: number };
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const updated = await db.backtestLaunch.updateMany({
    where: { id: launchId, groupId, userId: session.user.id },
    data: {
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.completed_count !== undefined ? { completedCount: body.completed_count } : {}),
    },
  });
  if (updated.count === 0) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
