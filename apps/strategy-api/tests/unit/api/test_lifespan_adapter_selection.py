"""Unit tests for lifespan adapter selection via EXCHANGE env var.

Tests the pure factory function (build_adapter) so we don't need to spin
up the full FastAPI lifespan for each case.
"""

from __future__ import annotations

import pytest

from strategy_api.adapters.binance_trade_adapter import BinanceTradeAdapter
from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.api.main import build_adapter


def test_exchange_binance_returns_binance_adapter() -> None:
    env = {"EXCHANGE": "binance"}
    adapter, rest = build_adapter(env, symbol="BTCUSDT")
    assert isinstance(adapter, BinanceTradeAdapter)
    assert rest is not None


def test_exchange_synthetic_returns_synthetic_generator() -> None:
    env = {"EXCHANGE": "synthetic"}
    adapter, rest = build_adapter(env, symbol="BTCUSDT")
    assert isinstance(adapter, SyntheticTradeGenerator)
    assert rest is None


def test_exchange_unset_defaults_to_binance() -> None:
    env: dict[str, str] = {}
    adapter, rest = build_adapter(env, symbol="BTCUSDT")
    assert isinstance(adapter, BinanceTradeAdapter)
    assert rest is not None


def test_exchange_invalid_raises() -> None:
    env = {"EXCHANGE": "coinbase"}
    with pytest.raises(ValueError, match="Unknown EXCHANGE"):
        build_adapter(env, symbol="BTCUSDT")
