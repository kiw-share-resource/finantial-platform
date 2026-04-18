"""Immutable market events. Pure data — no behavior."""

from dataclasses import dataclass
from decimal import Decimal

from strategy_api.domain.types import Side, Symbol


@dataclass(frozen=True)
class DepthEvent:
    """A single order-book update from the exchange. `quantity == 0` removes the price level."""

    timestamp_ns: int
    symbol: Symbol
    update_id: int
    side: Side
    price: Decimal
    quantity: Decimal


@dataclass(frozen=True)
class Snapshot:
    """Full order-book state at a point in time. Baseline for replay."""

    timestamp_ns: int
    symbol: Symbol
    last_update_id: int
    bids: list[tuple[Decimal, Decimal]]  # sorted desc by price
    asks: list[tuple[Decimal, Decimal]]  # sorted asc by price
