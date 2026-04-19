"""FeatureAggregator — per-symbol live feature state.

Owned by CandleManager (one aggregator per whitelisted symbol). Updated
from the hot path: `.on_trade(trade)` on every aggTrade, `.on_close(candle)`
on every closed 1m bar. `.snapshot()` returns a frozen FeatureSnapshot
safe to serialize to the WS client.

Design note: this is the orchestrator; all math lives in
strategy_api.domain.features. This class owns only:
  - rolling windows (closed-candle history)
  - a 30-deep sparkline history per scalar feature
  - the `latest bar` levels for bar-scoped features

CVD accounting: the closed bar is authoritative (``delta_bar(levels)`` is
a ground-truth sum of signed trade quantities within the bar).
Intra-bar ``on_trade`` calls accumulate into a separate buffer that is
reset every ``on_close``, so trades and closes never double-count.
"""

from __future__ import annotations

from collections import deque
from decimal import Decimal

from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.events import TradeEvent
from strategy_api.domain.features import (
    HISTORY_LENGTH,
    FeatureParams,
    FeatureSnapshot,
    cvd_slope,
    delta_bar,
    delta_trade,
    poc,
    price_cvd_divergence,
    stacked_imbalance_len,
    value_area,
)


class FeatureAggregator:
    """Per-symbol feature state."""

    def __init__(self, params: FeatureParams | None = None) -> None:
        self._params = params or FeatureParams()
        self._last_delta_trade: Decimal = Decimal("0")
        self._running_cvd: Decimal = Decimal("0")
        self._intra_bar_cvd: Decimal = Decimal("0")
        self._last_closed_levels: list[FPLevel] = []
        self._cvd_history: deque[Decimal] = deque(maxlen=HISTORY_LENGTH)
        self._close_history: deque[Decimal] = deque(maxlen=HISTORY_LENGTH)
        self._delta_bar_history: deque[Decimal] = deque(maxlen=HISTORY_LENGTH)
        self._slope_history: deque[Decimal] = deque(maxlen=HISTORY_LENGTH)
        self._stacked_history: deque[Decimal] = deque(maxlen=HISTORY_LENGTH)

    # ---- hot-path updaters ----

    def on_trade(self, trade: TradeEvent) -> None:
        d = delta_trade(trade)
        self._last_delta_trade = d
        self._intra_bar_cvd += d

    def on_close(self, candle: FPCandle) -> None:
        self._last_closed_levels = list(candle.levels)
        dbar = delta_bar(candle.levels)
        simb = stacked_imbalance_len(candle.levels, min_ratio=self._params.stacked_min_ratio)
        # Closed bar is authoritative — reconcile the running CVD from bar
        # truth and clear the intra-bar buffer so the next bar starts fresh.
        self._running_cvd += dbar
        self._intra_bar_cvd = Decimal("0")
        self._delta_bar_history.append(dbar)
        self._stacked_history.append(Decimal(simb))
        self._cvd_history.append(self._running_cvd)
        self._close_history.append(candle.close)
        slope = cvd_slope(list(self._cvd_history), n=self._params.slope_n)
        self._slope_history.append(slope)

    # ---- read-only snapshot ----

    def snapshot(self) -> FeatureSnapshot:
        poc_now = poc(self._last_closed_levels)
        va = value_area(self._last_closed_levels, coverage=self._params.value_area_coverage)
        simb = int(self._stacked_history[-1]) if self._stacked_history else 0
        dbar = self._delta_bar_history[-1] if self._delta_bar_history else Decimal("0")
        slope = self._slope_history[-1] if self._slope_history else Decimal("0")
        div = price_cvd_divergence(
            list(self._close_history),
            list(self._cvd_history),
            lookback=self._params.divergence_lookback,
        )
        history = {
            "delta_bar": list(self._delta_bar_history),
            "cvd": list(self._cvd_history),
            "cvd_slope_n": list(self._slope_history),
            "stacked_imb_len_bar": list(self._stacked_history),
        }
        return FeatureSnapshot(
            delta_trade=self._last_delta_trade,
            cvd=self._running_cvd + self._intra_bar_cvd,
            delta_bar=dbar,
            poc_bar=poc_now,
            value_area_bar=va,
            stacked_imb_len_bar=simb,
            cvd_slope_n=slope,
            divergence=div,
            history=history,
        )
