"""Unit tests for the replay read helpers."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

import pytest

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.parquet_sink import ParquetSink
from strategy_api.recording.replay import load_daily_candles, load_trades
from strategy_api.recording.retention import RetentionJob
from strategy_api.recording.storage import LocalFsBackend


async def _seed_trades(be: LocalFsBackend, symbol: str, hours: list[int]) -> None:
    sink = ParquetSink(symbol, be, max_buffer=1, flush_interval_s=9999)
    for h in hours:
        ts_ms = int(datetime(2026, 4, 18, h, 0, tzinfo=UTC).timestamp() * 1000)
        await sink.record(TradeEvent(
            timestamp_ns=ts_ms * 1_000_000,
            symbol=symbol,
            trade_id=ts_ms,
            price=Decimal("100"),
            quantity=Decimal("1"),
            is_buyer_maker=False,
        ))
    await sink.close()


@pytest.mark.asyncio
async def test_load_trades_filters_to_window(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_trades(be, "BTCUSDT", [9, 10, 11, 12])
    start = datetime(2026, 4, 18, 10, 0, tzinfo=UTC)
    end = datetime(2026, 4, 18, 11, 30, tzinfo=UTC)
    trades = await load_trades(be, "BTCUSDT", start, end)
    assert len(trades) == 2
    assert all(start <= datetime.fromtimestamp(t.timestamp_ns / 1_000_000_000, tz=UTC) < end for t in trades)


@pytest.mark.asyncio
async def test_load_trades_spans_multiple_days(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    # Seed two days
    sink = ParquetSink("BTCUSDT", be, max_buffer=1, flush_interval_s=9999)
    for day in (17, 18):
        ts = int(datetime(2026, 4, day, 23, 0, tzinfo=UTC).timestamp() * 1000)
        await sink.record(TradeEvent(
            timestamp_ns=ts * 1_000_000,
            symbol="BTCUSDT",
            trade_id=ts,
            price=Decimal("100"),
            quantity=Decimal("1"),
            is_buyer_maker=False,
        ))
    await sink.close()
    start = datetime(2026, 4, 17, 22, 0, tzinfo=UTC)
    end = datetime(2026, 4, 18, 23, 30, tzinfo=UTC)
    trades = await load_trades(be, "BTCUSDT", start, end)
    assert len(trades) == 2


@pytest.mark.asyncio
async def test_load_daily_candles_reads_retention_output(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_trades(be, "BTCUSDT", [9, 10, 11])
    job = RetentionJob(symbols_and_buckets={"BTCUSDT": Decimal("10")}, backend=be)
    await job.run_once(now_utc=datetime(2026, 4, 19, 0, 5, tzinfo=UTC))
    start = datetime(2026, 4, 18, 9, 0, tzinfo=UTC)
    end = datetime(2026, 4, 18, 12, 0, tzinfo=UTC)
    candles = await load_daily_candles(be, "BTCUSDT", start, end)
    assert len(candles) >= 1
