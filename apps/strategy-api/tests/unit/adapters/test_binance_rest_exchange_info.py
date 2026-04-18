"""Unit tests for BinanceRestClient.get_exchange_info."""

from __future__ import annotations

import httpx
import pytest
import respx

from strategy_api.adapters.binance_rest import BinanceRestClient


@pytest.mark.asyncio
async def test_get_exchange_info_returns_tick_sizes() -> None:
    base = "https://fapi.binance.com"
    payload = {
        "symbols": [
            {
                "symbol": "BTCUSDT",
                "filters": [
                    {"filterType": "PRICE_FILTER", "tickSize": "0.10"},
                    {"filterType": "LOT_SIZE", "stepSize": "0.001"},
                ],
            },
            {
                "symbol": "ETHUSDT",
                "filters": [
                    {"filterType": "PRICE_FILTER", "tickSize": "0.01"},
                ],
            },
        ],
    }
    async with respx.mock(base_url=base) as mock:
        mock.get("/fapi/v1/exchangeInfo").mock(return_value=httpx.Response(200, json=payload))
        client = BinanceRestClient(base_url=base)
        info = await client.get_exchange_info()
        assert info == {"BTCUSDT": "0.10", "ETHUSDT": "0.01"}
    await client.aclose()


@pytest.mark.asyncio
async def test_get_exchange_info_skips_symbols_without_price_filter() -> None:
    base = "https://fapi.binance.com"
    payload = {
        "symbols": [
            {"symbol": "WEIRD", "filters": [{"filterType": "LOT_SIZE", "stepSize": "1"}]},
            {
                "symbol": "BTCUSDT",
                "filters": [{"filterType": "PRICE_FILTER", "tickSize": "0.10"}],
            },
        ],
    }
    async with respx.mock(base_url=base) as mock:
        mock.get("/fapi/v1/exchangeInfo").mock(return_value=httpx.Response(200, json=payload))
        client = BinanceRestClient(base_url=base)
        info = await client.get_exchange_info()
        assert info == {"BTCUSDT": "0.10"}
    await client.aclose()
