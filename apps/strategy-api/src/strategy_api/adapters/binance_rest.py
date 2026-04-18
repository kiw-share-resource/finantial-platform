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
        retry_delay_s: float = 2.0,
        max_retries: int = 3,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._client = httpx.AsyncClient(base_url=self._base_url, timeout=timeout_s)
        self._retry_delay_s = retry_delay_s
        self._max_retries = max_retries

    async def aclose(self) -> None:
        await self._client.aclose()

    async def _get_page(
        self,
        symbol: str,
        start_ms: int,
        end_ms: int,
    ) -> list[dict[str, Any]]:
        """GET one page with exponential-backoff retries on 429/5xx.

        Retries up to `max_retries` times with delays
        `retry_delay_s * 2**(attempt-1)` — e.g. 2s, 4s, 8s by default.
        """
        params = {
            "symbol": symbol,
            "startTime": start_ms,
            "endTime": end_ms,
            "limit": PAGE_LIMIT,
        }
        for attempt in range(1, self._max_retries + 1):
            resp = await self._client.get("/fapi/v1/aggTrades", params=params)
            is_last = attempt == self._max_retries
            if resp.status_code in RETRY_STATUSES and not is_last:
                delay = self._retry_delay_s * (2 ** (attempt - 1))
                logger.warning(
                    "binance aggTrades %d (attempt %d/%d) — retrying after %.1fs",
                    resp.status_code,
                    attempt,
                    self._max_retries,
                    delay,
                )
                await asyncio.sleep(delay)
                continue
            resp.raise_for_status()
            data: list[dict[str, Any]] = resp.json()
            return data
        # Unreachable: loop either returns or raises.
        raise RuntimeError("unreachable")

    async def get_klines(
        self, symbol: str, interval: str = "1m", limit: int = 30,
    ) -> list[list[Any]]:
        """Fetch the last `limit` klines for `symbol` at `interval`.

        Returns Binance's raw row format: `[open_ms, open, high, low, close,
        volume, close_ms, ...]`. Caller parses the fields it needs.
        """
        resp = await self._client.get(
            "/fapi/v1/klines",
            params={"symbol": symbol, "interval": interval, "limit": limit},
        )
        resp.raise_for_status()
        data: list[list[Any]] = resp.json()
        return data

    async def get_exchange_info(self) -> dict[str, str]:
        """Fetch /fapi/v1/exchangeInfo and return {symbol: tickSize}.

        Only symbols that expose a PRICE_FILTER are included. Values are
        returned as raw strings from the API (callers decide how to parse —
        Decimal is typical).
        """
        resp = await self._client.get("/fapi/v1/exchangeInfo")
        resp.raise_for_status()
        data: dict[str, Any] = resp.json()
        out: dict[str, str] = {}
        for entry in data.get("symbols", []):
            sym = entry.get("symbol")
            tick: str | None = None
            for f in entry.get("filters", []):
                if f.get("filterType") == "PRICE_FILTER":
                    tick = f.get("tickSize")
                    break
            if sym and tick is not None:
                out[sym] = tick
        return out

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
