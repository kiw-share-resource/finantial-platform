"""Per-symbol CandleManager registry used by the multi-symbol lifespan.

`SymbolRegistry` owns one `SymbolEntry(manager, task, rest)` per whitelisted
symbol. Lookups are case-insensitive (symbols stored uppercase). Routes read
the registry out of `app.state.symbol_registry` and return 400 / WS-1008
when a requested symbol is absent.
"""

from __future__ import annotations

import asyncio
from collections.abc import Iterator
from dataclasses import dataclass
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from strategy_api.adapters.binance_rest import BinanceRestClient
    from strategy_api.api.deps import CandleManager


DEFAULT_SYMBOLS: tuple[str, ...] = ("BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT")


def parse_symbols(raw: str | None) -> list[str]:
    """Parse a comma-separated symbols string.

    - `None` or empty/whitespace → returns `list(DEFAULT_SYMBOLS)`.
    - Tokens are stripped, uppercased, deduplicated preserving order.
    - A non-empty input that parses to zero symbols (e.g. ",,,") raises
      ValueError rather than falling back to defaults (the operator clearly
      meant *something* and got it wrong; silent default would be surprising).
    """
    if raw is None or not raw.strip():
        return list(DEFAULT_SYMBOLS)
    seen: dict[str, None] = {}
    for token in raw.split(","):
        sym = token.strip().upper()
        if sym and sym not in seen:
            seen[sym] = None
    if not seen:
        raise ValueError("no symbols parsed from input")
    return list(seen)


@dataclass(frozen=True)
class SymbolEntry:
    """One symbol's runtime state: manager + background task + REST client."""

    manager: "CandleManager"
    task: "asyncio.Task[None] | None"
    rest: "BinanceRestClient | None"


class SymbolRegistry:
    """Map of symbol → SymbolEntry, insertion-ordered."""

    def __init__(self) -> None:
        self._by_symbol: dict[str, SymbolEntry] = {}

    def add(self, symbol: str, *, entry: SymbolEntry) -> None:
        self._by_symbol[symbol.upper()] = entry

    def get(self, symbol: str) -> SymbolEntry | None:
        return self._by_symbol.get(symbol.upper())

    def symbols(self) -> list[str]:
        return list(self._by_symbol)

    def __iter__(self) -> Iterator[SymbolEntry]:
        return iter(self._by_symbol.values())
