"""Pydantic wire-format schemas for candle endpoints.

Decimals serialize as strings (preserve precision). Datetimes serialize as ISO 8601
with explicit 'Z' suffix.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer

from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.features import FeatureSnapshot

DecimalStr = Annotated[Decimal, PlainSerializer(str, return_type=str)]
ZDatetime = Annotated[
    datetime,
    PlainSerializer(
        lambda dt: dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        return_type=str,
    ),
]


class FPLevelOut(BaseModel):
    model_config = ConfigDict(frozen=True)

    price: DecimalStr
    buy_vol: DecimalStr
    sell_vol: DecimalStr
    buy_count: int
    sell_count: int

    @classmethod
    def from_domain(cls, lvl: FPLevel) -> FPLevelOut:
        return cls(
            price=lvl.price,
            buy_vol=lvl.buy_vol,
            sell_vol=lvl.sell_vol,
            buy_count=lvl.buy_count,
            sell_count=lvl.sell_count,
        )


class FPCandleOut(BaseModel):
    model_config = ConfigDict(frozen=True)

    open_time: ZDatetime
    close_time: ZDatetime
    open: DecimalStr
    high: DecimalStr
    low: DecimalStr
    close: DecimalStr
    total_volume: DecimalStr
    delta: DecimalStr
    levels: list[FPLevelOut]
    is_closed: bool

    @classmethod
    def from_domain(cls, candle: FPCandle) -> FPCandleOut:
        return cls(
            open_time=candle.open_time,
            close_time=candle.close_time,
            open=candle.open,
            high=candle.high,
            low=candle.low,
            close=candle.close,
            total_volume=candle.total_volume,
            delta=candle.delta,
            levels=[FPLevelOut.from_domain(lv) for lv in candle.levels],
            is_closed=candle.is_closed,
        )


class FeatureCurrentOut(BaseModel):
    """Current values of all 8 features."""

    model_config = ConfigDict(frozen=True)

    delta_trade: DecimalStr
    cvd: DecimalStr
    delta_bar: DecimalStr
    poc_bar: DecimalStr | None
    value_area_bar: tuple[DecimalStr, DecimalStr] | None
    stacked_imb_len_bar: int
    cvd_slope_n: DecimalStr
    divergence: str  # "bullish" | "bearish" | "none"

    @classmethod
    def from_domain(cls, snap: FeatureSnapshot) -> FeatureCurrentOut:
        return cls(
            delta_trade=snap.delta_trade,
            cvd=snap.cvd,
            delta_bar=snap.delta_bar,
            poc_bar=snap.poc_bar,
            value_area_bar=(
                (snap.value_area_bar[0], snap.value_area_bar[1])
                if snap.value_area_bar is not None
                else None
            ),
            stacked_imb_len_bar=snap.stacked_imb_len_bar,
            cvd_slope_n=snap.cvd_slope_n,
            divergence=snap.divergence,
        )


class FeatureSnapshotOut(BaseModel):
    """Wire-format feature snapshot with current values + per-feature history."""

    model_config = ConfigDict(frozen=True)

    current: FeatureCurrentOut
    history: dict[str, list[DecimalStr]]

    @classmethod
    def from_domain(cls, snap: FeatureSnapshot) -> FeatureSnapshotOut:
        return cls(
            current=FeatureCurrentOut.from_domain(snap),
            history={k: list(v) for k, v in snap.history.items()},
        )


class BacktestParams(BaseModel):
    max_holding_bars: int = Field(default=30, ge=1, le=5000)
    slope_n: int = Field(default=20, ge=1, le=500)
    divergence_lookback: int = Field(default=8, ge=2, le=100)
    stacked_min_ratio: Decimal = Field(default=Decimal("3"), ge=Decimal("1"), le=Decimal("20"))
    value_area_coverage: Decimal = Field(default=Decimal("0.70"), gt=Decimal("0"), le=Decimal("1"))


class BacktestExecuteRequest(BaseModel):
    symbol: str
    start: datetime
    end: datetime
    strategy: str = "divergence_v1"
    starting_capital: Decimal
    params: BacktestParams | None = None


class BacktestTradeOut(BaseModel):
    entry_time: datetime
    exit_time: datetime
    side: str
    entry_price: Decimal
    exit_price: Decimal
    size: Decimal
    pnl: Decimal
    fees: Decimal
    entry_snapshot: dict | None = None
    exit_snapshot: dict | None = None
    exit_reason: str | None = None


class BacktestEquityPointOut(BaseModel):
    bar_time: datetime
    equity: Decimal
    position: str


class BacktestExecuteResponse(BaseModel):
    final_equity: Decimal
    sharpe: float
    max_drawdown_pct: float
    win_rate: float
    profit_factor: float
    trade_count: int
    baseline_return: DecimalStr
    baseline_pnl: DecimalStr
    trades: list[BacktestTradeOut]
    equity: list[BacktestEquityPointOut]
