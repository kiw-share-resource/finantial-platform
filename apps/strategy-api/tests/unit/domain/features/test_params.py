"""Unit tests for FeatureParams defaults."""

from __future__ import annotations

from decimal import Decimal

from strategy_api.domain.features import FeatureParams


def test_defaults_match_existing_hardcoded_values() -> None:
    p = FeatureParams()
    assert p.slope_n == 20
    assert p.divergence_lookback == 8
    assert p.stacked_min_ratio == Decimal("3")
    assert p.value_area_coverage == Decimal("0.70")


def test_construct_with_overrides() -> None:
    p = FeatureParams(
        slope_n=10,
        divergence_lookback=4,
        stacked_min_ratio=Decimal("5"),
        value_area_coverage=Decimal("0.8"),
    )
    assert p.slope_n == 10
    assert p.divergence_lookback == 4
    assert p.stacked_min_ratio == Decimal("5")
    assert p.value_area_coverage == Decimal("0.8")


def test_frozen() -> None:
    p = FeatureParams()
    try:
        p.slope_n = 99  # type: ignore[misc]
    except Exception:
        return
    raise AssertionError("FeatureParams should be frozen")
