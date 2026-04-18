"""Port: exchange feed. Phase 4 implements against Binance USD-M Futures."""

from collections.abc import AsyncIterator
from typing import Protocol

from strategy_api.domain.events import (
    DepthEvent,
    LiquidationEvent,
    Snapshot,
    TradeEvent,
)
from strategy_api.domain.types import Symbol


class ExchangeAdapter(Protocol):
    name: str

    async def snapshot(self, symbol: Symbol) -> Snapshot: ...

    def depth_stream(self, symbol: Symbol) -> AsyncIterator[DepthEvent]: ...

    def trade_stream(self, symbol: Symbol) -> AsyncIterator[TradeEvent]: ...

    def liquidation_stream(self, symbol: Symbol) -> AsyncIterator[LiquidationEvent]: ...
