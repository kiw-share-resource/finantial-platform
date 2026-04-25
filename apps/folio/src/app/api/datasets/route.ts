import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

interface CreateBody {
  label: string;
  symbol: string;
  start: string;
  end: string;
  description?: string;
}

const MAX_YEARS = 10;

async function validateSymbol(symbol: string): Promise<boolean> {
  const url = process.env.STRATEGY_API_URL ?? "http://localhost:8001";
  try {
    const r = await fetch(`${url}/api/symbols`, { cache: "no-store" });
    if (!r.ok) return true;
    const body = (await r.json()) as Array<{ symbol: string }>;
    return body.some((s) => s.symbol.toUpperCase() === symbol.toUpperCase());
  } catch {
    return true;
  }
}

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const datasets = await db.dataset.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return NextResponse.json(
    datasets.map((d) => ({
      id: d.id,
      label: d.label,
      description: d.description,
      symbol: d.symbol,
      start: d.startTime.toISOString(),
      end: d.endTime.toISOString(),
      verified_at: d.verifiedAt?.toISOString() ?? null,
      total_days: d.totalDays,
      present_days: d.presentDays,
      fully_verified_days: d.fullyVerifiedDays,
      gap_count: d.gapCount,
      created_at: d.createdAt.toISOString(),
      updated_at: d.updatedAt.toISOString(),
    })),
  );
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json()) as CreateBody;
  if (!body.label || body.label.trim().length === 0 || body.label.length > 100) {
    return NextResponse.json({ error: "label required (1..100 chars)" }, { status: 400 });
  }
  if (!body.symbol || body.symbol.trim().length === 0) {
    return NextResponse.json({ error: "symbol required" }, { status: 400 });
  }
  const start = new Date(body.start);
  const end = new Date(body.end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return NextResponse.json({ error: "start/end must be valid ISO dates" }, { status: 400 });
  }
  if (end <= start) {
    return NextResponse.json({ error: "end must be after start" }, { status: 400 });
  }
  const yearsSpan = (end.getTime() - start.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
  if (yearsSpan > MAX_YEARS) {
    return NextResponse.json({ error: `range span exceeds ${MAX_YEARS} years` }, { status: 400 });
  }
  if (!(await validateSymbol(body.symbol))) {
    return NextResponse.json({ error: `unknown symbol ${body.symbol}` }, { status: 400 });
  }

  const ds = await db.dataset.create({
    data: {
      userId: session.user.id,
      label: body.label.trim(),
      description: body.description?.trim() || null,
      symbol: body.symbol.toUpperCase(),
      startTime: start,
      endTime: end,
    },
  });
  return NextResponse.json({
    id: ds.id,
    label: ds.label,
    symbol: ds.symbol,
    start: ds.startTime.toISOString(),
    end: ds.endTime.toISOString(),
    verified_at: null,
  });
}
