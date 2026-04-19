"""CVD slope — average change per bar over the last N closed bars."""

from __future__ import annotations

from collections.abc import Sequence
from decimal import Decimal


def cvd_slope(cvd_series: Sequence[Decimal], n: int = 20) -> Decimal:
    """End-to-end slope: (series[-1] − series[-(k+1)]) / k, where
    k = min(n, len(series) − 1). Returns 0 for series with fewer than
    2 points.
    """
    if len(cvd_series) < 2:
        return Decimal("0")
    k = min(n, len(cvd_series) - 1)
    return (cvd_series[-1] - cvd_series[-(k + 1)]) / Decimal(k)
