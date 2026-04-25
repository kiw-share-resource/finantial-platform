import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db, Prisma } from "@/lib/db";

const MAX_CELLS = 64;

interface CreateBody {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
  axes: Record<string, number[]>;
  label?: string;
  parentGroupId?: string;
  rationale?: string;
}

function cartesian(axes: Record<string, number[]>): Array<Record<string, number>> {
  const keys = Object.keys(axes);
  if (keys.length === 0) return [];
  const lists = keys.map((k) => axes[k]);
  const out: Array<Record<string, number>> = [];
  function recur(i: number, acc: Record<string, number>) {
    if (i === keys.length) { out.push({ ...acc }); return; }
    for (const v of lists[i]) { acc[keys[i]] = v; recur(i + 1, acc); }
  }
  recur(0, {});
  return out;
}

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sweeps = await db.backtestGroup.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      runs: {
        select: { sharpe: true, finalEquity: true },
      },
    },
  });

  return NextResponse.json(
    sweeps.map((g) => {
      const sharpes = g.runs.map((r) => r.sharpe).filter((v): v is number => typeof v === "number");
      const finals = g.runs
        .map((r) => (r.finalEquity ? parseFloat(r.finalEquity.toString()) : null))
        .filter((v): v is number => typeof v === "number");
      return {
        id: g.id,
        label: g.label,
        symbol: g.symbol,
        start: g.startTime.toISOString(),
        end: g.endTime.toISOString(),
        strategy: g.strategyKey,
        status: g.status,
        mode: g.mode,
        dataset_id: g.datasetId,
        completed_count: g.completedCount,
        total_count: g.totalCount,
        parent_group_id: g.parentGroupId,
        created_at: g.createdAt.toISOString(),
        best_sharpe: sharpes.length ? Math.max(...sharpes) : null,
        best_final_equity: finals.length ? Math.max(...finals) : null,
      };
    }),
  );
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json()) as CreateBody;
  if (!body.axes || typeof body.axes !== "object") {
    return NextResponse.json({ error: "axes required" }, { status: 400 });
  }
  const axisNames = Object.keys(body.axes);
  if (axisNames.length < 1 || axisNames.length > 4) {
    return NextResponse.json({ error: "axes count must be 1..4" }, { status: 400 });
  }
  for (const name of axisNames) {
    const vals = body.axes[name];
    if (!Array.isArray(vals) || vals.length < 1 || vals.length > 8) {
      return NextResponse.json({ error: `${name}: values must be 1..8 numbers` }, { status: 400 });
    }
    for (const v of vals) {
      if (typeof v !== "number" || !Number.isFinite(v)) {
        return NextResponse.json({ error: `${name}: non-numeric value ${String(v)}` }, { status: 400 });
      }
    }
  }
  const cells = cartesian(body.axes);
  if (cells.length > MAX_CELLS) {
    return NextResponse.json({ error: `total cells ${cells.length} exceeds cap ${MAX_CELLS}` }, { status: 400 });
  }

  // Mode invariant: single ⇔ every axis count=1; coerce 'set' to 'single' if it qualifies.
  const allAxesSingleValued = axisNames.every((n) => body.axes[n].length === 1);
  let mode: "single" | "set" = (body as unknown as { mode?: "single" | "set" }).mode ?? "set";
  if (mode === "single" && !allAxesSingleValued) {
    return NextResponse.json({ error: "single mode requires every axis count=1" }, { status: 400 });
  }
  if (mode === "set" && allAxesSingleValued) mode = "single";

  const sweep = await db.backtestGroup.create({
    data: {
      userId: session.user.id,
      label: body.label ?? null,
      symbol: body.symbol,
      startTime: new Date(body.start),
      endTime: new Date(body.end),
      strategyKey: body.strategy,
      startingCapital: body.starting_capital,
      axes: body.axes as Prisma.InputJsonValue,
      status: "queued",
      completedCount: 0,
      totalCount: cells.length,
      parentGroupId: body.parentGroupId ?? null,
      rationale: body.rationale ?? null,
      mode,
      datasetId: (body as unknown as { datasetId?: string }).datasetId ?? null,
    },
  });

  return NextResponse.json({
    id: sweep.id,
    totalCount: sweep.totalCount,
    runs: cells.map((params, index) => ({ index, params })),
  });
}
