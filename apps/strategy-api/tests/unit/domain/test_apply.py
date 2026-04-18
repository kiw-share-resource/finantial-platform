# tests/unit/domain/test_apply.py
from decimal import Decimal

import pytest

from strategy_api.domain.book.apply import GapError, StaleEventError, apply_event
from strategy_api.domain.book.order_book import OrderBook
from strategy_api.domain.events import DepthEvent, Snapshot
from strategy_api.domain.types import Side


def _book_at_100() -> OrderBook:
    return OrderBook.from_snapshot(
        Snapshot(
            timestamp_ns=0,
            symbol="BTCUSDT",
            last_update_id=100,
            bids=[(Decimal("99.00"), Decimal("1"))],
            asks=[(Decimal("101.00"), Decimal("1"))],
        )
    )


def _event(update_id: int, side: Side, price: Decimal, qty: Decimal) -> DepthEvent:
    return DepthEvent(
        timestamp_ns=1,
        symbol="BTCUSDT",
        update_id=update_id,
        side=side,
        price=price,
        quantity=qty,
    )


class TestApplyEvent:
    def test_update_adds_new_bid_level(self) -> None:
        book = _book_at_100()
        apply_event(book, _event(101, Side.BID, Decimal("98.50"), Decimal("5")))
        assert book.bids[Decimal("98.50")] == Decimal("5")
        assert book.last_update_id == 101

    def test_zero_quantity_removes_level(self) -> None:
        book = _book_at_100()
        apply_event(book, _event(101, Side.BID, Decimal("99.00"), Decimal("0")))
        assert Decimal("99.00") not in book.bids

    def test_zero_quantity_on_missing_level_is_noop(self) -> None:
        book = _book_at_100()
        apply_event(book, _event(101, Side.ASK, Decimal("999"), Decimal("0")))
        assert Decimal("999") not in book.asks
        assert book.last_update_id == 101

    def test_stale_event_raises(self) -> None:
        book = _book_at_100()
        with pytest.raises(StaleEventError):
            apply_event(book, _event(100, Side.BID, Decimal("99"), Decimal("1")))

    def test_stale_event_before_snapshot_raises(self) -> None:
        book = _book_at_100()
        with pytest.raises(StaleEventError):
            apply_event(book, _event(50, Side.BID, Decimal("99"), Decimal("1")))

    def test_gap_raises(self) -> None:
        book = _book_at_100()
        with pytest.raises(GapError):
            apply_event(book, _event(105, Side.BID, Decimal("99"), Decimal("1")))

    def test_first_event_on_fresh_book_accepted(self) -> None:
        """A fresh (non-snapshot) book has last_update_id=-1; any event is accepted."""
        book = OrderBook("X")
        apply_event(book, _event(1, Side.BID, Decimal("1"), Decimal("1")))
        assert book.last_update_id == 1
