"""Unit tests for divergence_v1 strategy."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureSnapshot
from strategy_api.domain.strategies import Position, Signal
from strategy_api.domain.strategies.divergence_v1 import DivergenceV1


def _bar(ts_s: int, close_px: str = "65000") -> FPCandle:
    t = datetime.fromtimestamp(ts_s, tz=UTC)
    return FPCandle(
        open_time=t,
        close_time=t,
        open=Decimal(close_px),
        high=Decimal(close_px),
        low=Decimal(close_px),
        close=Decimal(close_px),
        total_volume=Decimal("10"),
        delta=Decimal("0"),
        levels=[],
        is_closed=True,
    )


def _features(divergence: str = "none") -> FeatureSnapshot:
    from strategy_api.domain.features import FeatureSnapshot as FS
    return FS(
        delta_trade=Decimal("0"),
        cvd=Decimal("0"),
        delta_bar=Decimal("0"),
        poc_bar=None,
        value_area_bar=None,
        stacked_imb_len_bar=0,
        cvd_slope_n=Decimal("0"),
        divergence=divergence,  # type: ignore[arg-type]
        history={},
    )


def test_key_is_stable() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    assert s.key == "divergence_v1"


def test_enters_long_on_bullish_divergence_when_flat() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    sig = s.on_bar(_bar(1, "65000"), _features("bullish"), Position.flat())
    assert sig.target == "long"
    assert sig.size == Decimal("10000") / Decimal("65000")


def test_enters_short_on_bearish_divergence_when_flat() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    sig = s.on_bar(_bar(1, "65000"), _features("bearish"), Position.flat())
    assert sig.target == "short"


def test_holds_when_in_position_and_no_opposite_signal() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    pos = Position(side="long", size=Decimal("0.15"), entry_price=Decimal("65000"),
                   entry_time=datetime.fromtimestamp(0, tz=UTC))
    sig = s.on_bar(_bar(1), _features("none"), pos)
    assert sig.target == "long"


def test_flips_flat_on_opposite_divergence() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    pos = Position(side="long", size=Decimal("0.15"), entry_price=Decimal("65000"),
                   entry_time=datetime.fromtimestamp(0, tz=UTC))
    sig = s.on_bar(_bar(1), _features("bearish"), pos)
    assert sig.target == "flat"


def test_exits_after_max_holding_bars() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    entry = datetime.fromtimestamp(0, tz=UTC)
    later = datetime.fromtimestamp(30 * 60, tz=UTC)
    pos = Position(side="long", size=Decimal("0.15"), entry_price=Decimal("65000"),
                   entry_time=entry)
    bar = _bar(30 * 60)
    assert bar.close_time == later
    sig = s.on_bar(bar, _features("none"), pos)
    assert sig.target == "flat"
