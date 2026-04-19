"""Headless sibling of binance_vision_agg_trades.ipynb.

Usage:
    cd apps/strategy-api
    uv run python import_data/ingest.py \
        --symbol BTCUSDT --market um \
        --start 2026-04-12 --end 2026-04-18

Writes one Parquet per day at folio-trades/{SYMBOL}/{YYYY}/{MM}/{DD}/00_binance_vision.parquet,
matching the live recorder's schema so load_trades() reads it transparently.
Idempotent — skips days whose target key already exists.
"""

from __future__ import annotations

import argparse
import csv
import io
import os
import sys
import urllib.error
import urllib.request
import zipfile
from datetime import date, datetime, timedelta

import boto3
import pyarrow as pa
import pyarrow.parquet as pq

TRADE_SCHEMA = pa.schema([
    ("agg_id", pa.int64()),
    ("ts_ms", pa.int64()),
    ("price", pa.string()),
    ("qty", pa.string()),
    ("is_buyer_maker", pa.bool_()),
])


def _url(symbol: str, d: date, market: str) -> str:
    return (
        f"https://data.binance.vision/data/futures/{market}/daily/aggTrades/"
        f"{symbol}/{symbol}-aggTrades-{d:%Y-%m-%d}.zip"
    )


def _key(symbol: str, d: date) -> str:
    return f"{symbol}/{d:%Y/%m/%d}/00_binance_vision.parquet"


def csv_bytes_to_table(raw: bytes) -> pa.Table:
    """Parse a binance.vision daily agg-trade CSV (gzip/zip-stripped) to a pyarrow Table."""
    agg_id: list[int] = []
    ts_ms: list[int] = []
    price: list[str] = []
    qty: list[str] = []
    is_buyer_maker: list[bool] = []
    reader = csv.reader(io.StringIO(raw.decode("utf-8")))
    for row in reader:
        if not row:
            continue
        # Skip header row if present (some symbols have one).
        if row[0] == "agg_trade_id":
            continue
        # Columns: agg_trade_id, price, quantity, first_trade_id,
        # last_trade_id, transact_time, is_buyer_maker
        agg_id.append(int(row[0]))
        price.append(row[1])
        qty.append(row[2])
        ts_ms.append(int(row[5]))
        is_buyer_maker.append(row[6].strip().lower() == "true")
    return pa.Table.from_pydict(
        {
            "agg_id": agg_id,
            "ts_ms": ts_ms,
            "price": price,
            "qty": qty,
            "is_buyer_maker": is_buyer_maker,
        },
        schema=TRADE_SCHEMA,
    )


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--symbol", required=True)
    p.add_argument("--market", choices=["um", "cm"], default="um")
    p.add_argument("--start", required=True, help="YYYY-MM-DD")
    p.add_argument("--end", required=True, help="YYYY-MM-DD (inclusive)")
    p.add_argument("--bucket", default=os.environ.get("MINIO_BUCKET_TRADES", "folio-trades"))
    p.add_argument("--endpoint", default=os.environ.get("MINIO_ENDPOINT", "http://localhost:9002"))
    p.add_argument("--access-key", default=os.environ.get("MINIO_ACCESS_KEY", "folio"))
    p.add_argument("--secret-key", default=os.environ.get("MINIO_SECRET_KEY", "folio123"))
    p.add_argument("--dry-run", action="store_true")
    args = p.parse_args()

    symbol = args.symbol.upper()
    start_d = datetime.strptime(args.start, "%Y-%m-%d").date()
    end_d = datetime.strptime(args.end, "%Y-%m-%d").date()
    if end_d < start_d:
        print("end must be >= start", file=sys.stderr)
        return 2

    s3 = boto3.client(
        "s3",
        endpoint_url=args.endpoint,
        aws_access_key_id=args.access_key,
        aws_secret_access_key=args.secret_key,
        region_name="us-east-1",
    )

    days = [start_d + timedelta(days=i) for i in range((end_d - start_d).days + 1)]
    total_rows = 0
    for d in days:
        key = _key(symbol, d)
        try:
            s3.head_object(Bucket=args.bucket, Key=key)
            print(f"{d}  SKIP (already present: {key})")
            continue
        except s3.exceptions.ClientError:
            pass

        url = _url(symbol, d, args.market)
        try:
            with urllib.request.urlopen(url, timeout=180) as r:  # noqa: S310
                zip_bytes = r.read()
        except urllib.error.HTTPError as e:
            print(f"{d}  NO DATA ({e.code}) — {url}")
            continue

        with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
            name = zf.namelist()[0]
            with zf.open(name) as f:
                raw = f.read()

        table = csv_bytes_to_table(raw)
        if args.dry_run:
            print(f"{d}  dry-run  rows={table.num_rows:,}")
            total_rows += table.num_rows
            continue

        buf = io.BytesIO()
        pq.write_table(table, buf, compression="zstd")
        s3.put_object(Bucket=args.bucket, Key=key, Body=buf.getvalue())
        total_rows += table.num_rows
        print(f"{d}  uploaded  rows={table.num_rows:>10,}  bytes={len(buf.getvalue()):>10,}  key={key}")

    print(f"DONE  total_rows={total_rows:,}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
