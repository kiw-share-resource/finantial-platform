"""BacktestRunner — drives one strategy over a bar sequence and produces a deterministic result.

Pure orchestration: no I/O, no DB. Caller is responsible for loading candles
and persisting BacktestResult.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal

from strategy_api.application.feature_aggregator import FeatureAggregator
from strategy_api.domain.backtest.fill import Fill, next_bar_open_fill
from strategy_api.domain.backtest.pnl import (
    PnlState,
    TradeRecord,
    apply_fill,
    mark_to_market,
)
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureParams, FeatureSnapshot
from strategy_api.domain.strategies import Signal, Strategy


@dataclass(frozen=True)
class EquityPoint:
    bar_time: datetime
    equity: Decimal
    position: str


@dataclass(frozen=True)
class BacktestResult:
    starting_capital: Decimal
    final_equity: Decimal
    trades: tuple[TradeRecord, ...]
    equity_points: tuple[EquityPoint, ...]


def _snapshot_to_wire(snap: FeatureSnapshot) -> dict[str, object]:
    """Serialise the scalar ``current`` block of a FeatureSnapshot — matches the wire shape stored on BacktestTrade."""
    return {
        "current": {
            "delta_trade": str(snap.delta_trade),
            "cvd": str(snap.cvd),
            "delta_bar": str(snap.delta_bar),
            "poc_bar": str(snap.poc_bar) if snap.poc_bar is not None else None,
            "value_area_bar": (
                [str(snap.value_area_bar[0]), str(snap.value_area_bar[1])]
                if snap.value_area_bar is not None
                else None
            ),
            "stacked_imb_len_bar": snap.stacked_imb_len_bar,
            "cvd_slope_n": str(snap.cvd_slope_n),
            "divergence": snap.divergence,
        },
    }


@dataclass
class BacktestRunner:
    strategy: Strategy
    starting_capital: Decimal
    feature_params: FeatureParams = field(default_factory=FeatureParams)

    def run(self, *, candles: Iterable[FPCandle]) -> BacktestResult:
        candles_list = list(candles)
        if not candles_list:
            return BacktestResult(
                starting_capital=self.starting_capital,
                final_equity=self.starting_capital,
                trades=(),
                equity_points=(),
            )

        aggregator = FeatureAggregator(self.feature_params)
        pnl = PnlState.initial(self.starting_capital)
        equity_points: list[EquityPoint] = []
        pending_signal: Signal | None = None

        for bar in candles_list:
            aggregator.on_close(bar)
            snapshot = aggregator.snapshot()
            wire_snap = _snapshot_to_wire(snapshot)

            # Apply the PREVIOUS bar's pending signal at this bar's open.
            # Tag the resulting fill(s) with the snapshot captured at this bar
            # — that becomes the entry or exit trace attached to the trade.
            if pending_signal is not None:
                result = next_bar_open_fill(
                    signal=pending_signal,
                    position=pnl.position,
                    next_bar=bar,
                )
                reason = pending_signal.exit_reason
                if isinstance(result, Fill):
                    pnl = apply_fill(pnl, result, snapshot=wire_snap, exit_reason=reason)
                elif isinstance(result, list):
                    for f in result:
                        pnl = apply_fill(pnl, f, snapshot=wire_snap, exit_reason=reason)
                pending_signal = None

            pending_signal = self.strategy.on_bar(bar, snapshot, pnl.position)

            equity = mark_to_market(pnl, mark_price=bar.close)
            equity_points.append(
                EquityPoint(bar_time=bar.close_time, equity=equity, position=pnl.position.side)
            )

        # Flush remaining open position at end-of-window using the last bar's close.
        if pnl.position.side != "flat" and candles_list:
            last = candles_list[-1]
            close_side = "close_long" if pnl.position.side == "long" else "close_short"
            flush_fill = Fill(
                side=close_side,
                price=last.close,
                size=pnl.position.size,
                time=last.close_time,
                fees=Decimal("0"),
            )
            pnl = apply_fill(pnl, flush_fill, snapshot=None, exit_reason="end_of_window")

        return BacktestResult(
            starting_capital=self.starting_capital,
            final_equity=equity_points[-1].equity if equity_points else self.starting_capital,
            trades=pnl.trades,
            equity_points=tuple(equity_points),
        )
