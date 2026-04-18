"""Use case: reconstruct the order book as of a specific timestamp."""

from datetime import datetime

from strategy_api.domain.book.apply import apply_event
from strategy_api.domain.book.order_book import OrderBook
from strategy_api.domain.types import Symbol
from strategy_api.ports.book_store import BookStore
from strategy_api.ports.session_repo import SessionRepository


class NoDataError(Exception):
    """No recording session covers the requested timestamp."""


class BookAtTime:
    def __init__(self, store: BookStore, sessions: SessionRepository) -> None:
        self._store = store
        self._sessions = sessions

    async def execute(self, symbol: Symbol, ts: datetime) -> OrderBook:
        session = await self._sessions.find_containing(symbol, ts)
        if session is None:
            raise NoDataError(f"no recording session for {symbol} at {ts.isoformat()}")

        snap = await self._store.load_snapshot(symbol, before=ts)
        book = OrderBook.from_snapshot(snap)

        cutoff_ns = int(ts.timestamp() * 1e9)
        snap_ts = datetime.fromtimestamp(snap.timestamp_ns / 1e9, tz=ts.tzinfo)
        async for e in self._store.load_events(symbol, start=snap_ts, end=ts):
            if e.timestamp_ns > cutoff_ns:
                break
            apply_event(book, e)
        return book
