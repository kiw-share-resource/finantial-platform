"""Integration test for GET /api/symbols."""

from __future__ import annotations

import os

from fastapi.testclient import TestClient

from strategy_api.api.main import app


def test_get_symbols_returns_whitelist(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    # Avoid any backfill paths even if someone flips the env.
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/symbols")
        assert resp.status_code == 200
        assert resp.json() == ["BTCUSDT", "ETHUSDT"]


def test_get_symbols_default_whitelist(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.delenv("STRATEGY_SYMBOLS", raising=False)
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/symbols")
        assert resp.status_code == 200
        assert resp.json() == ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"]
