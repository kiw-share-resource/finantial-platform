"""Unit tests for summary statistics."""

from __future__ import annotations

import math
from decimal import Decimal

from strategy_api.domain.backtest.stats import (
    max_drawdown_pct,
    profit_factor,
    sharpe,
    win_rate,
)


def test_sharpe_zero_for_flat_equity_curve() -> None:
    assert sharpe([Decimal("10000")] * 10) == 0.0


def test_sharpe_positive_for_monotone_up_curve() -> None:
    eq = [Decimal("10000") + Decimal(i) for i in range(100)]
    assert sharpe(eq) > 0


def test_max_drawdown_pct_simple() -> None:
    eq = [Decimal("100"), Decimal("70"), Decimal("80")]
    assert max_drawdown_pct(eq) == 0.3


def test_max_drawdown_pct_no_drawdown() -> None:
    eq = [Decimal("100"), Decimal("110"), Decimal("120")]
    assert max_drawdown_pct(eq) == 0.0


def test_win_rate_half() -> None:
    assert win_rate([Decimal("10"), Decimal("-5")]) == 0.5


def test_win_rate_empty_is_zero() -> None:
    assert win_rate([]) == 0.0


def test_profit_factor_classic() -> None:
    assert profit_factor([Decimal("20"), Decimal("10"), Decimal("-5"), Decimal("-5")]) == 3.0


def test_profit_factor_no_losses_is_inf() -> None:
    assert math.isinf(profit_factor([Decimal("10"), Decimal("20")]))


def test_profit_factor_empty_is_zero() -> None:
    assert profit_factor([]) == 0.0
