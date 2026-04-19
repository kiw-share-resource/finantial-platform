"""ParquetSink: per-symbol buffered Parquet writer.

Flushes when:
  - buffer size reaches max_buffer
  - elapsed wall time since last flush exceeds flush_interval_s
  - a trade with a different UTC hour arrives (hour rollover)

Serializes to an in-memory Parquet buffer (ZSTD) and hands bytes to the
StorageBackend. Flush failures keep trades in the buffer for next-tick
retry; buffer_cap caps growth and drops oldest half with a WARN log.
"""

from __future__ import annotations

import asyncio
import io
import logging
import time
from datetime import UTC, datetime

import pyarrow as pa
import pyarrow.parquet as pq

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.storage import StorageBackend

logger = logging.getLogger(__name__)

_TRADE_SCHEMA = pa.schema([
    ("agg_id", pa.int64()),
    ("ts_ms", pa.int64()),
    ("price", pa.string()),
    ("qty", pa.string()),
    ("is_buyer_maker", pa.bool_()),
])


class ParquetSink:
    def __init__(
        self,
        symbol: str,
        backend: StorageBackend,
        bucket: str = "folio-trades",
        flush_interval_s: float = 60.0,
        max_buffer: int = 5000,
        buffer_cap: int = 50_000,
    ) -> None:
        self._symbol = symbol.upper()
        self._backend = backend
        self._bucket = bucket
        self._flush_interval_s = flush_interval_s
        self._max_buffer = max_buffer
        self._buffer_cap = buffer_cap
        self._buffer: list[TradeEvent] = []
        self._last_flush_mono: float = time.monotonic()
        self._last_flush_utc: datetime | None = None
        self._current_hour_key: str | None = None
        self._chunks_today: int = 0
        self._bytes_today: int = 0
        self._last_error: str | None = None
        self._lock = asyncio.Lock()

    @property
    def symbol(self) -> str:
        return self._symbol

    @property
    def buffer_trades(self) -> int:
        return len(self._buffer)

    @property
    def last_flush_utc(self) -> datetime | None:
        return self._last_flush_utc

    @property
    def chunks_today(self) -> int:
        return self._chunks_today

    @property
    def bytes_today(self) -> int:
        return self._bytes_today

    @property
    def last_error(self) -> str | None:
        return self._last_error

    def _hour_key(self, ts_ms: int) -> str:
        dt = datetime.fromtimestamp(ts_ms / 1000, tz=UTC)
        return f"{self._bucket}/{self._symbol}/{dt:%Y/%m/%d/%H}"

    def _chunk_key(self) -> str:
        # Unique key per flush — appends wall-clock seconds so process
        # restarts never overwrite existing chunks for the same hour.
        assert self._current_hour_key is not None
        return f"{self._current_hour_key}_{int(time.time())}.parquet"

    async def record(self, trade: TradeEvent) -> None:
        ts_ms = trade.timestamp_ns // 1_000_000
        new_hour = self._hour_key(ts_ms)
        async with self._lock:
            if self._current_hour_key is None:
                self._current_hour_key = new_hour
            rolled = new_hour != self._current_hour_key
            if rolled:
                await self._flush_locked()
                self._current_hour_key = new_hour
            self._buffer.append(trade)
            size_trigger = len(self._buffer) >= self._max_buffer
            interval_trigger = (
                time.monotonic() - self._last_flush_mono >= self._flush_interval_s
            )
            if size_trigger or interval_trigger:
                await self._flush_locked()

    async def flush(self) -> None:
        async with self._lock:
            await self._flush_locked()

    async def close(self) -> None:
        await self.flush()

    async def _flush_locked(self) -> None:
        if not self._buffer:
            self._last_flush_mono = time.monotonic()
            return
        try:
            data = _serialize(self._buffer)
            await self._backend.put(self._chunk_key(), data)
        except Exception as exc:  # noqa: BLE001
            self._last_error = repr(exc)
            logger.warning("flush failed for %s: %r", self._symbol, exc)
            if len(self._buffer) > self._buffer_cap:
                drop = len(self._buffer) // 2
                logger.error(
                    "buffer cap %d exceeded for %s, dropping oldest %d trades",
                    self._buffer_cap, self._symbol, drop,
                )
                self._buffer = self._buffer[drop:]
            return
        self._chunks_today += 1
        self._bytes_today += len(data)
        self._last_error = None
        self._buffer.clear()
        self._last_flush_utc = datetime.now(UTC)
        self._last_flush_mono = time.monotonic()


def _serialize(trades: list[TradeEvent]) -> bytes:
    rows = [
        {
            "agg_id": t.trade_id,
            "ts_ms": t.timestamp_ns // 1_000_000,
            "price": str(t.price),
            "qty": str(t.quantity),
            "is_buyer_maker": t.is_buyer_maker,
        }
        for t in trades
    ]
    table = pa.Table.from_pylist(rows, schema=_TRADE_SCHEMA)
    buf = io.BytesIO()
    pq.write_table(table, buf, compression="zstd")
    return buf.getvalue()
