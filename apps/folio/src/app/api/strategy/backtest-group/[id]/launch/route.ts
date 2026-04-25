import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db, Prisma } from "@/lib/db";

const MAX_CELLS = 64;

interface LaunchBody {
  mode?: "single" | "set";
  label?: string;
  axes?: Record<string, number[]>;
  start?: string;
  end?: string;
  starting_capital?: string;
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id: groupId } = await ctx.params;

  const group = await db.backtestGroup.findFirst({
    where: { id: groupId, userId: session.user.id },
    select: { id: true, strategyId: true, symbol: true, datasetId: true },
  });
  if (!group) return NextResponse.json({ error: "group not found" }, { status: 404 });

  let body: LaunchBody;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }

  const axes = body.axes ?? {};
  const axisNames = Object.keys(axes).filter((n) => Array.isArray(axes[n]) && axes[n].length > 0);
  if (axisNames.length === 0) return NextResponse.json({ error: "no axes provided" }, { status: 400 });

  let cells: Array<Record<string, number>> = [{}];
  for (const name of axisNames) {
    const next: Array<Record<string, number>> = [];
    for (const partial of cells) for (const v of axes[name]) next.push({ ...partial, [name]: v });
    cells = next;
  }
  if (cells.length > MAX_CELLS) return NextResponse.json({ error: `cells (${cells.length}) exceeds cap ${MAX_CELLS}` }, { status: 400 });

  const allAxesSingleValued = axisNames.every((n) => axes[n].length === 1);
  let mode: "single" | "set" = body.mode ?? "set";
  if (mode === "single" && !allAxesSingleValued) {
    return NextResponse.json({ error: "single mode requires every axis count=1" }, { status: 400 });
  }
  if (mode === "set" && allAxesSingleValued) mode = "single";

  if (!body.start || !body.end) return NextResponse.json({ error: "start/end required" }, { status: 400 });
  const startTime = new Date(body.start);
  const endTime = new Date(body.end);
  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
    return NextResponse.json({ error: "invalid start/end" }, { status: 400 });
  }
  const startingCapital = (body.starting_capital ?? "10000").toString();

  const launch = await db.backtestLaunch.create({
    data: {
      groupId: group.id,
      mode,
      label: body.label ?? null,
      status: "running",
      axes: axes as Prisma.InputJsonValue,
      totalCount: cells.length,
      completedCount: 0,
      startingCapital,
      startTime,
      endTime,
      // legacy redundancies on BacktestLaunch — populate to satisfy NOT NULL
      strategyKey: group.strategyId,
      symbol: group.symbol,
      datasetId: group.datasetId,
      userId: session.user.id,
    },
    select: { id: true },
  });

  const runs = await Promise.all(
    cells.map((params) =>
      db.backtestRun.create({
        data: {
          launchId: launch.id,
          status: "pending",
          params: params as Prisma.InputJsonValue,
          startingCapital,
          symbol: group.symbol,
          startTime,
          endTime,
          strategyKey: group.strategyId,
          userId: session.user.id,
        },
        select: { id: true, params: true },
      }),
    ),
  );

  // Bump folder.updatedAt so the index page sort is correct
  await db.backtestGroup.update({ where: { id: group.id }, data: { updatedAt: new Date() } });

  return NextResponse.json({
    id: launch.id,
    group_id: group.id,
    mode,
    total_count: cells.length,
    runs: runs.map((r) => ({ id: r.id, params: r.params })),
  });
}
