"""RetentionJob: nightly aggregator + raw-trade sweep.

Runs at 00:05 UTC. For each configured symbol, re-aggregates yesterday's
hourly trade chunks into a single daily candle Parquet file, then deletes
trade chunks older than `retain_trade_days`.
"""

from __future__ import annotations

import asyncio
import io
import logging
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

import pyarrow as pa
import pyarrow.parquet as pq

from strategy_api.application.candle_aggregator import aggregate_minute_by_minute
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.events import TradeEvent
from strategy_api.recording.storage import StorageBackend

logger = logging.getLogger(__name__)

_CANDLE_SCHEMA = pa.schema([
    ("open_ms", pa.int64()),
    ("close_ms", pa.int64()),
    ("open", pa.string()),
    ("high", pa.string()),
    ("low", pa.string()),
    ("close", pa.string()),
    ("total_volume", pa.string()),
    ("delta", pa.string()),
    ("bucket_size", pa.string()),
    ("levels", pa.list_(pa.struct([
        ("price", pa.string()),
        ("buy_vol", pa.string()),
        ("sell_vol", pa.string()),
        ("buy_count", pa.int32()),
        ("sell_count", pa.int32()),
    ]))),
])


@dataclass(frozen=True)
class RetentionReport:
    symbols_processed: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    run_at_utc: datetime = field(default_factory=lambda: datetime.now(UTC))


class RetentionJob:
    def __init__(
        self,
        symbols_and_buckets: dict[str, Decimal],
        backend: StorageBackend,
        retain_trade_days: int | None = None,
        run_at_hour_utc: int = 0,
        run_at_minute_utc: int = 5,
    ) -> None:
        # retain_trade_days = None disables the sweep entirely (live + bulk
        # data are kept forever). Set to an int to enable a sliding-window
        # prune of LIVE-RECORDER chunks only — bulk-ingest parquets
        # (00_binance_vision.parquet, *bulk*.parquet) are always preserved.
        self._symbols = symbols_and_buckets
        self._backend = backend
        self._retain_days = retain_trade_days
        self._run_hour = run_at_hour_utc
        self._run_minute = run_at_minute_utc
        self.last_report: RetentionReport | None = None
        self._next_run_utc: datetime | None = None

    async def run_once(self, now_utc: datetime | None = None) -> RetentionReport:
        now = now_utc or datetime.now(UTC)
        yesterday = (now - timedelta(days=1)).date()
        processed: list[str] = []
        warnings: list[str] = []
        for sym, bucket in self._symbols.items():
            try:
                w = await self._aggregate_and_write(sym, yesterday, bucket)
                warnings.extend(w)
                processed.append(sym)
            except Exception as exc:  # noqa: BLE001
                warnings.append(f"{sym}: {exc!r}")
                logger.warning("retention aggregation failed for %s: %r", sym, exc)
        try:
            await self._sweep_old_trades(now)
        except Exception as exc:  # noqa: BLE001
            warnings.append(f"sweep: {exc!r}")
        report = RetentionReport(
            symbols_processed=processed, warnings=warnings, run_at_utc=now,
        )
        self.last_report = report
        return report

    async def run_forever(self) -> None:
        while True:
            try:
                now = datetime.now(UTC)
                next_run = datetime(
                    now.year, now.month, now.day,
                    self._run_hour, self._run_minute, tzinfo=UTC,
                )
                if next_run <= now:
                    next_run = next_run + timedelta(days=1)
                self._next_run_utc = next_run  # expose for status endpoint
                await asyncio.sleep((next_run - now).total_seconds())
                self._next_run_utc = None
                await self.run_once()
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # noqa: BLE001
                logger.warning("retention loop error: %r", exc)
                await asyncio.sleep(3600)

    @property
    def next_run_utc(self) -> datetime | None:
        return self._next_run_utc

    async def _aggregate_and_write(
        self, symbol: str, day: date, bucket: Decimal,
    ) -> list[str]:
        warnings: list[str] = []
        prefix = f"folio-trades/{symbol}/{day:%Y/%m/%d}/"
        keys = await self._backend.list(prefix)
        if not keys:
            warnings.append(f"{symbol}: no raw chunks for {day}")
            return warnings
        trades: list[TradeEvent] = []
        for key in keys:
            try:
                raw = await self._backend.get(key)
                table = pq.read_table(io.BytesIO(raw))
                for row in table.to_pylist():
                    trades.append(TradeEvent(
                        timestamp_ns=int(row["ts_ms"]) * 1_000_000,
                        symbol=symbol,
                        trade_id=int(row["agg_id"]),
                        price=Decimal(row["price"]),
                        quantity=Decimal(row["qty"]),
                        is_buyer_maker=row["is_buyer_maker"],
                    ))
            except Exception as exc:  # noqa: BLE001
                warnings.append(f"{symbol}: skip corrupt {key} ({exc!r})")
        if not trades:
            return warnings
        trades.sort(key=lambda t: t.timestamp_ns)
        candles = aggregate_minute_by_minute(trades, bucket)
        data = _serialize_candles(candles, bucket)
        out_key = f"folio-candles/{symbol}/{day}_bucket-{bucket}.parquet"
        await self._backend.put(out_key, data)
        return warnings

    async def _sweep_old_trades(self, now: datetime) -> None:
        if self._retain_days is None:
            return  # retention disabled — never prune
        cutoff = (now - timedelta(days=self._retain_days)).date()
        for sym in self._symbols:
            keys = await self._backend.list(f"folio-trades/{sym}/")
            for key in keys:
                if _is_bulk_ingest_key(key):
                    continue  # never prune admin-curated bulk imports
                key_date = _key_date(key)
                if key_date is not None and key_date < cutoff:
                    try:
                        await self._backend.delete(key)
                    except Exception as exc:  # noqa: BLE001
                        logger.warning("sweep failed for %s: %r", key, exc)


def _key_date(key: str) -> date | None:
    """Parse folio-trades/<SYM>/YYYY/MM/DD/<filename> → date."""
    parts = key.split("/")
    try:
        return date(int(parts[-4]), int(parts[-3]), int(parts[-2]))
    except (IndexError, ValueError):
        return None


def _is_bulk_ingest_key(key: str) -> bool:
    """Return True for admin-curated bulk-ingest files that must never be pruned.

    The bulk-ingest script (`import_data/ingest.py`) writes
    `<SYM>/YYYY/MM/DD/00_binance_vision.parquet`. Any future bulk source should
    use a `*bulk*.parquet` suffix to be picked up by this guard automatically.
    """
    name = key.rsplit("/", 1)[-1]
    return name == "00_binance_vision.parquet" or "bulk" in name.lower()


def _serialize_candles(candles: list[FPCandle], bucket: Decimal) -> bytes:
    rows = []
    for c in candles:
        rows.append({
            "open_ms": int(c.open_time.timestamp() * 1000),
            "close_ms": int(c.close_time.timestamp() * 1000),
            "open": str(c.open),
            "high": str(c.high),
            "low": str(c.low),
            "close": str(c.close),
            "total_volume": str(c.total_volume),
            "delta": str(c.delta),
            "bucket_size": str(bucket),
            "levels": [
                {
                    "price": str(lv.price),
                    "buy_vol": str(lv.buy_vol),
                    "sell_vol": str(lv.sell_vol),
                    "buy_count": lv.buy_count,
                    "sell_count": lv.sell_count,
                }
                for lv in c.levels
            ],
        })
    table = pa.Table.from_pylist(rows, schema=_CANDLE_SCHEMA)
    buf = io.BytesIO()
    pq.write_table(table, buf, compression="zstd")
    return buf.getvalue()
