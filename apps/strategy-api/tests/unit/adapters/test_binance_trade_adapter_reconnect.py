"""Unit tests for BinanceTradeAdapter streaming + reconnection behavior.

The real adapter opens a websockets connection. For tests we inject a
fake async connect function that yields pre-scripted messages or raises.
"""

from __future__ import annotations

import json
from collections.abc import AsyncIterator
from decimal import Decimal
from pathlib import Path

import pytest
from websockets.exceptions import ConnectionClosed

from strategy_api.adapters.binance_trade_adapter import BinanceTradeAdapter

FIXTURES = Path(__file__).parent.parent.parent / "fixtures"


class _FakeWebSocket:
    def __init__(self, messages: list[str], raise_at_end: Exception | None = None) -> None:
        self._messages = list(messages)
        self._raise_at_end = raise_at_end
        self.closed = False

    async def __aenter__(self) -> "_FakeWebSocket":
        return self

    async def __aexit__(self, *_exc: object) -> None:
        self.closed = True

    def __aiter__(self) -> AsyncIterator[str]:
        return self

    async def __anext__(self) -> str:
        if not self._messages:
            if self._raise_at_end is not None:
                raise self._raise_at_end
            raise StopAsyncIteration
        return self._messages.pop(0)


def _load_fixture_messages() -> list[str]:
    raw = json.loads((FIXTURES / "binance_agg_trades.json").read_text())
    return [json.dumps(m) for m in raw]


@pytest.mark.asyncio
async def test_stream_yields_trade_events_from_ws_messages() -> None:
    messages = _load_fixture_messages()[:3]
    ws = _FakeWebSocket(messages)

    def fake_connect(url: str) -> _FakeWebSocket:  # noqa: ARG001
        return ws

    adapter = BinanceTradeAdapter(
        ws_url="wss://test", symbol="BTCUSDT",
        connect_fn=fake_connect,
        backoff_start_s=0.0, backoff_max_s=0.0,
    )
    events = []
    async for event in adapter.trade_stream("BTCUSDT"):
        events.append(event)
        if len(events) == 3:
            break
    assert len(events) == 3
    assert events[0].trade_id == 1000001
    assert events[0].price == Decimal("65000.00")


@pytest.mark.asyncio
async def test_stream_skips_malformed_message_and_continues() -> None:
    messages = [
        "{not-json",                                     # parse error
        json.dumps({"e": "depth", "a": 1}),              # wrong event
        json.dumps(json.loads(_load_fixture_messages()[0])),  # valid
    ]
    ws = _FakeWebSocket(messages)

    def fake_connect(url: str) -> _FakeWebSocket:  # noqa: ARG001
        return ws

    adapter = BinanceTradeAdapter(
        ws_url="wss://test", symbol="BTCUSDT",
        connect_fn=fake_connect,
        backoff_start_s=0.0, backoff_max_s=0.0,
    )
    events = []
    async for event in adapter.trade_stream("BTCUSDT"):
        events.append(event)
        if len(events) == 1:
            break
    assert len(events) == 1
    assert events[0].trade_id == 1000001


@pytest.mark.asyncio
async def test_stream_reconnects_on_closed_connection() -> None:
    first = _FakeWebSocket(
        [_load_fixture_messages()[0]],
        raise_at_end=ConnectionClosed(None, None),
    )
    second = _FakeWebSocket([_load_fixture_messages()[1]])
    sockets = [first, second]

    def fake_connect(url: str) -> _FakeWebSocket:  # noqa: ARG001
        return sockets.pop(0)

    adapter = BinanceTradeAdapter(
        ws_url="wss://test", symbol="BTCUSDT",
        connect_fn=fake_connect,
        backoff_start_s=0.0, backoff_max_s=0.0,
    )
    events = []
    async for event in adapter.trade_stream("BTCUSDT"):
        events.append(event)
        if len(events) == 2:
            break
    assert events[0].trade_id == 1000001  # from first socket
    assert events[1].trade_id == 1000002  # from reconnected socket


def test_backoff_sequence_doubles_and_caps() -> None:
    adapter = BinanceTradeAdapter(
        ws_url="wss://test", symbol="BTCUSDT",
        connect_fn=lambda _u: _FakeWebSocket([]),
        backoff_start_s=1.0, backoff_max_s=30.0,
    )
    seq = [adapter._next_backoff() for _ in range(8)]
    assert seq[:6] == [1.0, 2.0, 4.0, 8.0, 16.0, 30.0]
    # Capped at 30 thereafter
    assert all(b == 30.0 for b in seq[5:])


def test_backoff_resets_after_success() -> None:
    adapter = BinanceTradeAdapter(
        ws_url="wss://test", symbol="BTCUSDT",
        connect_fn=lambda _u: _FakeWebSocket([]),
        backoff_start_s=1.0, backoff_max_s=30.0,
    )
    adapter._next_backoff()  # 1
    adapter._next_backoff()  # 2
    adapter._next_backoff()  # 4
    adapter._reset_backoff()
    assert adapter._next_backoff() == 1.0
