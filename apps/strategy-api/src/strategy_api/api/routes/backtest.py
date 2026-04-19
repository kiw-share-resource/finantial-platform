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
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Request

from strategy_api.api.routes.schemas import (
    BacktestEquityPointOut,
    BacktestExecuteRequest,
    BacktestExecuteResponse,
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
from strategy_api.domain.strategies.divergence_v1 import DivergenceV1
from strategy_api.recording.replay import load_daily_candles, load_trades

logger = logging.getLogger(__name__)
router = APIRouter()


async def _load_candles_for_window(
    request: Request,
    symbol: str,
    start: datetime,
    end: datetime,
) -> list[FPCandle]:
    """Load 1m candles for [start, end]. Trades→aggregate for <7d old, daily candles for older."""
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
    now_utc = datetime.now(UTC)
    boundary = now_utc - timedelta(days=7)

    if start < boundary < end:
        raise HTTPException(
            400,
            detail="range crosses the 7-day boundary; split into two requests",
        )

    if end > boundary:
        trades = await load_trades(backend, sym, start, end)
        candles = aggregate_minute_by_minute(trades, bucket)
    else:
        candles = await load_daily_candles(backend, sym, start, end)
        candles = [c for c in candles if start <= c.open_time < end]

    return candles


def _build_strategy(key: str, starting_capital: Decimal):
    if key == "divergence_v1":
        return DivergenceV1(starting_capital=starting_capital)
    raise HTTPException(400, detail=f"unknown strategy {key!r}")


@router.post("/api/backtest/execute", response_model=BacktestExecuteResponse)
async def execute(request: Request, req: BacktestExecuteRequest) -> BacktestExecuteResponse:
    candles = await _load_candles_for_window(request, req.symbol, req.start, req.end)
    strategy = _build_strategy(req.strategy, req.starting_capital)
    runner = BacktestRunner(strategy=strategy, starting_capital=req.starting_capital)
    result = runner.run(candles=candles)

    equity_seq = [p.equity for p in result.equity_points]
    trade_pnls = [t.pnl for t in result.trades]

    return BacktestExecuteResponse(
        final_equity=result.final_equity,
        sharpe=sharpe(equity_seq),
        max_drawdown_pct=max_drawdown_pct(equity_seq),
        win_rate=win_rate(trade_pnls),
        profit_factor=profit_factor(trade_pnls),
        trade_count=len(result.trades),
        trades=[
            BacktestTradeOut(
                entry_time=t.entry_time, exit_time=t.exit_time, side=t.side,
                entry_price=t.entry_price, exit_price=t.exit_price, size=t.size,
                pnl=t.pnl, fees=t.fees,
            )
            for t in result.trades
        ],
        equity=[
            BacktestEquityPointOut(bar_time=p.bar_time, equity=p.equity, position=p.position)
            for p in result.equity_points
        ],
    )
