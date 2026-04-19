"""Summary statistics for an equity curve + trade PnL list.

Sharpe uses bar-level log returns annualised by √(minutes per year).
All inputs are Decimal; outputs are plain float for downstream JSON.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from decimal import Decimal

_MINUTES_PER_YEAR = 525_600
_SQRT_MPY = math.sqrt(_MINUTES_PER_YEAR)


def sharpe(equity_curve: Sequence[Decimal]) -> float:
    """Annualised Sharpe from bar-level log returns of the equity curve."""
    if len(equity_curve) < 2:
        return 0.0
    returns: list[float] = []
    for a, b in zip(equity_curve, equity_curve[1:], strict=False):
        if a <= 0:
            continue
        returns.append(math.log(float(b) / float(a)))
    if not returns:
        return 0.0
    mean = sum(returns) / len(returns)
    if len(returns) < 2:
        return 0.0
    var = sum((r - mean) ** 2 for r in returns) / (len(returns) - 1)
    sd = math.sqrt(var)
    if sd == 0.0:
        return 0.0
    return (mean / sd) * _SQRT_MPY


def max_drawdown_pct(equity_curve: Sequence[Decimal]) -> float:
    """Largest peak-to-trough equity drop as a fraction (0..1)."""
    if not equity_curve:
        return 0.0
    peak = equity_curve[0]
    max_dd = Decimal("0")
    for v in equity_curve:
        if v > peak:
            peak = v
        if peak > 0:
            dd = (peak - v) / peak
            if dd > max_dd:
                max_dd = dd
    return float(max_dd)


def win_rate(trade_pnls: Sequence[Decimal]) -> float:
    if not trade_pnls:
        return 0.0
    wins = sum(1 for p in trade_pnls if p > 0)
    return wins / len(trade_pnls)


def profit_factor(trade_pnls: Sequence[Decimal]) -> float:
    if not trade_pnls:
        return 0.0
    wins = sum((p for p in trade_pnls if p > 0), start=Decimal("0"))
    losses = sum((-p for p in trade_pnls if p < 0), start=Decimal("0"))
    if losses == 0:
        return math.inf if wins > 0 else 0.0
    return float(wins / losses)
