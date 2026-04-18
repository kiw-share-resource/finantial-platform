"""In-memory order book state. Pure, mutation-in-place via apply_event."""

from decimal import Decimal

from sortedcontainers import SortedDict

from strategy_api.domain.events import Snapshot
from strategy_api.domain.types import Symbol


class OrderBook:
    """L2 order book. Bids sorted descending, asks ascending, both keyed by price."""

    def __init__(self, symbol: Symbol) -> None:
        self.symbol = symbol
        self.bids: SortedDict[Decimal, Decimal] = SortedDict(lambda k: -k)
        self.asks: SortedDict[Decimal, Decimal] = SortedDict()
        self.last_update_id: int = -1

    @classmethod
    def from_snapshot(cls, snap: Snapshot) -> "OrderBook":
        book = cls(snap.symbol)
        for price, qty in snap.bids:
            book.bids[price] = qty
        for price, qty in snap.asks:
            book.asks[price] = qty
        book.last_update_id = snap.last_update_id
        return book

    def best_bid(self) -> tuple[Decimal, Decimal] | None:
        if not self.bids:
            return None
        price = next(iter(self.bids.keys()))
        return (price, self.bids[price])

    def best_ask(self) -> tuple[Decimal, Decimal] | None:
        if not self.asks:
            return None
        price = next(iter(self.asks.keys()))
        return (price, self.asks[price])

    def depth(
        self, levels: int = 10
    ) -> tuple[list[tuple[Decimal, Decimal]], list[tuple[Decimal, Decimal]]]:
        bids = [(p, self.bids[p]) for p in list(self.bids.keys())[:levels]]
        asks = [(p, self.asks[p]) for p in list(self.asks.keys())[:levels]]
        return bids, asks

    def spread(self) -> Decimal | None:
        bb = self.best_bid()
        ba = self.best_ask()
        if bb is None or ba is None:
            return None
        return ba[0] - bb[0]
