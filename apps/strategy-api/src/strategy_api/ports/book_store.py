"""Port: persistent storage for snapshots, events, trades. Phase 4 implements against MinIO."""

from collections.abc import AsyncIterator
from datetime import datetime
from typing import Protocol

from strategy_api.domain.events import DepthEvent, Snapshot, TradeEvent
from strategy_api.domain.types import Symbol


class BookStore(Protocol):
    async def write_snapshot(self, snap: Snapshot) -> str:
        """Write a snapshot; return the storage URI."""
        ...

    async def write_events(self, events: list[DepthEvent]) -> str:
        """Write a batch of depth events (typically one 15-min window); return URI."""
        ...

    async def write_trades(self, trades: list[TradeEvent]) -> str:
        """Write a batch of trade events; return URI."""
        ...

    async def load_snapshot(self, symbol: Symbol, before: datetime) -> Snapshot: ...

    def load_events(
        self, symbol: Symbol, start: datetime, end: datetime
    ) -> AsyncIterator[DepthEvent]: ...

    def load_trades(
        self, symbol: Symbol, start: datetime, end: datetime
    ) -> AsyncIterator[TradeEvent]: ...
