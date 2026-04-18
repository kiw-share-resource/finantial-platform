from decimal import Decimal

import pytest

from strategy_api.domain.types import Price, Quantity, Side


class TestSide:
    def test_bid_is_zero(self) -> None:
        assert Side.BID == 0

    def test_ask_is_one(self) -> None:
        assert Side.ASK == 1


class TestPrice:
    def test_wraps_decimal(self) -> None:
        p = Price(Decimal("100.25"))
        assert p.value == Decimal("100.25")

    def test_is_frozen(self) -> None:
        p = Price(Decimal("1"))
        with pytest.raises(AttributeError):
            p.value = Decimal("2")  # type: ignore[misc]

    def test_equality_by_value(self) -> None:
        assert Price(Decimal("1.5")) == Price(Decimal("1.5"))
        assert Price(Decimal("1.5")) != Price(Decimal("1.6"))


class TestQuantity:
    def test_wraps_decimal(self) -> None:
        q = Quantity(Decimal("5.0"))
        assert q.value == Decimal("5.0")

    def test_is_frozen(self) -> None:
        q = Quantity(Decimal("1"))
        with pytest.raises(AttributeError):
            q.value = Decimal("2")  # type: ignore[misc]
