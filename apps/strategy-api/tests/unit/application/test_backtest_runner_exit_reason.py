"""Runner threads exit_reason into the final TradeRecord and flushes leftovers."""

from datetime import datetime, timedelta, UTC
from decimal import Decimal

from strategy_api.application.backtest_runner import BacktestRunner
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.strategies.base import Signal, Position


class _AlwaysFlat:
    key = "flat"
    def on_bar(self, bar, features, position):
        return Signal(target="flat", size=Decimal("0"))


class _OneShotLong:
    """Enter long on bar 0, hold forever (runner must flush at end)."""
    key = "oneshot"
    def __init__(self, cap):
        self.cap = cap
        self._fired = False
    def on_bar(self, bar, features, position):
        if not self._fired and position.side == "flat":
            self._fired = True
            return Signal(target="long", size=self.cap / bar.close)
        return Signal(target=position.side, size=position.size)


class _OneShotShort:
    """Enter short on bar 0, hold forever (runner must flush at end)."""
    key = "oneshot_short"
    def __init__(self, cap):
        self.cap = cap
        self._fired = False
    def on_bar(self, bar, features, position):
        if not self._fired and position.side == "flat":
            self._fired = True
            return Signal(target="short", size=self.cap / bar.close)
        return Signal(target=position.side, size=position.size)


class _LongThenOppositeSignal:
    """Enter long on bar 0, hold on bar 1, then exit on bar 2 with exit_reason='opposite_signal'."""
    key = "long_then_opposite"
    def __init__(self, cap):
        self.cap = cap
        self._bar_count = 0
    def on_bar(self, bar, features, position):
        count = self._bar_count
        self._bar_count += 1
        if count == 0:
            return Signal(target="long", size=self.cap / bar.close)
        if count == 1:
            return Signal(target=position.side, size=position.size)
        if count == 2:
            return Signal(target="flat", size=Decimal("0"), exit_reason="opposite_signal")
        return Signal(target="flat", size=Decimal("0"))


def _bar(close: str, t: datetime) -> FPCandle:
    return FPCandle(
        open_time=t - timedelta(minutes=1), close_time=t,
        open=Decimal(close), high=Decimal(close), low=Decimal(close), close=Decimal(close),
        total_volume=Decimal("0"), delta=Decimal("0"), levels=(), is_closed=True,
    )


def test_leftover_position_closes_as_end_of_window():
    t0 = datetime(2026, 1, 1, tzinfo=UTC)
    candles = [_bar("100", t0 + timedelta(minutes=i)) for i in range(1, 6)]
    runner = BacktestRunner(strategy=_OneShotLong(Decimal("10000")), starting_capital=Decimal("10000"))
    result = runner.run(candles=candles)
    assert len(result.trades) == 1
    assert result.trades[0].exit_reason == "end_of_window"


def test_short_leftover_position_closes_as_end_of_window():
    t0 = datetime(2026, 1, 1, tzinfo=UTC)
    candles = [_bar("100", t0 + timedelta(minutes=i)) for i in range(1, 6)]
    runner = BacktestRunner(strategy=_OneShotShort(Decimal("10000")), starting_capital=Decimal("10000"))
    result = runner.run(candles=candles)
    assert len(result.trades) == 1
    assert result.trades[0].exit_reason == "end_of_window"
    assert result.trades[0].side == "short"


def test_exit_reason_threaded_from_signal_to_trade_record():
    """Exit signal's exit_reason survives the signal→fill→trade pipeline."""
    t0 = datetime(2026, 1, 1, tzinfo=UTC)
    candles = [_bar("100", t0 + timedelta(minutes=i)) for i in range(1, 6)]
    runner = BacktestRunner(strategy=_LongThenOppositeSignal(Decimal("10000")), starting_capital=Decimal("10000"))
    result = runner.run(candles=candles)
    assert len(result.trades) == 1
    assert result.trades[0].exit_reason == "opposite_signal"
