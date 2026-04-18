"""HTTP-level tests for /api/candles.

We manually set `app.state.symbol_registry` (rather than going through lifespan)
so tests are fast and deterministic — no background trade-consuming task runs.
"""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

import pytest
from httpx import ASGITransport, AsyncClient

from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.api.deps import CandleManager
from strategy_api.api.main import app
from strategy_api.api.symbol_registry import SymbolEntry, SymbolRegistry
from strategy_api.domain.candles import FPCandle, FPLevel


def _seed_candles(n: int) -> list[FPCandle]:
    out: list[FPCandle] = []
    for i in range(n):
        out.append(
            FPCandle(
                open_time=datetime(2024, 1, 1, 0, i, tzinfo=UTC),
                close_time=datetime(2024, 1, 1, 0, i + 1, tzinfo=UTC),
                open=Decimal(f"{65000 + i}"),
                high=Decimal(f"{65050 + i}"),
                low=Decimal(f"{64950 + i}"),
                close=Decimal(f"{65010 + i}"),
                total_volume=Decimal("1"),
                delta=Decimal("0"),
                levels=[FPLevel(price=Decimal("65000"), buy_vol=Decimal("1"), sell_vol=Decimal("0"))],
                is_closed=True,
            )
        )
    return out


def _install_registry_with(candles: list[FPCandle], symbol: str = "BTCUSDT") -> CandleManager:
    """Create a fresh CandleManager (no background task) and attach to app.state."""
    gen = SyntheticTradeGenerator(symbol, tick_interval_s=0.0)
    manager = CandleManager(gen, interval_s=60.0, forming_push_interval_s=5.0)
    for c in candles:
        manager._closed.append(c)
    registry = SymbolRegistry()
    registry.add(symbol, entry=SymbolEntry(manager=manager, task=None, rest=None))
    app.state.symbol_registry = registry
    return manager


@pytest.mark.asyncio
async def test_get_candles_returns_seeded_candles() -> None:
    _install_registry_with(_seed_candles(3))
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=1m&limit=10")
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)
    assert len(data) == 3
    assert data[0]["open"] == "65000"
    assert data[0]["is_closed"] is True
    assert data[0]["levels"][0]["price"] == "65000"


@pytest.mark.asyncio
async def test_get_candles_respects_limit() -> None:
    _install_registry_with(_seed_candles(10))
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=1m&limit=3")
    assert r.status_code == 200
    assert len(r.json()) == 3


@pytest.mark.asyncio
async def test_get_candles_rejects_unsupported_interval() -> None:
    _install_registry_with([])
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=5m")
    assert r.status_code == 400


@pytest.mark.asyncio
async def test_get_candles_rejects_limit_above_500() -> None:
    _install_registry_with([])
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=1m&limit=501")
    assert r.status_code == 400


from fastapi.testclient import TestClient


def test_ws_sends_snapshot_on_connect(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    # TestClient triggers lifespan → real CandleManager is created under the
    # synthetic exchange with backfill disabled. We seed _closed inside the
    # context; background task won't fire within our millisecond test window
    # (interval_s=60, forming_push=5).
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        entry = app.state.symbol_registry.get("BTCUSDT")
        assert entry is not None
        entry.manager._closed.clear()
        for c in _seed_candles(2):
            entry.manager._closed.append(c)
        with client.websocket_connect("/ws/candles/BTCUSDT?interval=1m") as ws:
            msg = ws.receive_json()
    assert msg["type"] == "snapshot"
    assert isinstance(msg["candles"], list)
    assert len(msg["candles"]) == 2
    assert msg["candles"][0]["open"] == "65000"


def test_ws_rejects_unsupported_interval(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client, pytest.raises(Exception):
        with client.websocket_connect("/ws/candles/BTCUSDT?interval=5m"):
            pass
