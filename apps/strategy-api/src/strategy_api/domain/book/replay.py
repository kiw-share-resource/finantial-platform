"""Replay a sequence of depth events over a snapshot, yielding the book after each."""

from collections.abc import Iterable, Iterator

from strategy_api.domain.book.apply import apply_event
from strategy_api.domain.book.order_book import OrderBook
from strategy_api.domain.events import DepthEvent, Snapshot


def replay(snap: Snapshot, events: Iterable[DepthEvent]) -> Iterator[OrderBook]:
    """Yield the order book after each applied event. Mutates and re-yields one book.

    Empty `events` yields nothing. Consumers that need the baseline snapshot should
    call `OrderBook.from_snapshot(snap)` separately.
    """
    book = OrderBook.from_snapshot(snap)
    for e in events:
        apply_event(book, e)
        yield book
