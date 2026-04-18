"""Strategy abstract base class. Signatures only; no default behavior in MVP."""

from abc import ABC, abstractmethod

from strategy_api.domain.book.order_book import OrderBook
from strategy_api.domain.events import DepthEvent, TradeEvent


class Strategy(ABC):
    """Base interface every concrete strategy satisfies.

    MVP: read-only signals only. Execution adapters (orders/positions) land in a later spec.
    """

    @abstractmethod
    def name(self) -> str: ...

    @abstractmethod
    def on_depth(self, book: OrderBook, event: DepthEvent) -> None: ...

    @abstractmethod
    def on_trade(self, book: OrderBook, event: TradeEvent) -> None: ...
