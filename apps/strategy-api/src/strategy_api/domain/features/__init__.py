"""Pure-function order-flow features.

Each submodule holds one family of pure calculators (delta, profile,
slope, divergence). The :class:`FeatureSnapshot` dataclass is the wire-
independent record emitted by :class:`FeatureAggregator` on every WS
event.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal
from typing import Literal

from strategy_api.domain.features.delta import cvd, delta_bar, delta_trade
from strategy_api.domain.features.divergence import price_cvd_divergence
from strategy_api.domain.features.params import FeatureParams
from strategy_api.domain.features.profile import poc, stacked_imbalance_len, value_area
from strategy_api.domain.features.slope import cvd_slope

DivergenceState = Literal["bullish", "bearish", "none"]

HISTORY_LENGTH = 30


@dataclass(frozen=True)
class FeatureSnapshot:
    """Snapshot of all 8 v1 features at a single point in time.

    `history` is a mapping from feature name to the last up-to-HISTORY_LENGTH
    values (oldest → newest). `value_area_bar` and `divergence` are not included
    in history (range and enum respectively — not meaningful as a sparkline).
    """

    delta_trade: Decimal
    cvd: Decimal
    delta_bar: Decimal
    poc_bar: Decimal | None
    value_area_bar: tuple[Decimal, Decimal] | None
    stacked_imb_len_bar: int
    cvd_slope_n: Decimal
    divergence: DivergenceState
    history: dict[str, list[Decimal]] = field(default_factory=dict)


__all__ = [
    "FeatureParams",
    "FeatureSnapshot",
    "HISTORY_LENGTH",
    "DivergenceState",
    "cvd",
    "delta_bar",
    "delta_trade",
    "poc",
    "price_cvd_divergence",
    "stacked_imbalance_len",
    "value_area",
    "cvd_slope",
]
