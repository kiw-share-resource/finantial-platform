"""Tunable parameters for FeatureAggregator (Spec #3.2).

Defaults match the values previously hardcoded inside the aggregator
constructor and the feature-function signatures, so FeatureParams()
is behavior-identical to pre-Spec-#3.2.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal


@dataclass(frozen=True)
class FeatureParams:
    slope_n: int = 20
    divergence_lookback: int = 8
    stacked_min_ratio: Decimal = Decimal("3")
    value_area_coverage: Decimal = Decimal("0.70")
