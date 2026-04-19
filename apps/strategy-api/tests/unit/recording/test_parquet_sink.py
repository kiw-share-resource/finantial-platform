"""Unit tests for ParquetSink."""

from __future__ import annotations

import io
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

import pyarrow.parquet as pq
import pytest

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.parquet_sink import ParquetSink
from strategy_api.recording.storage import LocalFsBackend


def _mk_trade(
    agg_id: int, ts_ms: int, price: str = "75000", qty: str = "0.1",
    is_buyer_maker: bool = False, symbol: str = "BTCUSDT",
) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=ts_ms * 1_000_000,
        symbol=symbol,
        trade_id=agg_id,
        price=Decimal(price),
        quantity=Decimal(qty),
        is_buyer_maker=is_buyer_maker,
    )


@pytest.mark.asyncio
async def test_flushes_on_max_buffer(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=3, flush_interval_s=9999)
    t0 = 1_700_000_000_000
    for i in range(3):
        await sink.record(_mk_trade(i, t0 + i * 100))
    keys = await be.list("folio-trades/BTCUSDT/")
    assert len(keys) == 1, f"expected one file after hitting max_buffer, got {keys}"


@pytest.mark.asyncio
async def test_does_not_flush_before_trigger(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=10, flush_interval_s=9999)
    await sink.record(_mk_trade(1, 1_700_000_000_000))
    assert await be.list("folio-trades/BTCUSDT/") == []


@pytest.mark.asyncio
async def test_flush_uses_hourly_path(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=1, flush_interval_s=9999)
    # 2026-04-19 14:23 UTC
    dt = datetime(2026, 4, 19, 14, 23, 45, tzinfo=UTC)
    ts_ms = int(dt.timestamp() * 1000)
    await sink.record(_mk_trade(1, ts_ms))
    keys = await be.list("folio-trades/BTCUSDT/")
    assert len(keys) == 1
    assert keys[0].startswith("folio-trades/BTCUSDT/2026/04/19/14_")
    assert keys[0].endswith(".parquet")


@pytest.mark.asyncio
async def test_schema_round_trip_preserves_decimals(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=1, flush_interval_s=9999)
    await sink.record(_mk_trade(42, 1_700_000_000_000, price="75123.45", qty="0.00012345"))
    keys = await be.list("folio-trades/BTCUSDT/")
    raw = await be.get(keys[0])
    table = pq.read_table(io.BytesIO(raw))
    rows = table.to_pylist()
    assert len(rows) == 1
    r = rows[0]
    assert r["agg_id"] == 42
    assert r["ts_ms"] == 1_700_000_000_000
    assert r["price"] == "75123.45"
    assert r["qty"] == "0.00012345"
    assert r["is_buyer_maker"] is False


@pytest.mark.asyncio
async def test_hour_rollover_triggers_flush(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=100, flush_interval_s=9999)
    t_h14 = int(datetime(2026, 4, 19, 14, 59, 30, tzinfo=UTC).timestamp() * 1000)
    t_h15 = int(datetime(2026, 4, 19, 15, 0, 1, tzinfo=UTC).timestamp() * 1000)
    await sink.record(_mk_trade(1, t_h14))
    await sink.record(_mk_trade(2, t_h15))
    keys = await be.list("folio-trades/BTCUSDT/")
    # 14:59 should have flushed when 15:00 arrived; 15:00 still buffered.
    assert len(keys) == 1
    assert keys[0].startswith("folio-trades/BTCUSDT/2026/04/19/14_")
    assert keys[0].endswith(".parquet")


@pytest.mark.asyncio
async def test_flush_interval_elapsed_triggers_flush(tmp_path: Path, monkeypatch) -> None:
    be = LocalFsBackend(root=tmp_path)
    now = [1000.0]
    # Patch BEFORE construction so _last_flush_mono = 1000.0 at init
    monkeypatch.setattr("strategy_api.recording.parquet_sink.time.monotonic", lambda: now[0])
    sink = ParquetSink("BTCUSDT", be, max_buffer=100, flush_interval_s=1.0)
    await sink.record(_mk_trade(1, 1_700_000_000_000))
    assert await be.list("folio-trades/BTCUSDT/") == []
    now[0] += 2.0  # past flush_interval_s
    await sink.record(_mk_trade(2, 1_700_000_000_100))
    assert len(await be.list("folio-trades/BTCUSDT/")) == 1


@pytest.mark.asyncio
async def test_close_flushes_remaining(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=100, flush_interval_s=9999)
    await sink.record(_mk_trade(1, 1_700_000_000_000))
    await sink.close()
    assert len(await be.list("folio-trades/BTCUSDT/")) == 1


@pytest.mark.asyncio
async def test_buffer_cap_drops_oldest_half(tmp_path: Path) -> None:
    """Backend failure → buffer retains trades; cap drops oldest half when exceeded."""
    class FailingBackend:
        async def put(self, path: str, data: bytes) -> None:
            raise RuntimeError("boom")
        async def get(self, path: str) -> bytes: raise NotImplementedError
        async def list(self, prefix: str) -> list[str]: return []
        async def delete(self, path: str) -> None: pass
    sink = ParquetSink("BTCUSDT", FailingBackend(), max_buffer=3, flush_interval_s=9999, buffer_cap=4)
    t0 = 1_700_000_000_000
    for i in range(10):
        await sink.record(_mk_trade(i, t0 + i * 10))
    # Buffer should have been trimmed; no crash.
    assert sink._buffer  # some survivors
    assert len(sink._buffer) <= 4
