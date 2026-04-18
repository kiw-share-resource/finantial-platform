"""FastAPI app entrypoint with CandleManager lifespan.

Reads the EXCHANGE env var to choose a trade adapter:
  - "binance" (default): BinanceTradeAdapter + BinanceRestClient (backfill)
  - "synthetic": SyntheticTradeGenerator, no backfill
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import os
from collections.abc import AsyncIterator, Mapping
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from strategy_api.adapters.binance_rest import BinanceRestClient
from strategy_api.adapters.binance_trade_adapter import BinanceTradeAdapter
from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.api.deps import CandleManager
from strategy_api.api.routes.candles import router as candles_router
from strategy_api.api.routes.health import router as health_router

logger = logging.getLogger(__name__)


def build_adapter(
    env: Mapping[str, str],
    symbol: str = "BTCUSDT",
) -> tuple[object, BinanceRestClient | None]:
    """Factory used by lifespan and tests.

    Returns (trade_adapter, rest_client_or_None).
    """
    exchange = env.get("EXCHANGE", "binance").lower()
    if exchange == "binance":
        ws_url = env.get("BINANCE_WS_URL", "wss://fstream.binance.com/ws")
        rest_url = env.get("BINANCE_REST_URL", "https://fapi.binance.com")
        adapter = BinanceTradeAdapter(ws_url=ws_url, symbol=symbol)
        rest = BinanceRestClient(base_url=rest_url)
        return adapter, rest
    if exchange == "synthetic":
        return SyntheticTradeGenerator(symbol), None
    raise ValueError(f"Unknown EXCHANGE={exchange!r}; expected 'binance' or 'synthetic'")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    symbol = os.environ.get("STRATEGY_SYMBOL", "BTCUSDT")
    adapter, rest = build_adapter(os.environ, symbol=symbol)
    manager = CandleManager(adapter, interval_s=60.0, forming_push_interval_s=5.0)

    backfill_hours = int(os.environ.get("BINANCE_BACKFILL_HOURS", "1"))
    if rest is not None and backfill_hours > 0:
        try:
            await manager.backfill(rest=rest, symbol=symbol, hours=backfill_hours)
            logger.info("backfilled %d candles", len(manager._closed))
        except Exception:  # noqa: BLE001
            logger.warning("backfill failed; starting with empty buffer", exc_info=True)

    app.state.candle_manager = manager
    task = asyncio.create_task(manager.run())
    try:
        yield
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        if rest is not None:
            await rest.aclose()


app = FastAPI(title="strategy-api", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3010"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(health_router)
app.include_router(candles_router)
