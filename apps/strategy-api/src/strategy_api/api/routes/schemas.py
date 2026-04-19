"""Pydantic wire-format schemas for candle endpoints.

Decimals serialize as strings (preserve precision). Datetimes serialize as ISO 8601
with explicit 'Z' suffix.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, PlainSerializer

from strategy_api.domain.candles import FPCandle, FPLevel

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
