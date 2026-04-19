"""Footprint-chart domain types: volume-at-price buckets per OHLC candle."""

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal


@dataclass(frozen=True)
class FPLevel:
    """One price bucket within a footprint candle.

    `buy_vol` = trades where `is_buyer_maker=False` (aggressor bought).
    `sell_vol` = trades where `is_buyer_maker=True` (aggressor sold).
    """

    price: Decimal  # bucket floor price
    buy_vol: Decimal
    sell_vol: Decimal
    buy_count: int = 0  # number of buy-aggressor trades in this bucket
    sell_count: int = 0  # number of sell-aggressor trades in this bucket


@dataclass(frozen=True)
class FPCandle:
    """One footprint candle: OHLCV + per-price-bucket volume breakdown."""

    open_time: datetime
    close_time: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    total_volume: Decimal
    delta: Decimal  # buy_vol − sell_vol summed across levels
    levels: list[FPLevel]
    is_closed: bool
