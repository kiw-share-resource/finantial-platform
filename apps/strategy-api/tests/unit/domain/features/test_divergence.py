"""Unit tests for price × CVD divergence."""

from __future__ import annotations

from decimal import Decimal

from strategy_api.domain.features.divergence import price_cvd_divergence


def _s(values: list[float]) -> list[Decimal]:
    return [Decimal(str(v)) for v in values]


def test_divergence_returns_none_for_short_series() -> None:
    assert price_cvd_divergence([], [], lookback=8) == "none"
    assert price_cvd_divergence(_s([1, 2]), _s([1, 2]), lookback=8) == "none"


def test_divergence_bullish_when_price_lower_low_cvd_higher_low() -> None:
    # price: pivot 1 at 100, pivot 2 at 95 (lower low)
    # cvd:  pivot 1 at -50, pivot 2 at -20 (higher low)
    closes = _s([100, 95, 100, 95, 100])
    cvds = _s([-50, -30, -40, -20, -30])
    assert price_cvd_divergence(closes, cvds, lookback=4) == "bullish"


def test_divergence_bearish_when_price_higher_high_cvd_lower_high() -> None:
    closes = _s([100, 110, 105, 115, 110])
    cvds = _s([50, 100, 80, 90, 85])
    assert price_cvd_divergence(closes, cvds, lookback=4) == "bearish"


def test_divergence_none_when_aligned() -> None:
    closes = _s([100, 110, 105, 115, 110])
    cvds = _s([50, 100, 80, 120, 115])  # both making higher highs
    assert price_cvd_divergence(closes, cvds, lookback=4) == "none"


def test_divergence_lookback_respected() -> None:
    # ancient divergence shouldn't count
    closes = _s([100, 90, 110, 115, 112])  # recent pivot is a high, earlier is a low
    cvds = _s([-50, -40, 100, 120, 115])
    # restricted to last 3 points: price hh+, cvd hh+ → none
    assert price_cvd_divergence(closes, cvds, lookback=3) == "none"
