"""Unit tests for BacktestRunner — pure run() over a candle iterable."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from strategy_api.application.backtest_runner import BacktestResult, BacktestRunner
from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.strategies.divergence_v1 import DivergenceV1


def _bar(i: int, close: str, *, levels: list[FPLevel] | None = None) -> FPCandle:
    t = datetime(2026, 4, 18, tzinfo=UTC) + timedelta(minutes=i)
    return FPCandle(
        open_time=t,
        close_time=t + timedelta(minutes=1),
        open=Decimal(close),
        high=Decimal(close),
        low=Decimal(close),
        close=Decimal(close),
        total_volume=Decimal("10"),
        delta=Decimal("0"),
        levels=levels or [],
        is_closed=True,
    )


def test_empty_candle_stream_returns_initial_equity() -> None:
    runner = BacktestRunner(
        strategy=DivergenceV1(starting_capital=Decimal("10000")),
        starting_capital=Decimal("10000"),
    )
    result: BacktestResult = runner.run(candles=[])
    assert result.final_equity == Decimal("10000")
    assert result.trades == ()
    assert result.equity_points == ()


def test_flat_strategy_produces_no_trades() -> None:
    class _FlatOnly:
        key = "flat"

        def on_bar(self, bar, features, position):  # type: ignore[no-untyped-def]
            from strategy_api.domain.strategies import Signal
            return Signal(target="flat", size=Decimal("0"))

    runner = BacktestRunner(strategy=_FlatOnly(), starting_capital=Decimal("10000"))
    bars = [_bar(i, "65000") for i in range(10)]
    result = runner.run(candles=bars)
    assert result.trades == ()
    assert len(result.equity_points) == 10
    assert all(p.equity == Decimal("10000") for p in result.equity_points)


def test_round_trip_long_matches_hand_calculated_pnl() -> None:
    """A strategy that goes long on bar 0 and flat on bar 2 inside a 3-bar rally."""

    class _FixedScript:
        key = "script"

        def __init__(self) -> None:
            self.i = 0

        def on_bar(self, bar, features, position):  # type: ignore[no-untyped-def]
            from strategy_api.domain.strategies import Signal
            i = self.i
            self.i += 1
            if i == 0:
                return Signal(target="long", size=Decimal("0.1"))
            if i == 2:
                return Signal(target="flat", size=Decimal("0"))
            return Signal(target=position.side, size=position.size)

    runner = BacktestRunner(strategy=_FixedScript(), starting_capital=Decimal("10000"))
    bars = [_bar(0, "65000"), _bar(1, "65100"), _bar(2, "65200"), _bar(3, "65300")]
    result = runner.run(candles=bars)

    # Entry fill at bar 1 open = 65100. Exit fill at bar 3 open = 65300.
    # Gross PnL = (65300 - 65100) * 0.1 = 20
    # Fees = 65100 * 0.1 * 0.0005 + 65300 * 0.1 * 0.0005 = 3.255 + 3.265 = 6.52
    # Net PnL = 20 - 6.52 = 13.48
    assert len(result.trades) == 1
    tr = result.trades[0]
    assert tr.side == "long"
    assert tr.entry_price == Decimal("65100")
    assert tr.exit_price == Decimal("65300")
    assert tr.pnl == Decimal("20") - Decimal("6.52")
    assert result.final_equity == Decimal("10000") + tr.pnl


def test_trades_carry_entry_and_exit_snapshots() -> None:
    from decimal import Decimal
    from datetime import UTC, datetime, timedelta

    from strategy_api.application.backtest_runner import BacktestRunner
    from strategy_api.domain.candles import FPCandle
    from strategy_api.domain.strategies import Signal
    from strategy_api.domain.features import FeatureParams

    def _bar(i: int, close: str) -> FPCandle:
        t = datetime(2026, 4, 18, tzinfo=UTC) + timedelta(minutes=i)
        return FPCandle(
            open_time=t, close_time=t + timedelta(minutes=1),
            open=Decimal(close), high=Decimal(close), low=Decimal(close),
            close=Decimal(close), total_volume=Decimal("10"), delta=Decimal("0"),
            levels=[], is_closed=True,
        )

    class _FixedScript:
        key = "script"

        def __init__(self) -> None:
            self.i = 0

        def on_bar(self, bar, features, position):  # type: ignore[no-untyped-def]
            i = self.i
            self.i += 1
            if i == 0:
                return Signal(target="long", size=Decimal("0.1"))
            if i == 2:
                return Signal(target="flat", size=Decimal("0"))
            return Signal(target=position.side, size=position.size)

    runner = BacktestRunner(
        strategy=_FixedScript(),
        starting_capital=Decimal("10000"),
        feature_params=FeatureParams(),
    )
    bars = [_bar(0, "100"), _bar(1, "101"), _bar(2, "102"), _bar(3, "103")]
    result = runner.run(candles=bars)

    assert len(result.trades) == 1
    t = result.trades[0]
    assert t.entry_snapshot is not None
    assert "current" in t.entry_snapshot
    assert t.exit_snapshot is not None
    assert "current" in t.exit_snapshot
