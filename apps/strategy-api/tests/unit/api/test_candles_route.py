"""HTTP-level tests for /api/candles.

We manually set `app.state.candle_manager` (rather than going through lifespan)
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


def _install_manager_with(candles: list[FPCandle]) -> CandleManager:
    """Create a fresh CandleManager (no background task) and attach to app.state."""
    gen = SyntheticTradeGenerator("BTCUSDT", tick_interval_s=0.0)
    manager = CandleManager(gen, interval_s=60.0, forming_push_interval_s=5.0)
    for c in candles:
        manager._closed.append(c)
    app.state.candle_manager = manager
    return manager


@pytest.mark.asyncio
async def test_get_candles_returns_seeded_candles() -> None:
    _install_manager_with(_seed_candles(3))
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
    _install_manager_with(_seed_candles(10))
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=1m&limit=3")
    assert r.status_code == 200
    assert len(r.json()) == 3


@pytest.mark.asyncio
async def test_get_candles_rejects_unsupported_interval() -> None:
    _install_manager_with([])
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=5m")
    assert r.status_code == 400


@pytest.mark.asyncio
async def test_get_candles_rejects_limit_above_500() -> None:
    _install_manager_with([])
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=1m&limit=501")
    assert r.status_code == 400
