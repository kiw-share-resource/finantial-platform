"""REST client for Binance USD-M futures `/fapi/v1/aggTrades` endpoint.

Used by `CandleManager.backfill` at service startup to hydrate the in-memory
closed-candle buffer with the most recent N hours of aggregated trades.
Pagination and retry logic is added in later tasks.
"""

from __future__ import annotations

import logging
from typing import Any

import httpx

logger = logging.getLogger(__name__)

PAGE_LIMIT = 1000  # Binance max


class BinanceRestClient:
    def __init__(
        self,
        base_url: str = "https://fapi.binance.com",
        timeout_s: float = 10.0,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._client = httpx.AsyncClient(base_url=self._base_url, timeout=timeout_s)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def get_agg_trades(
        self,
        symbol: str,
        start_ms: int,
        end_ms: int,
    ) -> list[dict[str, Any]]:
        """Fetch aggregated trades from Binance in the window [start_ms, end_ms].

        Returns the raw dicts from Binance, ordered oldest → newest.
        Single-page only in this version; pagination added in Task 4.
        """
        params = {
            "symbol": symbol,
            "startTime": start_ms,
            "endTime": end_ms,
            "limit": PAGE_LIMIT,
        }
        resp = await self._client.get("/fapi/v1/aggTrades", params=params)
        resp.raise_for_status()
        data: list[dict[str, Any]] = resp.json()
        return data
