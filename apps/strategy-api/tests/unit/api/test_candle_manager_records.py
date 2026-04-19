"""Unit tests for CandleManager -> TradeRecorder integration."""

from __future__ import annotations

from decimal import Decimal
from pathlib import Path

import pytest

from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.api.deps import CandleManager
from strategy_api.recording.recorder import TradeRecorder
from strategy_api.recording.storage import LocalFsBackend


@pytest.mark.asyncio
async def test_manager_with_recorder_persists_consumed_trades(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    rec = TradeRecorder(backend=be, max_buffer=3, flush_interval_s=9999)
    gen = SyntheticTradeGenerator("BTCUSDT", tick_interval_s=0.0)
    mgr = CandleManager(gen, interval_s=60.0, forming_push_interval_s=5.0, recorder=rec)
    # Feed 3 trades manually via the consume path
    async def _fake_stream(symbol: str):
        from datetime import UTC, datetime
        from decimal import Decimal
        from strategy_api.domain.events import TradeEvent
        for i in range(3):
            yield TradeEvent(
                timestamp_ns=1_700_000_000_000_000_000 + i * 1_000_000,
                symbol=symbol,
                trade_id=i,
                price=Decimal("75000"),
                quantity=Decimal("0.1"),
                is_buyer_maker=False,
            )
    gen.trade_stream = _fake_stream
    await mgr._consume_trades()
    keys = await be.list("folio-trades/BTCUSDT/")
    assert len(keys) == 1


@pytest.mark.asyncio
async def test_manager_without_recorder_is_unchanged(tmp_path: Path) -> None:
    gen = SyntheticTradeGenerator("BTCUSDT", tick_interval_s=0.0)
    mgr = CandleManager(gen, interval_s=60.0, forming_push_interval_s=5.0, recorder=None)
    from strategy_api.domain.events import TradeEvent
    async def _one(symbol: str):
        yield TradeEvent(
            timestamp_ns=1_700_000_000_000_000_000,
            symbol=symbol,
            trade_id=0,
            price=Decimal("1"),
            quantity=Decimal("1"),
            is_buyer_maker=False,
        )
    gen.trade_stream = _one
    await mgr._consume_trades()
    # buffer accumulated — nothing else blew up
    assert len(mgr._current_trades) == 1
