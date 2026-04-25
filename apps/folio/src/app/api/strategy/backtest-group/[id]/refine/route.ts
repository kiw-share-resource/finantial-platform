import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db, Prisma } from "@/lib/db";

const MAX_CELLS = 64;

interface RefineBody {
  axes: Record<string, number[]>;
  rationale: string;
  label?: string;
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

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const parent = await db.backtestGroup.findFirst({
    where: { id, userId: session.user.id },
    select: { symbol: true, startTime: true, endTime: true, strategyKey: true, startingCapital: true, datasetId: true },
  });
  if (!parent) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = (await req.json()) as RefineBody;
  const cells = cartesian(body.axes);
  if (cells.length < 1 || cells.length > MAX_CELLS) {
    return NextResponse.json({ error: `cells must be 1..${MAX_CELLS}` }, { status: 400 });
  }

  const child = await db.backtestGroup.create({
    data: {
      userId: session.user.id,
      label: body.label ?? null,
      symbol: parent.symbol,
      startTime: parent.startTime,
      endTime: parent.endTime,
      strategyKey: parent.strategyKey,
      startingCapital: parent.startingCapital,
      axes: body.axes as Prisma.InputJsonValue,
      status: "queued",
      completedCount: 0,
      totalCount: cells.length,
      parentGroupId: id,
      rationale: body.rationale,
      mode: "set",
      datasetId: parent.datasetId ?? null,
    },
  });

  return NextResponse.json({
    id: child.id,
    totalCount: child.totalCount,
    runs: cells.map((p, index) => ({ index, params: p })),
  });
}
