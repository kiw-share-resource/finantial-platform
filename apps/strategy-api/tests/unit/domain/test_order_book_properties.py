"""Property-based tests for OrderBook invariants (Hypothesis).

Covers four properties that downstream hot-path code depends on:

1. Bids remain sorted in descending price order after any valid event sequence.
2. Asks remain sorted in ascending price order after any valid event sequence.
3. An event with quantity == 0 removes the corresponding price level.
4. An event whose update_id is ≤ the book's last_update_id always raises
   StaleEventError.
"""

from decimal import Decimal

import pytest
from hypothesis import given
from hypothesis import strategies as st

from strategy_api.domain.book.apply import StaleEventError, apply_event
from strategy_api.domain.book.order_book import OrderBook
from strategy_api.domain.events import DepthEvent, Snapshot
from strategy_api.domain.types import Side


def _price() -> st.SearchStrategy[Decimal]:
    """A bounded, finite Decimal price with two fractional digits."""
    return st.integers(min_value=1, max_value=10_000).map(lambda n: Decimal(n) / Decimal(100))


def _qty_positive() -> st.SearchStrategy[Decimal]:
    """A strictly positive Decimal quantity (no zero — zero is tested separately)."""
    return st.integers(min_value=1, max_value=1_000).map(lambda n: Decimal(n) / Decimal(10))


@st.composite
def _monotonic_events(draw: st.DrawFn) -> list[DepthEvent]:
    """Generate a sequence of DepthEvents with strictly increasing update_ids.

    Quantities may be zero (to exercise level removal). Prices and sides are
    arbitrary within their strategy bounds.
    """
    count = draw(st.integers(min_value=1, max_value=30))
    events: list[DepthEvent] = []
    # Must start at 1 (the snapshot has last_update_id=0) to avoid GapError.
    update_id = 1
    for _ in range(count):
        side = draw(st.sampled_from([Side.BID, Side.ASK]))
        price = draw(_price())
        # allow zero quantities (removals) via a small integer range
        qty_int = draw(st.integers(min_value=0, max_value=1_000))
        quantity = Decimal(qty_int) / Decimal(10)
        events.append(
            DepthEvent(
                timestamp_ns=update_id,
                symbol="BTCUSDT",
                update_id=update_id,
                side=side,
                price=price,
                quantity=quantity,
            )
        )
        update_id += 1
    return events


def _fresh_book() -> OrderBook:
    """A book seeded from an empty snapshot.

    The snapshot's last_update_id is 0; after the first event is applied the
    book's last_update_id tracks subsequent events. Event sequences generated
    by ``_monotonic_events`` start at update_id=1 to respect the no-gap rule.
    """
    return OrderBook.from_snapshot(
        Snapshot(
            timestamp_ns=0,
            symbol="BTCUSDT",
            last_update_id=0,
            bids=[],
            asks=[],
        )
    )


class TestProperties:
    @given(events=_monotonic_events())
    def test_bids_descending_after_any_sequence(self, events: list[DepthEvent]) -> None:
        book = _fresh_book()
        for ev in events:
            apply_event(book, ev)
        prices = list(book.bids.keys())
        assert prices == sorted(prices, reverse=True)

    @given(events=_monotonic_events())
    def test_asks_ascending_after_any_sequence(self, events: list[DepthEvent]) -> None:
        book = _fresh_book()
        for ev in events:
            apply_event(book, ev)
        prices = list(book.asks.keys())
        assert prices == sorted(prices)

    @given(side=st.sampled_from([Side.BID, Side.ASK]), price=_price(), qty=_qty_positive())
    def test_zero_qty_removes_level(self, side: Side, price: Decimal, qty: Decimal) -> None:
        book = _fresh_book()
        # Seed the level with a positive quantity.
        apply_event(
            book,
            DepthEvent(
                timestamp_ns=1,
                symbol="BTCUSDT",
                update_id=1,
                side=side,
                price=price,
                quantity=qty,
            ),
        )
        side_dict = book.bids if side == Side.BID else book.asks
        assert price in side_dict
        # Now remove it with quantity=0.
        apply_event(
            book,
            DepthEvent(
                timestamp_ns=2,
                symbol="BTCUSDT",
                update_id=2,
                side=side,
                price=price,
                quantity=Decimal(0),
            ),
        )
        assert price not in side_dict

    @given(
        last_update_id=st.integers(min_value=1, max_value=10_000),
        delta=st.integers(min_value=0, max_value=10_000),
        side=st.sampled_from([Side.BID, Side.ASK]),
        price=_price(),
        qty=_qty_positive(),
    )
    def test_stale_event_always_raises(
        self,
        last_update_id: int,
        delta: int,
        side: Side,
        price: Decimal,
        qty: Decimal,
    ) -> None:
        book = OrderBook.from_snapshot(
            Snapshot(
                timestamp_ns=0,
                symbol="BTCUSDT",
                last_update_id=last_update_id,
                bids=[],
                asks=[],
            )
        )
        stale_update_id = last_update_id - delta  # always ≤ last_update_id
        event = DepthEvent(
            timestamp_ns=1,
            symbol="BTCUSDT",
            update_id=stale_update_id,
            side=side,
            price=price,
            quantity=qty,
        )
        with pytest.raises(StaleEventError):
            apply_event(book, event)
