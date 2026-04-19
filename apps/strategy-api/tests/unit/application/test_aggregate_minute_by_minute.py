"""Unit tests for aggregate_minute_by_minute and upsample helpers."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.application.candle_aggregator import (
    aggregate_minute_by_minute,
    upsample,
)
from strategy_api.domain.events import TradeEvent


def _t(ts_ms: int, price: str = "100", qty: str = "1", buyer_maker: bool = False) -> TradeEvent:
    return TradeEvent(
        symbol="BTCUSDT",
        timestamp_ns=ts_ms * 1_000_000,  # ms → ns
        price=Decimal(price),
        quantity=Decimal(qty),
        is_buyer_maker=buyer_maker,
        trade_id=ts_ms,
    )


def test_empty_trades_returns_empty() -> None:
    assert aggregate_minute_by_minute([], Decimal("10")) == []


def test_groups_trades_into_minute_aligned_buckets() -> None:
    # 00:00:30 and 00:00:45 → minute 1; 00:01:10 → minute 2
    trades = [_t(30_000), _t(45_000), _t(70_000)]
    candles = aggregate_minute_by_minute(trades, Decimal("10"))
    assert len(candles) == 2
    assert candles[0].open_time == datetime(1970, 1, 1, 0, 0, tzinfo=UTC)
    assert candles[0].close_time == datetime(1970, 1, 1, 0, 1, tzinfo=UTC)
    assert candles[1].open_time == datetime(1970, 1, 1, 0, 1, tzinfo=UTC)


def test_empty_minute_between_active_ones_is_skipped() -> None:
    """Only minutes with trades produce candles — no empty fills between."""
    trades = [_t(30_000), _t(190_000)]  # minute 0 and minute 3
    candles = aggregate_minute_by_minute(trades, Decimal("10"))
    assert len(candles) == 2
    assert candles[0].open_time.minute == 0
    assert candles[1].open_time.minute == 3


def test_upsample_combines_5_one_minute_candles_into_one_5m() -> None:
    # Build five 1m candles then upsample to 5m
    trades = [_t(i * 1000 + 30_000, price=str(100 + i)) for i in range(5)]
    candles_1m = aggregate_minute_by_minute(trades, Decimal("10"))
    # That's 5 trades all in minute 0 → one candle. We need 5 different minutes.
    trades = [_t((i * 60 + 30) * 1000, price=str(100 + i)) for i in range(5)]
    candles_1m = aggregate_minute_by_minute(trades, Decimal("10"))
    assert len(candles_1m) == 5
    out = upsample(candles_1m, target_minutes=5)
    assert len(out) == 1
    c = out[0]
    assert c.open == Decimal("100")
    assert c.close == Decimal("104")
    assert c.high == Decimal("104")
    assert c.low == Decimal("100")


def test_upsample_partial_final_bucket_is_preserved() -> None:
    """6 one-minute candles at target=5 → one full 5m + one partial 1m."""
    trades = [_t((i * 60 + 30) * 1000, price=str(100 + i)) for i in range(6)]
    candles_1m = aggregate_minute_by_minute(trades, Decimal("10"))
    out = upsample(candles_1m, target_minutes=5)
    assert len(out) == 2
    assert out[0].close == Decimal("104")
    assert out[1].close == Decimal("105")


def test_upsample_target_1_is_identity() -> None:
    trades = [_t((i * 60 + 30) * 1000) for i in range(3)]
    candles_1m = aggregate_minute_by_minute(trades, Decimal("10"))
    out = upsample(candles_1m, target_minutes=1)
    assert out == candles_1m
