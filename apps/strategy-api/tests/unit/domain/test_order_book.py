from decimal import Decimal

from strategy_api.domain.book.order_book import OrderBook
from strategy_api.domain.events import Snapshot


def _snap() -> Snapshot:
    return Snapshot(
        timestamp_ns=0,
        symbol="BTCUSDT",
        last_update_id=100,
        bids=[(Decimal("99.00"), Decimal("1")), (Decimal("98.50"), Decimal("2"))],
        asks=[(Decimal("100.00"), Decimal("1")), (Decimal("100.50"), Decimal("3"))],
    )


class TestOrderBook:
    def test_empty_book_has_no_best_bid_or_ask(self) -> None:
        book = OrderBook("BTCUSDT")
        assert book.best_bid() is None
        assert book.best_ask() is None

    def test_from_snapshot_populates_levels(self) -> None:
        book = OrderBook.from_snapshot(_snap())
        assert book.best_bid() == (Decimal("99.00"), Decimal("1"))
        assert book.best_ask() == (Decimal("100.00"), Decimal("1"))
        assert book.last_update_id == 100

    def test_bids_ordered_descending(self) -> None:
        book = OrderBook.from_snapshot(_snap())
        bid_prices = list(book.bids.keys())
        assert bid_prices == [Decimal("99.00"), Decimal("98.50")]

    def test_asks_ordered_ascending(self) -> None:
        book = OrderBook.from_snapshot(_snap())
        ask_prices = list(book.asks.keys())
        assert ask_prices == [Decimal("100.00"), Decimal("100.50")]

    def test_depth_returns_top_n(self) -> None:
        book = OrderBook.from_snapshot(_snap())
        bids, asks = book.depth(levels=1)
        assert bids == [(Decimal("99.00"), Decimal("1"))]
        assert asks == [(Decimal("100.00"), Decimal("1"))]

    def test_depth_caps_at_available_levels(self) -> None:
        book = OrderBook.from_snapshot(_snap())
        bids, asks = book.depth(levels=10)
        assert len(bids) == 2
        assert len(asks) == 2


class TestSpread:
    def test_spread_on_populated_book(self) -> None:
        book = OrderBook.from_snapshot(_snap())
        assert book.spread() == Decimal("1.00")  # 100.00 - 99.00

    def test_spread_on_empty_bids_is_none(self) -> None:
        book = OrderBook("X")
        assert book.spread() is None

    def test_spread_with_only_bids_is_none(self) -> None:
        book = OrderBook("X")
        book.bids[Decimal("1")] = Decimal("1")
        assert book.spread() is None
