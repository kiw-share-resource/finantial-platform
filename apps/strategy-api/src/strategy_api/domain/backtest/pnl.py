"""PnL accounting — realized per-trade, unrealized MTM per bar, immutable state updates."""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import datetime
from decimal import Decimal

from strategy_api.domain.backtest.fill import Fill
from strategy_api.domain.strategies import Position


@dataclass(frozen=True)
class TradeRecord:
    entry_time: datetime
    exit_time: datetime
    side: str
    entry_price: Decimal
    exit_price: Decimal
    size: Decimal
    pnl: Decimal
    fees: Decimal
    entry_snapshot: dict[str, object] | None = None
    exit_snapshot: dict[str, object] | None = None
    exit_reason: str | None = None


@dataclass(frozen=True)
class PnlState:
    starting_capital: Decimal
    position: Position
    realized: Decimal
    trades: tuple[TradeRecord, ...] = field(default_factory=tuple)
    _open_entry_fees: Decimal = Decimal("0")
    _open_entry_snapshot: dict[str, object] | None = None

    @staticmethod
    def initial(starting_capital: Decimal) -> PnlState:
        return PnlState(
            starting_capital=starting_capital,
            position=Position.flat(),
            realized=Decimal("0"),
            trades=(),
            _open_entry_fees=Decimal("0"),
            _open_entry_snapshot=None,
        )


def apply_fill(
    state: PnlState,
    fill: Fill,
    *,
    snapshot: dict[str, object] | None = None,
    exit_reason: str | None = None,
) -> PnlState:
    if fill.side in ("long", "short"):
        new_pos = Position(
            side=fill.side,
            size=fill.size,
            entry_price=fill.price,
            entry_time=fill.time,
        )
        return replace(
            state,
            position=new_pos,
            realized=state.realized - fill.fees,
            _open_entry_fees=fill.fees,
            _open_entry_snapshot=snapshot,
        )

    pos = state.position
    if pos.side == "flat" or pos.entry_time is None:
        raise ValueError(f"close fill {fill.side!r} with flat position")

    if fill.side == "close_long":
        gross = (fill.price - pos.entry_price) * pos.size
        tr_side = "long"
    else:  # close_short
        gross = (pos.entry_price - fill.price) * pos.size
        tr_side = "short"

    total_fees = state._open_entry_fees + fill.fees
    net = gross - total_fees
    trade = TradeRecord(
        entry_time=pos.entry_time,
        exit_time=fill.time,
        side=tr_side,
        entry_price=pos.entry_price,
        exit_price=fill.price,
        size=pos.size,
        pnl=net,
        fees=total_fees,
        entry_snapshot=state._open_entry_snapshot,
        exit_snapshot=snapshot,
        exit_reason=exit_reason,
    )
    return replace(
        state,
        position=Position.flat(),
        realized=state.realized + gross - fill.fees,
        trades=state.trades + (trade,),
        _open_entry_fees=Decimal("0"),
        _open_entry_snapshot=None,
    )


def mark_to_market(state: PnlState, *, mark_price: Decimal) -> Decimal:
    """Equity = starting_capital + realized + unrealized (at mark_price)."""
    pos = state.position
    if pos.side == "flat":
        unrealized = Decimal("0")
    elif pos.side == "long":
        unrealized = (mark_price - pos.entry_price) * pos.size
    else:
        unrealized = (pos.entry_price - mark_price) * pos.size
    return state.starting_capital + state.realized + unrealized
