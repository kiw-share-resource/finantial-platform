"""GET /api/recording/status — machine-readable recorder + retention state."""

from __future__ import annotations

import os
from typing import Any

from fastapi import APIRouter, Request

router = APIRouter()


@router.get("/api/recording/status")
async def recording_status(request: Request) -> dict[str, Any]:
    recorder = request.app.state.recorder
    retention = request.app.state.retention_job
    backend_kind = os.environ.get("STORAGE_BACKEND", "local_fs") if recorder else "disabled"

    symbols_status: list[dict[str, Any]] = []
    if recorder is not None:
        for s in recorder.snapshot_status():
            symbols_status.append({
                "symbol": s.symbol,
                "buffer_trades": s.buffer_trades,
                "last_flush_utc": s.last_flush_utc.isoformat() if s.last_flush_utc else None,
                "chunks_today": s.chunks_today,
                "bytes_today": s.bytes_today,
                "last_error": s.last_error,
            })

    retention_body: dict[str, Any] = {
        "last_run_utc": None,
        "last_run_symbols": 0,
        "last_error": None,
        "next_run_utc": None,
    }
    if retention is not None:
        retention_body["next_run_utc"] = (
            retention.next_run_utc.isoformat() if retention.next_run_utc else None
        )
        if retention.last_report is not None:
            r = retention.last_report
            retention_body.update({
                "last_run_utc": r.run_at_utc.isoformat(),
                "last_run_symbols": len(r.symbols_processed),
                "last_error": r.warnings[0] if r.warnings else None,
            })

    return {
        "symbols": symbols_status,
        "retention": retention_body,
        "storage": {
            "backend": backend_kind,
            "endpoint": os.environ.get("MINIO_ENDPOINT", ""),
            "bucket_trades": os.environ.get("MINIO_BUCKET_TRADES", "folio-trades"),
            "bucket_candles": os.environ.get("MINIO_BUCKET_CANDLES", "folio-candles"),
            "reachable": recorder is not None,
        },
    }
