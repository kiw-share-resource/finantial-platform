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
        """Fetch all aggregated trades in [start_ms, end_ms], paginating as needed.

        Binance returns up to PAGE_LIMIT (1000) trades per request, ordered
        oldest→newest. We advance startTime to `last_trade.T + 1` on each
        page and stop when:
          - the response has fewer than PAGE_LIMIT trades (no more data), OR
          - the last trade's T >= end_ms (we've covered the window).
        """
        trades: list[dict[str, Any]] = []
        cursor = start_ms
        while cursor < end_ms:
            params = {
                "symbol": symbol,
                "startTime": cursor,
                "endTime": end_ms,
                "limit": PAGE_LIMIT,
            }
            resp = await self._client.get("/fapi/v1/aggTrades", params=params)
            resp.raise_for_status()
            page: list[dict[str, Any]] = resp.json()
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
