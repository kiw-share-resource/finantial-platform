"""Bar-level Strategy Protocol + Signal / Position value types.

Spec #3: strategies react only on closed bars. Spec #5 will add on_trade()
for sub-bar fills; this Protocol extends by adding an optional method,
so every Spec #3 strategy stays forward-compatible.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Literal, Protocol, runtime_checkable

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureSnapshot

Side = Literal["flat", "long", "short"]


ExitReason = Literal["time_stop", "opposite_signal", "end_of_window"]


@dataclass(frozen=True)
class Signal:
    """Strategy's desired target position at the end of a bar."""

    target: Side
    size: Decimal  # base-unit size for a long/short target; ignored when target='flat'
    exit_reason: ExitReason | None = None  # set only when target='flat' AND closing an open position


@dataclass(frozen=True)
class Position:
    """Current position state passed into strategy.on_bar()."""

    side: Side
    size: Decimal
    entry_price: Decimal
    entry_time: datetime | None

    @staticmethod
    def flat() -> Position:
        return Position(side="flat", size=Decimal("0"), entry_price=Decimal("0"), entry_time=None)


@runtime_checkable
class Strategy(Protocol):
    """Bar-level strategy — returns the desired target position for the next bar."""

    key: str

    def on_bar(
        self,
        bar: FPCandle,
        features: FeatureSnapshot,
        position: Position,
    ) -> Signal: ...
