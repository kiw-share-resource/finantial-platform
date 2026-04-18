"""GET /api/symbols — expose the configured whitelist to the frontend."""

from __future__ import annotations

from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter()


class SymbolOut(BaseModel):
    symbol: str
    bucket_size: str


@router.get("/api/symbols", response_model=list[SymbolOut])
async def list_symbols(request: Request) -> list[SymbolOut]:
    registry = request.app.state.symbol_registry
    out: list[SymbolOut] = []
    for sym in registry.symbols():
        entry = registry.get(sym)
        assert entry is not None
        out.append(SymbolOut(symbol=sym, bucket_size=str(entry.manager._bucket_size)))
    return out
