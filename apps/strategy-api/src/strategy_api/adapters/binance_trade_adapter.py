"""Binance USD-M futures `@aggTrade` WebSocket adapter.

Yields TradeEvents forever. Reconnects with exponential backoff on any
error. Message parsing is a free function (`parse_agg_trade`) so it's
testable without WS plumbing.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import AsyncIterator, Callable
from decimal import Decimal
from typing import Any

import websockets
from websockets.exceptions import ConnectionClosed

from strategy_api.domain.events import TradeEvent

logger = logging.getLogger(__name__)


def parse_agg_trade(msg: dict[str, Any]) -> TradeEvent:
    """Convert a Binance WS aggTrade JSON dict into a domain TradeEvent.

    WS format includes `e: "aggTrade"` and `s: "BTCUSDT"` wrapper fields.
    """
    if msg.get("e") != "aggTrade":
        raise ValueError(f"not an aggTrade event: e={msg.get('e')!r}")
    return TradeEvent(
        timestamp_ns=int(msg["T"]) * 1_000_000,
        symbol=str(msg["s"]),
        trade_id=int(msg["a"]),
        price=Decimal(str(msg["p"])),
        quantity=Decimal(str(msg["q"])),
        is_buyer_maker=bool(msg["m"]),
    )


def parse_rest_agg_trade(msg: dict[str, Any], symbol: str) -> TradeEvent:
    """Convert a Binance REST `/fapi/v1/aggTrades` dict into a TradeEvent.

    REST format has NO `e` or `s` fields — just the raw aggregated trade
    object. Symbol is provided by the caller since the response itself
    doesn't include it.
    """
    return TradeEvent(
        timestamp_ns=int(msg["T"]) * 1_000_000,
        symbol=symbol,
        trade_id=int(msg["a"]),
        price=Decimal(str(msg["p"])),
        quantity=Decimal(str(msg["q"])),
        is_buyer_maker=bool(msg["m"]),
    )


# Default connector: the real websockets library. Tests inject a fake.
ConnectFn = Callable[[str], Any]


def _default_connect(url: str) -> Any:
    return websockets.connect(url, ping_interval=20, ping_timeout=20)


class BinanceTradeAdapter:
    """Implements ExchangeAdapter.trade_stream against Binance USD-M futures.

    Other ExchangeAdapter methods raise NotImplementedError — depth and
    liquidation streams are out of scope for Phase 4b-1.
    """

    name = "binance-usdm"
    # Required by _TradeSource protocol in CandleManager. Binance provides
    # no meaningful "start price"; the first real trade overrides it.
    start_price: Decimal = Decimal("0")

    def __init__(
        self,
        ws_url: str = "wss://fstream.binance.com/ws",
        symbol: str = "BTCUSDT",
        connect_fn: ConnectFn | None = None,
        backoff_start_s: float = 1.0,
        backoff_max_s: float = 30.0,
    ) -> None:
        self._ws_url = ws_url.rstrip("/")
        self.symbol = symbol
        self._connect_fn = connect_fn or _default_connect
        self._backoff_start_s = backoff_start_s
        self._backoff_max_s = backoff_max_s
        self._current_backoff_s = backoff_start_s

    def _next_backoff(self) -> float:
        current = self._current_backoff_s
        self._current_backoff_s = min(current * 2, self._backoff_max_s)
        return current

    def _reset_backoff(self) -> None:
        self._current_backoff_s = self._backoff_start_s

    def _stream_url(self, symbol: str) -> str:
        return f"{self._ws_url}/{symbol.lower()}@aggTrade"

    async def trade_stream(self, symbol: str) -> AsyncIterator[TradeEvent]:
        url = self._stream_url(symbol)
        while True:
            try:
                async with self._connect_fn(url) as ws:
                    self._reset_backoff()
                    async for raw in ws:
                        event = self._safe_parse(raw)
                        if event is not None:
                            yield event
            except (ConnectionClosed, OSError) as exc:
                delay = self._next_backoff()
                logger.warning(
                    "binance ws disconnected (%r) — reconnecting in %.1fs",
                    exc, delay,
                )
                await asyncio.sleep(delay)
            except Exception:  # noqa: BLE001
                delay = self._next_backoff()
                logger.exception(
                    "binance ws unexpected error — reconnecting in %.1fs",
                    delay,
                )
                await asyncio.sleep(delay)

    def _safe_parse(self, raw: str | bytes) -> TradeEvent | None:
        try:
            msg = json.loads(raw)
        except (ValueError, TypeError) as exc:
            logger.warning("binance ws bad JSON: %r", exc)
            return None
        try:
            return parse_agg_trade(msg)
        except (ValueError, KeyError) as exc:
            logger.warning("binance ws bad message: %r", exc)
            return None

    async def snapshot(self, symbol: str) -> Any:
        raise NotImplementedError("snapshot not implemented in Phase 4b-1")

    def depth_stream(self, symbol: str) -> AsyncIterator[Any]:
        raise NotImplementedError("depth_stream not implemented in Phase 4b-1")

    def liquidation_stream(self, symbol: str) -> AsyncIterator[Any]:
        raise NotImplementedError("liquidation_stream not implemented in Phase 4b-1")
