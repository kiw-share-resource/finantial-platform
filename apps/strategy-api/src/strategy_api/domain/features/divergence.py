"""Price × CVD divergence detector.

Bullish divergence: price makes a lower low while CVD makes a higher low.
Bearish divergence: price makes a higher high while CVD makes a lower high.

Pivots are identified as the min / max of the last `lookback` points and
the min / max of the preceding `lookback` points; divergence requires two
matching pivots (one in each half).
"""

from __future__ import annotations

from collections.abc import Sequence
from decimal import Decimal
from typing import Literal


def _split_pivots(
    series: Sequence[Decimal], lookback: int
) -> tuple[tuple[Decimal, Decimal], tuple[Decimal, Decimal]] | None:
    """Return ((low_earlier, high_earlier), (low_recent, high_recent)) or None."""
    recent = list(series[-lookback:])
    earlier = list(series[-2 * lookback : -lookback])
    if len(recent) < 2 or len(earlier) < 2:
        return None
    return (min(earlier), max(earlier)), (min(recent), max(recent))


def price_cvd_divergence(
    closes: Sequence[Decimal],
    cvds: Sequence[Decimal],
    lookback: int = 8,
) -> Literal["bullish", "bearish", "none"]:
    """Detect divergence between price (close) and cumulative delta."""
    if len(closes) < 4 or len(cvds) != len(closes):
        return "none"
    # if len(closes) < 2 * lookback, shrink lookback to floor(len/2)
    lb = min(lookback, len(closes) // 2)

    p = _split_pivots(closes, lb)
    c = _split_pivots(cvds, lb)
    if p is None or c is None:
        return "none"
    (p_lo_earlier, p_hi_earlier), (p_lo_recent, p_hi_recent) = p
    (c_lo_earlier, c_hi_earlier), (c_lo_recent, c_hi_recent) = c

    # bullish: price lower-low, cvd higher-low
    if p_lo_recent < p_lo_earlier and c_lo_recent > c_lo_earlier:
        return "bullish"
    # bearish: price higher-high, cvd lower-high
    if p_hi_recent > p_hi_earlier and c_hi_recent < c_hi_earlier:
        return "bearish"
    return "none"
