import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;

  const group = await db.backtestGroup.findFirst({
    where: { id, userId: session.user.id },
    include: {
      launches: {
        select: {
          id: true, mode: true, status: true, label: true,
          totalCount: true, completedCount: true, startingCapital: true,
          startTime: true, endTime: true, axes: true, parentLaunchId: true, rationale: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!group) return NextResponse.json({ error: "not found" }, { status: 404 });

  return NextResponse.json({
    id: group.id,
    name: group.name,
    description: group.description,
    strategy_id: group.strategyId,
    dataset_id: group.datasetId,
    symbol: group.symbol,
    created_at: group.createdAt.toISOString(),
    launches: group.launches.map((l) => ({
      id: l.id,
      mode: l.mode,
      status: l.status,
      label: l.label,
      total_count: l.totalCount,
      completed_count: l.completedCount,
      starting_capital: l.startingCapital,
      start: l.startTime.toISOString(),
      end: l.endTime.toISOString(),
      axes: l.axes,
      parent_launch_id: l.parentLaunchId,
      rationale: l.rationale,
      created_at: l.createdAt.toISOString(),
    })),
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  let body: { name?: string; description?: string | null };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }

  const updated = await db.backtestGroup.updateMany({
    where: { id, userId: session.user.id },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
    },
  });
  if (updated.count === 0) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
