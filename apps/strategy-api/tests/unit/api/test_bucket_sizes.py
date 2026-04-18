"""Unit tests for resolve_bucket_sizes."""

from __future__ import annotations

from decimal import Decimal

import pytest

from strategy_api.api.bucket_sizes import (
    DEFAULT_BUCKET_SIZE,
    DEFAULT_TICK_MULTIPLIER,
    resolve_bucket_sizes,
)


def test_resolves_known_symbols_with_multiplier_100() -> None:
    tick_sizes = {"BTCUSDT": "0.10", "ETHUSDT": "0.01", "SOLUSDT": "0.0010"}
    got = resolve_bucket_sizes(
        ["BTCUSDT", "ETHUSDT", "SOLUSDT"],
        tick_sizes,
        multiplier=100,
    )
    assert got == {
        "BTCUSDT": Decimal("10.00"),
        "ETHUSDT": Decimal("1.00"),
        "SOLUSDT": Decimal("0.1000"),
    }


def test_default_multiplier_is_100() -> None:
    assert DEFAULT_TICK_MULTIPLIER == 100


def test_unknown_symbol_falls_back_to_default() -> None:
    got = resolve_bucket_sizes(["DOGEUSDT"], {"BTCUSDT": "0.10"})
    assert got == {"DOGEUSDT": DEFAULT_BUCKET_SIZE}


def test_empty_tick_map_falls_back_to_default_for_all() -> None:
    got = resolve_bucket_sizes(["BTCUSDT", "ETHUSDT"], {})
    assert got == {"BTCUSDT": DEFAULT_BUCKET_SIZE, "ETHUSDT": DEFAULT_BUCKET_SIZE}


def test_invalid_tick_size_falls_back_to_default() -> None:
    got = resolve_bucket_sizes(["BTCUSDT"], {"BTCUSDT": "not-a-number"})
    assert got == {"BTCUSDT": DEFAULT_BUCKET_SIZE}


def test_zero_or_negative_multiplier_rejected() -> None:
    with pytest.raises(ValueError):
        resolve_bucket_sizes(["BTCUSDT"], {"BTCUSDT": "0.10"}, multiplier=0)
