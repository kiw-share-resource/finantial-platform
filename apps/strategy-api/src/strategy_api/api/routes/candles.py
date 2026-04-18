"""REST + WebSocket routes for footprint candles.

Each request specifies a symbol; we look up the corresponding CandleManager
from app.state.symbol_registry. Unknown symbols return 400 (REST) or
1008 (WS).
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect, status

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
    registry = request.app.state.symbol_registry
    entry = registry.get(symbol)
    if entry is None:
        raise HTTPException(
            status_code=400,
            detail=f"symbol {symbol!r} not configured; see GET /api/symbols",
        )
    candles = entry.manager.get_closed_candles(limit)
    return [FPCandleOut.from_domain(c) for c in candles]


@router.websocket("/ws/candles/{symbol}")
async def ws_candles(websocket: WebSocket, symbol: str, interval: str = "1m") -> None:
    if interval != "1m":
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="unsupported interval")
        return
    registry = websocket.app.state.symbol_registry
    entry = registry.get(symbol)
    if entry is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="unsupported symbol")
        return
    await entry.manager.connect(websocket)
    try:
        while True:
            # Keep connection alive — ignore any client messages for now.
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        await entry.manager.disconnect(websocket)
