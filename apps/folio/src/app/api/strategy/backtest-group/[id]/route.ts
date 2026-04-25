import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const sweep = await db.backtestGroup.findFirst({
    where: { id, userId: session.user.id },
    include: {
      runs: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          params: true,
          status: true,
          finalEquity: true,
          sharpe: true,
          maxDrawdownPct: true,
          winRate: true,
          profitFactor: true,
          tradeCount: true,
          createdAt: true,
        },
      },
      parent: { select: { id: true, label: true, symbol: true, createdAt: true } },
      children: {
        select: { id: true, label: true, status: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!sweep) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({
    id: sweep.id,
    label: sweep.label,
    symbol: sweep.symbol,
    start: sweep.startTime.toISOString(),
    end: sweep.endTime.toISOString(),
    strategy: sweep.strategyKey,
    starting_capital: sweep.startingCapital.toString(),
    axes: sweep.axes,
    status: sweep.status,
    mode: sweep.mode,
    dataset_id: sweep.datasetId,
    completed_count: sweep.completedCount,
    total_count: sweep.totalCount,
    parent: sweep.parent,
    children: sweep.children,
    rationale: sweep.rationale,
    created_at: sweep.createdAt.toISOString(),
    completed_at: sweep.completedAt?.toISOString() ?? null,
    runs: sweep.runs.map((r) => ({
      id: r.id,
      params: r.params,
      status: r.status,
      final_equity: r.finalEquity ? r.finalEquity.toString() : null,
      sharpe: r.sharpe,
      max_drawdown_pct: r.maxDrawdownPct,
      win_rate: r.winRate,
      profit_factor: r.profitFactor,
      trade_count: r.tradeCount,
      created_at: r.createdAt.toISOString(),
    })),
  });
}

interface PatchBody {
  status?: "queued" | "running" | "done" | "error";
  completedCount?: number;
  completedAt?: string | null;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const sweep = await db.backtestGroup.findFirst({ where: { id, userId: session.user.id }, select: { id: true } });
  if (!sweep) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = (await req.json()) as PatchBody;
  const data: { status?: string; completedCount?: number; completedAt?: Date | null } = {};
  if (body.status !== undefined) data.status = body.status;
  if (body.completedCount !== undefined) data.completedCount = body.completedCount;
  if (body.completedAt !== undefined) data.completedAt = body.completedAt ? new Date(body.completedAt) : null;

  const updated = await db.backtestGroup.update({
    where: { id },
    data,
    select: { id: true, status: true, completedCount: true, totalCount: true, completedAt: true },
  });

  return NextResponse.json({
    id: updated.id,
    status: updated.status,
    completed_count: updated.completedCount,
    total_count: updated.totalCount,
    completed_at: updated.completedAt?.toISOString() ?? null,
  });
}
