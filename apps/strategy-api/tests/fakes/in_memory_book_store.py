"""In-memory BookStore fake for unit tests. Phase 4 adds write methods."""

from collections.abc import AsyncIterator
from datetime import datetime

from strategy_api.domain.events import DepthEvent, Snapshot
from strategy_api.domain.types import Symbol


class InMemoryBookStore:
    """Seeded with explicit data; implements the BookStore Protocol's read methods."""

    def __init__(
        self,
        snapshots: dict[Symbol, list[Snapshot]] | None = None,
        events: dict[Symbol, list[DepthEvent]] | None = None,
    ) -> None:
        self._snapshots: dict[Symbol, list[Snapshot]] = snapshots or {}
        self._events: dict[Symbol, list[DepthEvent]] = events or {}

    async def load_snapshot(self, symbol: Symbol, before: datetime) -> Snapshot:
        snaps = self._snapshots.get(symbol, [])
        cutoff_ns = int(before.timestamp() * 1e9)
        candidates = [s for s in snaps if s.timestamp_ns <= cutoff_ns]
        if not candidates:
            raise LookupError(f"no snapshot for {symbol} before {before.isoformat()}")
        return max(candidates, key=lambda s: s.timestamp_ns)

    async def load_events(
        self, symbol: Symbol, start: datetime, end: datetime
    ) -> AsyncIterator[DepthEvent]:
        start_ns = int(start.timestamp() * 1e9)
        end_ns = int(end.timestamp() * 1e9)
        for e in self._events.get(symbol, []):
            if start_ns <= e.timestamp_ns <= end_ns:
                yield e
