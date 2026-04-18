"""Unit tests for BinanceRestClient.get_klines."""

from __future__ import annotations

import httpx
import pytest
import respx

from strategy_api.adapters.binance_rest import BinanceRestClient


@pytest.mark.asyncio
async def test_get_klines_returns_ohlc_rows() -> None:
    base = "https://fapi.binance.com"
    # Binance kline rows: [open_ms, open, high, low, close, volume, close_ms, ...]
    payload = [
        [1_700_000_000_000, "75600.0", "75650.0", "75580.0", "75620.0", "12.3", 1_700_000_059_999],
        [1_700_000_060_000, "75620.0", "75670.0", "75610.0", "75660.0", "8.1", 1_700_000_119_999],
    ]
    async with respx.mock(base_url=base) as mock:
        mock.get("/fapi/v1/klines").mock(return_value=httpx.Response(200, json=payload))
        client = BinanceRestClient(base_url=base)
        rows = await client.get_klines("BTCUSDT", interval="1m", limit=2)
        assert rows == payload
    await client.aclose()
