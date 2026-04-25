import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { S3Client } from "@aws-sdk/client-s3";
import { verifyDatasetCoverage } from "@/lib/dataset-coverage";

const MISSING_CAP = 1000;

function makeS3(): S3Client {
  return new S3Client({
    endpoint: process.env.MINIO_ENDPOINT ?? "http://localhost:9002",
    region: "us-east-1",
    credentials: {
      accessKeyId: process.env.MINIO_ACCESS_KEY ?? "folio",
      secretAccessKey: process.env.MINIO_SECRET_KEY ?? "folio123",
    },
    forcePathStyle: true,
  });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const ds = await db.dataset.findFirst({
    where: { id, userId: session.user.id },
    include: {
      backtestGroups: {
        select: {
          id: true, name: true, strategyId: true,
          _count: { select: { launches: true } },
          launches: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      },
    },
  });
  if (!ds) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const bucket = process.env.MINIO_BUCKET_TRADES ?? "folio-trades";
  const s3 = makeS3();
  const cov = await verifyDatasetCoverage(ds.symbol, ds.startTime, ds.endTime, s3, bucket);

  return NextResponse.json({
    id: ds.id,
    label: ds.label,
    description: ds.description,
    symbol: ds.symbol,
    start: ds.startTime.toISOString(),
    end: ds.endTime.toISOString(),
    verified_at: ds.verifiedAt?.toISOString() ?? null,
    total_days: ds.totalDays,
    present_days: ds.presentDays,
    fully_verified_days: ds.fullyVerifiedDays,
    gap_count: ds.gapCount,
    created_at: ds.createdAt.toISOString(),
    updated_at: ds.updatedAt.toISOString(),
    backtest_groups: ds.backtestGroups.map((g) => ({
      id: g.id,
      name: g.name,
      strategy_id: g.strategyId,
      launch_count: g._count.launches,
      last_activity: (g.launches[0]?.createdAt ?? g.createdAt).toISOString(),
      created_at: g.createdAt.toISOString(),
    })),
    live_coverage: {
      total_days: cov.totalDays,
      present_days: cov.presentDays,
      fully_verified_days: cov.fullyVerifiedDays,
      gap_count: cov.gapCount,
      missing_dates: cov.missingDates.slice(0, MISSING_CAP),
      missing_dates_truncated: cov.missingDates.length > MISSING_CAP,
    },
  });
}

interface PutBody {
  label?: string;
  description?: string | null;
  symbol?: string;
  start?: string;
  end?: string;
}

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

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const existing = await db.dataset.findFirst({ where: { id, userId: session.user.id }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = (await req.json()) as PutBody;
  const data: Record<string, unknown> = {};

  if (body.label !== undefined) {
    if (body.label.trim().length === 0 || body.label.length > 100) {
      return NextResponse.json({ error: "label must be 1..100 chars" }, { status: 400 });
    }
    data.label = body.label.trim();
  }
  if (body.description !== undefined) {
    data.description = body.description?.trim() || null;
  }
  if (body.symbol !== undefined) {
    if (!(await validateSymbol(body.symbol))) {
      return NextResponse.json({ error: `unknown symbol ${body.symbol}` }, { status: 400 });
    }
    data.symbol = body.symbol.toUpperCase();
  }
  if (body.start !== undefined) {
    const s = new Date(body.start);
    if (Number.isNaN(s.getTime())) return NextResponse.json({ error: "invalid start" }, { status: 400 });
    data.startTime = s;
  }
  if (body.end !== undefined) {
    const e = new Date(body.end);
    if (Number.isNaN(e.getTime())) return NextResponse.json({ error: "invalid end" }, { status: 400 });
    data.endTime = e;
  }

  if (body.symbol !== undefined || body.start !== undefined || body.end !== undefined) {
    data.verifiedAt = null;
    data.totalDays = null;
    data.presentDays = null;
    data.fullyVerifiedDays = null;
    data.gapCount = null;
  }

  const updated = await db.dataset.update({ where: { id }, data });
  return NextResponse.json({ id: updated.id });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const existing = await db.dataset.findFirst({ where: { id, userId: session.user.id }, select: { id: true } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await db.dataset.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
