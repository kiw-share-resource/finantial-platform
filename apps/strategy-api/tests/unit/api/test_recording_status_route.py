"""Integration tests for GET /api/recording/status."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from strategy_api.api.main import app


def test_status_returns_populated_payload(monkeypatch, tmp_path: Path) -> None:
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    monkeypatch.setenv("RECORDING_ENABLED", "true")
    monkeypatch.setenv("STORAGE_BACKEND", "local_fs")
    monkeypatch.setenv("STORAGE_LOCAL_ROOT", str(tmp_path))
    with TestClient(app) as client:
        r = client.get("/api/recording/status")
        assert r.status_code == 200
        body = r.json()
        assert "symbols" in body
        assert "retention" in body
        assert "storage" in body
        assert body["storage"]["backend"] == "local_fs"
        assert body["storage"]["reachable"] is True


def test_status_when_recording_disabled(monkeypatch, tmp_path: Path) -> None:
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    monkeypatch.setenv("RECORDING_ENABLED", "false")
    with TestClient(app) as client:
        r = client.get("/api/recording/status")
        assert r.status_code == 200
        assert r.json()["storage"]["backend"] == "disabled"
