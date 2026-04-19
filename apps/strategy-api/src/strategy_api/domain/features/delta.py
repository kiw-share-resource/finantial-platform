"""Delta and cumulative volume delta pure functions.

Binance convention:
    is_buyer_maker == True  →  aggressor was the SELLER (seller-initiated)
    is_buyer_maker == False →  aggressor was the BUYER  (buyer-initiated)

Signed size `Δ` is +qty when buyer-initiated, −qty otherwise.
CVD is the running sum of Δ over a window of trades.
"""

from __future__ import annotations

from collections.abc import Sequence
from decimal import Decimal

from strategy_api.domain.candles import FPLevel
from strategy_api.domain.events import TradeEvent


def delta_trade(trade: TradeEvent) -> Decimal:
    """Signed size of a single trade. +qty if buyer-initiated, −qty otherwise."""
    return -trade.quantity if trade.is_buyer_maker else trade.quantity


def cvd(trades: Sequence[TradeEvent], since_ns: int | None = None) -> Decimal:
    """Cumulative volume delta over a trade window, optionally filtered by since_ns (exclusive)."""
    total = Decimal("0")
    for t in trades:
        if since_ns is not None and t.timestamp_ns <= since_ns:
            continue
        total += delta_trade(t)
    return total


def delta_bar(levels: Sequence[FPLevel]) -> Decimal:
    """Per-candle delta: sum of (buy_vol − sell_vol) across all price levels."""
    total = Decimal("0")
    for lv in levels:
        total += lv.buy_vol - lv.sell_vol
    return total
