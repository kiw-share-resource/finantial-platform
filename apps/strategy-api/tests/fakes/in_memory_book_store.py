"""In-memory BookStore fake. Satisfies the full BookStore Protocol."""

from collections.abc import AsyncIterator
from datetime import datetime

from strategy_api.domain.events import DepthEvent, Snapshot, TradeEvent
from strategy_api.domain.types import Symbol


class InMemoryBookStore:
    def __init__(
        self,
        snapshots: dict[Symbol, list[Snapshot]] | None = None,
        events: dict[Symbol, list[DepthEvent]] | None = None,
        trades: dict[Symbol, list[TradeEvent]] | None = None,
    ) -> None:
        self._snapshots: dict[Symbol, list[Snapshot]] = snapshots or {}
        self._events: dict[Symbol, list[DepthEvent]] = events or {}
        self._trades: dict[Symbol, list[TradeEvent]] = trades or {}
        self.written_snapshots: list[Snapshot] = []
        self.written_events: list[list[DepthEvent]] = []
        self.written_trades: list[list[TradeEvent]] = []

    async def write_snapshot(self, snap: Snapshot) -> str:
        self.written_snapshots.append(snap)
        self._snapshots.setdefault(snap.symbol, []).append(snap)
        return f"mem://snapshot/{snap.symbol}/{snap.timestamp_ns}"

    async def write_events(self, events: list[DepthEvent]) -> str:
        self.written_events.append(list(events))
        for e in events:
            self._events.setdefault(e.symbol, []).append(e)
        first = events[0] if events else None
        tag = first.timestamp_ns if first else 0
        sym = first.symbol if first else "unknown"
        return f"mem://events/{sym}/{tag}"

    async def write_trades(self, trades: list[TradeEvent]) -> str:
        self.written_trades.append(list(trades))
        for t in trades:
            self._trades.setdefault(t.symbol, []).append(t)
        first = trades[0] if trades else None
        tag = first.timestamp_ns if first else 0
        sym = first.symbol if first else "unknown"
        return f"mem://trades/{sym}/{tag}"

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

    async def load_trades(
        self, symbol: Symbol, start: datetime, end: datetime
    ) -> AsyncIterator[TradeEvent]:
        start_ns = int(start.timestamp() * 1e9)
        end_ns = int(end.timestamp() * 1e9)
        for t in self._trades.get(symbol, []):
            if start_ns <= t.timestamp_ns <= end_ns:
                yield t
