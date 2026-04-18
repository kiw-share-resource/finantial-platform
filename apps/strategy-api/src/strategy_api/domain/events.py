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


@dataclass(frozen=True)
class TradeEvent:
    timestamp_ns: int
    symbol: Symbol
    trade_id: int
    price: Decimal
    quantity: Decimal
    is_buyer_maker: bool  # Binance convention: True = buyer was maker


@dataclass(frozen=True)
class LiquidationEvent:
    timestamp_ns: int
    symbol: Symbol
    side: Side  # side of the LIQUIDATED order (a long liq = sell)
    price: Decimal
    quantity: Decimal
    avg_price: Decimal
    order_status: str  # "FILLED" | "PARTIALLY_FILLED" | ...
