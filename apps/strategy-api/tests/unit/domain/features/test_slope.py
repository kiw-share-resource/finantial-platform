"""Unit tests for CVD slope."""

from __future__ import annotations

from decimal import Decimal

from strategy_api.domain.features.slope import cvd_slope


def test_cvd_slope_empty_returns_zero() -> None:
    assert cvd_slope([], n=20) == Decimal("0")


def test_cvd_slope_single_value_returns_zero() -> None:
    assert cvd_slope([Decimal("5")], n=20) == Decimal("0")


def test_cvd_slope_uses_last_n_plus_one_points() -> None:
    # n=4 means slope = (last − value 4 bars ago) / 4
    # series: 0, 10, 20, 30, 40 → (40 - 0) / 4 = 10
    series = [Decimal(str(v)) for v in (0, 10, 20, 30, 40)]
    assert cvd_slope(series, n=4) == Decimal("10")


def test_cvd_slope_when_series_shorter_than_n_uses_available_span() -> None:
    # n=20 but only 3 points: slope = (20 - 0) / (3-1) = 10
    series = [Decimal("0"), Decimal("10"), Decimal("20")]
    assert cvd_slope(series, n=20) == Decimal("10")


def test_cvd_slope_negative_when_falling() -> None:
    series = [Decimal(str(v)) for v in (100, 80, 60, 40, 20)]
    # (20 - 100) / 4 = -20
    assert cvd_slope(series, n=4) == Decimal("-20")
