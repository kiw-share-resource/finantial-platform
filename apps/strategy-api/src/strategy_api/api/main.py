"""FastAPI app entrypoint with per-symbol CandleManager lifespan.

Reads the EXCHANGE env var to choose a trade adapter (see build_adapter):
  - "binance" (default): BinanceTradeAdapter + BinanceRestClient (backfill)
  - "synthetic": SyntheticTradeGenerator, no backfill

Reads STRATEGY_SYMBOLS (CSV, default BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT) and
spins up one CandleManager per symbol eagerly at startup. Backfills run
concurrently via asyncio.gather.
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
from strategy_api.api.routes.symbols import router as symbols_router
from strategy_api.api.symbol_registry import (
    SymbolEntry,
    SymbolRegistry,
    parse_symbols,
)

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


async def _init_symbol(
    env: Mapping[str, str], symbol: str, backfill_hours: int,
) -> SymbolEntry:
    """Build adapter + manager for one symbol, run backfill, start run() task.

    Backfill failures are logged and swallowed — the live stream still starts.
    """
    adapter, rest = build_adapter(env, symbol=symbol)
    manager = CandleManager(adapter, interval_s=60.0, forming_push_interval_s=5.0)
    if rest is not None and backfill_hours > 0:
        try:
            await manager.backfill(rest=rest, symbol=symbol, hours=backfill_hours)
            logger.info("backfilled %d candles for %s", len(manager._closed), symbol)
        except Exception:  # noqa: BLE001
            logger.warning(
                "backfill failed for %s; starting with empty buffer",
                symbol, exc_info=True,
            )
    task = asyncio.create_task(manager.run(), name=f"candle-manager-{symbol}")
    return SymbolEntry(manager=manager, task=task, rest=rest)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    if "STRATEGY_SYMBOL" in os.environ and "STRATEGY_SYMBOLS" not in os.environ:
        logger.warning(
            "STRATEGY_SYMBOL is deprecated; use STRATEGY_SYMBOLS (plural) "
            "with a comma-separated whitelist. Ignoring STRATEGY_SYMBOL."
        )

    symbols = parse_symbols(os.environ.get("STRATEGY_SYMBOLS"))
    backfill_hours = int(os.environ.get("BINANCE_BACKFILL_HOURS", "1"))

    entries = await asyncio.gather(
        *(_init_symbol(os.environ, sym, backfill_hours) for sym in symbols)
    )
    registry = SymbolRegistry()
    for sym, entry in zip(symbols, entries, strict=True):
        registry.add(sym, entry=entry)

    app.state.symbol_registry = registry
    # Legacy attribute for any caller that still reads candle_manager — points
    # at the first symbol's manager. Removed in Task 5 once routes migrate.
    app.state.candle_manager = entries[0].manager

    try:
        yield
    finally:
        for entry in registry:
            if entry.task is not None:
                entry.task.cancel()
        for entry in registry:
            if entry.task is not None:
                with contextlib.suppress(asyncio.CancelledError):
                    await entry.task
            if entry.rest is not None:
                await entry.rest.aclose()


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
app.include_router(symbols_router)
