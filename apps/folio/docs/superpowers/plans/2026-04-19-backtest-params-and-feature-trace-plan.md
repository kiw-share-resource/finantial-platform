# Spec #3.2 — Backtest Params + Feature Trace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expose 5 tunable parameters on the backtest form (1 strategy-level, 4 feature-level), persist a `FeatureSnapshot` at entry and exit of every trade, render them inline on the results page through expandable rows.

**Architecture:** New `FeatureParams` dataclass owned by `domain/features/`; `FeatureAggregator` constructor accepts it and threads values to the underlying pure functions. `BacktestParams` Pydantic type splits at the execute endpoint into `max_holding_bars` (→ `DivergenceV1`) and the 4 feature knobs (→ `FeatureParams`). `BacktestRunner` records snapshots on open + close, attaches to each `TradeRecord`. Prisma `BacktestTrade` gets two nullable JSONB columns. Folio form gets an `<details>` Advanced accordion; trade-table rows become disclosure buttons with `aria-expanded`.

**Tech Stack:** Python 3.12 + FastAPI + Pydantic + pytest. Prisma + Postgres. React 19 + Next.js 16 + TypeScript + Vitest + Testing Library.

**Spec:** `apps/folio/docs/superpowers/specs/2026-04-19-backtest-params-and-feature-trace-design.md`

---

## File Structure

**Created:**
- `apps/strategy-api/src/strategy_api/domain/features/params.py` — `FeatureParams` dataclass.
- `apps/strategy-api/tests/unit/domain/features/test_params.py`
- `apps/folio/src/components/strategy/FeatureSnapshotCard.tsx`
- `apps/folio/tests/strategy/FeatureSnapshotCard.test.tsx`
- `packages/db/prisma/migrations/<ts>_add_trade_snapshots/migration.sql` (generated)

**Modified:**
- `apps/strategy-api/src/strategy_api/domain/features/__init__.py` — re-export `FeatureParams`.
- `apps/strategy-api/src/strategy_api/application/feature_aggregator.py` — accept `FeatureParams`, thread through.
- `apps/strategy-api/src/strategy_api/application/backtest_runner.py` — accept `feature_params`; record entry/exit snapshots on `TradeRecord`.
- `apps/strategy-api/src/strategy_api/domain/backtest/pnl.py` — carry an `_open_entry_snapshot` field through open/close.
- `apps/strategy-api/src/strategy_api/domain/backtest/fill.py` — no change (fills are unaware of snapshots); `BacktestRunner` is the capture site.
- `apps/strategy-api/src/strategy_api/api/routes/schemas.py` — `BacktestParams`, `BacktestExecuteRequest.params`, `BacktestTradeOut.entry_snapshot` + `exit_snapshot`.
- `apps/strategy-api/src/strategy_api/api/routes/backtest.py` — split params, pass feature_params + strategy, forward snapshots into `BacktestTradeOut`.
- `apps/strategy-api/tests/unit/domain/test_feature_aggregator.py` — one test per non-default param propagating to output.
- `apps/strategy-api/tests/unit/application/test_backtest_runner.py` — snapshots recorded on trades.
- `apps/strategy-api/tests/unit/api/test_backtest_routes.py` — `params` round-trip + 422 on out-of-range.
- `packages/db/prisma/schema.prisma` — two JSONB columns on `BacktestTrade`.
- `apps/folio/src/app/api/strategy/backtest/route.ts` — persist snapshots in `db.backtestTrade.createMany`; forward `params`.
- `apps/folio/src/app/api/strategy/backtest/[id]/route.ts` — include snapshots in GET response.
- `apps/folio/src/components/strategy/BacktestForm.tsx` — Advanced accordion + Reset + `params` in submit payload.
- `apps/folio/src/components/strategy/BacktestTradeTable.tsx` — disclosure caret + expanded panel rendering `FeatureSnapshotCard`s.
- `apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx` — extend `BacktestFormValues` + pass `params` through the POST body.
- `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx` — map `entry_snapshot`/`exit_snapshot` fields onto `BacktestTrade`.
- `apps/folio/tests/strategy/BacktestForm.test.tsx` — new cases.
- `apps/folio/tests/strategy/BacktestTradeTable.test.tsx` — new cases.

**Unchanged:**
- `CandleManager`, WS routes, live Feature Inspector.
- `FPCandle`, `FPLevel`, `FeatureSnapshot`, `Strategy` Protocol.

---

## Task 1: Prisma migration — `entrySnapshot` + `exitSnapshot` JSONB

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Create: generated migration under `packages/db/prisma/migrations/`

- [ ] **Step 1: Edit schema**

Edit `packages/db/prisma/schema.prisma`. In `model BacktestTrade`, INSERT these two lines before the closing brace, alongside the existing scalar fields:

```prisma
  entrySnapshot Json?
  exitSnapshot  Json?
```

Full patched model:

```prisma
model BacktestTrade {
  id            String   @id @default(cuid())
  runId         String
  entryTime     DateTime
  exitTime      DateTime
  side          String
  entryPrice    Decimal
  exitPrice     Decimal
  size          Decimal
  pnl           Decimal
  fees          Decimal
  entrySnapshot Json?
  exitSnapshot  Json?

  run           BacktestRun @relation(fields: [runId], references: [id], onDelete: Cascade)

  @@index([runId, entryTime])
}
```

- [ ] **Step 2: Generate + apply migration**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/packages/db
DATABASE_URL="postgresql://folio:folio123@localhost:5434/folio" pnpm exec prisma migrate dev --name add_trade_snapshots
```

Expected: new directory `packages/db/prisma/migrations/<timestamp>_add_trade_snapshots/` with `migration.sql`; Prisma client regenerates.

- [ ] **Step 3: Verify columns exist**

```bash
docker exec -i folio-postgres psql -U folio -d folio -c '\d "BacktestTrade"' | grep -E "entrySnapshot|exitSnapshot"
```

Expected: two rows showing `entrySnapshot | jsonb` and `exitSnapshot | jsonb`.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add packages/db/prisma/schema.prisma packages/db/prisma/migrations/
git -c commit.gpgsign=false commit -m "feat(db): BacktestTrade.entrySnapshot + exitSnapshot JSONB"
```

---

## Task 2: `FeatureParams` dataclass (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/domain/features/params.py`
- Create: `apps/strategy-api/tests/unit/domain/features/test_params.py`
- Modify: `apps/strategy-api/src/strategy_api/domain/features/__init__.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/domain/features/test_params.py`:

```python
"""Unit tests for FeatureParams defaults."""

from __future__ import annotations

from decimal import Decimal

from strategy_api.domain.features import FeatureParams


def test_defaults_match_existing_hardcoded_values() -> None:
    p = FeatureParams()
    assert p.slope_n == 20
    assert p.divergence_lookback == 8
    assert p.stacked_min_ratio == Decimal("3")
    assert p.value_area_coverage == Decimal("0.70")


def test_construct_with_overrides() -> None:
    p = FeatureParams(
        slope_n=10,
        divergence_lookback=4,
        stacked_min_ratio=Decimal("5"),
        value_area_coverage=Decimal("0.8"),
    )
    assert p.slope_n == 10
    assert p.divergence_lookback == 4
    assert p.stacked_min_ratio == Decimal("5")
    assert p.value_area_coverage == Decimal("0.8")


def test_frozen() -> None:
    p = FeatureParams()
    try:
        p.slope_n = 99  # type: ignore[misc]
    except Exception:
        return
    raise AssertionError("FeatureParams should be frozen")
```

- [ ] **Step 2: Run — expect ImportError**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run pytest tests/unit/domain/features/test_params.py -q
```

Expected: `ImportError: cannot import name 'FeatureParams'`.

- [ ] **Step 3: Create the dataclass**

Create `apps/strategy-api/src/strategy_api/domain/features/params.py`:

```python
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
```

- [ ] **Step 4: Re-export from `features/__init__.py`**

Edit `apps/strategy-api/src/strategy_api/domain/features/__init__.py`. Find the block of `from .X import Y` imports and ADD:

```python
from strategy_api.domain.features.params import FeatureParams
```

Then add `"FeatureParams"` to the `__all__` list if one exists.

- [ ] **Step 5: Run — expect 3 passing**

```bash
uv run pytest tests/unit/domain/features/test_params.py -q
```

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/features/params.py \
        apps/strategy-api/src/strategy_api/domain/features/__init__.py \
        apps/strategy-api/tests/unit/domain/features/test_params.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): FeatureParams tunable knobs dataclass"
```

---

## Task 3: `FeatureAggregator` accepts `FeatureParams`

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/application/feature_aggregator.py`
- Modify: `apps/strategy-api/tests/unit/domain/test_feature_aggregator.py` (extend, don't rewrite)
- Modify: `apps/strategy-api/src/strategy_api/api/deps.py` — `CandleManager` calls with no-arg constructor (verify signature is compatible)

- [ ] **Step 1: Write failing tests**

APPEND to `apps/strategy-api/tests/unit/domain/test_feature_aggregator.py`:

```python
from decimal import Decimal

from strategy_api.application.feature_aggregator import FeatureAggregator
from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.features import FeatureParams


def _bar_with_levels(ts_s: int, close_px: str, levels: list[FPLevel]) -> FPCandle:
    from datetime import UTC, datetime
    t = datetime.fromtimestamp(ts_s, tz=UTC)
    return FPCandle(
        open_time=t, close_time=t, open=Decimal(close_px), high=Decimal(close_px),
        low=Decimal(close_px), close=Decimal(close_px),
        total_volume=Decimal("10"), delta=Decimal("0"),
        levels=levels, is_closed=True,
    )


def test_aggregator_defaults_match_no_arg_construction() -> None:
    a = FeatureAggregator()
    b = FeatureAggregator(FeatureParams())
    bar = _bar_with_levels(60, "65000", [
        FPLevel(price=Decimal("65000"), buy_vol=Decimal("3"), sell_vol=Decimal("1")),
    ])
    a.on_close(bar)
    b.on_close(bar)
    assert a.snapshot().cvd == b.snapshot().cvd
    assert a.snapshot().stacked_imb_len_bar == b.snapshot().stacked_imb_len_bar


def test_stacked_min_ratio_param_changes_output() -> None:
    levels = [
        FPLevel(price=Decimal("100"), buy_vol=Decimal("4"), sell_vol=Decimal("1")),
        FPLevel(price=Decimal("101"), buy_vol=Decimal("4"), sell_vol=Decimal("1")),
        FPLevel(price=Decimal("102"), buy_vol=Decimal("4"), sell_vol=Decimal("1")),
    ]
    bar = _bar_with_levels(60, "101", levels)

    # min_ratio=3 → 4/1=4× counts as imbalance, run of 3.
    a = FeatureAggregator(FeatureParams(stacked_min_ratio=Decimal("3")))
    a.on_close(bar)
    assert a.snapshot().stacked_imb_len_bar == 3

    # min_ratio=5 → 4/1=4× no longer imbalance, run collapses to 0.
    b = FeatureAggregator(FeatureParams(stacked_min_ratio=Decimal("5")))
    b.on_close(bar)
    assert b.snapshot().stacked_imb_len_bar == 0


def test_value_area_coverage_param_changes_output() -> None:
    # Volumes 1, 8, 1 at prices 100, 101, 102. Total 10.
    # coverage=0.7 → 7 → take 101 alone (8 ≥ 7) → VA=[101, 101].
    # coverage=1.0 → 10 → take all three → VA=[100, 102].
    levels = [
        FPLevel(price=Decimal("100"), buy_vol=Decimal("1"), sell_vol=Decimal("0")),
        FPLevel(price=Decimal("101"), buy_vol=Decimal("8"), sell_vol=Decimal("0")),
        FPLevel(price=Decimal("102"), buy_vol=Decimal("1"), sell_vol=Decimal("0")),
    ]
    bar = _bar_with_levels(60, "101", levels)

    a = FeatureAggregator(FeatureParams(value_area_coverage=Decimal("0.7")))
    a.on_close(bar)
    assert a.snapshot().value_area_bar == (Decimal("101"), Decimal("101"))

    b = FeatureAggregator(FeatureParams(value_area_coverage=Decimal("1.0")))
    b.on_close(bar)
    assert b.snapshot().value_area_bar == (Decimal("100"), Decimal("102"))
```

- [ ] **Step 2: Run — expect TypeError or ImportError**

```bash
uv run pytest tests/unit/domain/test_feature_aggregator.py -q
```

Expected: the existing tests pass; the new ones fail because `FeatureAggregator(FeatureParams(...))` either (a) raises TypeError ("unexpected keyword arguments") or (b) ignores the values.

- [ ] **Step 3: Edit the aggregator**

Edit `apps/strategy-api/src/strategy_api/application/feature_aggregator.py`. Replace the `__init__` and the internal calls that use the parameters.

REPLACE the existing `__init__` with:

```python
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
```

Add the import at the top:

```python
from strategy_api.domain.features import FeatureParams  # (include in existing from-features import line)
```

REPLACE the `stacked_imbalance_len` call inside `on_close`:

```python
        # OLD:
        simb = stacked_imbalance_len(candle.levels)
        # NEW:
        simb = stacked_imbalance_len(candle.levels, min_ratio=self._params.stacked_min_ratio)
```

REPLACE the `cvd_slope` call inside `on_close`:

```python
        # OLD:
        slope = cvd_slope(list(self._cvd_history), n=self._slope_n)
        # NEW:
        slope = cvd_slope(list(self._cvd_history), n=self._params.slope_n)
```

REPLACE the `value_area` call inside `snapshot`:

```python
        # OLD:
        va = value_area(self._last_closed_levels)
        # NEW:
        va = value_area(self._last_closed_levels, coverage=self._params.value_area_coverage)
```

REPLACE the `price_cvd_divergence` call inside `snapshot`:

```python
        # OLD:
        div = price_cvd_divergence(
            list(self._close_history),
            list(self._cvd_history),
            lookback=self._divergence_lookback,
        )
        # NEW:
        div = price_cvd_divergence(
            list(self._close_history),
            list(self._cvd_history),
            lookback=self._params.divergence_lookback,
        )
```

- [ ] **Step 4: Check `CandleManager` call site still compiles**

```bash
grep -n "FeatureAggregator" apps/strategy-api/src/strategy_api/api/deps.py
```

Expected: the line is `self._features = FeatureAggregator()` (zero args) — no change needed because `params` defaults to `None`.

- [ ] **Step 5: Run the full strategy-api test suite**

```bash
uv run pytest -q
```

Expected: all tests pass (old + 3 new aggregator tests).

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/application/feature_aggregator.py \
        apps/strategy-api/tests/unit/domain/test_feature_aggregator.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): FeatureAggregator threads FeatureParams through feature functions"
```

---

## Task 4: `PnlState` carries `_open_entry_snapshot`; `TradeRecord` gains snapshot fields

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/domain/backtest/pnl.py`
- Modify: `apps/strategy-api/tests/unit/domain/backtest/test_pnl.py`

- [ ] **Step 1: Write failing tests**

APPEND to `apps/strategy-api/tests/unit/domain/backtest/test_pnl.py`:

```python
def test_trade_record_has_snapshot_fields() -> None:
    from strategy_api.domain.backtest.pnl import TradeRecord
    from datetime import UTC, datetime
    from decimal import Decimal

    # Defaults — snapshot fields are optional and default to None.
    tr = TradeRecord(
        entry_time=datetime.fromtimestamp(0, tz=UTC),
        exit_time=datetime.fromtimestamp(60, tz=UTC),
        side="long",
        entry_price=Decimal("100"),
        exit_price=Decimal("105"),
        size=Decimal("1"),
        pnl=Decimal("4"),
        fees=Decimal("1"),
    )
    assert tr.entry_snapshot is None
    assert tr.exit_snapshot is None


def test_apply_open_with_snapshot_preserves_it_through_close() -> None:
    from strategy_api.domain.backtest.fill import Fill
    from strategy_api.domain.backtest.pnl import PnlState, apply_fill
    from datetime import UTC, datetime
    from decimal import Decimal

    open_fill = Fill(
        side="long", size=Decimal("0.1"), price=Decimal("100"),
        fees=Decimal("0.05"), time=datetime.fromtimestamp(0, tz=UTC),
    )
    close_fill = Fill(
        side="close_long", size=Decimal("0.1"), price=Decimal("105"),
        fees=Decimal("0.05"), time=datetime.fromtimestamp(60, tz=UTC),
    )

    entry_snap = {"current": {"divergence": "bullish", "cvd": "100"}}
    exit_snap = {"current": {"divergence": "bearish", "cvd": "120"}}

    st = PnlState.initial(Decimal("10000"))
    st = apply_fill(st, open_fill, snapshot=entry_snap)
    st = apply_fill(st, close_fill, snapshot=exit_snap)
    assert len(st.trades) == 1
    assert st.trades[0].entry_snapshot == entry_snap
    assert st.trades[0].exit_snapshot == exit_snap
```

- [ ] **Step 2: Run — expect fail**

```bash
uv run pytest tests/unit/domain/backtest/test_pnl.py -q
```

Expected: new tests fail (TradeRecord missing fields; apply_fill signature mismatch).

- [ ] **Step 3: Edit `pnl.py`**

Edit `apps/strategy-api/src/strategy_api/domain/backtest/pnl.py`.

REPLACE `TradeRecord` with:

```python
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
    entry_snapshot: dict | None = None
    exit_snapshot: dict | None = None
```

REPLACE `PnlState` (add `_open_entry_snapshot`):

```python
@dataclass(frozen=True)
class PnlState:
    starting_capital: Decimal
    position: Position
    realized: Decimal
    trades: tuple[TradeRecord, ...] = field(default_factory=tuple)
    _open_entry_fees: Decimal = Decimal("0")
    _open_entry_snapshot: dict | None = None

    @staticmethod
    def initial(starting_capital: Decimal) -> "PnlState":
        return PnlState(
            starting_capital=starting_capital,
            position=Position.flat(),
            realized=Decimal("0"),
            trades=(),
            _open_entry_fees=Decimal("0"),
            _open_entry_snapshot=None,
        )
```

REPLACE `apply_fill`:

```python
def apply_fill(
    state: PnlState,
    fill: Fill,
    *,
    snapshot: dict | None = None,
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
    )
    return replace(
        state,
        position=Position.flat(),
        realized=state.realized + gross - fill.fees,
        trades=state.trades + (trade,),
        _open_entry_fees=Decimal("0"),
        _open_entry_snapshot=None,
    )
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/domain/backtest/test_pnl.py -q
```

Expected: all tests pass (old + 2 new).

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/backtest/pnl.py \
        apps/strategy-api/tests/unit/domain/backtest/test_pnl.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): TradeRecord carries entry/exit snapshots; PnlState threads them"
```

---

## Task 5: `BacktestRunner` captures + forwards snapshots, accepts `feature_params`

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/application/backtest_runner.py`
- Modify: `apps/strategy-api/tests/unit/application/test_backtest_runner.py`

- [ ] **Step 1: Write failing test**

APPEND to `apps/strategy-api/tests/unit/application/test_backtest_runner.py`:

```python
def test_trades_carry_entry_and_exit_snapshots() -> None:
    from decimal import Decimal
    from datetime import UTC, datetime, timedelta

    from strategy_api.application.backtest_runner import BacktestRunner
    from strategy_api.domain.candles import FPCandle
    from strategy_api.domain.strategies import Signal
    from strategy_api.domain.features import FeatureParams

    def _bar(i: int, close: str) -> FPCandle:
        t = datetime(2026, 4, 18, tzinfo=UTC) + timedelta(minutes=i)
        return FPCandle(
            open_time=t, close_time=t + timedelta(minutes=1),
            open=Decimal(close), high=Decimal(close), low=Decimal(close),
            close=Decimal(close), total_volume=Decimal("10"), delta=Decimal("0"),
            levels=[], is_closed=True,
        )

    class _FixedScript:
        key = "script"

        def __init__(self) -> None:
            self.i = 0

        def on_bar(self, bar, features, position):  # type: ignore[no-untyped-def]
            i = self.i
            self.i += 1
            if i == 0:
                return Signal(target="long", size=Decimal("0.1"))
            if i == 2:
                return Signal(target="flat", size=Decimal("0"))
            return Signal(target=position.side, size=position.size)

    runner = BacktestRunner(
        strategy=_FixedScript(),
        starting_capital=Decimal("10000"),
        feature_params=FeatureParams(),
    )
    bars = [_bar(0, "100"), _bar(1, "101"), _bar(2, "102"), _bar(3, "103")]
    result = runner.run(candles=bars)

    assert len(result.trades) == 1
    t = result.trades[0]
    assert t.entry_snapshot is not None
    assert "current" in t.entry_snapshot
    assert t.exit_snapshot is not None
    assert "current" in t.exit_snapshot
```

- [ ] **Step 2: Run — expect fail**

```bash
uv run pytest tests/unit/application/test_backtest_runner.py -q
```

Expected: `TypeError: BacktestRunner.__init__() got an unexpected keyword argument 'feature_params'` or the trades lack snapshots.

- [ ] **Step 3: Edit the runner**

Edit `apps/strategy-api/src/strategy_api/application/backtest_runner.py`.

ADD imports at the top if missing:

```python
from strategy_api.domain.features import FeatureParams, FeatureSnapshot
```

Add a small helper on the same file (below the dataclasses, above `BacktestRunner`):

```python
def _snapshot_to_wire(snap: FeatureSnapshot) -> dict:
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
```

REPLACE the `BacktestRunner` dataclass with:

```python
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

            # Apply the PREVIOUS bar's pending signal at this bar's open,
            # tagging the fill with the snapshot captured at that bar.
            if pending_signal is not None:
                result = next_bar_open_fill(
                    signal=pending_signal,
                    position=pnl.position,
                    next_bar=bar,
                )
                if isinstance(result, Fill):
                    pnl = apply_fill(pnl, result, snapshot=wire_snap)
                elif isinstance(result, list):
                    for f in result:
                        pnl = apply_fill(pnl, f, snapshot=wire_snap)
                pending_signal = None

            pending_signal = self.strategy.on_bar(bar, snapshot, pnl.position)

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
```

You also need `from dataclasses import field` — add to the existing `dataclasses` import.

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/application/test_backtest_runner.py -q
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/application/backtest_runner.py \
        apps/strategy-api/tests/unit/application/test_backtest_runner.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): BacktestRunner records entry/exit snapshots; accepts FeatureParams"
```

---

## Task 6: `BacktestParams` wire type + execute endpoint split

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/routes/schemas.py`
- Modify: `apps/strategy-api/src/strategy_api/api/routes/backtest.py`
- Modify: `apps/strategy-api/tests/unit/api/test_backtest_routes.py`

- [ ] **Step 1: Write failing tests**

APPEND to `apps/strategy-api/tests/unit/api/test_backtest_routes.py`:

```python
def test_execute_accepts_params_and_echoes_snapshot(client: TestClient) -> None:
    resp = client.post(
        "/api/backtest/execute",
        json={
            "symbol": "BTCUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "strategy": "divergence_v1",
            "starting_capital": "10000",
            "params": {
                "max_holding_bars": 10,
                "slope_n": 5,
                "divergence_lookback": 4,
                "stacked_min_ratio": "5",
                "value_area_coverage": "0.80",
            },
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    # snapshot fields are part of the BacktestTradeOut shape; may be None when no trades
    # fire, but the key must exist.
    if body["trades"]:
        assert "entry_snapshot" in body["trades"][0]
        assert "exit_snapshot" in body["trades"][0]


def test_execute_rejects_out_of_range_slope_n(client: TestClient) -> None:
    resp = client.post(
        "/api/backtest/execute",
        json={
            "symbol": "BTCUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "strategy": "divergence_v1",
            "starting_capital": "10000",
            "params": {"slope_n": 0},
        },
    )
    assert resp.status_code == 422
    body = resp.json()
    # FastAPI unprocessable-entity format
    assert any("slope_n" in "".join(str(x) for x in err.get("loc", [])) for err in body["detail"])
```

- [ ] **Step 2: Run — expect fail**

```bash
uv run pytest tests/unit/api/test_backtest_routes.py -q
```

Expected: the new tests fail (no `params` support, snapshots absent from response).

- [ ] **Step 3: Add `BacktestParams` + update `BacktestTradeOut`**

Edit `apps/strategy-api/src/strategy_api/api/routes/schemas.py`. Ensure `Field` is imported from `pydantic`:

```python
from pydantic import BaseModel, Field
```

ADD (near the other Backtest* schemas):

```python
class BacktestParams(BaseModel):
    max_holding_bars: int = Field(default=30, ge=1, le=5000)
    slope_n: int = Field(default=20, ge=1, le=500)
    divergence_lookback: int = Field(default=8, ge=2, le=100)
    stacked_min_ratio: Decimal = Field(default=Decimal("3"), ge=Decimal("1"), le=Decimal("20"))
    value_area_coverage: Decimal = Field(default=Decimal("0.70"), gt=Decimal("0"), le=Decimal("1"))
```

REPLACE `BacktestExecuteRequest`:

```python
class BacktestExecuteRequest(BaseModel):
    symbol: str
    start: datetime
    end: datetime
    strategy: str = "divergence_v1"
    starting_capital: Decimal
    params: BacktestParams | None = None
```

REPLACE `BacktestTradeOut` (add the two optional snapshot fields):

```python
class BacktestTradeOut(BaseModel):
    entry_time: datetime
    exit_time: datetime
    side: str
    entry_price: Decimal
    exit_price: Decimal
    size: Decimal
    pnl: Decimal
    fees: Decimal
    entry_snapshot: dict | None = None
    exit_snapshot: dict | None = None
```

- [ ] **Step 4: Split params at the route boundary**

Edit `apps/strategy-api/src/strategy_api/api/routes/backtest.py`.

ADD imports:

```python
from strategy_api.api.routes.schemas import BacktestParams  # already imported if the file has a grouped import; otherwise append
from strategy_api.domain.features import FeatureParams
```

REPLACE the body of the `execute` handler:

```python
@router.post("/api/backtest/execute", response_model=BacktestExecuteResponse)
async def execute(request: Request, req: BacktestExecuteRequest) -> BacktestExecuteResponse:
    candles = await _load_candles_for_window(request, req.symbol, req.start, req.end)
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
        trades=[
            BacktestTradeOut(
                entry_time=t.entry_time, exit_time=t.exit_time, side=t.side,
                entry_price=t.entry_price, exit_price=t.exit_price, size=t.size,
                pnl=t.pnl, fees=t.fees,
                entry_snapshot=t.entry_snapshot,
                exit_snapshot=t.exit_snapshot,
            )
            for t in result.trades
        ],
        equity=[
            BacktestEquityPointOut(bar_time=pt.bar_time, equity=pt.equity, position=pt.position)
            for pt in result.equity_points
        ],
    )
```

REPLACE `_build_strategy`:

```python
def _build_strategy(key: str, starting_capital: Decimal, *, max_holding_bars: int):
    if key == "divergence_v1":
        return DivergenceV1(starting_capital=starting_capital, max_holding_bars=max_holding_bars)
    raise HTTPException(400, detail=f"unknown strategy {key!r}")
```

- [ ] **Step 5: Run — expect pass**

```bash
uv run pytest tests/unit/api/test_backtest_routes.py -q
```

Expected: all new tests pass.

- [ ] **Step 6: Full suite**

```bash
uv run pytest -q
```

Expected: all green.

- [ ] **Step 7: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/api/routes/schemas.py \
        apps/strategy-api/src/strategy_api/api/routes/backtest.py \
        apps/strategy-api/tests/unit/api/test_backtest_routes.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): BacktestParams wire type; execute endpoint splits strategy vs feature params"
```

---

## Task 7: Folio API — forward `params` + persist snapshots

**Files:**
- Modify: `apps/folio/src/app/api/strategy/backtest/route.ts`
- Modify: `apps/folio/src/app/api/strategy/backtest/[id]/route.ts`

- [ ] **Step 1: Update POST route**

Edit `apps/folio/src/app/api/strategy/backtest/route.ts`.

REPLACE the `ExecuteRequestBody` interface (add `params` field):

```typescript
interface ExecuteRequestBody {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
  params?: Record<string, unknown>;
}
```

REPLACE the `ExecuteResponseBody` trades type to include the two snapshot fields:

```typescript
interface ExecuteResponseBody {
  final_equity: string;
  sharpe: number;
  max_drawdown_pct: number;
  win_rate: number;
  profit_factor: number;
  trade_count: number;
  trades: Array<{
    entry_time: string;
    exit_time: string;
    side: string;
    entry_price: string;
    exit_price: string;
    size: string;
    pnl: string;
    fees: string;
    entry_snapshot: unknown | null;
    exit_snapshot: unknown | null;
  }>;
  equity: Array<{ bar_time: string; equity: string; position: string }>;
}
```

UPDATE the `db.backtestTrade.createMany` call inside the POST handler to include the two snapshot columns:

```typescript
    await db.backtestTrade.createMany({
      data: result.trades.map((t) => ({
        runId: run.id,
        entryTime: new Date(t.entry_time),
        exitTime: new Date(t.exit_time),
        side: t.side,
        entryPrice: t.entry_price,
        exitPrice: t.exit_price,
        size: t.size,
        pnl: t.pnl,
        fees: t.fees,
        entrySnapshot: t.entry_snapshot ?? undefined,
        exitSnapshot: t.exit_snapshot ?? undefined,
      })),
    });
```

- [ ] **Step 2: Update GET detail route**

Edit `apps/folio/src/app/api/strategy/backtest/[id]/route.ts`. In the `trades.map(...)` block inside the JSON response, ADD the two snapshot fields:

```typescript
    trades: run.trades.map((t) => ({
      entry_time: t.entryTime.toISOString(),
      exit_time: t.exitTime.toISOString(),
      side: t.side,
      entry_price: t.entryPrice.toString(),
      exit_price: t.exitPrice.toString(),
      size: t.size.toString(),
      pnl: t.pnl.toString(),
      fees: t.fees.toString(),
      entry_snapshot: t.entrySnapshot,
      exit_snapshot: t.exitSnapshot,
    })),
```

- [ ] **Step 3: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "api/strategy/backtest" | head -10
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/api/strategy/backtest/
git -c commit.gpgsign=false commit -m "feat(folio): forward params + persist/read trade snapshots"
```

---

## Task 8: `FeatureSnapshotCard` component (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/FeatureSnapshotCard.tsx`
- Create: `apps/folio/tests/strategy/FeatureSnapshotCard.test.tsx`

- [ ] **Step 1: Write failing tests**

Create `apps/folio/tests/strategy/FeatureSnapshotCard.test.tsx`:

```tsx
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import { FeatureSnapshotCard } from "@/components/strategy/FeatureSnapshotCard";

const snap = {
  current: {
    delta_trade: "0.5",
    cvd: "1823.4",
    delta_bar: "42",
    poc_bar: "65020",
    value_area_bar: ["64940", "65080"],
    stacked_imb_len_bar: 3,
    cvd_slope_n: "12.4",
    divergence: "bullish",
  },
};

describe("FeatureSnapshotCard", () => {
  it("renders all 8 feature values when snapshot is present", () => {
    const { container } = render(
      <FeatureSnapshotCard kind="entry" timestamp="2026-04-14T00:05:00Z" snapshot={snap as any} side="long" />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("1823.4");     // cvd
    expect(text).toContain("42");          // delta_bar
    expect(text).toContain("65020");       // poc
    expect(text).toContain("64940");       // VAL
    expect(text).toContain("65080");       // VAH
    expect(text).toContain("3");           // stacked
    expect(text).toContain("12.4");        // slope
    expect(text).toContain("bullish");     // divergence
  });

  it("shows em-dash when snapshot is null", () => {
    const { container } = render(
      <FeatureSnapshotCard kind="entry" timestamp="2026-04-14T00:05:00Z" snapshot={null} side="long" />,
    );
    expect(container.textContent).toContain("—");
  });

  it("entry card labels the entry reason from the divergence value", () => {
    const { container } = render(
      <FeatureSnapshotCard kind="entry" timestamp="2026-04-14T00:05:00Z" snapshot={snap as any} side="long" />,
    );
    expect(container.textContent).toContain("bullish");
  });

  it("exit card labels exit reason as 'opposite divergence' when snapshot divergence opposes the position side", () => {
    const oppositeSnap = { current: { ...snap.current, divergence: "bearish" } };
    const { container } = render(
      <FeatureSnapshotCard kind="exit" timestamp="2026-04-14T00:20:00Z" snapshot={oppositeSnap as any} side="long" />,
    );
    expect(container.textContent?.toLowerCase()).toContain("opposite divergence");
  });

  it("exit card labels exit reason as 'time stop' when snapshot divergence is 'none'", () => {
    const neutralSnap = { current: { ...snap.current, divergence: "none" } };
    const { container } = render(
      <FeatureSnapshotCard kind="exit" timestamp="2026-04-14T00:20:00Z" snapshot={neutralSnap as any} side="long" />,
    );
    expect(container.textContent?.toLowerCase()).toContain("time stop");
  });
});
```

- [ ] **Step 2: Run — expect fail (module not found)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run tests/strategy/FeatureSnapshotCard.test.tsx 2>&1 | tail -10
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/FeatureSnapshotCard.tsx`:

```tsx
"use client";

export interface FeatureSnapshotPayload {
  current: {
    delta_trade: string;
    cvd: string;
    delta_bar: string;
    poc_bar: string | null;
    value_area_bar: [string, string] | null;
    stacked_imb_len_bar: number;
    cvd_slope_n: string;
    divergence: "bullish" | "bearish" | "none";
  };
}

export interface FeatureSnapshotCardProps {
  kind: "entry" | "exit";
  timestamp: string;
  snapshot: FeatureSnapshotPayload | null;
  side: "long" | "short";
}

function formatTimestamp(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

function exitReason(
  side: "long" | "short",
  divergence: "bullish" | "bearish" | "none",
): string {
  const opposite = side === "long" ? "bearish" : "bullish";
  return divergence === opposite ? "opposite divergence" : "time stop";
}

export function FeatureSnapshotCard({
  kind,
  timestamp,
  snapshot,
  side,
}: FeatureSnapshotCardProps) {
  const eyebrow = kind === "entry" ? "ENTRY SNAPSHOT" : "EXIT SNAPSHOT";
  const reason = snapshot
    ? kind === "entry"
      ? snapshot.current.divergence
      : exitReason(side, snapshot.current.divergence)
    : "—";
  const reasonColor =
    kind === "entry"
      ? snapshot?.current.divergence === "bullish"
        ? "var(--positive)"
        : snapshot?.current.divergence === "bearish"
          ? "var(--negative)"
          : "var(--text-muted)"
      : reason === "opposite divergence"
        ? "var(--negative)"
        : "var(--text-muted)";

  return (
    <article
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 4,
        padding: "12px 14px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginBottom: 8,
        }}
      >
        <span
          style={{
            fontSize: 10,
            textTransform: "uppercase",
            letterSpacing: "0.12em",
            color: "var(--text-muted)",
            fontWeight: 500,
          }}
        >
          {eyebrow} · {formatTimestamp(timestamp)}
        </span>
        <span
          style={{
            fontSize: 11,
            color: reasonColor,
            fontWeight: 500,
          }}
        >
          {reason}
        </span>
      </div>

      {snapshot ? (
        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "4px 14px",
            margin: 0,
            fontSize: 11,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontVariantNumeric: "tabular-nums",
            color: "var(--text-subtle)",
          }}
        >
          <Row label="cvd" value={snapshot.current.cvd} />
          <Row label="Δ bar" value={snapshot.current.delta_bar} />
          <Row
            label="poc"
            value={snapshot.current.poc_bar ?? "—"}
          />
          <Row
            label="VA"
            value={
              snapshot.current.value_area_bar
                ? `${snapshot.current.value_area_bar[0]} – ${snapshot.current.value_area_bar[1]}`
                : "—"
            }
          />
          <Row
            label="stacked"
            value={String(snapshot.current.stacked_imb_len_bar)}
          />
          <Row label="slope" value={snapshot.current.cvd_slope_n} />
          <Row label="Δ trade" value={snapshot.current.delta_trade} />
          <Row label="divergence" value={snapshot.current.divergence} />
        </dl>
      ) : (
        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
          — No trace recorded for this trade (older run).
        </div>
      )}
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
      <dt style={{ color: "var(--text-muted)" }}>{label}</dt>
      <dd style={{ margin: 0, color: "var(--text)" }}>{value}</dd>
    </div>
  );
}
```

- [ ] **Step 4: Run — expect 5 passing**

```bash
npx vitest run tests/strategy/FeatureSnapshotCard.test.tsx 2>&1 | tail -10
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/FeatureSnapshotCard.tsx \
        apps/folio/tests/strategy/FeatureSnapshotCard.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): FeatureSnapshotCard — renders entry/exit snapshot + reason"
```

---

## Task 9: `BacktestForm` — Advanced accordion + params in submit

**Files:**
- Modify: `apps/folio/src/components/strategy/BacktestForm.tsx`
- Modify: `apps/folio/tests/strategy/BacktestForm.test.tsx`

- [ ] **Step 1: Write failing tests**

APPEND to `apps/folio/tests/strategy/BacktestForm.test.tsx`:

```tsx
import { fireEvent as fe } from "@testing-library/react";

describe("BacktestForm — Advanced params", () => {
  it("collapses advanced section by default", () => {
    const { container } = render(<BacktestForm onSubmit={() => {}} />);
    expect(container.querySelector("details")?.open).toBe(false);
  });

  it("submits params with defaults when advanced is never opened", () => {
    const onSubmit = vi.fn();
    const { getByLabelText, getByRole } = render(<BacktestForm onSubmit={onSubmit} />);
    fe.change(getByLabelText(/symbol/i), { target: { value: "BTCUSDT" } });
    fe.change(getByLabelText(/^start$/i), { target: { value: "2026-04-18T00:00" } });
    fe.change(getByLabelText(/^end$/i), { target: { value: "2026-04-18T23:59" } });
    fe.change(getByLabelText(/starting capital/i), { target: { value: "10000" } });
    fe.click(getByRole("button", { name: /run backtest/i }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        params: {
          max_holding_bars: 30,
          slope_n: 20,
          divergence_lookback: 8,
          stacked_min_ratio: "3",
          value_area_coverage: "0.70",
        },
      }),
    );
  });

  it("reset button restores defaults in the advanced inputs", () => {
    const onSubmit = vi.fn();
    const { getByLabelText, getByRole } = render(<BacktestForm onSubmit={onSubmit} />);
    const maxHold = getByLabelText(/max holding bars/i);
    fe.change(maxHold, { target: { value: "5" } });
    expect((maxHold as HTMLInputElement).value).toBe("5");
    fe.click(getByRole("button", { name: /reset/i }));
    expect((maxHold as HTMLInputElement).value).toBe("30");
  });
});
```

- [ ] **Step 2: Run — expect fail**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run tests/strategy/BacktestForm.test.tsx 2>&1 | tail -10
```

- [ ] **Step 3: Edit the component**

Edit `apps/folio/src/components/strategy/BacktestForm.tsx`.

REPLACE the `BacktestFormValues` interface:

```tsx
export interface BacktestParams {
  max_holding_bars: number;
  slope_n: number;
  divergence_lookback: number;
  stacked_min_ratio: string;
  value_area_coverage: string;
}

export interface BacktestFormValues {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
  params: BacktestParams;
}

export const DEFAULT_PARAMS: BacktestParams = {
  max_holding_bars: 30,
  slope_n: 20,
  divergence_lookback: 8,
  stacked_min_ratio: "3",
  value_area_coverage: "0.70",
};
```

REPLACE the component body. Inside `BacktestForm` add the params state alongside existing state:

```tsx
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [capital, setCapital] = useState("10000");
  const [params, setParams] = useState<BacktestParams>(DEFAULT_PARAMS);

  const setParam = <K extends keyof BacktestParams>(key: K, value: BacktestParams[K]) =>
    setParams((p) => ({ ...p, [key]: value }));
```

UPDATE the `onSubmit={(e) => { ... onSubmit({...}) }}` handler to include params in the emitted object:

```tsx
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          symbol,
          start,
          end,
          strategy: "divergence_v1",
          starting_capital: capital,
          params,
        });
      }}
```

ADD — just above the submit button — a `<details>` block for Advanced:

```tsx
      <details
        style={{
          gridColumn: "span 2",
          background: "var(--section-bg)",
          border: "1px dashed var(--border)",
          borderRadius: 4,
          padding: "10px 12px",
        }}
      >
        <summary
          style={{
            cursor: "pointer",
            fontSize: 11,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--text-muted)",
          }}
        >
          Advanced parameters
        </summary>

        <div
          style={{
            marginTop: 10,
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 10,
            fontSize: 12,
          }}
        >
          <label>
            max holding bars
            <input
              aria-label="max holding bars"
              type="number"
              value={params.max_holding_bars}
              min={1}
              max={5000}
              onChange={(e) => setParam("max_holding_bars", Number(e.target.value))}
              style={{ display: "block", marginTop: 4, padding: "4px 6px", width: "100%", border: "1px solid var(--border)", borderRadius: 3, background: "var(--card)", color: "var(--text)" }}
            />
          </label>
          <label>
            divergence lookback
            <input
              aria-label="divergence lookback"
              type="number"
              value={params.divergence_lookback}
              min={2}
              max={100}
              onChange={(e) => setParam("divergence_lookback", Number(e.target.value))}
              style={{ display: "block", marginTop: 4, padding: "4px 6px", width: "100%", border: "1px solid var(--border)", borderRadius: 3, background: "var(--card)", color: "var(--text)" }}
            />
          </label>
          <label>
            cvd slope n
            <input
              aria-label="cvd slope n"
              type="number"
              value={params.slope_n}
              min={1}
              max={500}
              onChange={(e) => setParam("slope_n", Number(e.target.value))}
              style={{ display: "block", marginTop: 4, padding: "4px 6px", width: "100%", border: "1px solid var(--border)", borderRadius: 3, background: "var(--card)", color: "var(--text)" }}
            />
          </label>
          <label>
            stacked min ratio
            <input
              aria-label="stacked min ratio"
              value={params.stacked_min_ratio}
              onChange={(e) => setParam("stacked_min_ratio", e.target.value)}
              style={{ display: "block", marginTop: 4, padding: "4px 6px", width: "100%", border: "1px solid var(--border)", borderRadius: 3, background: "var(--card)", color: "var(--text)" }}
            />
          </label>
          <label>
            value area coverage
            <input
              aria-label="value area coverage"
              value={params.value_area_coverage}
              onChange={(e) => setParam("value_area_coverage", e.target.value)}
              style={{ display: "block", marginTop: 4, padding: "4px 6px", width: "100%", border: "1px solid var(--border)", borderRadius: 3, background: "var(--card)", color: "var(--text)" }}
            />
          </label>
          <button
            type="button"
            onClick={() => setParams(DEFAULT_PARAMS)}
            style={{
              alignSelf: "end",
              padding: "4px 10px",
              fontSize: 11,
              background: "transparent",
              color: "var(--text-muted)",
              border: "1px solid var(--border)",
              borderRadius: 3,
              cursor: "pointer",
            }}
          >
            Reset
          </button>
        </div>
      </details>
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/BacktestForm.test.tsx 2>&1 | tail -10
```

Expected: all tests pass (existing + 3 new).

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/BacktestForm.tsx \
        apps/folio/tests/strategy/BacktestForm.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): BacktestForm Advanced accordion + Reset + params"
```

---

## Task 10: `BacktestTradeTable` — expandable rows

**Files:**
- Modify: `apps/folio/src/components/strategy/BacktestTradeTable.tsx`
- Modify: `apps/folio/tests/strategy/BacktestTradeTable.test.tsx`

- [ ] **Step 1: Write failing tests**

APPEND to `apps/folio/tests/strategy/BacktestTradeTable.test.tsx`:

```tsx
describe("BacktestTradeTable — expandable rows", () => {
  const tradeWithSnapshots = {
    entry_time: "2026-04-18T00:01:00Z",
    exit_time: "2026-04-18T00:05:00Z",
    side: "long" as const,
    entry_price: "65000",
    exit_price: "65100",
    size: "0.1",
    pnl: "6.52",
    fees: "6.5",
    entry_snapshot: {
      current: {
        delta_trade: "0.5", cvd: "1823.4", delta_bar: "42",
        poc_bar: "65020", value_area_bar: ["64940", "65080"],
        stacked_imb_len_bar: 3, cvd_slope_n: "12.4", divergence: "bullish",
      },
    },
    exit_snapshot: {
      current: {
        delta_trade: "-0.2", cvd: "1810.1", delta_bar: "-18",
        poc_bar: "65010", value_area_bar: ["64900", "65040"],
        stacked_imb_len_bar: 0, cvd_slope_n: "3.1", divergence: "bearish",
      },
    },
  };

  it("starts collapsed with aria-expanded=false", () => {
    const { getAllByRole } = render(<BacktestTradeTable trades={[tradeWithSnapshots]} />);
    const toggle = getAllByRole("button")[0];
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens and reveals two snapshot articles on click", () => {
    const { getAllByRole, container } = render(<BacktestTradeTable trades={[tradeWithSnapshots]} />);
    const toggle = getAllByRole("button")[0];
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelectorAll("article").length).toBe(2);
  });
});
```

(`fireEvent` is already imported at the top of the existing file.)

- [ ] **Step 2: Run — expect fail**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run tests/strategy/BacktestTradeTable.test.tsx 2>&1 | tail -10
```

- [ ] **Step 3: Edit the component**

Edit `apps/folio/src/components/strategy/BacktestTradeTable.tsx`.

REPLACE the `BacktestTrade` interface:

```tsx
import { FeatureSnapshotCard, type FeatureSnapshotPayload } from "@/components/strategy/FeatureSnapshotCard";

export interface BacktestTrade {
  entry_time: string;
  exit_time: string;
  side: "long" | "short";
  entry_price: string;
  exit_price: string;
  size: string;
  pnl: string;
  fees: string;
  entry_snapshot: FeatureSnapshotPayload | null;
  exit_snapshot: FeatureSnapshotPayload | null;
}
```

REPLACE the table body rendering to make each row a disclosure. The top of the file already has a `useState` import? Add it. Extract a new component `Row` above `BacktestTradeTable`:

```tsx
"use client";

import { useState } from "react";
import { FeatureSnapshotCard, type FeatureSnapshotPayload } from "@/components/strategy/FeatureSnapshotCard";

function fmt(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

function TradeRow({ trade, index }: { trade: BacktestTrade; index: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr style={{ borderTop: index === 0 ? "none" : "1px solid var(--border)" }}>
        <td style={{ padding: "6px 10px", width: 30 }}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`trade-${index}-detail`}
            onClick={() => setOpen((o) => !o)}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-muted)",
              cursor: "pointer",
              fontSize: 12,
              padding: 0,
              width: 20,
              height: 20,
              transform: open ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 120ms ease",
            }}
          >
            <span aria-hidden>▸</span>
            <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
              {open ? "Collapse" : "Expand"} trade {index + 1}
            </span>
          </button>
        </td>
        <td style={{ padding: "8px 12px" }}>{fmt(trade.entry_time)}</td>
        <td style={{ padding: "8px 12px" }}>{fmt(trade.exit_time)}</td>
        <td style={{ padding: "8px 12px", color: trade.side === "long" ? "var(--positive)" : "var(--negative)" }}>{trade.side}</td>
        <td style={{ padding: "8px 12px" }}>{trade.entry_price}</td>
        <td style={{ padding: "8px 12px" }}>{trade.exit_price}</td>
        <td style={{ padding: "8px 12px" }}>{trade.size}</td>
        <td style={{ padding: "8px 12px", color: parseFloat(trade.pnl) >= 0 ? "var(--positive)" : "var(--negative)" }}>{trade.pnl}</td>
        <td style={{ padding: "8px 12px" }}>{trade.fees}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={9} style={{ padding: "10px 14px 14px 40px", background: "var(--section-bg)", borderTop: "1px solid var(--border)" }}>
            <section
              id={`trade-${index}-detail`}
              role="region"
              aria-label={`Trade ${index + 1} snapshots`}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
              }}
            >
              <FeatureSnapshotCard kind="entry" timestamp={trade.entry_time} snapshot={trade.entry_snapshot} side={trade.side} />
              <FeatureSnapshotCard kind="exit"  timestamp={trade.exit_time}  snapshot={trade.exit_snapshot}  side={trade.side} />
            </section>
          </td>
        </tr>
      )}
    </>
  );
}

export interface BacktestTrade {
  entry_time: string;
  exit_time: string;
  side: "long" | "short";
  entry_price: string;
  exit_price: string;
  size: string;
  pnl: string;
  fees: string;
  entry_snapshot: FeatureSnapshotPayload | null;
  exit_snapshot: FeatureSnapshotPayload | null;
}

export interface BacktestTradeTableProps {
  trades: BacktestTrade[];
}

export function BacktestTradeTable({ trades }: BacktestTradeTableProps) {
  if (trades.length === 0) {
    return (
      <div
        style={{
          padding: 24,
          textAlign: "center",
          color: "var(--text-muted)",
          fontSize: 13,
          background: "var(--card)",
          border: "1px solid var(--border)",
          borderRadius: 6,
        }}
      >
        No trades
      </div>
    );
  }
  return (
    <div
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 6,
        overflow: "hidden",
      }}
    >
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 12,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <thead>
          <tr style={{ background: "var(--section-bg)" }}>
            {["", "Entry", "Exit", "Side", "Entry $", "Exit $", "Size", "PnL", "Fees"].map((h) => (
              <th
                key={h}
                style={{
                  textAlign: "left",
                  padding: "8px 12px",
                  fontSize: 10,
                  textTransform: "uppercase",
                  letterSpacing: "0.12em",
                  color: "var(--text-muted)",
                  fontWeight: 500,
                  fontFamily: "Inter, sans-serif",
                  borderBottom: "1px solid var(--border)",
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {trades.map((t, i) => (
            <TradeRow key={i} trade={t} index={i} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/BacktestTradeTable.test.tsx 2>&1 | tail -10
```

Expected: 2 pre-existing tests + 2 new tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/BacktestTradeTable.tsx \
        apps/folio/tests/strategy/BacktestTradeTable.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): BacktestTradeTable rows expand to show entry+exit snapshots"
```

---

## Task 11: Wire `params` through the page + detail view includes snapshots

**Files:**
- Modify: `apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx`
- Modify: `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx`

- [ ] **Step 1: Pass `params` in the POST body**

Edit `apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx`. Find the `submit` function. REPLACE the `body: JSON.stringify({...})` block so `params` is included:

```typescript
  const submit = async (v: BacktestFormValues) => {
    setPending(true);
    const r = await fetch("/api/strategy/backtest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        symbol: v.symbol,
        start: new Date(v.start).toISOString(),
        end: new Date(v.end).toISOString(),
        strategy: v.strategy,
        starting_capital: v.starting_capital,
        params: v.params,
      }),
    });
    const body = await r.json();
    setPending(false);
    if (r.ok && body.id) router.push(`/strategy/order-flow/backtest/${body.id}`);
  };
```

- [ ] **Step 2: Update detail view's type + pass snapshots**

Edit `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx`. The `BacktestTrade` import (re-exported from the table component) already has the snapshot fields after Task 10. No code change needed here other than making sure the `BacktestDetail` type includes the snapshot fields. Extend the interface:

```tsx
interface BacktestDetail {
  id: string;
  symbol: string;
  start: string;
  end: string;
  status: string;
  error_message: string | null;
  final_equity: string | null;
  sharpe: number | null;
  max_drawdown_pct: number | null;
  win_rate: number | null;
  profit_factor: number | null;
  trade_count: number | null;
  trades: BacktestTrade[];
  equity: EquityPoint[];
}
```

(`BacktestTrade` already imports the snapshot-aware shape from the updated table component — no further edits needed.)

- [ ] **Step 3: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep -E "strategy/\[strategyId\]/backtest" | head -10
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add "apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx" \
        "apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx"
git -c commit.gpgsign=false commit -m "feat(folio): pass params through submit; type detail page for snapshot fields"
```

---

## Task 12: DoD verification

**Files:** None modified.

- [ ] **Step 1: strategy-api full suite**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
timeout 180 uv run pytest -q
```

Expected: all tests pass (baseline 262 + ~8 new = ~270).

- [ ] **Step 2: folio full suite**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
timeout 120 npx vitest run 2>&1 | tail -10
```

Expected: all tests pass (baseline 97 + 5 new FeatureSnapshotCard + 3 new BacktestForm + 2 new BacktestTradeTable = ~107).

- [ ] **Step 3: Lint + mypy on new/touched strategy-api files**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run ruff check src/strategy_api/domain/features/params.py \
    src/strategy_api/application/feature_aggregator.py \
    src/strategy_api/application/backtest_runner.py \
    src/strategy_api/domain/backtest/pnl.py \
    src/strategy_api/api/routes/schemas.py \
    src/strategy_api/api/routes/backtest.py \
    tests/unit/domain/features/test_params.py
uv run mypy src/strategy_api/domain src/strategy_api/application
```

Expected: no errors.

- [ ] **Step 4: Folio typecheck on touched files**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep -E "FeatureSnapshotCard|BacktestForm|BacktestTradeTable|strategy/\[strategyId\]/backtest|api/strategy/backtest" | head -20
```

Expected: no errors on touched files. Pre-existing errors elsewhere are OK.

- [ ] **Step 5: Browser smoke test** (manual, requires dev servers)

1. Go to `/strategy/order-flow/backtest`.
2. Click **Advanced parameters** → 5 inputs visible. Change `max holding bars` to `10`.
3. Run a 1-day BTCUSDT backtest over an ingested range (e.g. 2026-04-15 → 2026-04-16).
4. Results page renders. Click the caret ▸ on the first trade.
5. Two cards appear: ENTRY SNAPSHOT and EXIT SNAPSHOT, each with the 8 feature values and a reason.
6. Confirm entry reason = `bullish` or `bearish`; exit reason = `opposite divergence` or `time stop`.
7. Re-run the same window with `max_holding_bars=200` → average holding time grows; confirm visually on the trade table.

- [ ] **Step 6: Final commit (if anything surfaced)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git status
git add -u apps/
git -c commit.gpgsign=false commit -m "chore: lint cleanup after Spec #3.2" || true
```

---

## Done Criteria

- [ ] Migration applied; `entrySnapshot` + `exitSnapshot` JSONB columns on `BacktestTrade`.
- [ ] `uv run pytest -q` green on strategy-api, including 8 new tests.
- [ ] `npx vitest run` green on folio, including 10 new tests.
- [ ] `ruff` + `mypy` clean on touched strategy-api files.
- [ ] `tsc --noEmit` clean on touched folio files.
- [ ] Form: Advanced accordion collapsed by default; expand reveals 5 inputs; Reset restores defaults.
- [ ] Form submit payload includes `params` with default values when Advanced was never opened.
- [ ] Trade table: each row has a caret with `aria-expanded="false"` initially; click toggles to `true`; expanded panel has `role="region"` and renders two `<article>` snapshot cards.
- [ ] Old runs (no snapshots) show an em-dash "No trace recorded" message when expanded.
- [ ] Manual: changing `max_holding_bars` to a small value shortens average holding time in the result set.
