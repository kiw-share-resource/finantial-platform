"""Unit tests for RetentionJob."""

from __future__ import annotations

import io
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

import pyarrow.parquet as pq
import pytest

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.parquet_sink import ParquetSink
from strategy_api.recording.retention import RetentionJob
from strategy_api.recording.storage import LocalFsBackend


async def _seed_yesterday_trades(
    be: LocalFsBackend, symbol: str, base_price: int = 100,
) -> datetime:
    """Write 3 hourly Parquet chunks for yesterday."""
    yesterday = datetime(2026, 4, 18, tzinfo=UTC)
    sink = ParquetSink(symbol, be, max_buffer=1, flush_interval_s=9999)
    for hour in (9, 10, 11):
        for minute in (0, 30):
            ts_ms = int(datetime(2026, 4, 18, hour, minute, tzinfo=UTC).timestamp() * 1000)
            await sink.record(TradeEvent(
                timestamp_ns=ts_ms * 1_000_000,
                symbol=symbol,
                trade_id=ts_ms,
                price=Decimal(str(base_price + hour)),
                quantity=Decimal("1"),
                is_buyer_maker=False,
            ))
    await sink.close()
    return yesterday


@pytest.mark.asyncio
async def test_run_once_writes_daily_candle_file(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_yesterday_trades(be, "BTCUSDT")
    job = RetentionJob(
        symbols_and_buckets={"BTCUSDT": Decimal("10")},
        backend=be,
        retain_trade_days=7,
    )
    now = datetime(2026, 4, 19, 0, 5, tzinfo=UTC)
    report = await job.run_once(now_utc=now)
    assert report.symbols_processed == ["BTCUSDT"]
    keys = await be.list("folio-candles/BTCUSDT/")
    assert len(keys) == 1
    assert "2026-04-18" in keys[0]
    assert "bucket-10" in keys[0]


@pytest.mark.asyncio
async def test_run_once_is_idempotent(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_yesterday_trades(be, "BTCUSDT")
    job = RetentionJob(symbols_and_buckets={"BTCUSDT": Decimal("10")}, backend=be)
    now = datetime(2026, 4, 19, 0, 5, tzinfo=UTC)
    r1 = await job.run_once(now_utc=now)
    r2 = await job.run_once(now_utc=now)
    assert r1.symbols_processed == r2.symbols_processed == ["BTCUSDT"]


@pytest.mark.asyncio
async def test_sweep_deletes_old_raw_chunks(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    # 10 days ago trade chunk
    old = "folio-trades/BTCUSDT/2026/04/09/10.parquet"
    await be.put(old, b"bytes")
    # yesterday's chunk
    recent = "folio-trades/BTCUSDT/2026/04/18/10.parquet"
    await be.put(recent, b"bytes")
    job = RetentionJob(
        symbols_and_buckets={"BTCUSDT": Decimal("10")},
        backend=be, retain_trade_days=7,
    )
    now = datetime(2026, 4, 19, 0, 5, tzinfo=UTC)
    await job.run_once(now_utc=now)
    keys = await be.list("folio-trades/BTCUSDT/")
    assert old not in keys
    assert recent in keys


@pytest.mark.asyncio
async def test_per_symbol_failure_does_not_stop_others(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_yesterday_trades(be, "BTCUSDT")
    # ETHUSDT has nothing seeded → aggregation yields empty (warning, not exception)
    job = RetentionJob(
        symbols_and_buckets={"ETHUSDT": Decimal("1"), "BTCUSDT": Decimal("10")},
        backend=be,
    )
    now = datetime(2026, 4, 19, 0, 5, tzinfo=UTC)
    report = await job.run_once(now_utc=now)
    # BTC must succeed regardless of ETH
    assert "BTCUSDT" in report.symbols_processed


@pytest.mark.asyncio
async def test_skip_corrupt_chunk(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_yesterday_trades(be, "BTCUSDT")
    # Inject a bogus file in yesterday's prefix
    await be.put("folio-trades/BTCUSDT/2026/04/18/99.parquet", b"not a parquet")
    job = RetentionJob(symbols_and_buckets={"BTCUSDT": Decimal("10")}, backend=be)
    now = datetime(2026, 4, 19, 0, 5, tzinfo=UTC)
    report = await job.run_once(now_utc=now)
    assert "BTCUSDT" in report.symbols_processed
    assert "99.parquet" in " ".join(report.warnings)


@pytest.mark.asyncio
async def test_daily_candle_file_is_readable(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_yesterday_trades(be, "BTCUSDT")
    job = RetentionJob(symbols_and_buckets={"BTCUSDT": Decimal("10")}, backend=be)
    await job.run_once(now_utc=datetime(2026, 4, 19, 0, 5, tzinfo=UTC))
    [key] = await be.list("folio-candles/BTCUSDT/")
    raw = await be.get(key)
    table = pq.read_table(io.BytesIO(raw))
    rows = table.to_pylist()
    assert len(rows) >= 1
    assert rows[0]["bucket_size"] == "10"
