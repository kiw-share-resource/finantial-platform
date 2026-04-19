# Spec #3 — Backtest Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a bar-level event-driven backtest engine that replays recorded 1-minute candles, drives a built-in `divergence_v1` strategy through `FeatureAggregator`, simulates next-bar-open fills, persists the run to Postgres, and renders the results at `/strategy/backtest/[id]`.

**Architecture:** Pure domain units (`domain/strategies/`, `domain/backtest/`) wired together by a `BacktestRunner` in `application/`. FastAPI routes expose `POST /api/backtest` / `GET /api/backtest[/{id}]`. Folio consumes the routes via new Prisma models and renders equity chart + stats + trade table. Existing `FeatureAggregator`, `load_daily_candles`, and `FPCandle` are reused unchanged.

**Tech Stack:** Python 3.12 + FastAPI + pytest + hypothesis. Prisma (shared `@folio/db`) + Postgres. React 19 + Next.js 16 + TypeScript + Vitest + Testing Library + ECharts.

**Spec:** `apps/folio/docs/superpowers/specs/2026-04-19-backtest-engine-design.md`

---

## File Structure

**Created:**
- `packages/db/prisma/migrations/<timestamp>_add_backtest_tables/migration.sql` — generated
- `apps/strategy-api/src/strategy_api/domain/strategies/divergence_v1.py`
- `apps/strategy-api/src/strategy_api/domain/backtest/__init__.py`
- `apps/strategy-api/src/strategy_api/domain/backtest/fill.py`
- `apps/strategy-api/src/strategy_api/domain/backtest/pnl.py`
- `apps/strategy-api/src/strategy_api/domain/backtest/stats.py`
- `apps/strategy-api/src/strategy_api/application/backtest_runner.py`
- `apps/strategy-api/src/strategy_api/api/routes/backtest.py`
- `apps/strategy-api/tests/unit/domain/strategies/__init__.py`
- `apps/strategy-api/tests/unit/domain/strategies/test_divergence_v1.py`
- `apps/strategy-api/tests/unit/domain/backtest/__init__.py`
- `apps/strategy-api/tests/unit/domain/backtest/test_fill.py`
- `apps/strategy-api/tests/unit/domain/backtest/test_pnl.py`
- `apps/strategy-api/tests/unit/domain/backtest/test_stats.py`
- `apps/strategy-api/tests/unit/application/test_backtest_runner.py`
- `apps/strategy-api/tests/unit/api/test_backtest_routes.py`
- `apps/folio/src/components/strategy/BacktestForm.tsx`
- `apps/folio/src/components/strategy/EquityChart.tsx`
- `apps/folio/src/components/strategy/BacktestStats.tsx`
- `apps/folio/src/components/strategy/BacktestTradeTable.tsx`
- `apps/folio/src/app/strategy/backtest/page.tsx`
- `apps/folio/src/app/strategy/backtest/[id]/page.tsx`
- `apps/folio/src/app/api/strategy/backtest/route.ts` — proxy POST + GET list
- `apps/folio/src/app/api/strategy/backtest/[id]/route.ts` — proxy GET one
- `apps/folio/tests/strategy/BacktestForm.test.tsx`
- `apps/folio/tests/strategy/EquityChart.test.tsx`
- `apps/folio/tests/strategy/BacktestStats.test.tsx`
- `apps/folio/tests/strategy/BacktestTradeTable.test.tsx`

**Modified:**
- `packages/db/prisma/schema.prisma` — three new models + `User.backtestRuns` relation
- `apps/strategy-api/src/strategy_api/domain/strategies/base.py` — **replace** existing depth/trade ABC with bar-level Protocol + `Signal` + `Position` dataclasses
- `apps/strategy-api/src/strategy_api/domain/strategies/__init__.py` — re-export
- `apps/strategy-api/tests/unit/domain/test_strategies_base.py` — rewrite for new Protocol
- `apps/strategy-api/src/strategy_api/api/main.py` — register new router
- `apps/strategy-api/src/strategy_api/api/routes/schemas.py` — request/response DTOs
- `apps/folio/src/app/strategy/order-flow/page.tsx` — add `/strategy/backtest` link near the top nav (one line)

**Unchanged:**
- `FeatureAggregator`, `FeatureSnapshot`, `FPCandle`, `FPLevel`, `load_daily_candles`.
- Live `CandleManager` / WS stream — backtest is read-only over recorded data.

---

## Task 1: Prisma migration — BacktestRun / BacktestTrade / BacktestEquityPoint

**Files:**
- Modify: `packages/db/prisma/schema.prisma`

- [ ] **Step 1: Append three models + User relation**

Edit `packages/db/prisma/schema.prisma`. Add to `User`:

```prisma
  backtestRuns  BacktestRun[]
```

Append at the bottom of the file:

```prisma
model BacktestRun {
  id              String    @id @default(cuid())
  userId          String
  symbol          String
  startTime       DateTime
  endTime         DateTime
  strategyKey     String
  startingCapital Decimal
  status          String    // 'queued' | 'running' | 'done' | 'error'
  progressPct     Int       @default(0)
  errorMessage    String?

  finalEquity     Decimal?
  sharpe          Float?
  maxDrawdownPct  Float?
  winRate         Float?
  profitFactor    Float?
  tradeCount      Int?

  createdAt       DateTime  @default(now())
  completedAt     DateTime?

  user    User                   @relation(fields: [userId], references: [id], onDelete: Cascade)
  trades  BacktestTrade[]
  equity  BacktestEquityPoint[]

  @@index([userId, createdAt])
}

model BacktestTrade {
  id         String   @id @default(cuid())
  runId      String
  entryTime  DateTime
  exitTime   DateTime
  side       String    // 'long' | 'short'
  entryPrice Decimal
  exitPrice  Decimal
  size       Decimal
  pnl        Decimal
  fees       Decimal

  run        BacktestRun @relation(fields: [runId], references: [id], onDelete: Cascade)

  @@index([runId, entryTime])
}

model BacktestEquityPoint {
  id       String   @id @default(cuid())
  runId    String
  barTime  DateTime
  equity   Decimal
  position String    // 'flat' | 'long' | 'short'

  run      BacktestRun @relation(fields: [runId], references: [id], onDelete: Cascade)

  @@index([runId, barTime])
}
```

- [ ] **Step 2: Generate + apply the migration**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
pnpm -F @folio/db prisma migrate dev --name add_backtest_tables
```

Expected: migration file created under `packages/db/prisma/migrations/`, applied to the dev DB, Prisma client regenerated.

- [ ] **Step 3: Verify tables exist**

```bash
docker exec -i folio-postgres psql -U folio -d folio -c "\dt" | grep -E "BacktestRun|BacktestTrade|BacktestEquityPoint"
```

Expected: three rows.

- [ ] **Step 4: Commit**

```bash
git add packages/db/prisma/schema.prisma packages/db/prisma/migrations/
git -c commit.gpgsign=false commit -m "feat(db): BacktestRun + BacktestTrade + BacktestEquityPoint models"
```

---

## Task 2: Replace `domain/strategies/base.py` with bar-level Protocol

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/domain/strategies/base.py`
- Modify: `apps/strategy-api/src/strategy_api/domain/strategies/__init__.py`
- Modify: `apps/strategy-api/tests/unit/domain/test_strategies_base.py`

- [ ] **Step 1: Rewrite the test file**

Replace `apps/strategy-api/tests/unit/domain/test_strategies_base.py` with:

```python
"""Unit tests for the bar-level Strategy Protocol + Signal/Position dataclasses."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.domain.strategies.base import Position, Signal, Strategy


def test_signal_is_frozen() -> None:
    s = Signal(target="long", size=Decimal("0.5"))
    try:
        s.target = "flat"  # type: ignore[misc]
    except Exception:
        return
    raise AssertionError("Signal should be frozen")


def test_position_flat_default() -> None:
    p = Position.flat()
    assert p.side == "flat"
    assert p.size == Decimal("0")
    assert p.entry_price == Decimal("0")


def test_strategy_protocol_accepts_concrete_implementation() -> None:
    class _Noop:
        key = "noop"

        def on_bar(self, bar, features, position):  # type: ignore[no-untyped-def]
            return Signal(target="flat", size=Decimal("0"))

    s: Strategy = _Noop()  # structural typing — must satisfy Protocol
    assert s.key == "noop"
```

- [ ] **Step 2: Rewrite `base.py`**

Replace `apps/strategy-api/src/strategy_api/domain/strategies/base.py` with:

```python
"""Bar-level Strategy Protocol + Signal / Position value types.

Spec #3: strategies react only on closed bars. Spec #5 will add on_trade()
for sub-bar fills; this Protocol extends by adding an optional method,
so every Spec #3 strategy stays forward-compatible.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Literal, Protocol, runtime_checkable

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureSnapshot

Side = Literal["flat", "long", "short"]


@dataclass(frozen=True)
class Signal:
    """Strategy's desired target position at the end of a bar."""

    target: Side
    size: Decimal  # base-unit size for a long/short target; ignored when target='flat'


@dataclass(frozen=True)
class Position:
    """Current position state passed into strategy.on_bar()."""

    side: Side
    size: Decimal
    entry_price: Decimal
    entry_time: datetime | None

    @staticmethod
    def flat() -> "Position":
        return Position(side="flat", size=Decimal("0"), entry_price=Decimal("0"), entry_time=None)


@runtime_checkable
class Strategy(Protocol):
    """Bar-level strategy — returns the desired target position for the next bar."""

    key: str

    def on_bar(
        self,
        bar: FPCandle,
        features: FeatureSnapshot,
        position: Position,
    ) -> Signal: ...
```

- [ ] **Step 3: Update `__init__.py` re-exports**

Replace `apps/strategy-api/src/strategy_api/domain/strategies/__init__.py` with:

```python
from strategy_api.domain.strategies.base import Position, Side, Signal, Strategy

__all__ = ["Position", "Side", "Signal", "Strategy"]
```

- [ ] **Step 4: Run — expect pass**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run pytest tests/unit/domain/test_strategies_base.py -q
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/strategies/ \
        apps/strategy-api/tests/unit/domain/test_strategies_base.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): bar-level Strategy Protocol + Signal/Position"
```

---

## Task 3: `divergence_v1` built-in strategy (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/domain/strategies/divergence_v1.py`
- Create: `apps/strategy-api/tests/unit/domain/strategies/__init__.py`
- Create: `apps/strategy-api/tests/unit/domain/strategies/test_divergence_v1.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/domain/strategies/__init__.py` (empty).

Create `apps/strategy-api/tests/unit/domain/strategies/test_divergence_v1.py`:

```python
"""Unit tests for divergence_v1 strategy."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureSnapshot
from strategy_api.domain.strategies import Position, Signal
from strategy_api.domain.strategies.divergence_v1 import DivergenceV1


def _bar(ts_s: int, close_px: str = "65000") -> FPCandle:
    t = datetime.fromtimestamp(ts_s, tz=UTC)
    return FPCandle(
        open_time=t,
        close_time=t,
        open=Decimal(close_px),
        high=Decimal(close_px),
        low=Decimal(close_px),
        close=Decimal(close_px),
        total_volume=Decimal("10"),
        delta=Decimal("0"),
        levels=[],
        is_closed=True,
    )


def _features(divergence: str = "none") -> FeatureSnapshot:
    from strategy_api.domain.features import FeatureSnapshot as FS  # alias to ensure same type
    return FS(
        delta_trade=Decimal("0"),
        cvd=Decimal("0"),
        delta_bar=Decimal("0"),
        poc_bar=None,
        value_area_bar=None,
        stacked_imb_len_bar=0,
        cvd_slope_n=Decimal("0"),
        divergence=divergence,  # type: ignore[arg-type]
        history={},
    )


def test_key_is_stable() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    assert s.key == "divergence_v1"


def test_enters_long_on_bullish_divergence_when_flat() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    sig = s.on_bar(_bar(1, "65000"), _features("bullish"), Position.flat())
    assert sig.target == "long"
    # size = starting_capital / price
    assert sig.size == Decimal("10000") / Decimal("65000")


def test_enters_short_on_bearish_divergence_when_flat() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    sig = s.on_bar(_bar(1, "65000"), _features("bearish"), Position.flat())
    assert sig.target == "short"


def test_holds_when_in_position_and_no_opposite_signal() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    pos = Position(side="long", size=Decimal("0.15"), entry_price=Decimal("65000"),
                   entry_time=datetime.fromtimestamp(0, tz=UTC))
    sig = s.on_bar(_bar(1), _features("none"), pos)
    assert sig.target == "long"  # hold


def test_flips_flat_on_opposite_divergence() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    pos = Position(side="long", size=Decimal("0.15"), entry_price=Decimal("65000"),
                   entry_time=datetime.fromtimestamp(0, tz=UTC))
    sig = s.on_bar(_bar(1), _features("bearish"), pos)
    assert sig.target == "flat"


def test_exits_after_max_holding_bars() -> None:
    s = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    entry = datetime.fromtimestamp(0, tz=UTC)
    # 30 minutes later — exactly max_holding_bars reached
    later = datetime.fromtimestamp(30 * 60, tz=UTC)
    pos = Position(side="long", size=Decimal("0.15"), entry_price=Decimal("65000"),
                   entry_time=entry)
    bar = _bar(30 * 60)
    assert bar.close_time == later
    sig = s.on_bar(bar, _features("none"), pos)
    assert sig.target == "flat"
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/domain/strategies/test_divergence_v1.py -q
```

Expected: `ModuleNotFoundError: No module named 'strategy_api.domain.strategies.divergence_v1'`.

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/domain/strategies/divergence_v1.py`:

```python
"""divergence_v1 — enter on bullish/bearish price-CVD divergence, exit on opposite or after N bars."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureSnapshot
from strategy_api.domain.strategies.base import Position, Signal


@dataclass(frozen=True)
class DivergenceV1:
    """Stateless strategy. All state lives in the Position argument.

    Entry:  flat + bullish divergence  →  long.
            flat + bearish divergence  →  short.
    Exit:   opposite divergence, or held for >= max_holding_bars.
    Size:   starting_capital / entry_price (base units).
    """

    starting_capital: Decimal
    max_holding_bars: int = 30
    key: str = "divergence_v1"

    def on_bar(
        self,
        bar: FPCandle,
        features: FeatureSnapshot,
        position: Position,
    ) -> Signal:
        div = features.divergence

        if position.side == "flat":
            if div == "bullish":
                size = self.starting_capital / bar.close
                return Signal(target="long", size=size)
            if div == "bearish":
                size = self.starting_capital / bar.close
                return Signal(target="short", size=size)
            return Signal(target="flat", size=Decimal("0"))

        # In position — check exits.
        opposite = ("bearish" if position.side == "long" else "bullish")
        if div == opposite:
            return Signal(target="flat", size=Decimal("0"))

        if position.entry_time is not None:
            elapsed_bars = int((bar.close_time - position.entry_time).total_seconds() // 60)
            if elapsed_bars >= self.max_holding_bars:
                return Signal(target="flat", size=Decimal("0"))

        # Hold.
        return Signal(target=position.side, size=position.size)
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/domain/strategies/test_divergence_v1.py -q
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/strategies/divergence_v1.py \
        apps/strategy-api/tests/unit/domain/strategies/
git -c commit.gpgsign=false commit -m "feat(strategy-api): divergence_v1 bar-level strategy"
```

---

## Task 4: `domain/backtest/fill.py` — next_bar_open_fill pure function (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/domain/backtest/__init__.py`
- Create: `apps/strategy-api/src/strategy_api/domain/backtest/fill.py`
- Create: `apps/strategy-api/tests/unit/domain/backtest/__init__.py`
- Create: `apps/strategy-api/tests/unit/domain/backtest/test_fill.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/domain/backtest/__init__.py` (empty).

Create `apps/strategy-api/tests/unit/domain/backtest/test_fill.py`:

```python
"""Unit tests for next_bar_open_fill."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.domain.backtest.fill import FEE_BPS, Fill, next_bar_open_fill
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.strategies import Position, Signal


def _bar(ts_s: int, open_px: str) -> FPCandle:
    t = datetime.fromtimestamp(ts_s, tz=UTC)
    return FPCandle(
        open_time=t, close_time=t, open=Decimal(open_px), high=Decimal(open_px),
        low=Decimal(open_px), close=Decimal(open_px), total_volume=Decimal("10"),
        delta=Decimal("0"), levels=[], is_closed=True,
    )


def test_fee_bps_is_5() -> None:
    assert FEE_BPS == Decimal("0.0005")


def test_flat_to_long_opens_position_at_next_bar_open() -> None:
    sig = Signal(target="long", size=Decimal("0.1"))
    next_bar = _bar(60, "65050")
    fill = next_bar_open_fill(signal=sig, position=Position.flat(), next_bar=next_bar)
    assert fill is not None
    assert fill.side == "long"
    assert fill.size == Decimal("0.1")
    assert fill.price == Decimal("65050")
    assert fill.fees == Decimal("65050") * Decimal("0.1") * Decimal("0.0005")


def test_flat_signal_on_flat_position_is_noop() -> None:
    sig = Signal(target="flat", size=Decimal("0"))
    fill = next_bar_open_fill(signal=sig, position=Position.flat(), next_bar=_bar(60, "65050"))
    assert fill is None


def test_close_long_fills_at_next_open() -> None:
    sig = Signal(target="flat", size=Decimal("0"))
    pos = Position(side="long", size=Decimal("0.1"), entry_price=Decimal("65000"),
                   entry_time=datetime.fromtimestamp(0, tz=UTC))
    fill = next_bar_open_fill(signal=sig, position=pos, next_bar=_bar(60, "65100"))
    assert fill is not None
    assert fill.side == "close_long"
    assert fill.size == Decimal("0.1")
    assert fill.price == Decimal("65100")


def test_flip_long_to_short_returns_two_fills() -> None:
    sig = Signal(target="short", size=Decimal("0.2"))
    pos = Position(side="long", size=Decimal("0.1"), entry_price=Decimal("65000"),
                   entry_time=datetime.fromtimestamp(0, tz=UTC))
    result = next_bar_open_fill(signal=sig, position=pos, next_bar=_bar(60, "65100"))
    assert isinstance(result, list)
    assert result[0].side == "close_long"
    assert result[0].size == Decimal("0.1")
    assert result[1].side == "short"
    assert result[1].size == Decimal("0.2")


def test_holding_same_side_is_noop() -> None:
    sig = Signal(target="long", size=Decimal("0.1"))
    pos = Position(side="long", size=Decimal("0.1"), entry_price=Decimal("65000"),
                   entry_time=datetime.fromtimestamp(0, tz=UTC))
    fill = next_bar_open_fill(signal=sig, position=pos, next_bar=_bar(60, "65100"))
    assert fill is None


def test_no_next_bar_returns_none() -> None:
    sig = Signal(target="long", size=Decimal("0.1"))
    fill = next_bar_open_fill(signal=sig, position=Position.flat(), next_bar=None)
    assert fill is None
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/domain/backtest/test_fill.py -q
```

Expected: `ModuleNotFoundError`.

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/domain/backtest/__init__.py` (empty).

Create `apps/strategy-api/src/strategy_api/domain/backtest/fill.py`:

```python
"""Fill model — next-bar-open, zero slippage, 5 bps taker fee per fill.

A Signal emitted at close_t produces a Fill (or two, for a flip) priced
at open_{t+1}. Fees are charged on notional: price * size * FEE_BPS.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.strategies import Position, Signal

FEE_BPS = Decimal("0.0005")

FillSide = Literal["long", "short", "close_long", "close_short"]


@dataclass(frozen=True)
class Fill:
    side: FillSide
    size: Decimal
    price: Decimal
    fees: Decimal
    time: "datetime"  # next bar's open_time


def _fee(price: Decimal, size: Decimal) -> Decimal:
    return price * size * FEE_BPS


def next_bar_open_fill(
    *,
    signal: Signal,
    position: Position,
    next_bar: FPCandle | None,
) -> Fill | list[Fill] | None:
    """Translate a signal + current position into the fill(s) at next bar's open.

    Returns None when no action is needed or when there is no next bar.
    Returns a single Fill for open / close.
    Returns a list[Fill] for a flip (close current, open opposite).
    """
    if next_bar is None:
        return None

    target = signal.target
    px = next_bar.open
    t = next_bar.open_time

    # Flat → something
    if position.side == "flat":
        if target == "long":
            return Fill(side="long", size=signal.size, price=px, fees=_fee(px, signal.size), time=t)
        if target == "short":
            return Fill(side="short", size=signal.size, price=px, fees=_fee(px, signal.size), time=t)
        return None  # flat → flat

    # Currently long
    if position.side == "long":
        if target == "long":
            return None  # hold
        if target == "flat":
            return Fill(side="close_long", size=position.size, price=px, fees=_fee(px, position.size), time=t)
        # flip long → short
        close = Fill(side="close_long", size=position.size, price=px, fees=_fee(px, position.size), time=t)
        opn = Fill(side="short", size=signal.size, price=px, fees=_fee(px, signal.size), time=t)
        return [close, opn]

    # Currently short
    if target == "short":
        return None  # hold
    if target == "flat":
        return Fill(side="close_short", size=position.size, price=px, fees=_fee(px, position.size), time=t)
    # flip short → long
    close = Fill(side="close_short", size=position.size, price=px, fees=_fee(px, position.size), time=t)
    opn = Fill(side="long", size=signal.size, price=px, fees=_fee(px, signal.size), time=t)
    return [close, opn]
```

Add `from datetime import datetime` at top of the file (the `"datetime"` forward-ref above needs it at runtime for the dataclass):

```python
from datetime import datetime
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/domain/backtest/test_fill.py -q
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/backtest/ \
        apps/strategy-api/tests/unit/domain/backtest/
git -c commit.gpgsign=false commit -m "feat(strategy-api): next_bar_open_fill + 5bps taker fee"
```

---

## Task 5: `domain/backtest/pnl.py` — equity update (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/domain/backtest/pnl.py`
- Create: `apps/strategy-api/tests/unit/domain/backtest/test_pnl.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/domain/backtest/test_pnl.py`:

```python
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
    # realized reduced by fees
    assert st2.realized == Decimal("-3.25")
    assert st2.trades == ()  # no closed trade yet


def test_apply_close_long_records_trade_and_pnl() -> None:
    st = PnlState.initial(Decimal("10000"))
    open_fill = Fill(side="long", size=Decimal("0.1"), price=Decimal("65000"),
                     fees=Decimal("3.25"), time=_t(60))
    st = apply_fill(st, open_fill)
    close_fill = Fill(side="close_long", size=Decimal("0.1"), price=Decimal("65500"),
                      fees=Decimal("3.275"), time=_t(120))
    st = apply_fill(st, close_fill)

    assert st.position.side == "flat"
    # trade PnL = (65500 - 65000) * 0.1 = 50; net = 50 - 3.25 - 3.275 = 43.475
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

    # short PnL = (entry - exit) * size = (65000 - 64500) * 0.1 = 50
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
    # mark at 65500 → unrealized = (65500-65000)*0.1 = 50
    eq = mark_to_market(st, mark_price=Decimal("65500"))
    # starting + realized(-3.25) + unrealized(50) = 10046.75
    assert eq == Decimal("10046.75")


def test_mark_to_market_short() -> None:
    st = PnlState.initial(Decimal("10000"))
    st = apply_fill(st, Fill(side="short", size=Decimal("0.1"), price=Decimal("65000"),
                             fees=Decimal("3.25"), time=_t(60)))
    eq = mark_to_market(st, mark_price=Decimal("64500"))
    # unrealized = (65000-64500)*0.1 = 50
    assert eq == Decimal("10046.75")
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/domain/backtest/test_pnl.py -q
```

Expected: `ModuleNotFoundError`.

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/domain/backtest/pnl.py`:

```python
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
    side: str  # 'long' | 'short'
    entry_price: Decimal
    exit_price: Decimal
    size: Decimal
    pnl: Decimal  # net of fees
    fees: Decimal


@dataclass(frozen=True)
class PnlState:
    starting_capital: Decimal
    position: Position
    realized: Decimal
    trades: tuple[TradeRecord, ...] = field(default_factory=tuple)
    _open_entry_fees: Decimal = Decimal("0")  # fees paid on the currently-open leg

    @staticmethod
    def initial(starting_capital: Decimal) -> "PnlState":
        return PnlState(
            starting_capital=starting_capital,
            position=Position.flat(),
            realized=Decimal("0"),
            trades=(),
            _open_entry_fees=Decimal("0"),
        )


def apply_fill(state: PnlState, fill: Fill) -> PnlState:
    if fill.side in ("long", "short"):
        # Opening a new position.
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
        )

    # Closing — must be close_long or close_short.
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
    )
    return replace(
        state,
        position=Position.flat(),
        realized=state.realized + gross - fill.fees,  # entry fee already in realized
        trades=state.trades + (trade,),
        _open_entry_fees=Decimal("0"),
    )


def mark_to_market(state: PnlState, *, mark_price: Decimal) -> Decimal:
    """Equity = starting_capital + realized + unrealized (at mark_price)."""
    pos = state.position
    if pos.side == "flat":
        unrealized = Decimal("0")
    elif pos.side == "long":
        unrealized = (mark_price - pos.entry_price) * pos.size
    else:  # short
        unrealized = (pos.entry_price - mark_price) * pos.size
    return state.starting_capital + state.realized + unrealized
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/domain/backtest/test_pnl.py -q
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/backtest/pnl.py \
        apps/strategy-api/tests/unit/domain/backtest/test_pnl.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): PnL state machine with trades + MTM"
```

---

## Task 6: `domain/backtest/stats.py` — summary statistics (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/domain/backtest/stats.py`
- Create: `apps/strategy-api/tests/unit/domain/backtest/test_stats.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/domain/backtest/test_stats.py`:

```python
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
    # peak=100, trough=70 → 30% DD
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
    # wins sum to 30, losses sum to 10 → pf = 3.0
    assert profit_factor([Decimal("20"), Decimal("10"), Decimal("-5"), Decimal("-5")]) == 3.0


def test_profit_factor_no_losses_is_inf() -> None:
    assert math.isinf(profit_factor([Decimal("10"), Decimal("20")]))


def test_profit_factor_empty_is_zero() -> None:
    assert profit_factor([]) == 0.0
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/domain/backtest/test_stats.py -q
```

Expected: `ModuleNotFoundError`.

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/domain/backtest/stats.py`:

```python
"""Summary statistics for an equity curve + trade PnL list.

Sharpe uses bar-level log returns annualised by √(minutes per year).
All inputs are Decimal; outputs are plain float for downstream JSON.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from decimal import Decimal

_MINUTES_PER_YEAR = 525_600
_SQRT_MPY = math.sqrt(_MINUTES_PER_YEAR)


def sharpe(equity_curve: Sequence[Decimal]) -> float:
    """Annualised Sharpe from bar-level log returns of the equity curve.

    Assumes one return per minute (the bar interval). Zero-risk baseline.
    """
    if len(equity_curve) < 2:
        return 0.0
    returns: list[float] = []
    for a, b in zip(equity_curve, equity_curve[1:], strict=False):
        if a <= 0:
            continue
        returns.append(math.log(float(b) / float(a)))
    if not returns:
        return 0.0
    mean = sum(returns) / len(returns)
    if len(returns) < 2:
        return 0.0
    var = sum((r - mean) ** 2 for r in returns) / (len(returns) - 1)
    sd = math.sqrt(var)
    if sd == 0.0:
        return 0.0
    return (mean / sd) * _SQRT_MPY


def max_drawdown_pct(equity_curve: Sequence[Decimal]) -> float:
    """Largest peak-to-trough equity drop as a fraction (0..1)."""
    if not equity_curve:
        return 0.0
    peak = equity_curve[0]
    max_dd = Decimal("0")
    for v in equity_curve:
        if v > peak:
            peak = v
        if peak > 0:
            dd = (peak - v) / peak
            if dd > max_dd:
                max_dd = dd
    return float(max_dd)


def win_rate(trade_pnls: Sequence[Decimal]) -> float:
    if not trade_pnls:
        return 0.0
    wins = sum(1 for p in trade_pnls if p > 0)
    return wins / len(trade_pnls)


def profit_factor(trade_pnls: Sequence[Decimal]) -> float:
    if not trade_pnls:
        return 0.0
    wins = sum((p for p in trade_pnls if p > 0), start=Decimal("0"))
    losses = sum((-p for p in trade_pnls if p < 0), start=Decimal("0"))
    if losses == 0:
        return math.inf if wins > 0 else 0.0
    return float(wins / losses)
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/domain/backtest/test_stats.py -q
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/backtest/stats.py \
        apps/strategy-api/tests/unit/domain/backtest/test_stats.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): sharpe / max_dd / win_rate / profit_factor"
```

---

## Task 7: `BacktestRunner` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/application/backtest_runner.py`
- Create: `apps/strategy-api/tests/unit/application/test_backtest_runner.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/application/test_backtest_runner.py`:

```python
"""Unit tests for BacktestRunner — pure run() over a candle iterable."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from strategy_api.application.backtest_runner import BacktestResult, BacktestRunner
from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.strategies.divergence_v1 import DivergenceV1


def _bar(i: int, close: str, *, levels: list[FPLevel] | None = None) -> FPCandle:
    t = datetime(2026, 4, 18, tzinfo=UTC) + timedelta(minutes=i)
    return FPCandle(
        open_time=t,
        close_time=t + timedelta(minutes=1),
        open=Decimal(close),
        high=Decimal(close),
        low=Decimal(close),
        close=Decimal(close),
        total_volume=Decimal("10"),
        delta=Decimal("0"),
        levels=levels or [],
        is_closed=True,
    )


def test_empty_candle_stream_returns_initial_equity() -> None:
    runner = BacktestRunner(
        strategy=DivergenceV1(starting_capital=Decimal("10000")),
        starting_capital=Decimal("10000"),
    )
    result: BacktestResult = runner.run(candles=[])
    assert result.final_equity == Decimal("10000")
    assert result.trades == ()
    assert result.equity_points == ()


def test_flat_strategy_produces_no_trades() -> None:
    class _FlatOnly:
        key = "flat"

        def on_bar(self, bar, features, position):  # type: ignore[no-untyped-def]
            from strategy_api.domain.strategies import Signal
            return Signal(target="flat", size=Decimal("0"))

    runner = BacktestRunner(strategy=_FlatOnly(), starting_capital=Decimal("10000"))
    bars = [_bar(i, "65000") for i in range(10)]
    result = runner.run(candles=bars)
    assert result.trades == ()
    assert len(result.equity_points) == 10
    assert all(p.equity == Decimal("10000") for p in result.equity_points)


def test_round_trip_long_matches_hand_calculated_pnl() -> None:
    """A strategy that goes long on bar 0 and flat on bar 2 inside a 3-bar rally."""

    class _FixedScript:
        key = "script"

        def __init__(self) -> None:
            self.i = 0

        def on_bar(self, bar, features, position):  # type: ignore[no-untyped-def]
            from strategy_api.domain.strategies import Signal
            i = self.i
            self.i += 1
            if i == 0:
                return Signal(target="long", size=Decimal("0.1"))
            if i == 2:
                return Signal(target="flat", size=Decimal("0"))
            return Signal(target=position.side, size=position.size)

    runner = BacktestRunner(strategy=_FixedScript(), starting_capital=Decimal("10000"))
    bars = [_bar(0, "65000"), _bar(1, "65100"), _bar(2, "65200"), _bar(3, "65300")]
    result = runner.run(candles=bars)

    # Entry fill at bar 1 open = 65100. Exit fill at bar 3 open = 65300.
    # Gross PnL = (65300 - 65100) * 0.1 = 20
    # Fees = 65100 * 0.1 * 0.0005 + 65300 * 0.1 * 0.0005 = 3.255 + 3.265 = 6.52
    # Net PnL = 20 - 6.52 = 13.48
    assert len(result.trades) == 1
    tr = result.trades[0]
    assert tr.side == "long"
    assert tr.entry_price == Decimal("65100")
    assert tr.exit_price == Decimal("65300")
    assert tr.pnl == Decimal("20") - Decimal("6.52")
    assert result.final_equity == Decimal("10000") + tr.pnl
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/application/test_backtest_runner.py -q
```

Expected: `ModuleNotFoundError`.

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/application/backtest_runner.py`:

```python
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
from strategy_api.domain.strategies import Signal, Strategy


@dataclass(frozen=True)
class EquityPoint:
    bar_time: datetime
    equity: Decimal
    position: str  # 'flat' | 'long' | 'short'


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

        for i, bar in enumerate(candles_list):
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
```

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
git -c commit.gpgsign=false commit -m "feat(strategy-api): BacktestRunner orchestrates strategy + fills + PnL"
```

---

## Task 8: strategy-api stateless compute endpoint — POST /api/backtest/execute

**Responsibility split.** strategy-api is a pure compute service (no DB client). Folio owns Postgres persistence and user-scoping via Prisma + NextAuth. Strategy-api exposes one endpoint: `POST /api/backtest/execute` — blocks, runs, returns the full result.

**Files:**
- Create: `apps/strategy-api/src/strategy_api/api/routes/backtest.py`
- Create: `apps/strategy-api/tests/unit/api/test_backtest_routes.py`
- Modify: `apps/strategy-api/src/strategy_api/api/routes/schemas.py`
- Modify: `apps/strategy-api/src/strategy_api/api/main.py`

- [ ] **Step 1: Add request/response schemas**

Append to `apps/strategy-api/src/strategy_api/api/routes/schemas.py`:

```python
class BacktestExecuteRequest(BaseModel):
    symbol: str
    start: datetime
    end: datetime
    strategy: str = "divergence_v1"
    starting_capital: Decimal


class BacktestTradeOut(BaseModel):
    entry_time: datetime
    exit_time: datetime
    side: str
    entry_price: Decimal
    exit_price: Decimal
    size: Decimal
    pnl: Decimal
    fees: Decimal


class BacktestEquityPointOut(BaseModel):
    bar_time: datetime
    equity: Decimal
    position: str


class BacktestExecuteResponse(BaseModel):
    final_equity: Decimal
    sharpe: float
    max_drawdown_pct: float
    win_rate: float
    profit_factor: float
    trade_count: int
    trades: list[BacktestTradeOut]
    equity: list[BacktestEquityPointOut]
```

Ensure `Decimal` and `datetime` are imported at the top of the file if not already.

- [ ] **Step 2: Write failing test**

Create `apps/strategy-api/tests/unit/api/test_backtest_routes.py`:

```python
"""REST contract test for POST /api/backtest/execute.

Patches the candle loader so tests don't need MinIO.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from strategy_api.api.routes import backtest as backtest_route
from strategy_api.domain.candles import FPCandle


def _bar(i: int, close: str = "65000") -> FPCandle:
    t = datetime(2026, 4, 18, tzinfo=UTC) + timedelta(minutes=i)
    return FPCandle(
        open_time=t, close_time=t + timedelta(minutes=1),
        open=Decimal(close), high=Decimal(close), low=Decimal(close),
        close=Decimal(close), total_volume=Decimal("10"), delta=Decimal("0"),
        levels=[], is_closed=True,
    )


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    app = FastAPI()
    app.include_router(backtest_route.router)

    async def fake_load(*args, **kwargs):  # type: ignore[no-untyped-def]
        return [_bar(i) for i in range(5)]

    monkeypatch.setattr(backtest_route, "_load_candles_for_window", fake_load)
    return TestClient(app)


def test_execute_returns_full_result(client: TestClient) -> None:
    resp = client.post(
        "/api/backtest/execute",
        json={
            "symbol": "BTCUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "strategy": "divergence_v1",
            "starting_capital": "10000",
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert "final_equity" in body
    assert "sharpe" in body
    assert "trades" in body
    assert "equity" in body
    assert isinstance(body["trades"], list)
    assert isinstance(body["equity"], list)
    assert len(body["equity"]) == 5  # one point per bar


def test_unknown_strategy_returns_400(client: TestClient) -> None:
    resp = client.post(
        "/api/backtest/execute",
        json={
            "symbol": "BTCUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "strategy": "not_a_strategy",
            "starting_capital": "10000",
        },
    )
    assert resp.status_code == 400
```

- [ ] **Step 3: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/api/test_backtest_routes.py -q
```

Expected: `ModuleNotFoundError`.

- [ ] **Step 4: Implement**

Create `apps/strategy-api/src/strategy_api/api/routes/backtest.py`:

```python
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
```

- [ ] **Step 5: Register the router**

Edit `apps/strategy-api/src/strategy_api/api/main.py`. Add near the other `include_router` calls:

```python
from strategy_api.api.routes import backtest as backtest_route
app.include_router(backtest_route.router)
```

- [ ] **Step 6: Run — expect pass**

```bash
uv run pytest tests/unit/api/test_backtest_routes.py -q
```

Expected: all tests pass.

- [ ] **Step 7: Full backend suite**

```bash
uv run pytest -q
```

Expected: all tests pass.

- [ ] **Step 8: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/api/routes/backtest.py \
        apps/strategy-api/src/strategy_api/api/routes/schemas.py \
        apps/strategy-api/src/strategy_api/api/main.py \
        apps/strategy-api/tests/unit/api/test_backtest_routes.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): POST /api/backtest/execute synchronous compute"
```

---

## Task 9: Folio API — create / list / detail with Prisma persistence

Folio owns the `BacktestRun` lifecycle. POST creates the row, calls strategy-api's `/api/backtest/execute`, bulk-inserts trades + equity, flips status to `done` (or `error`), returns `{ id }`. GET endpoints read from Postgres. All routes are user-scoped via NextAuth.

**Files:**
- Create: `apps/folio/src/app/api/strategy/backtest/route.ts`
- Create: `apps/folio/src/app/api/strategy/backtest/[id]/route.ts`

- [ ] **Step 1: POST + GET list route**

Create `apps/folio/src/app/api/strategy/backtest/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

const BASE = process.env.STRATEGY_API_URL ?? "http://localhost:8001";

interface ExecuteRequestBody {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
}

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
  }>;
  equity: Array<{ bar_time: string; equity: string; position: string }>;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json()) as ExecuteRequestBody;

  const run = await db.backtestRun.create({
    data: {
      userId: session.user.id,
      symbol: body.symbol,
      startTime: new Date(body.start),
      endTime: new Date(body.end),
      strategyKey: body.strategy,
      startingCapital: body.starting_capital,
      status: "running",
    },
  });

  try {
    const r = await fetch(`${BASE}/api/backtest/execute`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const text = await r.text();
      await db.backtestRun.update({
        where: { id: run.id },
        data: { status: "error", errorMessage: text.slice(0, 500) },
      });
      return NextResponse.json({ id: run.id, status: "error" }, { status: 500 });
    }
    const result: ExecuteResponseBody = await r.json();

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
      })),
    });
    await db.backtestEquityPoint.createMany({
      data: result.equity.map((p) => ({
        runId: run.id,
        barTime: new Date(p.bar_time),
        equity: p.equity,
        position: p.position,
      })),
    });
    await db.backtestRun.update({
      where: { id: run.id },
      data: {
        status: "done",
        progressPct: 100,
        finalEquity: result.final_equity,
        sharpe: result.sharpe,
        maxDrawdownPct: result.max_drawdown_pct,
        winRate: result.win_rate,
        profitFactor: result.profit_factor,
        tradeCount: result.trade_count,
        completedAt: new Date(),
      },
    });

    return NextResponse.json({ id: run.id, status: "done" });
  } catch (e: unknown) {
    await db.backtestRun.update({
      where: { id: run.id },
      data: {
        status: "error",
        errorMessage: e instanceof Error ? e.message.slice(0, 500) : String(e).slice(0, 500),
      },
    });
    return NextResponse.json({ id: run.id, status: "error" }, { status: 500 });
  }
}

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const runs = await db.backtestRun.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json(
    runs.map((r) => ({
      id: r.id,
      symbol: r.symbol,
      start: r.startTime.toISOString(),
      end: r.endTime.toISOString(),
      strategy: r.strategyKey,
      status: r.status,
      final_equity: r.finalEquity ? r.finalEquity.toString() : null,
      sharpe: r.sharpe,
      created_at: r.createdAt.toISOString(),
    })),
  );
}
```

- [ ] **Step 2: GET one route**

Create `apps/folio/src/app/api/strategy/backtest/[id]/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const run = await db.backtestRun.findFirst({
    where: { id, userId: session.user.id },
    include: {
      trades: { orderBy: { entryTime: "asc" } },
      equity: { orderBy: { barTime: "asc" } },
    },
  });
  if (!run) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({
    id: run.id,
    symbol: run.symbol,
    start: run.startTime.toISOString(),
    end: run.endTime.toISOString(),
    strategy: run.strategyKey,
    status: run.status,
    error_message: run.errorMessage,
    final_equity: run.finalEquity ? run.finalEquity.toString() : null,
    sharpe: run.sharpe,
    max_drawdown_pct: run.maxDrawdownPct,
    win_rate: run.winRate,
    profit_factor: run.profitFactor,
    trade_count: run.tradeCount,
    trades: run.trades.map((t) => ({
      entry_time: t.entryTime.toISOString(),
      exit_time: t.exitTime.toISOString(),
      side: t.side,
      entry_price: t.entryPrice.toString(),
      exit_price: t.exitPrice.toString(),
      size: t.size.toString(),
      pnl: t.pnl.toString(),
      fees: t.fees.toString(),
    })),
    equity: run.equity.map((p) => ({
      bar_time: p.barTime.toISOString(),
      equity: p.equity.toString(),
      position: p.position,
    })),
  });
}
```

- [ ] **Step 3: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "api/strategy/backtest" | head -5
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/api/strategy/backtest/
git -c commit.gpgsign=false commit -m "feat(folio): backtest API routes — Prisma persistence + user scoping"
```

---

## Task 10: `BacktestForm.tsx` (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/BacktestForm.tsx`
- Create: `apps/folio/tests/strategy/BacktestForm.test.tsx`

- [ ] **Step 1: Write failing test**

Create `apps/folio/tests/strategy/BacktestForm.test.tsx`:

```tsx
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";

import { BacktestForm } from "@/components/strategy/BacktestForm";

describe("BacktestForm", () => {
  it("calls onSubmit with form values", () => {
    const onSubmit = vi.fn();
    const { getByLabelText, getByRole } = render(<BacktestForm onSubmit={onSubmit} />);
    fireEvent.change(getByLabelText(/symbol/i), { target: { value: "BTCUSDT" } });
    fireEvent.change(getByLabelText(/start/i), { target: { value: "2026-04-18T00:00" } });
    fireEvent.change(getByLabelText(/end/i), { target: { value: "2026-04-18T23:59" } });
    fireEvent.change(getByLabelText(/starting capital/i), { target: { value: "10000" } });
    fireEvent.click(getByRole("button", { name: /run backtest/i }));
    expect(onSubmit).toHaveBeenCalledWith({
      symbol: "BTCUSDT",
      start: "2026-04-18T00:00",
      end: "2026-04-18T23:59",
      strategy: "divergence_v1",
      starting_capital: "10000",
    });
  });

  it("disables submit while pending", () => {
    const { getByRole } = render(<BacktestForm onSubmit={() => {}} pending />);
    expect((getByRole("button", { name: /run backtest/i }) as HTMLButtonElement).disabled).toBe(true);
  });
});
```

- [ ] **Step 2: Run — expect fail (module not found)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run tests/strategy/BacktestForm.test.tsx 2>&1 | tail -10
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/BacktestForm.tsx`:

```tsx
"use client";

import { useState } from "react";

export interface BacktestFormValues {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
}

export interface BacktestFormProps {
  onSubmit: (v: BacktestFormValues) => void;
  pending?: boolean;
}

export function BacktestForm({ onSubmit, pending = false }: BacktestFormProps) {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [capital, setCapital] = useState("10000");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          symbol,
          start,
          end,
          strategy: "divergence_v1",
          starting_capital: capital,
        });
      }}
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 14,
        padding: 16,
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 6,
      }}
    >
      <label style={{ fontSize: 12, color: "var(--text-muted)" }}>
        Symbol
        <input
          aria-label="symbol"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value.toUpperCase())}
          style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)" }}
        />
      </label>
      <label style={{ fontSize: 12, color: "var(--text-muted)" }}>
        Strategy
        <select
          aria-label="strategy"
          value="divergence_v1"
          onChange={() => {}}
          disabled
          style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)" }}
        >
          <option value="divergence_v1">divergence_v1</option>
        </select>
      </label>
      <label style={{ fontSize: 12, color: "var(--text-muted)" }}>
        Start
        <input
          aria-label="start"
          type="datetime-local"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)" }}
        />
      </label>
      <label style={{ fontSize: 12, color: "var(--text-muted)" }}>
        End
        <input
          aria-label="end"
          type="datetime-local"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)" }}
        />
      </label>
      <label style={{ fontSize: 12, color: "var(--text-muted)", gridColumn: "span 2" }}>
        Starting capital (USD)
        <input
          aria-label="starting capital"
          value={capital}
          onChange={(e) => setCapital(e.target.value)}
          style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)" }}
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        style={{
          gridColumn: "span 2",
          padding: "8px 16px",
          border: "1px solid var(--positive)",
          background: "var(--positive)",
          color: "var(--card)",
          borderRadius: 4,
          cursor: pending ? "not-allowed" : "pointer",
          fontSize: 13,
          fontWeight: 500,
          opacity: pending ? 0.6 : 1,
        }}
      >
        {pending ? "Running…" : "Run backtest"}
      </button>
    </form>
  );
}
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/BacktestForm.test.tsx 2>&1 | tail -10
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/BacktestForm.tsx \
        apps/folio/tests/strategy/BacktestForm.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): BacktestForm + tests"
```

---

## Task 11: `EquityChart.tsx` (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/EquityChart.tsx`
- Create: `apps/folio/tests/strategy/EquityChart.test.tsx`

- [ ] **Step 1: Write failing test**

Create `apps/folio/tests/strategy/EquityChart.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

import { EquityChart } from "@/components/strategy/EquityChart";

vi.mock("echarts-for-react", () => ({
  default: ({ option }: { option: unknown }) => (
    <div data-testid="echart" data-option={JSON.stringify(option)} />
  ),
}));

describe("EquityChart", () => {
  it("renders echarts with a line series over the equity points", () => {
    const { getByTestId } = render(
      <EquityChart
        points={[
          { bar_time: "2026-04-18T00:00:00Z", equity: "10000" },
          { bar_time: "2026-04-18T00:01:00Z", equity: "10050" },
        ]}
      />,
    );
    const opt = JSON.parse(getByTestId("echart").getAttribute("data-option")!);
    expect(opt.series[0].type).toBe("line");
    expect(opt.series[0].data.length).toBe(2);
    expect(opt.series[0].data[0][1]).toBe(10000);
  });

  it("shows empty state for no points", () => {
    const { container } = render(<EquityChart points={[]} />);
    expect(container.textContent).toContain("—");
  });
});
```

- [ ] **Step 2: Run — expect fail**

```bash
npx vitest run tests/strategy/EquityChart.test.tsx 2>&1 | tail -10
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/EquityChart.tsx`:

```tsx
"use client";

import ReactECharts from "echarts-for-react";

export interface EquityPoint {
  bar_time: string;
  equity: string;
}

export interface EquityChartProps {
  points: EquityPoint[];
  height?: number;
}

export function EquityChart({ points, height = 280 }: EquityChartProps) {
  if (points.length === 0) {
    return (
      <div
        style={{
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--text-muted)",
          fontSize: 14,
        }}
      >
        —
      </div>
    );
  }

  const data = points.map((p) => [Date.parse(p.bar_time), parseFloat(p.equity)]);
  const option = {
    grid: { left: 50, right: 20, top: 20, bottom: 30 },
    xAxis: { type: "time" },
    yAxis: { type: "value", scale: true },
    tooltip: { trigger: "axis" },
    series: [
      {
        type: "line",
        data,
        showSymbol: false,
        smooth: false,
        lineStyle: { color: "var(--positive)", width: 1.5 },
        areaStyle: { color: "var(--positive)", opacity: 0.08 },
      },
    ],
  };
  return <ReactECharts option={option} style={{ height }} />;
}
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/EquityChart.test.tsx 2>&1 | tail -10
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/EquityChart.tsx \
        apps/folio/tests/strategy/EquityChart.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): EquityChart component + tests"
```

---

## Task 12: `BacktestStats.tsx` (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/BacktestStats.tsx`
- Create: `apps/folio/tests/strategy/BacktestStats.test.tsx`

- [ ] **Step 1: Write failing test**

Create `apps/folio/tests/strategy/BacktestStats.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import { BacktestStats } from "@/components/strategy/BacktestStats";

describe("BacktestStats", () => {
  it("renders six stat cards", () => {
    const { container, getByText } = render(
      <BacktestStats
        stats={{
          final_equity: "10123.45",
          sharpe: 1.8,
          max_drawdown_pct: 0.05,
          win_rate: 0.52,
          profit_factor: 2.1,
          trade_count: 17,
        }}
      />,
    );
    expect(container.querySelectorAll("article").length).toBe(6);
    expect(getByText(/final equity/i)).toBeTruthy();
    expect(getByText(/sharpe/i)).toBeTruthy();
  });

  it("shows em-dash when stats are null", () => {
    const { container } = render(<BacktestStats stats={null} />);
    const articles = container.querySelectorAll("article");
    expect(articles.length).toBe(6);
    articles.forEach((a) => expect(a.textContent).toContain("—"));
  });
});
```

- [ ] **Step 2: Run — expect fail**

```bash
npx vitest run tests/strategy/BacktestStats.test.tsx 2>&1 | tail -10
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/BacktestStats.tsx`:

```tsx
"use client";

export interface BacktestStatsValues {
  final_equity: string;
  sharpe: number;
  max_drawdown_pct: number;
  win_rate: number;
  profit_factor: number;
  trade_count: number;
}

export interface BacktestStatsProps {
  stats: BacktestStatsValues | null;
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <article
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 6,
        padding: "12px 14px",
      }}
    >
      <div
        style={{
          fontSize: 10,
          textTransform: "uppercase",
          letterSpacing: "0.12em",
          color: "var(--text-muted)",
          fontWeight: 500,
          marginBottom: 4,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 20,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontVariantNumeric: "tabular-nums",
          color: "var(--text)",
        }}
      >
        {value}
      </div>
    </article>
  );
}

export function BacktestStats({ stats }: BacktestStatsProps) {
  const v = (fn: () => string) => (stats ? fn() : "—");
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: 12,
      }}
    >
      <Card label="Final equity" value={v(() => stats!.final_equity)} />
      <Card label="Sharpe"        value={v(() => stats!.sharpe.toFixed(2))} />
      <Card label="Max drawdown"  value={v(() => `${(stats!.max_drawdown_pct * 100).toFixed(1)}%`)} />
      <Card label="Win rate"      value={v(() => `${(stats!.win_rate * 100).toFixed(0)}%`)} />
      <Card label="Profit factor" value={v(() => (isFinite(stats!.profit_factor) ? stats!.profit_factor.toFixed(2) : "∞"))} />
      <Card label="Trades"        value={v(() => String(stats!.trade_count))} />
    </div>
  );
}
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/BacktestStats.test.tsx 2>&1 | tail -10
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/BacktestStats.tsx \
        apps/folio/tests/strategy/BacktestStats.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): BacktestStats 6-card summary + tests"
```

---

## Task 13: `BacktestTradeTable.tsx` (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/BacktestTradeTable.tsx`
- Create: `apps/folio/tests/strategy/BacktestTradeTable.test.tsx`

- [ ] **Step 1: Write failing test**

Create `apps/folio/tests/strategy/BacktestTradeTable.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import { BacktestTradeTable } from "@/components/strategy/BacktestTradeTable";

describe("BacktestTradeTable", () => {
  it("renders one row per trade", () => {
    const { container } = render(
      <BacktestTradeTable
        trades={[
          {
            entry_time: "2026-04-18T00:01:00Z",
            exit_time: "2026-04-18T00:05:00Z",
            side: "long",
            entry_price: "65000",
            exit_price: "65100",
            size: "0.1",
            pnl: "6.52",
            fees: "6.5",
          },
          {
            entry_time: "2026-04-18T00:10:00Z",
            exit_time: "2026-04-18T00:12:00Z",
            side: "short",
            entry_price: "65200",
            exit_price: "65100",
            size: "0.1",
            pnl: "3.48",
            fees: "6.5",
          },
        ]}
      />,
    );
    const rows = container.querySelectorAll("tbody tr");
    expect(rows.length).toBe(2);
  });

  it("shows empty state when no trades", () => {
    const { container } = render(<BacktestTradeTable trades={[]} />);
    expect(container.textContent).toContain("No trades");
  });
});
```

- [ ] **Step 2: Run — expect fail**

```bash
npx vitest run tests/strategy/BacktestTradeTable.test.tsx 2>&1 | tail -10
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/BacktestTradeTable.tsx`:

```tsx
"use client";

export interface BacktestTrade {
  entry_time: string;
  exit_time: string;
  side: "long" | "short";
  entry_price: string;
  exit_price: string;
  size: string;
  pnl: string;
  fees: string;
}

export interface BacktestTradeTableProps {
  trades: BacktestTrade[];
}

function fmt(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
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
            {[
              "Entry",
              "Exit",
              "Side",
              "Entry $",
              "Exit $",
              "Size",
              "PnL",
              "Fees",
            ].map((h) => (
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
            <tr key={i} style={{ borderTop: i === 0 ? "none" : "1px solid var(--border)" }}>
              <td style={{ padding: "8px 12px" }}>{fmt(t.entry_time)}</td>
              <td style={{ padding: "8px 12px" }}>{fmt(t.exit_time)}</td>
              <td style={{ padding: "8px 12px", color: t.side === "long" ? "var(--positive)" : "var(--negative)" }}>{t.side}</td>
              <td style={{ padding: "8px 12px" }}>{t.entry_price}</td>
              <td style={{ padding: "8px 12px" }}>{t.exit_price}</td>
              <td style={{ padding: "8px 12px" }}>{t.size}</td>
              <td style={{ padding: "8px 12px", color: parseFloat(t.pnl) >= 0 ? "var(--positive)" : "var(--negative)" }}>{t.pnl}</td>
              <td style={{ padding: "8px 12px" }}>{t.fees}</td>
            </tr>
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

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/BacktestTradeTable.tsx \
        apps/folio/tests/strategy/BacktestTradeTable.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): BacktestTradeTable + tests"
```

---

## Task 14: `/strategy/backtest` page (form + list)

**Files:**
- Create: `apps/folio/src/app/strategy/backtest/page.tsx`

- [ ] **Step 1: Implement page**

Create `apps/folio/src/app/strategy/backtest/page.tsx`:

```tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { BacktestForm, type BacktestFormValues } from "@/components/strategy/BacktestForm";

interface BacktestRunSummary {
  id: string;
  symbol: string;
  start: string;
  end: string;
  status: string;
  final_equity: string | null;
  sharpe: number | null;
  created_at: string;
}

export default function BacktestIndexPage() {
  const router = useRouter();
  const [runs, setRuns] = useState<BacktestRunSummary[] | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetch("/api/strategy/backtest")
      .then((r) => r.json())
      .then(setRuns)
      .catch(() => setRuns([]));
  }, []);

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
      }),
    });
    const body = await r.json();
    setPending(false);
    if (r.ok && body.id) router.push(`/strategy/backtest/${body.id}`);
  };

  return (
    <section style={{ maxWidth: 900, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <nav style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
        <Link href="/strategy" style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>
          ← strategy
        </Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--text-muted)", fontWeight: 500, marginBottom: 10 }}>
          Strategy · Backtest
        </div>
        <h1 style={{ fontSize: 32, fontWeight: 300, letterSpacing: "-0.02em", margin: 0 }}>
          Backtest
        </h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
          Replay a built-in strategy over a date range.
        </p>
      </header>

      <BacktestForm onSubmit={submit} pending={pending} />

      <h2 style={{ fontSize: 14, fontWeight: 500, margin: "28px 0 12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.12em" }}>
        Recent runs
      </h2>
      {runs === null ? (
        <div style={{ color: "var(--text-muted)" }}>Loading…</div>
      ) : runs.length === 0 ? (
        <div style={{ color: "var(--text-muted)" }}>No runs yet.</div>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {runs.map((r) => (
            <li key={r.id}>
              <Link
                href={`/strategy/backtest/${r.id}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: "100px 1fr 80px 120px 120px",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 14px",
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: 4,
                  color: "var(--text)",
                  fontSize: 13,
                  textDecoration: "none",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span>{r.symbol}</span>
                <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>
                  {r.start.slice(0, 16).replace("T", " ")} → {r.end.slice(0, 16).replace("T", " ")}
                </span>
                <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: r.status === "done" ? "var(--positive)" : r.status === "error" ? "var(--negative)" : "var(--text-muted)" }}>
                  {r.status}
                </span>
                <span>{r.final_equity ?? "—"}</span>
                <span style={{ color: "var(--text-subtle)", fontSize: 11 }}>
                  Sharpe {r.sharpe?.toFixed(2) ?? "—"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
```

- [ ] **Step 2: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "strategy/backtest" | head -5
```

Expected: no errors on these files.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/backtest/page.tsx
git -c commit.gpgsign=false commit -m "feat(folio): /strategy/backtest index page with form + run list"
```

---

## Task 15: `/strategy/backtest/[id]` results page

**Files:**
- Create: `apps/folio/src/app/strategy/backtest/[id]/page.tsx`

- [ ] **Step 1: Implement page**

Create `apps/folio/src/app/strategy/backtest/[id]/page.tsx`:

```tsx
"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";

import { BacktestStats, type BacktestStatsValues } from "@/components/strategy/BacktestStats";
import { BacktestTradeTable, type BacktestTrade } from "@/components/strategy/BacktestTradeTable";
import { EquityChart, type EquityPoint } from "@/components/strategy/EquityChart";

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

export default function BacktestDetailPage(
  props: { params: Promise<{ id: string }> },
) {
  const { id } = use(props.params);
  const [run, setRun] = useState<BacktestDetail | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await fetch(`/api/strategy/backtest/${id}`);
      if (!r.ok || cancelled) return;
      const body: BacktestDetail = await r.json();
      if (!cancelled) setRun(body);
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const stats: BacktestStatsValues | null =
    run && run.status === "done" && run.final_equity !== null
      ? {
          final_equity: run.final_equity,
          sharpe: run.sharpe ?? 0,
          max_drawdown_pct: run.max_drawdown_pct ?? 0,
          win_rate: run.win_rate ?? 0,
          profit_factor: run.profit_factor ?? 0,
          trade_count: run.trade_count ?? 0,
        }
      : null;

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <nav style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
        <Link href="/strategy/backtest" style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>
          ← backtest
        </Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--text-muted)", fontWeight: 500, marginBottom: 10 }}>
          Strategy · Backtest · {id.slice(0, 8)}
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: 0 }}>
          {run ? `${run.symbol} · ${run.start.slice(0, 16).replace("T", " ")} → ${run.end.slice(0, 16).replace("T", " ")}` : "Loading…"}
        </h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
          Status: {run?.status ?? "—"} {run?.error_message ? `· ${run.error_message}` : ""}
        </p>
      </header>

      <BacktestStats stats={stats} />

      <h2 style={{ fontSize: 14, fontWeight: 500, margin: "28px 0 12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.12em" }}>
        Equity curve
      </h2>
      <EquityChart points={run?.equity ?? []} />

      <h2 style={{ fontSize: 14, fontWeight: 500, margin: "28px 0 12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.12em" }}>
        Trades
      </h2>
      <BacktestTradeTable trades={run?.trades ?? []} />
    </section>
  );
}
```

- [ ] **Step 2: Typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "strategy/backtest" | head -5
```

Expected: no errors on these files.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/backtest/\[id\]/page.tsx
git -c commit.gpgsign=false commit -m "feat(folio): /strategy/backtest/[id] results page with polling"
```

---

## Task 16: DoD verification

**Files:** None modified.

- [ ] **Step 1: Full test suites both ends**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run pytest -q
```

Expected: all tests pass (baseline 225 + ~40 new = ~265).

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run 2>&1 | tail -5
```

Expected: all tests pass (baseline 85 + 4 new component suites ≈ 93+).

- [ ] **Step 2: Lint + mypy on new files**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run ruff check src/strategy_api/domain/strategies/ \
    src/strategy_api/domain/backtest/ \
    src/strategy_api/application/backtest_runner.py \
    src/strategy_api/api/routes/backtest.py \
    tests/unit/domain/strategies/ \
    tests/unit/domain/backtest/ \
    tests/unit/application/test_backtest_runner.py \
    tests/unit/api/test_backtest_routes.py
uv run mypy src/strategy_api/domain src/strategy_api/application
```

Expected: no errors.

- [ ] **Step 3: Browser smoke test**

```bash
# Ensure docker services are up
docker start folio-postgres folio-minio
# Make sure strategy-api + folio dev servers are running (from earlier session).
```

In the browser:
1. Open `/strategy/backtest`.
2. Fill the form: `BTCUSDT`, any 24-hour window that has recorded data, `10000`.
3. Submit — URL redirects to `/strategy/backtest/<id>`.
4. Page polls; within ~2 seconds status flips from `running` to `done`.
5. Equity chart renders; stats cards show numbers; trade table lists trades (zero or more).
6. Refresh the results page — numbers remain identical (determinism).
7. Go back to `/strategy/backtest` — the run appears in "Recent runs".

- [ ] **Step 4: Close out**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git status
# If ruff/mypy surfaced anything:
git add -u apps/
git -c commit.gpgsign=false commit -m "chore(strategy-api,folio): lint cleanup after Spec #3" || true
```

---

## Done Criteria

- [ ] `uv run pytest -q` all green on strategy-api; new tests cover strategy, fill, pnl, stats, runner, and API.
- [ ] `npx vitest run` all green on folio; form + chart + stats + trade-table tests included.
- [ ] Migration applied to dev DB; `BacktestRun`, `BacktestTrade`, `BacktestEquityPoint` exist.
- [ ] Manual: a 24-hour BTCUSDT run submitted from the form completes in < 2 s wall clock and renders an equity chart + trade table + stats.
- [ ] Second run over the same window produces identical numbers (deterministic).
- [ ] `ruff check` + `mypy` clean on the new files.
