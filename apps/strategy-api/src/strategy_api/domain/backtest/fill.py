"""Fill model — next-bar-open, zero slippage, 5 bps taker fee per fill.

A Signal emitted at close_t produces a Fill (or two, for a flip) priced
at open_{t+1}. Fees are charged on notional: price * size * FEE_BPS.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Literal

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.strategies import Position, Signal

FEE_BPS = Decimal("0.0005")

FillSide = Literal["long", "short", "close_long", "close_short"]


@dataclass(frozen=True)
class Fill:
    side: FillSide
    size: Decimal
    price: Decimal
    fees: Decimal
    time: datetime


def _fee(price: Decimal, size: Decimal) -> Decimal:
    return price * size * FEE_BPS


def next_bar_open_fill(
    *,
    signal: Signal,
    position: Position,
    next_bar: FPCandle | None,
) -> Fill | list[Fill] | None:
    """Translate a signal + current position into the fill(s) at next bar's open.

    Returns None when no action is needed or when there is no next bar.
    Returns a single Fill for open / close.
    Returns a list[Fill] for a flip (close current, open opposite).
    """
    if next_bar is None:
        return None

    target = signal.target
    px = next_bar.open
    t = next_bar.open_time

    # Flat → something
    if position.side == "flat":
        if target == "long":
            return Fill(side="long", size=signal.size, price=px, fees=_fee(px, signal.size), time=t)
        if target == "short":
            return Fill(side="short", size=signal.size, price=px, fees=_fee(px, signal.size), time=t)
        return None  # flat → flat

    # Currently long
    if position.side == "long":
        if target == "long":
            return None  # hold
        if target == "flat":
            return Fill(side="close_long", size=position.size, price=px, fees=_fee(px, position.size), time=t)
        # flip long → short
        close = Fill(side="close_long", size=position.size, price=px, fees=_fee(px, position.size), time=t)
        opn = Fill(side="short", size=signal.size, price=px, fees=_fee(px, signal.size), time=t)
        return [close, opn]

    # Currently short
    if target == "short":
        return None  # hold
    if target == "flat":
        return Fill(side="close_short", size=position.size, price=px, fees=_fee(px, position.size), time=t)
    # flip short → long
    close = Fill(side="close_short", size=position.size, price=px, fees=_fee(px, position.size), time=t)
    opn = Fill(side="long", size=signal.size, price=px, fees=_fee(px, signal.size), time=t)
    return [close, opn]
