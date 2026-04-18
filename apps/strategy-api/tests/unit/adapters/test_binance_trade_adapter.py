"""Unit tests for BinanceTradeAdapter message parsing."""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path

import pytest

from strategy_api.adapters.binance_trade_adapter import parse_agg_trade, parse_rest_agg_trade
from strategy_api.domain.events import TradeEvent

FIXTURES = Path(__file__).parent.parent.parent / "fixtures"


def _load_fixture() -> list[dict]:
    return json.loads((FIXTURES / "binance_agg_trades.json").read_text())


def test_parse_agg_trade_returns_trade_event() -> None:
    msg = _load_fixture()[0]
    event = parse_agg_trade(msg)
    assert isinstance(event, TradeEvent)
    assert event.symbol == "BTCUSDT"
    assert event.trade_id == 1000001
    assert event.price == Decimal("65000.00")
    assert event.quantity == Decimal("0.010")
    assert event.is_buyer_maker is False
    # T (1713456000100 ms) -> ns
    assert event.timestamp_ns == 1713456000100 * 1_000_000


def test_parse_agg_trade_preserves_decimal_precision() -> None:
    """Parsing must use Decimal from strings — no float contamination."""
    msg = {
        "e": "aggTrade", "E": 0, "T": 0, "s": "BTCUSDT", "a": 1,
        "p": "65000.123456789", "q": "0.0000001", "f": 1, "l": 1, "m": True,
    }
    event = parse_agg_trade(msg)
    assert event.price == Decimal("65000.123456789")
    assert event.quantity == Decimal("0.0000001")


def test_parse_agg_trade_is_buyer_maker_flag() -> None:
    msg = {
        "e": "aggTrade", "E": 0, "T": 0, "s": "BTCUSDT", "a": 1,
        "p": "65000", "q": "0.1", "f": 1, "l": 1, "m": True,
    }
    event = parse_agg_trade(msg)
    assert event.is_buyer_maker is True


def test_parse_agg_trade_rejects_wrong_event_type() -> None:
    msg = {"e": "depth", "E": 0, "T": 0, "s": "BTCUSDT"}
    with pytest.raises(ValueError, match="not an aggTrade"):
        parse_agg_trade(msg)


def test_parse_agg_trade_rejects_missing_field() -> None:
    msg = {"e": "aggTrade", "E": 0, "T": 0, "s": "BTCUSDT"}  # missing 'a', 'p', etc.
    with pytest.raises((KeyError, ValueError)):
        parse_agg_trade(msg)


# ---------- REST format (no `e` or `s` wrapper fields) ----------


def test_parse_rest_agg_trade_returns_trade_event() -> None:
    """REST /fapi/v1/aggTrades entries have no 'e' or 's' fields."""
    msg = {
        "a": 3257223859,
        "p": "75715.80",
        "q": "0.039",
        "T": 1776539565261,
        "m": True,
        "f": 7577089274,
        "l": 7577089274,
        "nq": "0.039",
    }
    event = parse_rest_agg_trade(msg, symbol="BTCUSDT")
    assert isinstance(event, TradeEvent)
    assert event.symbol == "BTCUSDT"  # taken from the caller, not the msg
    assert event.trade_id == 3257223859
    assert event.price == Decimal("75715.80")
    assert event.quantity == Decimal("0.039")
    assert event.is_buyer_maker is True
    assert event.timestamp_ns == 1776539565261 * 1_000_000


def test_parse_rest_agg_trade_uses_caller_symbol() -> None:
    """Symbol is NOT in the REST payload — parser must use the arg."""
    msg = {"a": 1, "p": "100", "q": "1", "T": 0, "m": False}
    event = parse_rest_agg_trade(msg, symbol="ETHUSDT")
    assert event.symbol == "ETHUSDT"


def test_parse_rest_agg_trade_preserves_decimal_precision() -> None:
    msg = {"a": 1, "p": "65000.123456789", "q": "0.0000001", "T": 0, "m": True}
    event = parse_rest_agg_trade(msg, symbol="BTCUSDT")
    assert event.price == Decimal("65000.123456789")
    assert event.quantity == Decimal("0.0000001")
