"""Tests for GET /api/replay."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from strategy_api.api.main import app
from strategy_api.domain.events import TradeEvent
from strategy_api.recording.parquet_sink import ParquetSink
from strategy_api.recording.storage import LocalFsBackend


def _setup_env(monkeypatch, tmp_path: Path) -> None:
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    monkeypatch.setenv("RECORDING_ENABLED", "true")
    monkeypatch.setenv("STORAGE_BACKEND", "local_fs")
    monkeypatch.setenv("STORAGE_LOCAL_ROOT", str(tmp_path))


async def _seed_hourly(be: LocalFsBackend, day: datetime, hour: int) -> None:
    sink = ParquetSink("BTCUSDT", be, max_buffer=1, flush_interval_s=9999)
    ts_ms = int(day.replace(hour=hour, minute=30, second=0, microsecond=0).timestamp() * 1000)
    await sink.record(TradeEvent(
        timestamp_ns=ts_ms * 1_000_000,
        symbol="BTCUSDT",
        trade_id=ts_ms,
        price=Decimal("100"),
        quantity=Decimal("2"),
        is_buyer_maker=False,
    ))
    await sink.close()


def test_unknown_symbol_returns_400(monkeypatch, tmp_path: Path) -> None:
    _setup_env(monkeypatch, tmp_path)
    with TestClient(app) as client:
        r = client.get("/api/replay", params={
            "symbol": "DOGEUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "interval": "1m",
        })
        assert r.status_code == 400


def test_in_7d_range_reads_trade_chunks(monkeypatch, tmp_path: Path) -> None:
    _setup_env(monkeypatch, tmp_path)
    be = LocalFsBackend(root=tmp_path)
    import asyncio
    now = datetime.now(UTC)
    one_hour_ago = now - timedelta(hours=1)
    asyncio.run(_seed_hourly(be, one_hour_ago, one_hour_ago.hour))
    with TestClient(app) as client:
        r = client.get("/api/replay", params={
            "symbol": "BTCUSDT",
            "start": one_hour_ago.strftime("%Y-%m-%dT%H:00:00Z"),
            "end": (one_hour_ago + timedelta(hours=1)).strftime("%Y-%m-%dT%H:00:00Z"),
            "interval": "1m",
        })
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert len(data) >= 1


def test_empty_range_returns_400(monkeypatch, tmp_path: Path) -> None:
    _setup_env(monkeypatch, tmp_path)
    with TestClient(app) as client:
        r = client.get("/api/replay", params={
            "symbol": "BTCUSDT",
            "start": "2026-04-01T00:00:00Z",
            "end": "2026-04-01T01:00:00Z",
            "interval": "1m",
        })
        assert r.status_code == 400


def test_unsupported_interval_returns_400(monkeypatch, tmp_path: Path) -> None:
    _setup_env(monkeypatch, tmp_path)
    with TestClient(app) as client:
        r = client.get("/api/replay", params={
            "symbol": "BTCUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "interval": "2m",
        })
        assert r.status_code == 400


def test_7d_plus_range_reads_daily_candles(monkeypatch, tmp_path: Path) -> None:
    """Range entirely older than 7 days → calls load_daily_candles path."""
    _setup_env(monkeypatch, tmp_path)
    with TestClient(app) as client:
        # Range is old enough (2026-04-01 is older than 7d from 2026-04-19)
        # No data seeded → 400 "no data in range"
        r = client.get("/api/replay", params={
            "symbol": "BTCUSDT",
            "start": "2026-04-01T00:00:00Z",
            "end": "2026-04-01T01:00:00Z",
            "interval": "1m",
        })
        # Should return 400 (no data), not a server error
        assert r.status_code == 400
        assert "no data" in r.json()["detail"].lower()


def test_cross_boundary_range_returns_400(monkeypatch, tmp_path: Path) -> None:
    """Range spanning the 7-day boundary → 400."""
    _setup_env(monkeypatch, tmp_path)
    from datetime import UTC, datetime, timedelta
    now = datetime.now(UTC)
    start = (now - timedelta(days=8)).strftime("%Y-%m-%dT%H:00:00Z")
    end = (now - timedelta(days=3)).strftime("%Y-%m-%dT%H:00:00Z")
    with TestClient(app) as client:
        r = client.get("/api/replay", params={
            "symbol": "BTCUSDT",
            "start": start,
            "end": end,
            "interval": "1m",
        })
        assert r.status_code == 400
        assert "boundary" in r.json()["detail"].lower()
