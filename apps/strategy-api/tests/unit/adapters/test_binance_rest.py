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


@pytest.mark.asyncio
async def test_paginates_across_multiple_pages() -> None:
    """Full page (1000 entries) should trigger another request with advanced startTime."""
    base = "https://fapi.binance.com"
    page_one = [
        {"a": i, "p": "65000.00", "q": "0.1", "T": 1713456000000 + i, "m": False}
        for i in range(1000)
    ]
    page_two = [
        {"a": 1001, "p": "65001.00", "q": "0.1", "T": 1713456000000 + 1000, "m": False},
    ]
    async with respx.mock(base_url=base) as mock:
        route = mock.get("/fapi/v1/aggTrades").mock(
            side_effect=[
                httpx.Response(200, json=page_one),
                httpx.Response(200, json=page_two),
            ]
        )
        client = BinanceRestClient(base_url=base)
        result = await client.get_agg_trades(
            "BTCUSDT", start_ms=1713456000000, end_ms=1713456060000,
        )
        assert route.call_count == 2
        assert len(result) == 1001
        # Second call uses last trade's T + 1 as startTime.
        second_req = route.calls[1].request
        assert "startTime=" + str(1713456000000 + 999 + 1) in str(second_req.url)
    await client.aclose()


@pytest.mark.asyncio
async def test_stops_when_page_is_short() -> None:
    """A page with fewer than PAGE_LIMIT trades is the last page."""
    base = "https://fapi.binance.com"
    only_page = [
        {"a": 1, "p": "65000", "q": "0.1", "T": 1713456000100, "m": False},
        {"a": 2, "p": "65001", "q": "0.1", "T": 1713456000200, "m": False},
    ]
    async with respx.mock(base_url=base) as mock:
        route = mock.get("/fapi/v1/aggTrades").mock(
            return_value=httpx.Response(200, json=only_page)
        )
        client = BinanceRestClient(base_url=base)
        result = await client.get_agg_trades(
            "BTCUSDT", start_ms=1713456000000, end_ms=1713456060000,
        )
        assert route.call_count == 1
        assert len(result) == 2
    await client.aclose()


@pytest.mark.asyncio
async def test_stops_at_end_ms_boundary() -> None:
    """Paginator stops when last trade's T exceeds end_ms."""
    base = "https://fapi.binance.com"
    page_one = [
        {"a": i, "p": "65000", "q": "0.1", "T": 1713456000000 + i, "m": False}
        for i in range(1000)
    ]
    # last T in page_one is 1713456000999 — already past end_ms below
    async with respx.mock(base_url=base) as mock:
        route = mock.get("/fapi/v1/aggTrades").mock(
            return_value=httpx.Response(200, json=page_one),
        )
        client = BinanceRestClient(base_url=base)
        result = await client.get_agg_trades(
            "BTCUSDT", start_ms=1713456000000, end_ms=1713456000500,
        )
        assert route.call_count == 1
        assert len(result) == 1000
    await client.aclose()


@pytest.mark.asyncio
async def test_retries_once_on_429() -> None:
    base = "https://fapi.binance.com"
    async with respx.mock(base_url=base) as mock:
        route = mock.get("/fapi/v1/aggTrades").mock(
            side_effect=[
                httpx.Response(429, json={"code": -1003, "msg": "rate limit"}),
                httpx.Response(200, json=[{"a": 1, "p": "65000", "q": "0.1", "T": 1713456000100, "m": False}]),
            ]
        )
        client = BinanceRestClient(base_url=base, retry_delay_s=0.0)
        result = await client.get_agg_trades("BTCUSDT", start_ms=0, end_ms=99999999999999)
        assert route.call_count == 2
        assert len(result) == 1
    await client.aclose()


@pytest.mark.asyncio
async def test_raises_after_retry_exhausted() -> None:
    base = "https://fapi.binance.com"
    async with respx.mock(base_url=base) as mock:
        mock.get("/fapi/v1/aggTrades").mock(
            return_value=httpx.Response(503, json={"msg": "service unavailable"})
        )
        client = BinanceRestClient(base_url=base, retry_delay_s=0.0)
        with pytest.raises(httpx.HTTPStatusError):
            await client.get_agg_trades("BTCUSDT", start_ms=0, end_ms=99999999999999)
    await client.aclose()
