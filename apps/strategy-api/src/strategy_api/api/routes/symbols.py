"""GET /api/symbols — expose the configured whitelist + storage health to the frontend."""

from __future__ import annotations

from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter()


class SymbolOut(BaseModel):
    symbol: str
    bucket_size: str


class StorageStatus(BaseModel):
    healthy: bool
    backend: str  # "minio" | "local_fs" | "none"


@router.get("/api/symbols", response_model=list[SymbolOut])
async def list_symbols(request: Request) -> list[SymbolOut]:
    registry = request.app.state.symbol_registry
    out: list[SymbolOut] = []
    for sym in registry.symbols():
        entry = registry.get(sym)
        assert entry is not None
        out.append(SymbolOut(symbol=sym, bucket_size=str(entry.manager._bucket_size)))
    return out


@router.get("/api/storage-status", response_model=StorageStatus)
async def storage_status(request: Request) -> StorageStatus:
    """Check if MinIO/storage backend is reachable."""
    recorder = request.app.state.recorder
    if recorder is None or recorder.backend is None:
        return StorageStatus(healthy=False, backend="none")
    try:
        healthy = await recorder.backend.health()
        backend_name = type(recorder.backend).__name__.replace("Backend", "").lower()
        return StorageStatus(healthy=healthy, backend=backend_name)
    except Exception:  # noqa: BLE001
        return StorageStatus(healthy=False, backend="unknown")
