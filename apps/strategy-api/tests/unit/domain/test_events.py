from decimal import Decimal

import pytest

from strategy_api.domain.events import DepthEvent, Snapshot
from strategy_api.domain.types import Side


class TestDepthEvent:
    def test_construction(self) -> None:
        e = DepthEvent(
            timestamp_ns=1_000_000_000,
            symbol="BTCUSDT",
            update_id=42,
            side=Side.BID,
            price=Decimal("100.00"),
            quantity=Decimal("2.5"),
        )
        assert e.update_id == 42
        assert e.side == Side.BID

    def test_is_frozen(self) -> None:
        e = DepthEvent(
            timestamp_ns=0,
            symbol="X",
            update_id=1,
            side=Side.ASK,
            price=Decimal("1"),
            quantity=Decimal("1"),
        )
        with pytest.raises(AttributeError):
            e.update_id = 99  # type: ignore[misc]


class TestSnapshot:
    def test_construction(self) -> None:
        s = Snapshot(
            timestamp_ns=1,
            symbol="BTCUSDT",
            last_update_id=100,
            bids=[(Decimal("100"), Decimal("1"))],
            asks=[(Decimal("101"), Decimal("1"))],
        )
        assert s.last_update_id == 100
        assert s.bids == [(Decimal("100"), Decimal("1"))]
