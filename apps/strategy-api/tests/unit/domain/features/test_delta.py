"""Unit tests for delta / CVD pure functions."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

import pytest
from hypothesis import given
from hypothesis import strategies as st

from strategy_api.domain.candles import FPLevel
from strategy_api.domain.events import TradeEvent
from strategy_api.domain.features.delta import cvd, delta_bar, delta_trade


def _mk_trade(ts_ns: int, price: str, qty: str, *, is_buyer_maker: bool) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=ts_ns,
        symbol="BTCUSDT",
        trade_id=ts_ns,
        price=Decimal(price),
        quantity=Decimal(qty),
        is_buyer_maker=is_buyer_maker,
    )


def _mk_level(price: str, buy_vol: str, sell_vol: str) -> FPLevel:
    return FPLevel(price=Decimal(price), buy_vol=Decimal(buy_vol), sell_vol=Decimal(sell_vol))


# ----- delta_trade -----

def test_delta_trade_buyer_aggressor_positive() -> None:
    # is_buyer_maker=False means the BUYER took liquidity = buyer-initiated = +qty
    t = _mk_trade(1, "65000", "1.5", is_buyer_maker=False)
    assert delta_trade(t) == Decimal("1.5")


def test_delta_trade_seller_aggressor_negative() -> None:
    t = _mk_trade(1, "65000", "1.5", is_buyer_maker=True)
    assert delta_trade(t) == Decimal("-1.5")


# ----- cvd -----

def test_cvd_empty_returns_zero() -> None:
    assert cvd([]) == Decimal("0")


def test_cvd_sums_signed_sizes() -> None:
    trades = [
        _mk_trade(1, "65000", "1", is_buyer_maker=False),  # +1
        _mk_trade(2, "65010", "2", is_buyer_maker=False),  # +2
        _mk_trade(3, "65020", "1", is_buyer_maker=True),   # -1
    ]
    assert cvd(trades) == Decimal("2")


def test_cvd_since_ns_filters_older_trades() -> None:
    trades = [
        _mk_trade(100, "65000", "5", is_buyer_maker=False),  # excluded
        _mk_trade(200, "65010", "1", is_buyer_maker=False),  # +1
        _mk_trade(300, "65020", "2", is_buyer_maker=True),   # -2
    ]
    assert cvd(trades, since_ns=150) == Decimal("-1")


@given(st.lists(st.tuples(st.decimals(min_value=1, max_value=100, places=2), st.booleans()), min_size=0, max_size=50))
def test_cvd_antisymmetric_under_sign_flip(pairs: list) -> None:
    trades = [_mk_trade(i, "100", str(q), is_buyer_maker=m) for i, (q, m) in enumerate(pairs)]
    flipped = [_mk_trade(i, "100", str(q), is_buyer_maker=not m) for i, (q, m) in enumerate(pairs)]
    assert cvd(trades) == -cvd(flipped)


# ----- delta_bar -----

def test_delta_bar_sums_buy_minus_sell_across_levels() -> None:
    levels = [
        _mk_level("100", "3", "1"),   # +2
        _mk_level("101", "1", "4"),   # -3
        _mk_level("102", "5", "0"),   # +5
    ]
    assert delta_bar(levels) == Decimal("4")


def test_delta_bar_empty_levels_zero() -> None:
    assert delta_bar([]) == Decimal("0")
