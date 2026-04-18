"""Unit tests for CandleManager.backfill — hydrates closed-candle buffer."""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

from strategy_api.api.deps import CandleManager

FIXTURES = Path(__file__).parent.parent.parent / "fixtures"


class _FakeRestClient:
    def __init__(self, trades: list[dict[str, Any]]) -> None:
        self._trades = trades
        self.calls: list[tuple[str, int, int]] = []

    async def get_agg_trades(
        self, symbol: str, start_ms: int, end_ms: int,
    ) -> list[dict[str, Any]]:
        self.calls.append((symbol, start_ms, end_ms))
        return [t for t in self._trades if start_ms <= int(t["T"]) <= end_ms]


class _NoopGenerator:
    """Satisfies _TradeSource without producing trades."""

    symbol = "BTCUSDT"
    start_price = Decimal("65000")

    async def trade_stream(self, symbol: str):  # type: ignore[no-untyped-def]
        if False:
            yield  # pragma: no cover


def _load_fixture() -> list[dict[str, Any]]:
    return json.loads((FIXTURES / "binance_agg_trades.json").read_text())


@pytest.mark.asyncio
async def test_backfill_hydrates_closed_candles() -> None:
    trades = _load_fixture()
    rest = _FakeRestClient(trades)
    mgr = CandleManager(_NoopGenerator(), interval_s=60.0, forming_push_interval_s=5.0)

    # The fixture spans two UTC minutes starting at 1713456000000 ms.
    await mgr.backfill(rest=rest, symbol="BTCUSDT", hours=1, now_ms=1713456120000)

    # Two minute windows in the fixture → two closed candles.
    assert len(mgr._closed) == 2
    assert all(c.is_closed for c in mgr._closed)
    first = mgr._closed[0]
    second = mgr._closed[1]
    assert first.open_time < second.open_time
    # First window: trades 1000001..1000010 (10 levels in [65000..65005.5])
    assert len(first.levels) > 0
    # Second window: trades 1000011..1000020
    assert len(second.levels) > 0


@pytest.mark.asyncio
async def test_backfill_empty_response_leaves_buffer_empty() -> None:
    rest = _FakeRestClient([])
    mgr = CandleManager(_NoopGenerator(), interval_s=60.0, forming_push_interval_s=5.0)
    await mgr.backfill(rest=rest, symbol="BTCUSDT", hours=1, now_ms=1713456120000)
    assert len(mgr._closed) == 0


@pytest.mark.asyncio
async def test_backfill_groups_by_utc_minute_boundary() -> None:
    """Two trades in the same minute → one candle; one in the next minute → second candle."""
    trades = [
        {"e": "aggTrade", "E": 0, "T": 1713456000100, "s": "BTCUSDT",
         "a": 1, "p": "65000", "q": "0.1", "f": 1, "l": 1, "m": False},
        {"e": "aggTrade", "E": 0, "T": 1713456030100, "s": "BTCUSDT",
         "a": 2, "p": "65001", "q": "0.1", "f": 2, "l": 2, "m": True},
        {"e": "aggTrade", "E": 0, "T": 1713456060100, "s": "BTCUSDT",
         "a": 3, "p": "65002", "q": "0.1", "f": 3, "l": 3, "m": False},
    ]
    rest = _FakeRestClient(trades)
    mgr = CandleManager(_NoopGenerator(), interval_s=60.0, forming_push_interval_s=5.0)
    await mgr.backfill(rest=rest, symbol="BTCUSDT", hours=1, now_ms=1713456120000)
    assert len(mgr._closed) == 2


@pytest.mark.asyncio
async def test_backfill_survives_rest_failure() -> None:
    class _BrokenRest:
        async def get_agg_trades(self, *_a: Any, **_kw: Any) -> list[dict[str, Any]]:
            raise RuntimeError("boom")

    mgr = CandleManager(_NoopGenerator(), interval_s=60.0, forming_push_interval_s=5.0)
    # Should log + return, not raise.
    await mgr.backfill(rest=_BrokenRest(), symbol="BTCUSDT", hours=1, now_ms=1713456120000)
    assert len(mgr._closed) == 0
