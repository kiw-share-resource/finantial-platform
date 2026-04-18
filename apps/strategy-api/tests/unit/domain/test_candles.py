"""Unit tests for FPLevel/FPCandle dataclasses."""

from datetime import UTC, datetime
from decimal import Decimal

import pytest

from strategy_api.domain.candles import FPCandle, FPLevel


class TestFPLevel:
    def test_constructs_with_price_buy_sell_vol(self) -> None:
        level = FPLevel(
            price=Decimal("65000"),
            buy_vol=Decimal("1.5"),
            sell_vol=Decimal("0.7"),
        )
        assert level.price == Decimal("65000")
        assert level.buy_vol == Decimal("1.5")
        assert level.sell_vol == Decimal("0.7")

    def test_is_frozen(self) -> None:
        level = FPLevel(price=Decimal("1"), buy_vol=Decimal("0"), sell_vol=Decimal("0"))
        with pytest.raises(Exception):  # FrozenInstanceError in 3.12
            level.price = Decimal("2")  # type: ignore[misc]


class TestFPCandle:
    def test_constructs_with_all_fields(self) -> None:
        open_time = datetime(2024, 1, 1, 0, 0, tzinfo=UTC)
        close_time = datetime(2024, 1, 1, 0, 1, tzinfo=UTC)
        level = FPLevel(price=Decimal("65000"), buy_vol=Decimal("1"), sell_vol=Decimal("0"))
        candle = FPCandle(
            open_time=open_time,
            close_time=close_time,
            open=Decimal("65000"),
            high=Decimal("65050"),
            low=Decimal("64950"),
            close=Decimal("65010"),
            total_volume=Decimal("1"),
            delta=Decimal("1"),
            levels=[level],
            is_closed=True,
        )
        assert candle.open == Decimal("65000")
        assert candle.high == Decimal("65050")
        assert candle.levels[0] is level
        assert candle.is_closed is True
