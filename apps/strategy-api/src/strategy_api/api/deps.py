"""CandleManager: owns in-process candle state + WebSocket fan-out.

One CandleManager per process. Background `run()` task consumes the generator's
trade_stream, closes candles at `interval_s` boundaries, and broadcasts
`forming` / `closed` messages to connected WebSocket clients.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import os
from collections import deque
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import TYPE_CHECKING, Any, Protocol

if TYPE_CHECKING:
    from strategy_api.recording.recorder import TradeRecorder

from fastapi import WebSocket

from strategy_api.adapters.binance_trade_adapter import (
    parse_rest_agg_trade as _parse_rest_agg_trade,
)
from strategy_api.api.routes.schemas import FeatureSnapshotOut
from strategy_api.application.candle_aggregator import aggregate
from strategy_api.application.feature_aggregator import FeatureAggregator
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.events import TradeEvent
from strategy_api.recording.replay import load_trades as _load_trades

logger = logging.getLogger(__name__)

_FEATURES_ENABLED = os.environ.get("FEATURES_ENABLED", "true").lower() != "false"


class _TradeSource(Protocol):
    symbol: str
    start_price: Decimal

    def trade_stream(self, symbol: str) -> Any: ...  # AsyncIterator[TradeEvent]


class _RestLike(Protocol):
    async def get_agg_trades(
        self, symbol: str, start_ms: int, end_ms: int,
    ) -> list[dict[str, Any]]: ...


class CandleManager:
    def __init__(
        self,
        generator: _TradeSource,
        interval_s: float = 60.0,
        forming_push_interval_s: float = 5.0,
        bucket_size: Decimal = Decimal("10"),
        recorder: TradeRecorder | None = None,
    ) -> None:
        self._generator = generator
        self._interval_s = interval_s
        self._forming_push_interval_s = forming_push_interval_s
        self._bucket_size = bucket_size
        self._closed: deque[FPCandle] = deque(maxlen=500)
        self._current_trades: list[TradeEvent] = []
        self._interval_start: datetime = datetime.now(UTC)
        self._last_price: Decimal = generator.start_price
        self._ws_clients: set[WebSocket] = set()
        self._lock = asyncio.Lock()
        self._recorder = recorder
        self._features = FeatureAggregator()

    async def run(self) -> None:
        # Align to the current epoch-minute boundary so live candles share
        # the same :00-second boundaries as replay (aggregate_minute_by_minute).
        now = datetime.now(UTC)
        self._interval_start = now.replace(second=0, microsecond=0)
        forming_task = asyncio.create_task(self._push_forming_loop())
        interval_task = asyncio.create_task(self._interval_close_loop())
        try:
            await self._consume_trades()
        finally:
            forming_task.cancel()
            interval_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await forming_task
            with contextlib.suppress(asyncio.CancelledError):
                await interval_task

    async def _interval_close_loop(self) -> None:
        """Tick every interval_s and close the current candle regardless of trade flow."""
        while True:
            await asyncio.sleep(self._interval_s)
            async with self._lock:
                interval_end = self._interval_start + timedelta(seconds=self._interval_s)
            await self._close_candle(interval_end)
            # Advance the interval window after closing.
            async with self._lock:
                self._interval_start = interval_end

    async def _consume_trades(self) -> None:
        async for trade in self._generator.trade_stream(self._generator.symbol):
            if self._recorder is not None:
                try:
                    await self._recorder.record(self._generator.symbol, trade)
                except Exception as exc:  # noqa: BLE001
                    logger.warning("recorder failed, continuing: %r", exc)
            self._features.on_trade(trade)
            async with self._lock:
                self._current_trades.append(trade)
                self._last_price = trade.price

    async def _close_candle(self, interval_end: datetime) -> None:
        async with self._lock:
            trades = list(self._current_trades)
            self._current_trades.clear()
            last_price = self._last_price
            start = self._interval_start
        candle = aggregate(trades, start, interval_end, bucket_size=self._bucket_size, last_known_price=last_price)
        async with self._lock:
            self._closed.append(candle)
        self._features.on_close(candle)
        msg: dict[str, Any] = {"type": "closed", "candle": _candle_to_dict(candle)}
        if _FEATURES_ENABLED:
            msg["features"] = FeatureSnapshotOut.from_domain(
                self._features.snapshot(),
            ).model_dump(mode="json")
        await self._broadcast(msg)

    async def _push_forming_loop(self) -> None:
        while True:
            await asyncio.sleep(self._forming_push_interval_s)
            async with self._lock:
                trades = list(self._current_trades)
                start = self._interval_start
                last_price = self._last_price
            now = datetime.now(UTC)
            forming = aggregate(trades, start, now, bucket_size=self._bucket_size, last_known_price=last_price)
            forming = replace(forming, is_closed=False)
            msg: dict[str, Any] = {"type": "forming", "candle": _candle_to_dict(forming)}
            if _FEATURES_ENABLED:
                msg["features"] = FeatureSnapshotOut.from_domain(
                    self._features.snapshot(),
                ).model_dump(mode="json")
            await self._broadcast(msg)

    async def backfill(
        self,
        rest: _RestLike,
        symbol: str,
        hours: int = 1,
        now_ms: int | None = None,
    ) -> None:
        """Hydrate the closed-candle buffer.

        Priority:
        1. MinIO storage (recorded trades) — best for production
        2. Binance REST aggTrades — fallback when storage is empty/unavailable

        Silently logs and returns on any error — the live stream must still start.
        now_ms is for testing; defaults to wall-clock UTC.
        """
        if hours <= 0:
            return
        if now_ms is None:
            now_ms = int(datetime.now(UTC).timestamp() * 1000)
        interval_ms = int(self._interval_s * 1000)
        start_ms = (now_ms - hours * 3600 * 1000) // interval_ms * interval_ms
        start_dt = datetime.fromtimestamp(start_ms / 1000, tz=UTC)
        end_dt = datetime.fromtimestamp(now_ms / 1000, tz=UTC)

        trades: list[TradeEvent] = []

        # 1. Try MinIO storage first
        if self._recorder is not None:
            try:
                trades = await _load_trades(self._recorder.backend, symbol, start_dt, end_dt)
                if trades:
                    logger.info("backfill: loaded %d trades from storage for %s", len(trades), symbol)
            except Exception:  # noqa: BLE001
                logger.warning("backfill: storage read failed for %s; trying REST", symbol, exc_info=True)

        # 2. Fall back to Binance REST if storage returned nothing
        if not trades and rest is not None:
            try:
                raw = await rest.get_agg_trades(symbol, start_ms, now_ms)
                for msg in raw:
                    try:
                        trades.append(_parse_rest_agg_trade(msg, symbol))
                    except (ValueError, KeyError):
                        continue
                if trades:
                    logger.info("backfill: loaded %d trades from REST for %s", len(trades), symbol)
            except Exception:  # noqa: BLE001
                logger.warning("backfill: REST call failed for %s; starting with empty buffer", symbol, exc_info=True)

        if not trades:
            logger.warning("backfill: no trades found for %s", symbol)
            return

        # Group trades into interval-aligned buckets.
        buckets: dict[int, list[TradeEvent]] = {}
        for t in trades:
            t_ms = int(t.timestamp_ns / 1_000_000)
            bucket_start = t_ms // interval_ms * interval_ms
            buckets.setdefault(bucket_start, []).append(t)

        last_price = self._last_price
        for bucket_start in sorted(buckets):
            bucket_end = bucket_start + interval_ms
            b_start_dt = datetime.fromtimestamp(bucket_start / 1000, tz=UTC)
            b_end_dt = datetime.fromtimestamp(bucket_end / 1000, tz=UTC)
            bucket_trades = buckets[bucket_start]
            candle = aggregate(bucket_trades, b_start_dt, b_end_dt, bucket_size=self._bucket_size, last_known_price=last_price)
            self._closed.append(candle)
            if bucket_trades:
                last_price = bucket_trades[-1].price
        self._last_price = last_price
        self._interval_start = datetime.fromtimestamp(now_ms / 1000, tz=UTC).replace(microsecond=0)

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        async with self._lock:
            self._ws_clients.add(ws)
            snapshot = [_candle_to_dict(c) for c in list(self._closed)[-200:]]
        msg: dict[str, Any] = {"type": "snapshot", "candles": snapshot}
        if _FEATURES_ENABLED:
            msg["features"] = FeatureSnapshotOut.from_domain(
                self._features.snapshot(),
            ).model_dump(mode="json")
        await ws.send_json(msg)

    async def disconnect(self, ws: WebSocket) -> None:
        async with self._lock:
            self._ws_clients.discard(ws)

    async def _broadcast(self, msg: dict[str, Any]) -> None:
        async with self._lock:
            clients = list(self._ws_clients)
        dead: list[WebSocket] = []
        for ws in clients:
            try:
                await ws.send_json(msg)
            except Exception as exc:  # noqa: BLE001
                logger.debug("ws send failed, dropping client: %r", exc)
                dead.append(ws)
        if dead:
            async with self._lock:
                for ws in dead:
                    self._ws_clients.discard(ws)

    def get_closed_candles(self, limit: int = 200) -> list[FPCandle]:
        return list(self._closed)[-limit:]


def _candle_to_dict(candle: FPCandle) -> dict[str, Any]:
    return {
        "open_time": candle.open_time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "close_time": candle.close_time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "open": str(candle.open),
        "high": str(candle.high),
        "low": str(candle.low),
        "close": str(candle.close),
        "total_volume": str(candle.total_volume),
        "delta": str(candle.delta),
        "is_closed": candle.is_closed,
        "levels": [
            {
                "price": str(lv.price),
                "buy_vol": str(lv.buy_vol),
                "sell_vol": str(lv.sell_vol),
                "buy_count": lv.buy_count,
                "sell_count": lv.sell_count,
            }
            for lv in candle.levels
        ],
    }
