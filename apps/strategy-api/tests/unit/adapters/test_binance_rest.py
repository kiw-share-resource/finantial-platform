"""Unit tests for BinanceRestClient — single-page path."""

from __future__ import annotations

import httpx
import pytest
import respx

from strategy_api.adapters.binance_rest import BinanceRestClient


@pytest.mark.asyncio
async def test_single_page_returns_all_trades() -> None:
    """One response with fewer than 1000 trades should return verbatim."""
    base = "https://fapi.binance.com"
    payload = [
        {"a": 1, "p": "65000.00", "q": "0.1", "T": 1713456000100, "m": False},
        {"a": 2, "p": "65001.00", "q": "0.2", "T": 1713456000200, "m": True},
    ]
    async with respx.mock(base_url=base) as mock:
        mock.get("/fapi/v1/aggTrades").mock(return_value=httpx.Response(200, json=payload))
        client = BinanceRestClient(base_url=base)
        result = await client.get_agg_trades("BTCUSDT", start_ms=0, end_ms=99999999999999)
        assert result == payload
    await client.aclose()
