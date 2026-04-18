"""Unit tests for CandleManager — in-process buffering + broadcasting."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from decimal import Decimal

import pytest

from strategy_api.api.deps import CandleManager
from strategy_api.domain.events import TradeEvent


class _FiniteGenerator:
    """Yield a fixed list of trades, then raise asyncio.CancelledError-like end."""

    name = "fake"

    def __init__(self, symbol: str, trades: list[TradeEvent]) -> None:
        self.symbol = symbol
        self.start_price = Decimal("65000")
        self._trades = trades

    async def trade_stream(self, symbol: str) -> AsyncIterator[TradeEvent]:
        for t in self._trades:
            yield t
            await asyncio.sleep(0)
        # Block forever so CandleManager.run() doesn't return prematurely.
        while True:
            await asyncio.sleep(3600)


def _trade(price: str, quantity: str, is_buyer_maker: bool, trade_id: int = 1) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=0,
        symbol="BTCUSDT",
        trade_id=trade_id,
        price=Decimal(price),
        quantity=Decimal(quantity),
        is_buyer_maker=is_buyer_maker,
    )


@pytest.mark.asyncio
async def test_closes_candle_after_interval_boundary() -> None:
    trades = [
        _trade("65000", "1.0", is_buyer_maker=False, trade_id=1),
        _trade("65010", "0.5", is_buyer_maker=True, trade_id=2),
    ]
    gen = _FiniteGenerator("BTCUSDT", trades)
    manager = CandleManager(gen, interval_s=0.05, forming_push_interval_s=1.0)
    task = asyncio.create_task(manager.run())
    try:
        # Wait long enough for interval(s) to close.
        await asyncio.sleep(0.25)
        closed = manager.get_closed_candles()
        assert len(closed) >= 1
        first = closed[0]
        assert first.total_volume > Decimal("0")
        assert first.is_closed is True
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


@pytest.mark.asyncio
async def test_get_closed_candles_respects_limit() -> None:
    trades = [_trade("65000", "0.1", is_buyer_maker=False, trade_id=i) for i in range(5)]
    gen = _FiniteGenerator("BTCUSDT", trades)
    manager = CandleManager(gen, interval_s=0.02, forming_push_interval_s=1.0)
    task = asyncio.create_task(manager.run())
    try:
        await asyncio.sleep(0.3)  # let a few intervals close
        assert len(manager.get_closed_candles(limit=2)) <= 2
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
