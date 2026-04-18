"""REST client for Binance USD-M futures `/fapi/v1/aggTrades` endpoint."""

from __future__ import annotations

import asyncio
import logging
from typing import Any

import httpx

logger = logging.getLogger(__name__)

PAGE_LIMIT = 1000
RETRY_STATUSES = {429, 500, 502, 503, 504}


class BinanceRestClient:
    def __init__(
        self,
        base_url: str = "https://fapi.binance.com",
        timeout_s: float = 10.0,
        retry_delay_s: float = 1.0,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._client = httpx.AsyncClient(base_url=self._base_url, timeout=timeout_s)
        self._retry_delay_s = retry_delay_s

    async def aclose(self) -> None:
        await self._client.aclose()

    async def _get_page(
        self,
        symbol: str,
        start_ms: int,
        end_ms: int,
    ) -> list[dict[str, Any]]:
        """GET one page with a single retry on 429/5xx."""
        params = {
            "symbol": symbol,
            "startTime": start_ms,
            "endTime": end_ms,
            "limit": PAGE_LIMIT,
        }
        for attempt in (1, 2):
            resp = await self._client.get("/fapi/v1/aggTrades", params=params)
            if resp.status_code in RETRY_STATUSES and attempt == 1:
                logger.warning(
                    "binance aggTrades %d — retrying once after %.1fs",
                    resp.status_code,
                    self._retry_delay_s,
                )
                await asyncio.sleep(self._retry_delay_s)
                continue
            resp.raise_for_status()
            data: list[dict[str, Any]] = resp.json()
            return data
        # Unreachable: loop either returns or raises.
        raise RuntimeError("unreachable")

    async def get_agg_trades(
        self,
        symbol: str,
        start_ms: int,
        end_ms: int,
    ) -> list[dict[str, Any]]:
        """Fetch all aggregated trades in [start_ms, end_ms], paginating as needed."""
        trades: list[dict[str, Any]] = []
        cursor = start_ms
        while cursor < end_ms:
            page = await self._get_page(symbol, cursor, end_ms)
            if not page:
                break
            trades.extend(page)
            if len(page) < PAGE_LIMIT:
                break
            last_t = int(page[-1]["T"])
            if last_t >= end_ms:
                break
            cursor = last_t + 1
        return trades
