import type { S3Client } from "@aws-sdk/client-s3";
import { ListObjectsV2Command } from "@aws-sdk/client-s3";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function enumerateDays(start: Date, end: Date): Date[] {
  const s = startOfUtcDay(start).getTime();
  const e = startOfUtcDay(end).getTime();
  if (e < s) return [];
  const out: Date[] = [];
  for (let t = s; t <= e; t += MS_PER_DAY) {
    out.push(new Date(t));
  }
  return out;
}

export interface CoverageResult {
  totalDays: number;
  presentDays: number;
  fullyVerifiedDays: number;
  gapCount: number;
  missingDates: string[];
}

export async function verifyDatasetCoverage(
  symbol: string,
  start: Date,
  end: Date,
  s3: S3Client,
  bucket: string,
): Promise<CoverageResult> {
  const days = enumerateDays(start, end);
  let presentDays = 0;
  let fullyVerifiedDays = 0;
  const missingDates: string[] = [];

  for (const d of days) {
    const yyyy = d.getUTCFullYear().toString();
    const mm = (d.getUTCMonth() + 1).toString().padStart(2, "0");
    const dd = d.getUTCDate().toString().padStart(2, "0");
    const prefix = `${symbol}/${yyyy}/${mm}/${dd}/`;
    const res = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix }));
    const contents = res.Contents ?? [];
    if (contents.length > 0) {
      presentDays += 1;
      if (contents.some((c) => c.Key === `${prefix}00_binance_vision.parquet`)) {
        fullyVerifiedDays += 1;
      }
    } else {
      missingDates.push(`${yyyy}-${mm}-${dd}`);
    }
  }

  return {
    totalDays: days.length,
    presentDays,
    fullyVerifiedDays,
    gapCount: days.length - presentDays,
    missingDates,
  };
}
