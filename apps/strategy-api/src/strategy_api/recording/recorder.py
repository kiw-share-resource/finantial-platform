"""TradeRecorder: owns one ParquetSink per symbol.

Called from CandleManager._consume_trades; hands each trade to the sink
for that symbol. snapshot_status() returns point-in-time per-sink state
for the /api/recording/status endpoint.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import datetime

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.parquet_sink import ParquetSink
from strategy_api.recording.storage import StorageBackend


@dataclass(frozen=True)
class SinkStatus:
    symbol: str
    buffer_trades: int
    last_flush_utc: datetime | None
    chunks_today: int
    bytes_today: int
    last_error: str | None


class TradeRecorder:
    def __init__(
        self,
        backend: StorageBackend,
        flush_interval_s: float = 60.0,
        max_buffer: int = 5000,
        buffer_cap: int = 50_000,
        bucket: str = "folio-trades",
    ) -> None:
        self._backend = backend
        self._flush_interval_s = flush_interval_s
        self._max_buffer = max_buffer
        self._buffer_cap = buffer_cap
        self._bucket = bucket
        self._sinks: dict[str, ParquetSink] = {}
        self._lock = asyncio.Lock()

    @property
    def backend(self) -> StorageBackend:
        return self._backend

    async def _sink_for(self, symbol: str) -> ParquetSink:
        sym = symbol.upper()
        async with self._lock:
            sink = self._sinks.get(sym)
            if sink is None:
                sink = ParquetSink(
                    symbol=sym,
                    backend=self._backend,
                    bucket=self._bucket,
                    flush_interval_s=self._flush_interval_s,
                    max_buffer=self._max_buffer,
                    buffer_cap=self._buffer_cap,
                )
                self._sinks[sym] = sink
        return sink

    async def record(self, symbol: str, trade: TradeEvent) -> None:
        sink = await self._sink_for(symbol)
        await sink.record(trade)

    async def close_all(self) -> None:
        async with self._lock:
            sinks = list(self._sinks.values())
        await asyncio.gather(*(s.close() for s in sinks), return_exceptions=True)

    def snapshot_status(self) -> list[SinkStatus]:
        return [
            SinkStatus(
                symbol=s.symbol,
                buffer_trades=s.buffer_trades,
                last_flush_utc=s.last_flush_utc,
                chunks_today=s.chunks_today,
                bytes_today=s.bytes_today,
                last_error=s.last_error,
            )
            for s in self._sinks.values()
        ]
