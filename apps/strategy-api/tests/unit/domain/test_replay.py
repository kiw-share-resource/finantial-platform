from decimal import Decimal

from strategy_api.domain.book.replay import replay
from strategy_api.domain.events import DepthEvent, Snapshot
from strategy_api.domain.types import Side


def _snap() -> Snapshot:
    return Snapshot(
        timestamp_ns=0,
        symbol="BTCUSDT",
        last_update_id=100,
        bids=[(Decimal("99.00"), Decimal("1"))],
        asks=[(Decimal("101.00"), Decimal("1"))],
    )


def _events() -> list[DepthEvent]:
    return [
        DepthEvent(1, "BTCUSDT", 101, Side.BID, Decimal("99.50"), Decimal("2")),
        DepthEvent(2, "BTCUSDT", 102, Side.ASK, Decimal("100.50"), Decimal("3")),
    ]


class TestReplay:
    def test_yields_book_per_event(self) -> None:
        # Replay mutates in place and re-yields the same book; capture state per yield.
        update_ids = [book.last_update_id for book in replay(_snap(), _events())]
        assert len(update_ids) == 2
        # book after 1st event
        assert update_ids[0] == 101
        # book after 2nd event
        assert update_ids[1] == 102

    def test_empty_events_yields_nothing(self) -> None:
        books = list(replay(_snap(), []))
        assert books == []

    def test_yields_same_book_object_each_iteration(self) -> None:
        """Replay mutates in place and re-yields the same book reference."""
        books = list(replay(_snap(), _events()))
        assert books[0] is books[1]
