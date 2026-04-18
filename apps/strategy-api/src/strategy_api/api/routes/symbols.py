"""GET /api/symbols — expose the configured whitelist to the frontend."""

from __future__ import annotations

from fastapi import APIRouter, Request

router = APIRouter()


@router.get("/api/symbols")
async def list_symbols(request: Request) -> list[str]:
    registry = request.app.state.symbol_registry
    return registry.symbols()
