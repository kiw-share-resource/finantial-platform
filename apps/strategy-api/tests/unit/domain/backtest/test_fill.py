"""Unit tests for next_bar_open_fill."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.domain.backtest.fill import FEE_BPS, Fill, next_bar_open_fill
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.strategies import Position, Signal


def _bar(ts_s: int, open_px: str) -> FPCandle:
    t = datetime.fromtimestamp(ts_s, tz=UTC)
    return FPCandle(
        open_time=t, close_time=t, open=Decimal(open_px), high=Decimal(open_px),
        low=Decimal(open_px), close=Decimal(open_px), total_volume=Decimal("10"),
        delta=Decimal("0"), levels=[], is_closed=True,
    )


def test_fee_bps_is_5() -> None:
    assert FEE_BPS == Decimal("0.0005")


def test_flat_to_long_opens_position_at_next_bar_open() -> None:
    sig = Signal(target="long", size=Decimal("0.1"))
    next_bar = _bar(60, "65050")
    fill = next_bar_open_fill(signal=sig, position=Position.flat(), next_bar=next_bar)
    assert fill is not None
    assert fill.side == "long"
    assert fill.size == Decimal("0.1")
    assert fill.price == Decimal("65050")
    assert fill.fees == Decimal("65050") * Decimal("0.1") * Decimal("0.0005")


def test_flat_signal_on_flat_position_is_noop() -> None:
    sig = Signal(target="flat", size=Decimal("0"))
    fill = next_bar_open_fill(signal=sig, position=Position.flat(), next_bar=_bar(60, "65050"))
    assert fill is None


def test_close_long_fills_at_next_open() -> None:
    sig = Signal(target="flat", size=Decimal("0"))
    pos = Position(side="long", size=Decimal("0.1"), entry_price=Decimal("65000"),
                   entry_time=datetime.fromtimestamp(0, tz=UTC))
    fill = next_bar_open_fill(signal=sig, position=pos, next_bar=_bar(60, "65100"))
    assert fill is not None
    assert fill.side == "close_long"
    assert fill.size == Decimal("0.1")
    assert fill.price == Decimal("65100")


def test_flip_long_to_short_returns_two_fills() -> None:
    sig = Signal(target="short", size=Decimal("0.2"))
    pos = Position(side="long", size=Decimal("0.1"), entry_price=Decimal("65000"),
                   entry_time=datetime.fromtimestamp(0, tz=UTC))
    result = next_bar_open_fill(signal=sig, position=pos, next_bar=_bar(60, "65100"))
    assert isinstance(result, list)
    assert result[0].side == "close_long"
    assert result[0].size == Decimal("0.1")
    assert result[1].side == "short"
    assert result[1].size == Decimal("0.2")


def test_holding_same_side_is_noop() -> None:
    sig = Signal(target="long", size=Decimal("0.1"))
    pos = Position(side="long", size=Decimal("0.1"), entry_price=Decimal("65000"),
                   entry_time=datetime.fromtimestamp(0, tz=UTC))
    fill = next_bar_open_fill(signal=sig, position=pos, next_bar=_bar(60, "65100"))
    assert fill is None


def test_no_next_bar_returns_none() -> None:
    sig = Signal(target="long", size=Decimal("0.1"))
    fill = next_bar_open_fill(signal=sig, position=Position.flat(), next_bar=None)
    assert fill is None
