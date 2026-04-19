"""Unit tests for PnL accounting."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.domain.backtest.fill import Fill
from strategy_api.domain.backtest.pnl import (
    PnlState,
    TradeRecord,
    apply_fill,
    mark_to_market,
)
from strategy_api.domain.strategies import Position


def _t(ts_s: int) -> datetime:
    return datetime.fromtimestamp(ts_s, tz=UTC)


def test_initial_state_is_flat_with_starting_capital() -> None:
    st = PnlState.initial(Decimal("10000"))
    assert st.position.side == "flat"
    assert st.realized == Decimal("0")
    assert st.starting_capital == Decimal("10000")
    assert st.trades == ()


def test_apply_long_open_updates_position_and_charges_fees() -> None:
    st = PnlState.initial(Decimal("10000"))
    fill = Fill(side="long", size=Decimal("0.1"), price=Decimal("65000"),
                fees=Decimal("3.25"), time=_t(60))
    st2 = apply_fill(st, fill)
    assert st2.position.side == "long"
    assert st2.position.size == Decimal("0.1")
    assert st2.position.entry_price == Decimal("65000")
    assert st2.realized == Decimal("-3.25")
    assert st2.trades == ()


def test_apply_close_long_records_trade_and_pnl() -> None:
    st = PnlState.initial(Decimal("10000"))
    open_fill = Fill(side="long", size=Decimal("0.1"), price=Decimal("65000"),
                     fees=Decimal("3.25"), time=_t(60))
    st = apply_fill(st, open_fill)
    close_fill = Fill(side="close_long", size=Decimal("0.1"), price=Decimal("65500"),
                      fees=Decimal("3.275"), time=_t(120))
    st = apply_fill(st, close_fill)

    assert st.position.side == "flat"
    assert len(st.trades) == 1
    tr: TradeRecord = st.trades[0]
    assert tr.side == "long"
    assert tr.entry_price == Decimal("65000")
    assert tr.exit_price == Decimal("65500")
    assert tr.size == Decimal("0.1")
    assert tr.fees == Decimal("3.25") + Decimal("3.275")
    assert tr.pnl == Decimal("50") - tr.fees
    assert st.realized == tr.pnl


def test_apply_close_short_records_trade_and_pnl() -> None:
    st = PnlState.initial(Decimal("10000"))
    open_fill = Fill(side="short", size=Decimal("0.1"), price=Decimal("65000"),
                     fees=Decimal("3.25"), time=_t(60))
    st = apply_fill(st, open_fill)
    close_fill = Fill(side="close_short", size=Decimal("0.1"), price=Decimal("64500"),
                      fees=Decimal("3.225"), time=_t(120))
    st = apply_fill(st, close_fill)

    tr = st.trades[0]
    assert tr.pnl == Decimal("50") - (Decimal("3.25") + Decimal("3.225"))


def test_mark_to_market_flat_equals_realized() -> None:
    st = PnlState.initial(Decimal("10000"))
    eq = mark_to_market(st, mark_price=Decimal("65000"))
    assert eq == Decimal("10000")


def test_mark_to_market_long() -> None:
    st = PnlState.initial(Decimal("10000"))
    st = apply_fill(st, Fill(side="long", size=Decimal("0.1"), price=Decimal("65000"),
                             fees=Decimal("3.25"), time=_t(60)))
    eq = mark_to_market(st, mark_price=Decimal("65500"))
    assert eq == Decimal("10046.75")


def test_mark_to_market_short() -> None:
    st = PnlState.initial(Decimal("10000"))
    st = apply_fill(st, Fill(side="short", size=Decimal("0.1"), price=Decimal("65000"),
                             fees=Decimal("3.25"), time=_t(60)))
    eq = mark_to_market(st, mark_price=Decimal("64500"))
    assert eq == Decimal("10046.75")
