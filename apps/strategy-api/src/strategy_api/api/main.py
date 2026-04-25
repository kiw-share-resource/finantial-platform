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
from decimal import Decimal
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from strategy_api.adapters.binance_rest import BinanceRestClient
from strategy_api.adapters.binance_trade_adapter import BinanceTradeAdapter
from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.api.bucket_sizes import (
    DEFAULT_BUCKET_SIZE,
    DEFAULT_TARGET_ROWS,
    DEFAULT_TICK_MULTIPLIER,
    compute_bucket_from_klines,
    resolve_bucket_sizes,
)
from strategy_api.api.deps import CandleManager
from strategy_api.api.routes.backtest import router as backtest_router
from strategy_api.api.routes.candles import router as candles_router
from strategy_api.api.routes.health import router as health_router
from strategy_api.api.routes.recording import router as recording_router
from strategy_api.api.routes.replay import router as replay_router
from strategy_api.api.routes.symbols import router as symbols_router
from strategy_api.api.symbol_registry import (
    SymbolEntry,
    SymbolRegistry,
    parse_symbols,
)
from strategy_api.recording.recorder import TradeRecorder
from strategy_api.recording.storage import LocalFsBackend

logger = logging.getLogger(__name__)


def _parse_retain_days(raw: str | None) -> int | None:
    """Parse RETENTION_TRADE_DAYS env var.

    Default (unset / empty / "none") = None = retention disabled. Bulk-ingest
    parquets are always preserved regardless. Set a positive int to enable a
    sliding-window prune of live-recorder chunks only.
    """
    if raw is None or raw.strip() == "" or raw.strip().lower() == "none":
        return None
    try:
        n = int(raw)
        return n if n > 0 else None
    except ValueError:
        logger.warning("RETENTION_TRADE_DAYS=%r invalid; treating as disabled", raw)
        return None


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


async def _resolve_bucket_sizes(
    env: Mapping[str, str], symbols: list[str],
) -> dict[str, Decimal]:
    """Derive per-symbol bucket sizes.

    Preferred strategy: fetch the last N 1-minute klines per symbol,
    compute avg(high-low) / BUCKET_TARGET_ROWS, and round to tickSize.
    Falls back to `tickSize × BUCKET_TICK_MULTIPLIER` when klines are
    missing, and to DEFAULT_BUCKET_SIZE on synthetic / total failure.
    """
    multiplier = int(env.get("BUCKET_TICK_MULTIPLIER", str(DEFAULT_TICK_MULTIPLIER)))
    target_rows = int(env.get("BUCKET_TARGET_ROWS", str(DEFAULT_TARGET_ROWS)))
    kline_lookback = int(env.get("BUCKET_KLINE_LOOKBACK", "30"))
    if env.get("EXCHANGE", "binance").lower() != "binance":
        return {sym: DEFAULT_BUCKET_SIZE for sym in symbols}
    rest_url = env.get("BINANCE_REST_URL", "https://fapi.binance.com")
    client = BinanceRestClient(base_url=rest_url)
    try:
        try:
            info = await client.get_exchange_info()
        except Exception:  # noqa: BLE001
            logger.warning(
                "exchangeInfo fetch failed; using default bucket for all symbols",
                exc_info=True,
            )
            return {sym: DEFAULT_BUCKET_SIZE for sym in symbols}
        fallback = resolve_bucket_sizes(symbols, info, multiplier=multiplier)
        out: dict[str, Decimal] = {}
        for sym in symbols:
            tick_raw = info.get(sym)
            tick: Decimal | None = None
            if tick_raw is not None:
                try:
                    tick = Decimal(tick_raw)
                except Exception:  # noqa: BLE001
                    tick = None
            if tick is None or tick <= 0:
                out[sym] = fallback[sym]
                continue
            try:
                klines = await client.get_klines(sym, interval="1m", limit=kline_lookback)
            except Exception:  # noqa: BLE001
                logger.warning(
                    "klines fetch failed for %s; using tick × multiplier fallback",
                    sym, exc_info=True,
                )
                out[sym] = fallback[sym]
                continue
            computed = compute_bucket_from_klines(klines, tick, target_rows=target_rows)
            out[sym] = computed if computed is not None else fallback[sym]
        return out
    finally:
        await client.aclose()


async def _init_symbol(
    env: Mapping[str, str], symbol: str, backfill_hours: int, bucket_size: Decimal,
    recorder: "TradeRecorder | None",
) -> SymbolEntry:
    """Build adapter + manager for one symbol, run backfill, start run() task.

    Backfill failures are logged and swallowed — the live stream still starts.
    """
    adapter, rest = build_adapter(env, symbol=symbol)
    manager = CandleManager(
        adapter, interval_s=60.0, forming_push_interval_s=5.0, bucket_size=bucket_size,
        recorder=recorder,
    )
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

    buckets = await _resolve_bucket_sizes(os.environ, symbols)
    for sym in symbols:
        logger.info("bucket_size for %s: %s", sym, buckets[sym])

    recorder: TradeRecorder | None = None
    if os.environ.get("RECORDING_ENABLED", "false").lower() == "true":
        backend_kind = os.environ.get("STORAGE_BACKEND", "local_fs").lower()
        if backend_kind == "local_fs":
            root = Path(os.environ.get("STORAGE_LOCAL_ROOT", "./data/recordings"))
            recorder = TradeRecorder(backend=LocalFsBackend(root=root))
            logger.info("recording: local_fs backend at %s", root)
        elif backend_kind == "minio":
            from strategy_api.recording.storage import MinioBackend
            recorder = TradeRecorder(backend=MinioBackend(
                endpoint=os.environ.get("MINIO_ENDPOINT", "http://localhost:9000"),
                access_key=os.environ["MINIO_ACCESS_KEY"],
                secret_key=os.environ["MINIO_SECRET_KEY"],
                bucket_trades=os.environ.get("MINIO_BUCKET_TRADES", "folio-trades"),
                bucket_candles=os.environ.get("MINIO_BUCKET_CANDLES", "folio-candles"),
            ))
            logger.info("recording: minio backend at %s", os.environ.get("MINIO_ENDPOINT"))
        else:
            logger.warning("unknown STORAGE_BACKEND=%r; recording disabled", backend_kind)
    app.state.recorder = recorder

    retention_task: asyncio.Task[None] | None = None
    if recorder is not None:
        from strategy_api.recording.retention import RetentionJob
        retention_job = RetentionJob(
            symbols_and_buckets={sym: buckets[sym] for sym in symbols},
            backend=recorder.backend,
            retain_trade_days=_parse_retain_days(os.environ.get("RETENTION_TRADE_DAYS")),
        )
        app.state.retention_job = retention_job
        retention_task = asyncio.create_task(retention_job.run_forever(), name="retention")
    else:
        app.state.retention_job = None

    entries = await asyncio.gather(
        *(_init_symbol(os.environ, sym, backfill_hours, buckets[sym], recorder) for sym in symbols)
    )
    registry = SymbolRegistry()
    for sym, entry in zip(symbols, entries, strict=True):
        registry.add(sym, entry=entry)

    app.state.symbol_registry = registry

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
        if retention_task is not None:
            retention_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await retention_task
        if recorder is not None:
            await recorder.close_all()


app = FastAPI(title="strategy-api", lifespan=lifespan)
_cors_origins = [
    o.strip()
    for o in os.environ.get(
        "CORS_ALLOW_ORIGINS",
        "http://localhost:3000,http://localhost:3001,http://localhost:3010",
    ).split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(health_router)
app.include_router(candles_router)
app.include_router(symbols_router)
app.include_router(replay_router)
app.include_router(recording_router)
app.include_router(backtest_router)
