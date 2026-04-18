"""Unit tests for SymbolRegistry + parse_symbols."""

from __future__ import annotations

import asyncio

import pytest

from strategy_api.api.symbol_registry import (
    DEFAULT_SYMBOLS,
    SymbolEntry,
    SymbolRegistry,
    parse_symbols,
)


# ---------- parse_symbols ----------


def test_parse_symbols_none_returns_default() -> None:
    assert parse_symbols(None) == list(DEFAULT_SYMBOLS)


def test_parse_symbols_empty_string_returns_default() -> None:
    assert parse_symbols("") == list(DEFAULT_SYMBOLS)
    assert parse_symbols("   ") == list(DEFAULT_SYMBOLS)


def test_parse_symbols_splits_csv_and_uppercases() -> None:
    assert parse_symbols("btcusdt,ethusdt") == ["BTCUSDT", "ETHUSDT"]


def test_parse_symbols_strips_whitespace() -> None:
    assert parse_symbols(" BTCUSDT , ETHUSDT ") == ["BTCUSDT", "ETHUSDT"]


def test_parse_symbols_dedupes_preserving_order() -> None:
    assert parse_symbols("BTCUSDT,ETHUSDT,btcusdt") == ["BTCUSDT", "ETHUSDT"]


def test_parse_symbols_all_empty_tokens_raises() -> None:
    with pytest.raises(ValueError, match="no symbols"):
        parse_symbols(",,  ,,")


# ---------- SymbolRegistry ----------


class _FakeManager:
    pass


def test_registry_add_and_get() -> None:
    r = SymbolRegistry()
    mgr = _FakeManager()
    # A bare object stands in for the asyncio.Task — we only test storage here.
    entry = SymbolEntry(manager=mgr, task=None, rest=None)  # type: ignore[arg-type]
    r.add("BTCUSDT", entry=entry)
    got = r.get("BTCUSDT")
    assert got is entry


def test_registry_get_unknown_returns_none() -> None:
    r = SymbolRegistry()
    assert r.get("DOGEUSDT") is None


def test_registry_add_normalises_to_uppercase() -> None:
    r = SymbolRegistry()
    entry = SymbolEntry(manager=_FakeManager(), task=None, rest=None)  # type: ignore[arg-type]
    r.add("btcusdt", entry=entry)
    assert r.get("BTCUSDT") is entry
    assert r.get("btcusdt") is entry  # convenience: lookup is case-insensitive


def test_registry_symbols_returns_insertion_order() -> None:
    r = SymbolRegistry()
    for sym in ("BTCUSDT", "ETHUSDT", "SOLUSDT"):
        r.add(sym, entry=SymbolEntry(manager=_FakeManager(), task=None, rest=None))  # type: ignore[arg-type]
    assert r.symbols() == ["BTCUSDT", "ETHUSDT", "SOLUSDT"]


def test_registry_iter_yields_entries() -> None:
    r = SymbolRegistry()
    entries = [SymbolEntry(manager=_FakeManager(), task=None, rest=None) for _ in range(3)]  # type: ignore[arg-type]
    for sym, e in zip(("A", "B", "C"), entries, strict=True):
        r.add(sym, entry=e)
    assert list(r) == entries
