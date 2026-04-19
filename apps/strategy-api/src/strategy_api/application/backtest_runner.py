"""BacktestRunner — drives one strategy over a bar sequence and produces a deterministic result.

Pure orchestration: no I/O, no DB. Caller is responsible for loading candles
and persisting BacktestResult.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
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


@dataclass
class BacktestRunner:
    strategy: Strategy
    starting_capital: Decimal

    def run(self, *, candles: Iterable[FPCandle]) -> BacktestResult:
        candles_list = list(candles)
        if not candles_list:
            return BacktestResult(
                starting_capital=self.starting_capital,
                final_equity=self.starting_capital,
                trades=(),
                equity_points=(),
            )

        aggregator = FeatureAggregator()
        pnl = PnlState.initial(self.starting_capital)
        equity_points: list[EquityPoint] = []
        pending_signal: Signal | None = None

        for bar in candles_list:
            aggregator.on_close(bar)
            snapshot = aggregator.snapshot()

            # Apply the PREVIOUS bar's pending signal at this bar's open.
            if pending_signal is not None:
                result = next_bar_open_fill(
                    signal=pending_signal,
                    position=pnl.position,
                    next_bar=bar,
                )
                if isinstance(result, Fill):
                    pnl = apply_fill(pnl, result)
                elif isinstance(result, list):
                    for f in result:
                        pnl = apply_fill(pnl, f)
                pending_signal = None

            # Ask strategy for a signal on this bar's close.
            pending_signal = self.strategy.on_bar(bar, snapshot, pnl.position)

            # Mark to market at this bar's close.
            equity = mark_to_market(pnl, mark_price=bar.close)
            equity_points.append(
                EquityPoint(bar_time=bar.close_time, equity=equity, position=pnl.position.side)
            )

        return BacktestResult(
            starting_capital=self.starting_capital,
            final_equity=equity_points[-1].equity if equity_points else self.starting_capital,
            trades=pnl.trades,
            equity_points=tuple(equity_points),
        )
