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
  parentSweepId?: string;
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

  const sweeps = await db.backtestSweep.findMany({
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
    sweeps.map((s) => {
      const sharpes = s.runs.map((r) => r.sharpe).filter((v): v is number => typeof v === "number");
      const finals = s.runs
        .map((r) => (r.finalEquity ? parseFloat(r.finalEquity.toString()) : null))
        .filter((v): v is number => typeof v === "number");
      return {
        id: s.id,
        label: s.label,
        symbol: s.symbol,
        start: s.startTime.toISOString(),
        end: s.endTime.toISOString(),
        strategy: s.strategyKey,
        status: s.status,
        completed_count: s.completedCount,
        total_count: s.totalCount,
        parent_sweep_id: s.parentSweepId,
        created_at: s.createdAt.toISOString(),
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

  const sweep = await db.backtestSweep.create({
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
      parentSweepId: body.parentSweepId ?? null,
      rationale: body.rationale ?? null,
    },
  });

  return NextResponse.json({
    id: sweep.id,
    totalCount: sweep.totalCount,
    runs: cells.map((params, index) => ({ index, params })),
  });
}
