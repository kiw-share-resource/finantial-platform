"""Integration test for GET /api/symbols."""

from __future__ import annotations

from fastapi.testclient import TestClient

from strategy_api.api.main import app


def test_get_symbols_returns_whitelist_with_bucket_size(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/symbols")
        assert resp.status_code == 200
        body = resp.json()
        assert [s["symbol"] for s in body] == ["BTCUSDT", "ETHUSDT"]
        # Synthetic exchange falls back to DEFAULT_BUCKET_SIZE for both symbols.
        assert all(s["bucket_size"] == "10" for s in body)


def test_get_symbols_default_whitelist(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.delenv("STRATEGY_SYMBOLS", raising=False)
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/symbols")
        assert resp.status_code == 200
        assert [s["symbol"] for s in resp.json()] == [
            "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT",
        ]
