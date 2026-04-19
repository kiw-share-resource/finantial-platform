"""POST /api/backtest/execute — synchronous stateless compute endpoint.

Folio is the only caller; it owns the BacktestRun lifecycle and Postgres
persistence. Strategy-api runs the replay and returns the full result.
Typical 1-day run completes in < 2 seconds, so a blocking response is fine.
"""

from __future__ import annotations

import logging
from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, HTTPException

from strategy_api.api.routes.schemas import (
    BacktestEquityPointOut,
    BacktestExecuteRequest,
    BacktestExecuteResponse,
    BacktestTradeOut,
)
from strategy_api.application.backtest_runner import BacktestRunner
from strategy_api.domain.backtest.stats import (
    max_drawdown_pct,
    profit_factor,
    sharpe,
    win_rate,
)
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.strategies.divergence_v1 import DivergenceV1
from strategy_api.recording.replay import load_daily_candles

logger = logging.getLogger(__name__)
router = APIRouter()


async def _load_candles_for_window(symbol: str, start: datetime, end: datetime) -> list[FPCandle]:
    """Wrap the recording-module loader so tests can monkey-patch it."""
    return await load_daily_candles(symbol=symbol, start=start, end=end)


def _build_strategy(key: str, starting_capital: Decimal):
    if key == "divergence_v1":
        return DivergenceV1(starting_capital=starting_capital)
    raise HTTPException(400, detail=f"unknown strategy {key!r}")


@router.post("/api/backtest/execute", response_model=BacktestExecuteResponse)
async def execute(req: BacktestExecuteRequest) -> BacktestExecuteResponse:
    candles = await _load_candles_for_window(req.symbol, req.start, req.end)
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
