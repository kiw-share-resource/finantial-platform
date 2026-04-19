"""REST contract test for POST /api/backtest/execute.

Patches the candle loader so tests don't need MinIO.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from strategy_api.api.routes import backtest as backtest_route
from strategy_api.domain.candles import FPCandle


def _bar(i: int, close: str = "65000") -> FPCandle:
    t = datetime(2026, 4, 18, tzinfo=UTC) + timedelta(minutes=i)
    return FPCandle(
        open_time=t, close_time=t + timedelta(minutes=1),
        open=Decimal(close), high=Decimal(close), low=Decimal(close),
        close=Decimal(close), total_volume=Decimal("10"), delta=Decimal("0"),
        levels=[], is_closed=True,
    )


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    app = FastAPI()
    app.include_router(backtest_route.router)

    async def fake_load(*args, **kwargs):  # type: ignore[no-untyped-def]
        return [_bar(i) for i in range(5)]

    monkeypatch.setattr(backtest_route, "_load_candles_for_window", fake_load)
    return TestClient(app)


def test_execute_returns_full_result(client: TestClient) -> None:
    resp = client.post(
        "/api/backtest/execute",
        json={
            "symbol": "BTCUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "strategy": "divergence_v1",
            "starting_capital": "10000",
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert "final_equity" in body
    assert "sharpe" in body
    assert "trades" in body
    assert "equity" in body
    assert isinstance(body["trades"], list)
    assert isinstance(body["equity"], list)
    assert len(body["equity"]) == 5


def test_unknown_strategy_returns_400(client: TestClient) -> None:
    resp = client.post(
        "/api/backtest/execute",
        json={
            "symbol": "BTCUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "strategy": "not_a_strategy",
            "starting_capital": "10000",
        },
    )
    assert resp.status_code == 400


def test_execute_accepts_params_and_echoes_snapshot(client: TestClient) -> None:
    resp = client.post(
        "/api/backtest/execute",
        json={
            "symbol": "BTCUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "strategy": "divergence_v1",
            "starting_capital": "10000",
            "params": {
                "max_holding_bars": 10,
                "slope_n": 5,
                "divergence_lookback": 4,
                "stacked_min_ratio": "5",
                "value_area_coverage": "0.80",
            },
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    if body["trades"]:
        assert "entry_snapshot" in body["trades"][0]
        assert "exit_snapshot" in body["trades"][0]


def test_execute_rejects_out_of_range_slope_n(client: TestClient) -> None:
    resp = client.post(
        "/api/backtest/execute",
        json={
            "symbol": "BTCUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "strategy": "divergence_v1",
            "starting_capital": "10000",
            "params": {"slope_n": 0},
        },
    )
    assert resp.status_code == 422
    body = resp.json()
    assert any("slope_n" in "".join(str(x) for x in err.get("loc", [])) for err in body["detail"])
