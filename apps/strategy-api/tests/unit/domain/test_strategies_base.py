"""Unit tests for the bar-level Strategy Protocol + Signal/Position dataclasses."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.domain.strategies.base import Position, Signal, Strategy


def test_signal_is_frozen() -> None:
    s = Signal(target="long", size=Decimal("0.5"))
    try:
        s.target = "flat"  # type: ignore[misc]
    except Exception:
        return
    raise AssertionError("Signal should be frozen")


def test_position_flat_default() -> None:
    p = Position.flat()
    assert p.side == "flat"
    assert p.size == Decimal("0")
    assert p.entry_price == Decimal("0")


def test_strategy_protocol_accepts_concrete_implementation() -> None:
    class _Noop:
        key = "noop"

        def on_bar(self, bar, features, position):  # type: ignore[no-untyped-def]
            return Signal(target="flat", size=Decimal("0"))

    s: Strategy = _Noop()  # structural typing — must satisfy Protocol
    assert s.key == "noop"
