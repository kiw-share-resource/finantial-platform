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


def test_feature_current_out_round_trip() -> None:
    from strategy_api.api.routes.schemas import FeatureCurrentOut
    from strategy_api.domain.features import FeatureSnapshot

    snap = FeatureSnapshot(
        delta_trade=Decimal("0.5"),
        cvd=Decimal("1823.4"),
        delta_bar=Decimal("42"),
        poc_bar=Decimal("65020"),
        value_area_bar=(Decimal("64940"), Decimal("65080")),
        stacked_imb_len_bar=3,
        cvd_slope_n=Decimal("12.4"),
        divergence="none",
    )
    out = FeatureCurrentOut.from_domain(snap)
    dumped = out.model_dump(mode="json")
    assert dumped["delta_trade"] == "0.5"
    assert dumped["cvd"] == "1823.4"
    assert dumped["poc_bar"] == "65020"
    assert dumped["value_area_bar"] == ["64940", "65080"]
    assert dumped["stacked_imb_len_bar"] == 3
    assert dumped["divergence"] == "none"


def test_feature_snapshot_out_includes_history() -> None:
    from strategy_api.api.routes.schemas import FeatureSnapshotOut
    from strategy_api.domain.features import FeatureSnapshot

    snap = FeatureSnapshot(
        delta_trade=Decimal("0"),
        cvd=Decimal("0"),
        delta_bar=Decimal("0"),
        poc_bar=None,
        value_area_bar=None,
        stacked_imb_len_bar=0,
        cvd_slope_n=Decimal("0"),
        divergence="none",
        history={"cvd": [Decimal("1.0"), Decimal("2.0"), Decimal("3.5")]},
    )
    out = FeatureSnapshotOut.from_domain(snap)
    dumped = out.model_dump(mode="json")
    assert dumped["current"]["cvd"] == "0"
    assert dumped["history"]["cvd"] == ["1.0", "2.0", "3.5"]
