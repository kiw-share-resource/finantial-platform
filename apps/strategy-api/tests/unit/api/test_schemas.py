"""Unit tests for FPCandleOut / FPLevelOut Pydantic serialization."""

import json
from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.api.routes.schemas import FPCandleOut, FPLevelOut
from strategy_api.domain.candles import FPCandle, FPLevel


class TestFPLevelOut:
    def test_from_domain_copies_fields(self) -> None:
        lvl = FPLevel(price=Decimal("65000"), buy_vol=Decimal("1.5"), sell_vol=Decimal("0.7"))
        out = FPLevelOut.from_domain(lvl)
        assert out.price == Decimal("65000")
        assert out.buy_vol == Decimal("1.5")
        assert out.sell_vol == Decimal("0.7")

    def test_serializes_decimals_as_strings(self) -> None:
        lvl = FPLevel(price=Decimal("65000"), buy_vol=Decimal("1.5"), sell_vol=Decimal("0.7"))
        out = FPLevelOut.from_domain(lvl)
        data = json.loads(out.model_dump_json())
        assert data == {"price": "65000", "buy_vol": "1.5", "sell_vol": "0.7", "buy_count": 0, "sell_count": 0}


class TestFPCandleOut:
    def test_from_domain_copies_all_fields(self) -> None:
        open_time = datetime(2024, 1, 1, 0, 0, tzinfo=UTC)
        close_time = datetime(2024, 1, 1, 0, 1, tzinfo=UTC)
        lvl = FPLevel(price=Decimal("65000"), buy_vol=Decimal("1"), sell_vol=Decimal("0"))
        candle = FPCandle(
            open_time=open_time,
            close_time=close_time,
            open=Decimal("65000"),
            high=Decimal("65050"),
            low=Decimal("64950"),
            close=Decimal("65010"),
            total_volume=Decimal("1"),
            delta=Decimal("1"),
            levels=[lvl],
            is_closed=True,
        )
        out = FPCandleOut.from_domain(candle)
        data = json.loads(out.model_dump_json())
        assert data["open_time"] == "2024-01-01T00:00:00Z"
        assert data["close_time"] == "2024-01-01T00:01:00Z"
        assert data["open"] == "65000"
        assert data["high"] == "65050"
        assert data["total_volume"] == "1"
        assert data["delta"] == "1"
        assert data["is_closed"] is True
        assert data["levels"] == [{"price": "65000", "buy_vol": "1", "sell_vol": "0", "buy_count": 0, "sell_count": 0}]
