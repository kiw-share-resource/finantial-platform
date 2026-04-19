"""GET /api/replay — static range load for the footprint chart."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, HTTPException, Query, Request

from strategy_api.api.routes.schemas import FPCandleOut
from strategy_api.application.candle_aggregator import (
    aggregate_minute_by_minute,
    upsample,
)
from strategy_api.recording.replay import load_daily_candles, load_trades

router = APIRouter()

_VALID_INTERVALS = {"1m": 1, "5m": 5, "15m": 15, "30m": 30}


@router.get("/api/replay", response_model=list[FPCandleOut])
async def get_replay(
    request: Request,
    symbol: str = Query(...),  # noqa: B008
    start: datetime = Query(..., description="ISO 8601 UTC"),  # noqa: B008
    end: datetime = Query(..., description="ISO 8601 UTC"),  # noqa: B008
    interval: str = Query("1m"),  # noqa: B008
) -> list[FPCandleOut]:
    if interval not in _VALID_INTERVALS:
        raise HTTPException(400, detail=f"interval {interval!r} not supported")
    if end <= start:
        raise HTTPException(400, detail="end must be after start")
    now_utc = datetime.now(UTC)
    boundary = now_utc - timedelta(days=7)
    if start < boundary < end:
        raise HTTPException(
            400,
            detail="range crosses the 7-day boundary; split into two requests "
                   "(use trades for recent data, daily candles for older data)",
        )
    registry = request.app.state.symbol_registry
    entry = registry.get(symbol)
    if entry is None:
        raise HTTPException(400, detail=f"symbol {symbol!r} not configured")
    recorder = request.app.state.recorder
    if recorder is None:
        raise HTTPException(503, detail="recording is disabled")
    backend = recorder.backend
    sym = symbol.upper()
    bucket = entry.manager._bucket_size
    if end > now_utc - timedelta(days=7):
        trades = await load_trades(backend, sym, start, end)
        candles_1m = aggregate_minute_by_minute(trades, bucket)
    else:
        candles_1m = await load_daily_candles(backend, sym, start, end)
        candles_1m = [c for c in candles_1m if start <= c.open_time < end]
    if interval != "1m":
        candles_1m = upsample(candles_1m, target_minutes=_VALID_INTERVALS[interval])
    if not candles_1m:
        raise HTTPException(400, detail="no data in range")
    return [FPCandleOut.from_domain(c) for c in candles_1m]
