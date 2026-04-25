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
