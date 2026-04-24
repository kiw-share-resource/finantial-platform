from datetime import datetime, timedelta, UTC
from decimal import Decimal

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureSnapshot
from strategy_api.domain.strategies import Position
from strategy_api.domain.strategies.divergence_v1 import DivergenceV1


def _bar(close: str, t: datetime) -> FPCandle:
    return FPCandle(
        open_time=t - timedelta(minutes=1),
        close_time=t,
        open=Decimal(close),
        high=Decimal(close),
        low=Decimal(close),
        close=Decimal(close),
        total_volume=Decimal("0"),
        delta=Decimal("0"),
        levels=(),
        is_closed=True,
    )


def _snap(div: str) -> FeatureSnapshot:
    return FeatureSnapshot(
        delta_trade=Decimal("0"),
        cvd=Decimal("0"),
        delta_bar=Decimal("0"),
        poc_bar=None,
        value_area_bar=None,
        stacked_imb_len_bar=0,
        cvd_slope_n=Decimal("0"),
        divergence=div,
        history={},
    )


def test_opposite_signal_exit_carries_reason():
    strat = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    t = datetime(2026, 1, 1, tzinfo=UTC)
    pos = Position(side="long", size=Decimal("1"), entry_price=Decimal("100"), entry_time=t)
    signal = strat.on_bar(_bar("100", t + timedelta(minutes=5)), _snap("bearish"), pos)
    assert signal.target == "flat"
    assert signal.exit_reason == "opposite_signal"


def test_time_stop_exit_carries_reason():
    strat = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=3)
    entry_t = datetime(2026, 1, 1, tzinfo=UTC)
    pos = Position(side="long", size=Decimal("1"), entry_price=Decimal("100"), entry_time=entry_t)
    signal = strat.on_bar(_bar("100", entry_t + timedelta(minutes=5)), _snap("none"), pos)
    assert signal.target == "flat"
    assert signal.exit_reason == "time_stop"


def test_entry_signal_has_no_exit_reason():
    strat = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    t = datetime(2026, 1, 1, tzinfo=UTC)
    signal = strat.on_bar(_bar("100", t), _snap("bullish"), Position.flat())
    assert signal.target == "long"
    assert signal.exit_reason is None
