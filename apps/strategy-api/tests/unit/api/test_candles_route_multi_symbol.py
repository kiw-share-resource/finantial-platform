"""Multi-symbol lookup tests for the candles route."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from strategy_api.api.main import app


def test_get_candles_unknown_symbol_returns_400(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/candles?symbol=DOGEUSDT&limit=5")
        assert resp.status_code == 400
        assert "DOGEUSDT" in resp.text or "not configured" in resp.text


def test_get_candles_known_symbol_returns_200(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/candles?symbol=ETHUSDT&limit=5")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)


def test_ws_unknown_symbol_closes(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/ws/candles/DOGEUSDT"):
                pass
