"""divergence_v1 — enter on bullish/bearish price-CVD divergence, exit on opposite or after N bars."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureSnapshot
from strategy_api.domain.strategies.base import Position, Signal


@dataclass(frozen=True)
class DivergenceV1:
    """Stateless strategy. All state lives in the Position argument.

    Entry:  flat + bullish divergence  →  long.
            flat + bearish divergence  →  short.
    Exit:   opposite divergence, or held for >= max_holding_bars.
    Size:   starting_capital / entry_price (base units).
    """

    starting_capital: Decimal
    max_holding_bars: int = 30
    key: str = "divergence_v1"

    def on_bar(
        self,
        bar: FPCandle,
        features: FeatureSnapshot,
        position: Position,
    ) -> Signal:
        div = features.divergence

        if position.side == "flat":
            if div == "bullish":
                size = self.starting_capital / bar.close
                return Signal(target="long", size=size)
            if div == "bearish":
                size = self.starting_capital / bar.close
                return Signal(target="short", size=size)
            return Signal(target="flat", size=Decimal("0"))

        opposite = ("bearish" if position.side == "long" else "bullish")
        if div == opposite:
            return Signal(target="flat", size=Decimal("0"), exit_reason="opposite_signal")

        if position.entry_time is not None:
            elapsed_bars = int((bar.close_time - position.entry_time).total_seconds() // 60)
            if elapsed_bars >= self.max_holding_bars:
                return Signal(target="flat", size=Decimal("0"), exit_reason="time_stop")

        return Signal(target=position.side, size=position.size)
