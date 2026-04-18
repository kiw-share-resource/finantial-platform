"""In-memory ExchangeAdapter fake. Supports gap injection and disconnect simulation.

Used by RecordSession orchestration tests to verify gap recovery and reconnect logic
without real network I/O.
"""

import asyncio
from collections.abc import AsyncIterator

from strategy_api.domain.events import (
    DepthEvent,
    LiquidationEvent,
    Snapshot,
    TradeEvent,
)
from strategy_api.domain.types import Symbol


class DisconnectSignal(Exception):  # noqa: N818 — intentional name; not an error type
    """Raised from a stream to simulate a WS disconnect."""


class FakeExchange:
    name = "fake"

    def __init__(
        self,
        snapshots: dict[Symbol, Snapshot],
        depth_events: dict[Symbol, list[DepthEvent]] | None = None,
        trade_events: dict[Symbol, list[TradeEvent]] | None = None,
        liquidation_events: dict[Symbol, list[LiquidationEvent]] | None = None,
    ) -> None:
        self._snapshots = snapshots
        self._depth_events = depth_events or {}
        self._trade_events = trade_events or {}
        self._liquidation_events = liquidation_events or {}
        # knobs set by tests:
        self.snapshot_calls: int = 0
        self.disconnect_after: int | None = None  # disconnect after N depth events
        self.inject_gap_after: int | None = None  # inject a +2 update_id jump

    async def snapshot(self, symbol: Symbol) -> Snapshot:
        self.snapshot_calls += 1
        return self._snapshots[symbol]

    async def depth_stream(self, symbol: Symbol) -> AsyncIterator[DepthEvent]:
        events = self._depth_events.get(symbol, [])
        emitted = 0
        for e in events:
            if self.inject_gap_after is not None and emitted == self.inject_gap_after:
                yield DepthEvent(
                    timestamp_ns=e.timestamp_ns,
                    symbol=e.symbol,
                    update_id=e.update_id + 2,  # skip — triggers GapError upstream
                    side=e.side,
                    price=e.price,
                    quantity=e.quantity,
                )
                return
            if self.disconnect_after is not None and emitted >= self.disconnect_after:
                raise DisconnectSignal(f"simulated disconnect after {emitted} events")
            yield e
            emitted += 1  # noqa: SIM113 — early-return branches block enumerate()
            await asyncio.sleep(0)

    async def trade_stream(self, symbol: Symbol) -> AsyncIterator[TradeEvent]:
        for t in self._trade_events.get(symbol, []):
            yield t
            await asyncio.sleep(0)

    async def liquidation_stream(self, symbol: Symbol) -> AsyncIterator[LiquidationEvent]:
        for liq in self._liquidation_events.get(symbol, []):
            yield liq
            await asyncio.sleep(0)
