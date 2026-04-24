"""POST /api/backtest/execute — synchronous stateless compute endpoint.

Folio is the only caller; it owns the BacktestRun lifecycle and Postgres
persistence. Strategy-api runs the replay and returns the full result.
Typical 1-day run completes in < 2 seconds, so a blocking response is fine.

Data source (same policy as /api/replay):
- Window within the last 7 days: load trades from folio-trades/ and
  aggregate to 1m candles on the fly.
- Older: load pre-aggregated daily candles from folio-candles/.
"""

from __future__ import annotations

import logging
from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Request

from strategy_api.api.routes.schemas import (
    BacktestEquityPointOut,
    BacktestExecuteRequest,
    BacktestExecuteResponse,
    BacktestParams,
    BacktestTradeOut,
)
from strategy_api.application.backtest_runner import BacktestRunner
from strategy_api.application.candle_aggregator import aggregate_minute_by_minute
from strategy_api.domain.backtest.stats import (
    max_drawdown_pct,
    profit_factor,
    sharpe,
    win_rate,
)
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureParams
from strategy_api.domain.strategies.divergence_v1 import DivergenceV1
from strategy_api.recording.replay import load_trades

logger = logging.getLogger(__name__)
router = APIRouter()


async def _load_candles_for_window(
    request: Request,
    symbol: str,
    start: datetime,
    end: datetime,
) -> list[FPCandle]:
    """Load 1m candles for [start, end] by reading trades and aggregating.

    Both the live recorder and the binance.vision bulk ingest write to
    folio-trades/, so one code path covers current-day and historical ranges.
    The pre-aggregated folio-candles/ bucket is reserved for a future daily
    rollup job; when it lands, flip a feature flag here to prefer it.
    """
    recorder = request.app.state.recorder
    if recorder is None:
        raise HTTPException(503, detail="recording is disabled")
    registry = request.app.state.symbol_registry
    entry = registry.get(symbol)
    if entry is None:
        raise HTTPException(400, detail=f"symbol {symbol!r} not configured")

    backend = recorder.backend
    bucket = entry.manager._bucket_size
    sym = symbol.upper()

    trades = await load_trades(backend, sym, start, end)
    return aggregate_minute_by_minute(trades, bucket)


def _build_strategy(key: str, starting_capital: Decimal, *, max_holding_bars: int):
    if key == "divergence_v1":
        return DivergenceV1(starting_capital=starting_capital, max_holding_bars=max_holding_bars)
    raise HTTPException(400, detail=f"unknown strategy {key!r}")


@router.post("/api/backtest/execute", response_model=BacktestExecuteResponse)
async def execute(request: Request, req: BacktestExecuteRequest) -> BacktestExecuteResponse:
    candles = await _load_candles_for_window(request, req.symbol, req.start, req.end)

    if candles:
        first_open = candles[0].open
        last_close = candles[-1].close
        baseline_return = (last_close - first_open) / first_open if first_open > 0 else Decimal("0")
        baseline_pnl = baseline_return * req.starting_capital
    else:
        baseline_return = Decimal("0")
        baseline_pnl = Decimal("0")

    p = req.params or BacktestParams()

    strategy = _build_strategy(req.strategy, req.starting_capital, max_holding_bars=p.max_holding_bars)
    feature_params = FeatureParams(
        slope_n=p.slope_n,
        divergence_lookback=p.divergence_lookback,
        stacked_min_ratio=p.stacked_min_ratio,
        value_area_coverage=p.value_area_coverage,
    )
    runner = BacktestRunner(
        strategy=strategy,
        starting_capital=req.starting_capital,
        feature_params=feature_params,
    )
    result = runner.run(candles=candles)

    equity_seq = [pt.equity for pt in result.equity_points]
    trade_pnls = [t.pnl for t in result.trades]

    return BacktestExecuteResponse(
        final_equity=result.final_equity,
        sharpe=sharpe(equity_seq),
        max_drawdown_pct=max_drawdown_pct(equity_seq),
        win_rate=win_rate(trade_pnls),
        profit_factor=profit_factor(trade_pnls),
        trade_count=len(result.trades),
        baseline_return=baseline_return,
        baseline_pnl=baseline_pnl,
        trades=[
            BacktestTradeOut(
                entry_time=t.entry_time, exit_time=t.exit_time, side=t.side,
                entry_price=t.entry_price, exit_price=t.exit_price, size=t.size,
                pnl=t.pnl, fees=t.fees,
                entry_snapshot=t.entry_snapshot,
                exit_snapshot=t.exit_snapshot,
                exit_reason=t.exit_reason,
            )
            for t in result.trades
        ],
        equity=[
            BacktestEquityPointOut(bar_time=pt.bar_time, equity=pt.equity, position=pt.position)
            for pt in result.equity_points
        ],
    )
