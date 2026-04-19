"""Unit tests for volume-profile features: PoC, Value Area, Stacked Imbalance."""

from __future__ import annotations

from decimal import Decimal

from strategy_api.domain.candles import FPLevel
from strategy_api.domain.features.profile import poc, stacked_imbalance_len, value_area


def _lv(price: str, buy: str, sell: str) -> FPLevel:
    return FPLevel(price=Decimal(price), buy_vol=Decimal(buy), sell_vol=Decimal(sell))


# ----- poc -----

def test_poc_returns_price_with_max_total_volume() -> None:
    levels = [_lv("100", "1", "2"), _lv("101", "3", "5"), _lv("102", "1", "0")]
    # totals: 3, 8, 1 → PoC = 101
    assert poc(levels) == Decimal("101")


def test_poc_empty_returns_none() -> None:
    assert poc([]) is None


def test_poc_ties_return_lowest_price() -> None:
    # stable tie-break: first-seen wins (scan low→high here)
    levels = [_lv("100", "2", "2"), _lv("101", "2", "2")]
    assert poc(levels) == Decimal("100")


# ----- value_area -----

def test_value_area_single_level() -> None:
    levels = [_lv("100", "5", "5")]  # 10 total, PoC=100
    assert value_area(levels, Decimal("0.7")) == (Decimal("100"), Decimal("100"))


def test_value_area_70_percent_contiguous() -> None:
    # Levels 100..104, volumes 1, 8, 1, 1, 1 → total 12, 70% = 8.4
    # PoC=101. Expand outward taking the larger neighbor each step.
    # 101 (8)  →  cumulative 8 (< 8.4)  →  neighbors: 100 (1), 102 (1) → tie, go down
    # 100..101 (9) ≥ 8.4 → VAL=100, VAH=101
    levels = [_lv("100", "1", "0"), _lv("101", "4", "4"), _lv("102", "1", "0"),
              _lv("103", "1", "0"), _lv("104", "1", "0")]
    assert value_area(levels, Decimal("0.7")) == (Decimal("100"), Decimal("101"))


def test_value_area_empty_returns_none() -> None:
    assert value_area([], Decimal("0.7")) is None


def test_value_area_coverage_100_returns_full_range() -> None:
    levels = [_lv("100", "1", "0"), _lv("101", "2", "0"), _lv("102", "1", "0")]
    assert value_area(levels, Decimal("1.0")) == (Decimal("100"), Decimal("102"))


def test_value_area_val_le_poc_le_vah() -> None:
    levels = [_lv("100", "1", "1"), _lv("101", "5", "5"), _lv("102", "1", "1"),
              _lv("103", "3", "3")]
    va = value_area(levels, Decimal("0.7"))
    assert va is not None
    val, vah = va
    assert val <= poc(levels) <= vah  # type: ignore[operator]


# ----- stacked_imbalance_len -----

def test_stacked_imbalance_len_detects_run_of_three() -> None:
    # ask_vol = buy_vol (aggressors lifted ask).
    # Stacked ask-dominant imbalance: 3+ consecutive levels with buy_vol >= 3× sell_vol.
    levels = [
        _lv("100", "5", "1"),   # 5× — ask dominant
        _lv("101", "6", "1"),   # 6×
        _lv("102", "7", "1"),   # 7×
        _lv("103", "1", "5"),   # not ask-dominant; run ends
    ]
    assert stacked_imbalance_len(levels, min_ratio=Decimal("3")) == 3


def test_stacked_imbalance_len_bid_side_run() -> None:
    # Mirror: bid-dominant stacked imbalance also counts (take max of the two sides).
    levels = [
        _lv("100", "1", "5"),
        _lv("101", "1", "6"),
        _lv("102", "1", "7"),
        _lv("103", "1", "8"),
    ]
    assert stacked_imbalance_len(levels, min_ratio=Decimal("3")) == 4


def test_stacked_imbalance_len_returns_longest_run() -> None:
    levels = [
        _lv("100", "5", "1"),  # ask 5×
        _lv("101", "6", "1"),  # ask 6×
        _lv("102", "1", "1"),  # neutral — break
        _lv("103", "5", "1"),  # ask 5×
        _lv("104", "6", "1"),  # ask 6×
        _lv("105", "7", "1"),  # ask 7× → run of 3
    ]
    assert stacked_imbalance_len(levels, min_ratio=Decimal("3")) == 3


def test_stacked_imbalance_len_no_stack_returns_zero() -> None:
    levels = [_lv("100", "2", "1"), _lv("101", "1", "2")]
    assert stacked_imbalance_len(levels, min_ratio=Decimal("3")) == 0


def test_stacked_imbalance_len_empty_returns_zero() -> None:
    assert stacked_imbalance_len([], min_ratio=Decimal("3")) == 0
