"""Binance USD-M futures `@aggTrade` WebSocket adapter.

Implements `ExchangeAdapter.trade_stream`. Message parsing is split into a
free function `parse_agg_trade` so it's unit-testable without any WS plumbing.
Reconnection and the streaming iterator are added in later tasks.
"""

from __future__ import annotations

import logging
from decimal import Decimal
from typing import Any

from strategy_api.domain.events import TradeEvent

logger = logging.getLogger(__name__)


def parse_agg_trade(msg: dict[str, Any]) -> TradeEvent:
    """Convert a Binance aggTrade JSON dict into a domain TradeEvent.

    Raises ValueError if the message is not an aggTrade event.
    Raises KeyError if a required field is missing.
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
