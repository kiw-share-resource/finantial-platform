"""Read-side helpers for /api/replay.

Pure reads: list keys in the [start,end] prefix, fetch, decode Parquet,
filter to the window. Route layer decides which helper to call.
"""

from __future__ import annotations

import contextlib
import io
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pyarrow.parquet as pq

from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.events import TradeEvent
from strategy_api.recording.storage import StorageBackend


async def load_trades(
    backend: StorageBackend, symbol: str, start: datetime, end: datetime,
) -> list[TradeEvent]:
    """Read every trade in the [start, end) window from hourly chunks."""
    sym = symbol.upper()
    keys: list[str] = []
    cursor = start.replace(minute=0, second=0, microsecond=0)
    while cursor < end:
        prefix = f"folio-trades/{sym}/{cursor:%Y/%m/%d}/"
        with contextlib.suppress(Exception):  # noqa: BLE001
            keys.extend(await backend.list(prefix))
        cursor += timedelta(hours=1)
    keys = sorted(set(keys))
    trades: list[TradeEvent] = []
    start_ms = int(start.timestamp() * 1000)
    end_ms = int(end.timestamp() * 1000)
    for key in keys:
        try:
            raw = await backend.get(key)
            table = pq.read_table(io.BytesIO(raw))
        except Exception:  # noqa: BLE001
            continue
        for row in table.to_pylist():
            ts_ms = int(row["ts_ms"])
            if start_ms <= ts_ms < end_ms:
                trades.append(TradeEvent(
                    timestamp_ns=ts_ms * 1_000_000,
                    symbol=sym,
                    trade_id=int(row["agg_id"]),
                    price=Decimal(row["price"]),
                    quantity=Decimal(row["qty"]),
                    is_buyer_maker=row["is_buyer_maker"],
                ))
    trades.sort(key=lambda t: t.timestamp_ns)
    return trades


async def load_daily_candles(
    backend: StorageBackend, symbol: str, start: datetime, end: datetime,
) -> list[FPCandle]:
    """Read daily candle files overlapping [start, end]."""
    sym = symbol.upper()
    keys = await backend.list(f"folio-candles/{sym}/")
    candles: list[FPCandle] = []
    start_ms = int(start.timestamp() * 1000)
    end_ms = int(end.timestamp() * 1000)
    for key in keys:
        try:
            raw = await backend.get(key)
            table = pq.read_table(io.BytesIO(raw))
        except Exception:  # noqa: BLE001
            continue
        for row in table.to_pylist():
            if row["open_ms"] >= end_ms or row["close_ms"] <= start_ms:
                continue
            candles.append(FPCandle(
                open_time=datetime.fromtimestamp(row["open_ms"] / 1000, tz=UTC),
                close_time=datetime.fromtimestamp(row["close_ms"] / 1000, tz=UTC),
                open=Decimal(row["open"]),
                high=Decimal(row["high"]),
                low=Decimal(row["low"]),
                close=Decimal(row["close"]),
                total_volume=Decimal(row["total_volume"]),
                delta=Decimal(row["delta"]),
                levels=[
                    FPLevel(
                        price=Decimal(lv["price"]),
                        buy_vol=Decimal(lv["buy_vol"]),
                        sell_vol=Decimal(lv["sell_vol"]),
                        buy_count=int(lv.get("buy_count", 0)),
                        sell_count=int(lv.get("sell_count", 0)),
                    )
                    for lv in row["levels"]
                ],
                is_closed=True,
            ))
    candles.sort(key=lambda c: c.open_time)
    return candles
