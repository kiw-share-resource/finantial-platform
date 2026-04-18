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
    return st.decimals(
        min_value=Decimal("0.01"),
        max_value=Decimal("1000000"),
        places=2,
        allow_nan=False,
        allow_infinity=False,
    )


def _qty_positive() -> st.SearchStrategy[Decimal]:
    return st.decimals(
        min_value=Decimal("0.00001"),
        max_value=Decimal("10000"),
        places=5,
        allow_nan=False,
        allow_infinity=False,
    )


@st.composite
def _monotonic_events(draw: st.DrawFn, start_id: int = 1) -> list[DepthEvent]:
    n = draw(st.integers(min_value=0, max_value=40))
    events: list[DepthEvent] = []
    for i in range(n):
        events.append(
            DepthEvent(
                timestamp_ns=start_id + i,
                symbol="X",
                update_id=start_id + i,
                side=draw(st.sampled_from([Side.BID, Side.ASK])),
                price=draw(_price()),
                quantity=draw(st.one_of(st.just(Decimal("0")), _qty_positive())),
            )
        )
    return events


def _fresh_book() -> OrderBook:
    return OrderBook.from_snapshot(
        Snapshot(
            timestamp_ns=0,
            symbol="X",
            last_update_id=0,
            bids=[],
            asks=[],
        )
    )


class TestProperties:
    @given(events=_monotonic_events())
    def test_bids_descending_after_any_sequence(self, events: list[DepthEvent]) -> None:
        book = _fresh_book()
        for e in events:
            apply_event(book, e)
        prices = list(book.bids.keys())
        assert prices == sorted(prices, reverse=True)

    @given(events=_monotonic_events())
    def test_asks_ascending_after_any_sequence(self, events: list[DepthEvent]) -> None:
        book = _fresh_book()
        for e in events:
            apply_event(book, e)
        prices = list(book.asks.keys())
        assert prices == sorted(prices)

    @given(
        price=_price(),
        side=st.sampled_from([Side.BID, Side.ASK]),
        initial_qty=_qty_positive(),
    )
    def test_zero_qty_removes_level(self, price: Decimal, side: Side, initial_qty: Decimal) -> None:
        book = _fresh_book()
        apply_event(
            book,
            DepthEvent(1, "X", 1, side, price, initial_qty),
        )
        apply_event(
            book,
            DepthEvent(2, "X", 2, side, price, Decimal("0")),
        )
        side_dict = book.bids if side == Side.BID else book.asks
        assert price not in side_dict

    @given(
        side=st.sampled_from([Side.BID, Side.ASK]),
        price=_price(),
        qty=_qty_positive(),
        last_update_id=st.integers(min_value=1, max_value=10_000),
        delta=st.integers(min_value=0, max_value=10_000),
    )
    def test_stale_event_always_raises(
        self,
        side: Side,
        price: Decimal,
        qty: Decimal,
        last_update_id: int,
        delta: int,
    ) -> None:
        """Any event with update_id <= book.last_update_id raises StaleEventError.

        Deviation from plan Task 18: the plan seeds via `apply_event` with
        update_id=10 on a fresh book, which raises GapError (not StaleEventError)
        because the fresh book's last_update_id=0 and the check enforces
        strict consecutive ordering. We instead construct the book directly
        via Snapshot to exercise the stale path cleanly.
        """
        book = OrderBook.from_snapshot(
            Snapshot(
                timestamp_ns=0,
                symbol="X",
                last_update_id=last_update_id,
                bids=[],
                asks=[],
            )
        )
        stale_update_id = last_update_id - delta
        stale = DepthEvent(1, "X", stale_update_id, side, price, qty)
        with pytest.raises(StaleEventError):
            apply_event(book, stale)
