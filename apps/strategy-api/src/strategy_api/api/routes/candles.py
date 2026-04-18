"""REST + WebSocket routes for footprint candles."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from strategy_api.api.routes.schemas import FPCandleOut

router = APIRouter()


@router.get("/api/candles", response_model=list[FPCandleOut])
async def get_candles(
    request: Request,
    symbol: str = "BTCUSDT",
    interval: str = "1m",
    limit: int = 200,
) -> list[FPCandleOut]:
    if interval != "1m":
        raise HTTPException(
            status_code=400,
            detail=f"Interval {interval!r} not supported in Phase 4a (only '1m').",
        )
    if limit > 500:
        raise HTTPException(status_code=400, detail="limit max is 500")
    if limit < 1:
        raise HTTPException(status_code=400, detail="limit must be >= 1")
    manager = request.app.state.candle_manager
    candles = manager.get_closed_candles(limit)
    return [FPCandleOut.from_domain(c) for c in candles]
