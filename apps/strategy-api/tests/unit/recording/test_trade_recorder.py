"""Unit tests for TradeRecorder."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

import pytest

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.recorder import TradeRecorder
from strategy_api.recording.storage import LocalFsBackend


def _trade(symbol: str, ts_ms: int, agg_id: int = 0) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=ts_ms * 1_000_000,
        symbol=symbol,
        trade_id=agg_id,
        price=Decimal("100"),
        quantity=Decimal("1"),
        is_buyer_maker=False,
    )


@pytest.mark.asyncio
async def test_record_tees_to_per_symbol_sinks(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    rec = TradeRecorder(backend=be, max_buffer=1, flush_interval_s=9999)
    await rec.record("BTCUSDT", _trade("BTCUSDT", 1_700_000_000_000))
    await rec.record("ETHUSDT", _trade("ETHUSDT", 1_700_000_000_000))
    assert len(await be.list("folio-trades/BTCUSDT/")) == 1
    assert len(await be.list("folio-trades/ETHUSDT/")) == 1


@pytest.mark.asyncio
async def test_close_all_flushes_every_sink(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    rec = TradeRecorder(backend=be, max_buffer=999, flush_interval_s=9999)
    await rec.record("BTCUSDT", _trade("BTCUSDT", 1_700_000_000_000))
    await rec.record("ETHUSDT", _trade("ETHUSDT", 1_700_000_000_000))
    assert await be.list("folio-trades/") == []
    await rec.close_all()
    assert len(await be.list("folio-trades/")) == 2


@pytest.mark.asyncio
async def test_snapshot_status_reports_per_symbol(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    rec = TradeRecorder(backend=be, max_buffer=999, flush_interval_s=9999)
    await rec.record("BTCUSDT", _trade("BTCUSDT", 1_700_000_000_000))
    status = rec.snapshot_status()
    syms = {s.symbol: s for s in status}
    assert syms["BTCUSDT"].buffer_trades == 1
    assert syms["BTCUSDT"].last_flush_utc is None
    assert syms["BTCUSDT"].last_error is None
