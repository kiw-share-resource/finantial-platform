import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { S3Client } from "@aws-sdk/client-s3";
import { verifyDatasetCoverage } from "@/lib/dataset-coverage";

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

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const ds = await db.dataset.findFirst({ where: { id, userId: session.user.id } });
  if (!ds) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const bucket = process.env.MINIO_BUCKET_TRADES ?? "folio-trades";
  const s3 = makeS3();
  const cov = await verifyDatasetCoverage(ds.symbol, ds.startTime, ds.endTime, s3, bucket);

  const updated = await db.dataset.update({
    where: { id },
    data: {
      verifiedAt: new Date(),
      totalDays: cov.totalDays,
      presentDays: cov.presentDays,
      fullyVerifiedDays: cov.fullyVerifiedDays,
      gapCount: cov.gapCount,
    },
  });

  return NextResponse.json({
    id: updated.id,
    verified_at: updated.verifiedAt?.toISOString() ?? null,
    total_days: updated.totalDays,
    present_days: updated.presentDays,
    fully_verified_days: updated.fullyVerifiedDays,
    gap_count: updated.gapCount,
  });
}
