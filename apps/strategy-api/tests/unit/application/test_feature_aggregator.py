"""Unit tests for FeatureAggregator orchestration."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.application.feature_aggregator import FeatureAggregator
from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.events import TradeEvent
from strategy_api.domain.features import HISTORY_LENGTH


def _trade(ts_ns: int, qty: str, *, is_buyer_maker: bool) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=ts_ns,
        symbol="BTCUSDT",
        trade_id=ts_ns,
        price=Decimal("65000"),
        quantity=Decimal(qty),
        is_buyer_maker=is_buyer_maker,
    )


def _candle(close_px: str, levels: list[tuple[str, str, str]]) -> FPCandle:
    fpls = [FPLevel(price=Decimal(p), buy_vol=Decimal(b), sell_vol=Decimal(s)) for p, b, s in levels]
    total = sum((Decimal(b) + Decimal(s) for _, b, s in levels), Decimal("0"))
    delta = sum((Decimal(b) - Decimal(s) for _, b, s in levels), Decimal("0"))
    return FPCandle(
        open_time=datetime(2026, 4, 19, 10, 0, tzinfo=UTC),
        close_time=datetime(2026, 4, 19, 10, 1, tzinfo=UTC),
        open=Decimal(close_px),
        high=Decimal(close_px),
        low=Decimal(close_px),
        close=Decimal(close_px),
        total_volume=total,
        delta=delta,
        levels=fpls,
        is_closed=True,
    )


def test_initial_snapshot_is_zeroed() -> None:
    agg = FeatureAggregator()
    snap = agg.snapshot()
    assert snap.delta_trade == Decimal("0")
    assert snap.cvd == Decimal("0")
    assert snap.delta_bar == Decimal("0")
    assert snap.poc_bar is None
    assert snap.value_area_bar is None
    assert snap.stacked_imb_len_bar == 0
    assert snap.cvd_slope_n == Decimal("0")
    assert snap.divergence == "none"


def test_on_trade_updates_delta_trade_and_cvd() -> None:
    agg = FeatureAggregator()
    agg.on_trade(_trade(1, "1.5", is_buyer_maker=False))   # +1.5
    agg.on_trade(_trade(2, "0.5", is_buyer_maker=True))    # -0.5
    snap = agg.snapshot()
    assert snap.delta_trade == Decimal("-0.5")
    assert snap.cvd == Decimal("1.0")


def test_on_close_updates_bar_features_and_history() -> None:
    agg = FeatureAggregator()
    candle = _candle("65000", [("64990", "5", "1"), ("65000", "6", "1"), ("65010", "1", "5")])
    agg.on_close(candle)
    snap = agg.snapshot()
    assert snap.delta_bar == Decimal("5")  # (5-1)+(6-1)+(1-5) = 5
    assert snap.poc_bar in (Decimal("64990"), Decimal("65000"))
    assert snap.stacked_imb_len_bar >= 2
    assert len(snap.history["delta_bar"]) == 1
    assert len(snap.history["cvd"]) == 1


def test_history_caps_at_history_length() -> None:
    agg = FeatureAggregator()
    for _ in range(HISTORY_LENGTH + 10):
        agg.on_close(_candle("65000", [("65000", "1", "0")]))
    snap = agg.snapshot()
    assert len(snap.history["delta_bar"]) == HISTORY_LENGTH
    assert len(snap.history["cvd"]) == HISTORY_LENGTH


def test_cvd_slope_derived_from_history() -> None:
    agg = FeatureAggregator()
    # Every bar delta = +1, so CVD history = 1, 2, 3, ... slope tends to 1.
    for _ in range(25):
        agg.on_close(_candle("65000", [("65000", "1", "0")]))
    snap = agg.snapshot()
    assert snap.cvd_slope_n == Decimal("1")


def test_feature_aggregator_is_symbol_agnostic() -> None:
    # The aggregator doesn't care about symbols — CandleManager owns one per symbol.
    agg = FeatureAggregator()
    agg.on_trade(_trade(1, "1", is_buyer_maker=False))
    assert agg.snapshot().cvd == Decimal("1")


from strategy_api.domain.features import FeatureParams


def _bar_with_levels(ts_s: int, close_px: str, levels: list[FPLevel]) -> FPCandle:
    from datetime import UTC, datetime
    t = datetime.fromtimestamp(ts_s, tz=UTC)
    return FPCandle(
        open_time=t, close_time=t, open=Decimal(close_px), high=Decimal(close_px),
        low=Decimal(close_px), close=Decimal(close_px),
        total_volume=Decimal("10"), delta=Decimal("0"),
        levels=levels, is_closed=True,
    )


def test_aggregator_defaults_match_no_arg_construction() -> None:
    a = FeatureAggregator()
    b = FeatureAggregator(FeatureParams())
    bar = _bar_with_levels(60, "65000", [
        FPLevel(price=Decimal("65000"), buy_vol=Decimal("3"), sell_vol=Decimal("1")),
    ])
    a.on_close(bar)
    b.on_close(bar)
    assert a.snapshot().cvd == b.snapshot().cvd
    assert a.snapshot().stacked_imb_len_bar == b.snapshot().stacked_imb_len_bar


def test_stacked_min_ratio_param_changes_output() -> None:
    levels = [
        FPLevel(price=Decimal("100"), buy_vol=Decimal("4"), sell_vol=Decimal("1")),
        FPLevel(price=Decimal("101"), buy_vol=Decimal("4"), sell_vol=Decimal("1")),
        FPLevel(price=Decimal("102"), buy_vol=Decimal("4"), sell_vol=Decimal("1")),
    ]
    bar = _bar_with_levels(60, "101", levels)

    a = FeatureAggregator(FeatureParams(stacked_min_ratio=Decimal("3")))
    a.on_close(bar)
    assert a.snapshot().stacked_imb_len_bar == 3

    b = FeatureAggregator(FeatureParams(stacked_min_ratio=Decimal("5")))
    b.on_close(bar)
    assert b.snapshot().stacked_imb_len_bar == 0


def test_value_area_coverage_param_changes_output() -> None:
    # Volumes 1, 8, 1 at prices 100, 101, 102. Total 10.
    # coverage=0.7 → 7 → take 101 alone (8 ≥ 7) → VA=[101, 101].
    # coverage=1.0 → 10 → take all three → VA=[100, 102].
    levels = [
        FPLevel(price=Decimal("100"), buy_vol=Decimal("1"), sell_vol=Decimal("0")),
        FPLevel(price=Decimal("101"), buy_vol=Decimal("8"), sell_vol=Decimal("0")),
        FPLevel(price=Decimal("102"), buy_vol=Decimal("1"), sell_vol=Decimal("0")),
    ]
    bar = _bar_with_levels(60, "101", levels)

    a = FeatureAggregator(FeatureParams(value_area_coverage=Decimal("0.7")))
    a.on_close(bar)
    assert a.snapshot().value_area_bar == (Decimal("101"), Decimal("101"))

    b = FeatureAggregator(FeatureParams(value_area_coverage=Decimal("1.0")))
    b.on_close(bar)
    assert b.snapshot().value_area_bar == (Decimal("100"), Decimal("102"))
