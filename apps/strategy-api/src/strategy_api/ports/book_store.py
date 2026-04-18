"""Port: persistent storage for snapshots and events. Phase 4 implements against MinIO."""

from collections.abc import AsyncIterator
from datetime import datetime
from typing import Protocol

from strategy_api.domain.events import DepthEvent, Snapshot
from strategy_api.domain.types import Symbol


class BookStore(Protocol):
    async def load_snapshot(self, symbol: Symbol, before: datetime) -> Snapshot: ...

    def load_events(
        self, symbol: Symbol, start: datetime, end: datetime
    ) -> AsyncIterator[DepthEvent]: ...
