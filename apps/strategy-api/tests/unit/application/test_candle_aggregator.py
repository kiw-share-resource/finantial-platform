"""Unit tests for candle_aggregator.aggregate (pure function)."""

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.application.candle_aggregator import aggregate
from strategy_api.domain.events import TradeEvent


def _trade(
    price: str, quantity: str, is_buyer_maker: bool, ts_ns: int = 0, trade_id: int = 1
) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=ts_ns,
        symbol="BTCUSDT",
        trade_id=trade_id,
        price=Decimal(price),
        quantity=Decimal(quantity),
        is_buyer_maker=is_buyer_maker,
    )


class TestAggregate:
    def test_empty_trades_returns_zero_volume_candle_with_last_known_price(self) -> None:
        open_time = datetime(2024, 1, 1, tzinfo=UTC)
        close_time = datetime(2024, 1, 1, 0, 1, tzinfo=UTC)
        candle = aggregate(
            trades=[],
            open_time=open_time,
            close_time=close_time,
            last_known_price=Decimal("65000"),
        )
        assert candle.total_volume == Decimal("0")
        assert candle.open == candle.high == candle.low == candle.close == Decimal("65000")
        assert candle.delta == Decimal("0")
        assert candle.levels == []
        assert candle.is_closed is True

    def test_single_buy_trade_produces_one_level_with_buy_vol(self) -> None:
        open_time = datetime(2024, 1, 1, tzinfo=UTC)
        close_time = datetime(2024, 1, 1, 0, 1, tzinfo=UTC)
        trade = _trade("65005", "1.0", is_buyer_maker=False)  # aggressor bought
        candle = aggregate([trade], open_time, close_time)
        assert candle.open == candle.close == Decimal("65005")
        assert candle.high == candle.low == Decimal("65005")
        assert candle.total_volume == Decimal("1.0")
        assert candle.delta == Decimal("1.0")
        assert len(candle.levels) == 1
        level = candle.levels[0]
        assert level.price == Decimal("65000")  # floor(65005/10)*10
        assert level.buy_vol == Decimal("1.0")
        assert level.sell_vol == Decimal("0")

    def test_single_sell_trade_populates_sell_vol_only(self) -> None:
        trade = _trade("65005", "1.0", is_buyer_maker=True)  # aggressor sold
        candle = aggregate(
            [trade],
            datetime(2024, 1, 1, tzinfo=UTC),
            datetime(2024, 1, 1, 0, 1, tzinfo=UTC),
        )
        assert candle.levels[0].sell_vol == Decimal("1.0")
        assert candle.levels[0].buy_vol == Decimal("0")
        assert candle.delta == Decimal("-1.0")

    def test_ohlcv_order_follows_trade_sequence(self) -> None:
        trades = [
            _trade("65000", "0.1", is_buyer_maker=False, trade_id=1),
            _trade("65100", "0.2", is_buyer_maker=False, trade_id=2),  # high
            _trade("64900", "0.3", is_buyer_maker=True, trade_id=3),   # low
            _trade("65050", "0.4", is_buyer_maker=False, trade_id=4),  # close
        ]
        candle = aggregate(
            trades,
            datetime(2024, 1, 1, tzinfo=UTC),
            datetime(2024, 1, 1, 0, 1, tzinfo=UTC),
        )
        assert candle.open == Decimal("65000")
        assert candle.high == Decimal("65100")
        assert candle.low == Decimal("64900")
        assert candle.close == Decimal("65050")
        assert candle.total_volume == Decimal("1.0")  # 0.1 + 0.2 + 0.3 + 0.4
        # delta = (0.1 + 0.2 + 0.4) - 0.3 = 0.4
        assert candle.delta == Decimal("0.4")

    def test_levels_bucketed_by_bucket_size_and_sorted_ascending(self) -> None:
        trades = [
            _trade("65050", "1.0", is_buyer_maker=False, trade_id=1),  # bucket 65050
            _trade("64995", "2.0", is_buyer_maker=True, trade_id=2),   # bucket 64990
            _trade("65055", "0.5", is_buyer_maker=True, trade_id=3),   # bucket 65050
        ]
        candle = aggregate(
            trades,
            datetime(2024, 1, 1, tzinfo=UTC),
            datetime(2024, 1, 1, 0, 1, tzinfo=UTC),
            bucket_size=Decimal("10"),
        )
        prices = [lvl.price for lvl in candle.levels]
        assert prices == [Decimal("64990"), Decimal("65050")]  # ascending
        bucket_65050 = next(lv for lv in candle.levels if lv.price == Decimal("65050"))
        assert bucket_65050.buy_vol == Decimal("1.0")
        assert bucket_65050.sell_vol == Decimal("0.5")

    def test_bucket_boundary_trade_goes_into_lower_bucket(self) -> None:
        # price exactly at 65000 with bucket_size=10 → floor → 65000 (this bucket)
        trade = _trade("65000", "1.0", is_buyer_maker=False)
        candle = aggregate(
            [trade],
            datetime(2024, 1, 1, tzinfo=UTC),
            datetime(2024, 1, 1, 0, 1, tzinfo=UTC),
        )
        assert candle.levels[0].price == Decimal("65000")

    def test_is_closed_true_always(self) -> None:
        candle = aggregate(
            [_trade("65000", "1.0", is_buyer_maker=False)],
            datetime(2024, 1, 1, tzinfo=UTC),
            datetime(2024, 1, 1, 0, 1, tzinfo=UTC),
        )
        assert candle.is_closed is True
