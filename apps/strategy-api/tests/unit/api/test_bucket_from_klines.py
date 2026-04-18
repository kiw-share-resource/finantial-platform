"""Unit tests for compute_bucket_from_klines."""

from __future__ import annotations

from decimal import Decimal

from strategy_api.api.bucket_sizes import compute_bucket_from_klines


def _row(high: str, low: str) -> list[object]:
    # Binance kline shape: [open_ms, open, high, low, close, volume, close_ms, ...]
    return [0, "0", high, low, "0", "0", 0]


def test_empty_klines_returns_none() -> None:
    assert compute_bucket_from_klines([], Decimal("0.10")) is None


def test_zero_range_klines_returns_none() -> None:
    assert compute_bucket_from_klines([_row("10", "10")], Decimal("0.10")) is None


def test_bucket_is_avg_range_over_target_rows_rounded_to_tick() -> None:
    # Ranges 30, 40 → avg 35. target_rows=10 → 3.5. tick=0.10 → floor to 35 ticks = 3.50.
    rows = [_row("100030", "100000"), _row("100040", "100000")]
    assert compute_bucket_from_klines(rows, Decimal("0.10"), target_rows=10) == Decimal("3.50")


def test_bucket_clamped_to_one_tick_minimum() -> None:
    # avg_range 0.05, target 10 → raw 0.005, tick 0.10 → would floor to 0 ticks;
    # clamped to 1 tick = 0.10.
    rows = [_row("100.05", "100.00")]
    assert compute_bucket_from_klines(rows, Decimal("0.10"), target_rows=10) == Decimal("0.10")


def test_ignores_unparseable_rows() -> None:
    rows = [
        _row("100040", "100000"),  # range 40
        ["garbage"],                # should be skipped
        _row("100020", "100000"),  # range 20
    ]
    # avg 30, target 10 → 3.0, tick 0.10 → 30 ticks = 3.00
    assert compute_bucket_from_klines(rows, Decimal("0.10"), target_rows=10) == Decimal("3.00")
