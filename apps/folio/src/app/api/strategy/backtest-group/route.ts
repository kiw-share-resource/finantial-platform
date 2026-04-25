import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const groups = await db.backtestGroup.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      _count: { select: { launches: true } },
      launches: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  return NextResponse.json(
    groups.map((g) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      strategy_id: g.strategyId,
      dataset_id: g.datasetId,
      symbol: g.symbol,
      launch_count: g._count.launches,
      last_activity: (g.launches[0]?.createdAt ?? g.createdAt).toISOString(),
      created_at: g.createdAt.toISOString(),
    })),
  );
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: { name?: string; description?: string; strategyId?: string; datasetId?: string | null; symbol?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }

  const name = (body.name ?? "").trim();
  const strategyId = (body.strategyId ?? "").trim();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
  if (!strategyId) return NextResponse.json({ error: "strategyId required" }, { status: 400 });

  let symbol = (body.symbol ?? "").trim();
  if (body.datasetId) {
    const ds = await db.dataset.findFirst({
      where: { id: body.datasetId, userId: session.user.id },
      select: { symbol: true },
    });
    if (!ds) return NextResponse.json({ error: "dataset not found" }, { status: 404 });
    symbol = ds.symbol;
  }
  if (!symbol) return NextResponse.json({ error: "symbol required when datasetId is null" }, { status: 400 });

  const group = await db.backtestGroup.create({
    data: {
      name,
      description: body.description ?? null,
      userId: session.user.id,
      strategyId,
      datasetId: body.datasetId ?? null,
      symbol,
    },
    select: { id: true, name: true, strategyId: true, datasetId: true, symbol: true, createdAt: true },
  });

  return NextResponse.json({
    id: group.id,
    name: group.name,
    strategy_id: group.strategyId,
    dataset_id: group.datasetId,
    symbol: group.symbol,
    created_at: group.createdAt.toISOString(),
  });
}
