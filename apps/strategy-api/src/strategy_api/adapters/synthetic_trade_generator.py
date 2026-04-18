"""Random-walk TradeEvent generator satisfying ExchangeAdapter.trade_stream structurally.

Phase 4a stand-in for a real Binance feed. Deterministic with a fixed seed for tests.
"""

from __future__ import annotations

import asyncio
import random
import time
from collections.abc import AsyncIterator
from decimal import Decimal

from strategy_api.domain.events import TradeEvent
from strategy_api.domain.types import Symbol


class SyntheticTradeGenerator:
    name = "synthetic"

    def __init__(
        self,
        symbol: Symbol,
        seed: int = 42,
        tick_interval_s: float = 0.1,
        start_price: Decimal = Decimal("65000"),
    ) -> None:
        self.symbol = symbol
        self._seed = seed
        self._tick_interval_s = tick_interval_s
        self.start_price = start_price

    async def trade_stream(self, symbol: Symbol) -> AsyncIterator[TradeEvent]:
        rng = random.Random(self._seed)
        price = float(self.start_price)
        trade_id = 0
        while True:
            price += rng.gauss(0, 5)
            price = max(1.0, min(1_000_000.0, price))
            quantity = rng.uniform(0.001, 2.0)
            is_buyer_maker = rng.random() < 0.5
            yield TradeEvent(
                timestamp_ns=time.time_ns(),
                symbol=symbol,
                trade_id=trade_id,
                price=Decimal(str(round(price, 2))),
                quantity=Decimal(str(round(quantity, 8))),
                is_buyer_maker=is_buyer_maker,
            )
            trade_id += 1
            if self._tick_interval_s > 0:
                await asyncio.sleep(self._tick_interval_s)
            else:
                await asyncio.sleep(0)
