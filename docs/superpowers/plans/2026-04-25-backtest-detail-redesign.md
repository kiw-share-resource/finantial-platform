# Backtest Detail Page Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat metric dashboard at `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx` with a verdict-first, draggable widget grid that auto-diagnoses one concrete parameter tuning next step.

**Architecture:** Reuse the existing `@dnd-kit` widget system from `app/folio/page.tsx` (unchanged `WidgetWrapper`, `SortableWidget`, `WidgetConfig`). Add `exit_reason` + `baseline_return` + `baseline_pnl` as nullable data fields (additive, no feature flag). Seven new widget cards live under `apps/folio/src/components/strategy/backtest/`. A pure client-side `buildVerdict()` function maps trade stats → one prescriptive tuning suggestion.

**Tech Stack:** Next.js 16 App Router · Prisma · FastAPI · pydantic · echarts-for-react v6 · @dnd-kit · pnpm/turbo monorepo · uv/pytest (strategy-api).

**Spec:** `docs/superpowers/specs/2026-04-25-backtest-detail-redesign-design.md` (commit `728c526`).

**Pre-flight assumptions (already true on this machine):**
- `folio` dev server on `:3001` (bg task `bfdikcn2q`).
- `strategy-api` on `:8001` with `RECORDING_ENABLED=true`, `STORAGE_BACKEND=minio`, `BINANCE_WS_URL=wss://stream.binance.com:9443/ws` (bg task `bj44qdnsw`).
- Postgres `:5434`, MinIO `:9002`, MinIO buckets `folio-trades` and `folio-candles` created.
- Two days of BTCUSDT (2026-04-22 and 2026-04-23) already ingested to `folio-trades/`.
- One known-good backtest run exists in DB: `cmod60pnz000hxciwmiphvabw` (188 trades, status=done).

If any of these aren't true, fix before starting — the plan leans on them for smoke tests.

---

## File Map

**Backend (strategy-api):**
- Modify: `apps/strategy-api/src/strategy_api/domain/strategies/base.py` — add `Signal.exit_reason`.
- Modify: `apps/strategy-api/src/strategy_api/domain/strategies/divergence_v1.py` — emit `exit_reason` on exits.
- Modify: `apps/strategy-api/src/strategy_api/domain/backtest/pnl.py` — thread reason through `TradeRecord` + `apply_fill`.
- Modify: `apps/strategy-api/src/strategy_api/application/backtest_runner.py` — thread reason into fills, flush open positions at end of bars.
- Modify: `apps/strategy-api/src/strategy_api/api/routes/schemas.py` — add `exit_reason` on `BacktestTradeOut`, add `baseline_return`/`baseline_pnl` on `BacktestExecuteResponse`.
- Modify: `apps/strategy-api/src/strategy_api/api/routes/backtest.py` — compute baseline from first/last candle.
- Create: `apps/strategy-api/tests/unit/test_exit_reason.py` — test runner exit paths.

**Database:**
- Modify: `packages/db/prisma/schema.prisma` — 2 nullable fields.
- Migration: `packages/db/prisma/migrations/<timestamp>_backtest_exit_reason_and_baseline/migration.sql`.

**Folio API:**
- Modify: `apps/folio/src/app/api/strategy/backtest/route.ts` — persist new fields.
- Modify: `apps/folio/src/app/api/strategy/backtest/[id]/route.ts` — return new fields.
- Create: `apps/folio/src/app/api/folio/backtest-widgets/route.ts` — layout persistence.

**Folio Frontend:**
- Create: `apps/folio/src/lib/backtest-widgets.ts` — widget definitions + default config helper.
- Create: `apps/folio/src/lib/build-verdict.ts` — pure verdict function.
- Create: `apps/folio/src/lib/build-verdict.test.ts` — verdict unit tests (vitest).
- Create: `apps/folio/src/components/strategy/backtest/VerdictCard.tsx`.
- Create: `apps/folio/src/components/strategy/backtest/EntryScatterCard.tsx`.
- Create: `apps/folio/src/components/strategy/backtest/ExitReasonCard.tsx`.
- Create: `apps/folio/src/components/strategy/backtest/SideBaselineCard.tsx`.
- Create: `apps/folio/src/components/strategy/backtest/StatsCard.tsx` — thin wrapper around `BacktestStats`.
- Create: `apps/folio/src/components/strategy/backtest/EquityCurveCard.tsx` — wrapper that passes drawdown to extended `EquityChart`.
- Create: `apps/folio/src/components/strategy/backtest/TradesTableCard.tsx` — wrapper.
- Modify: `apps/folio/src/components/strategy/EquityChart.tsx` — optional drawdown envelope series.
- Modify: `apps/folio/src/components/strategy/BacktestTradeTable.tsx` — render optional `exit_reason` column.
- Rewrite: `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx` — widget-grid host.

---

## Phase A — Strategy-api: exit_reason plumbing

### Task A1: Add `exit_reason` to Signal (domain type)

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/domain/strategies/base.py`
- Test: reuse existing tests under `apps/strategy-api/tests/`.

- [ ] **Step 1: Extend the Signal dataclass**

Edit `apps/strategy-api/src/strategy_api/domain/strategies/base.py`, replacing the `Signal` dataclass (lines 20-25) with:

```python
ExitReason = Literal["time_stop", "opposite_signal", "end_of_window"]


@dataclass(frozen=True)
class Signal:
    """Strategy's desired target position at the end of a bar."""

    target: Side
    size: Decimal  # base-unit size for a long/short target; ignored when target='flat'
    exit_reason: ExitReason | None = None  # set only when target='flat' AND closing an open position
```

- [ ] **Step 2: Run the full strategy-api test suite**

Run: `cd apps/strategy-api && uv run pytest -q`
Expected: PASS (the default `None` keeps existing Signal() call sites working).

- [ ] **Step 3: Commit**

```bash
git add apps/strategy-api/src/strategy_api/domain/strategies/base.py
git commit -m "feat(strategy-api): add Signal.exit_reason optional field"
```

---

### Task A2: divergence_v1 emits the reason on exits

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/domain/strategies/divergence_v1.py`
- Test: `apps/strategy-api/tests/unit/` (find the existing divergence_v1 test).

- [ ] **Step 1: Write a failing test**

Find or create `apps/strategy-api/tests/unit/test_divergence_v1_exit_reason.py`:

```python
from datetime import datetime, timedelta, UTC
from decimal import Decimal

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureSnapshot
from strategy_api.domain.strategies import Position
from strategy_api.domain.strategies.divergence_v1 import DivergenceV1


def _bar(close: str, t: datetime) -> FPCandle:
    return FPCandle(
        open_time=t - timedelta(minutes=1),
        close_time=t,
        open=Decimal(close),
        high=Decimal(close),
        low=Decimal(close),
        close=Decimal(close),
        total_volume=Decimal("0"),
        delta=Decimal("0"),
        levels=(),
        is_closed=True,
    )


def _snap(div: str) -> FeatureSnapshot:
    return FeatureSnapshot(
        delta_trade=Decimal("0"),
        cvd=Decimal("0"),
        delta_bar=Decimal("0"),
        poc_bar=None,
        value_area_bar=None,
        stacked_imb_len_bar=0,
        cvd_slope_n=Decimal("0"),
        divergence=div,
        history={},
    )


def test_opposite_signal_exit_carries_reason():
    strat = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    t = datetime(2026, 1, 1, tzinfo=UTC)
    pos = Position(side="long", size=Decimal("1"), entry_price=Decimal("100"), entry_time=t)
    signal = strat.on_bar(_bar("100", t + timedelta(minutes=5)), _snap("bearish"), pos)
    assert signal.target == "flat"
    assert signal.exit_reason == "opposite_signal"


def test_time_stop_exit_carries_reason():
    strat = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=3)
    entry_t = datetime(2026, 1, 1, tzinfo=UTC)
    pos = Position(side="long", size=Decimal("1"), entry_price=Decimal("100"), entry_time=entry_t)
    signal = strat.on_bar(_bar("100", entry_t + timedelta(minutes=5)), _snap("none"), pos)
    assert signal.target == "flat"
    assert signal.exit_reason == "time_stop"


def test_entry_signal_has_no_exit_reason():
    strat = DivergenceV1(starting_capital=Decimal("10000"), max_holding_bars=30)
    t = datetime(2026, 1, 1, tzinfo=UTC)
    signal = strat.on_bar(_bar("100", t), _snap("bullish"), Position.flat())
    assert signal.target == "long"
    assert signal.exit_reason is None
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd apps/strategy-api && uv run pytest tests/unit/test_divergence_v1_exit_reason.py -v`
Expected: 3 FAILED with `AssertionError` on `exit_reason` comparisons.

- [ ] **Step 3: Update divergence_v1 to set exit_reason on flat signals**

Edit `apps/strategy-api/src/strategy_api/domain/strategies/divergence_v1.py`. Replace the `if position.side == "flat"` / exit block with:

```python
        if position.side == "flat":
            if div == "bullish":
                size = self.starting_capital / bar.close
                return Signal(target="long", size=size)
            if div == "bearish":
                size = self.starting_capital / bar.close
                return Signal(target="short", size=size)
            return Signal(target="flat", size=Decimal("0"))

        opposite = ("bearish" if position.side == "long" else "bullish")
        if div == opposite:
            return Signal(target="flat", size=Decimal("0"), exit_reason="opposite_signal")

        if position.entry_time is not None:
            elapsed_bars = int((bar.close_time - position.entry_time).total_seconds() // 60)
            if elapsed_bars >= self.max_holding_bars:
                return Signal(target="flat", size=Decimal("0"), exit_reason="time_stop")

        return Signal(target=position.side, size=position.size)
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd apps/strategy-api && uv run pytest tests/unit/test_divergence_v1_exit_reason.py -v`
Expected: 3 PASSED.

- [ ] **Step 5: Full regression**

Run: `cd apps/strategy-api && uv run pytest -q`
Expected: PASS (all existing tests still green).

- [ ] **Step 6: Commit**

```bash
git add apps/strategy-api/src/strategy_api/domain/strategies/divergence_v1.py \
        apps/strategy-api/tests/unit/test_divergence_v1_exit_reason.py
git commit -m "feat(divergence_v1): tag flat-exit signals with exit_reason"
```

---

### Task A3: TradeRecord carries exit_reason

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/domain/backtest/pnl.py`

- [ ] **Step 1: Extend TradeRecord**

Replace `TradeRecord` (`apps/strategy-api/src/strategy_api/domain/backtest/pnl.py:14-25`) with:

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
    entry_snapshot: dict[str, object] | None = None
    exit_snapshot: dict[str, object] | None = None
    exit_reason: str | None = None
```

- [ ] **Step 2: Extend apply_fill to accept + emit exit_reason**

In the same file, change `apply_fill`'s signature and close-branch TradeRecord construction:

```python
def apply_fill(
    state: PnlState,
    fill: Fill,
    *,
    snapshot: dict[str, object] | None = None,
    exit_reason: str | None = None,
) -> PnlState:
```

And inside the close branch, update the `TradeRecord(...)` construction to pass `exit_reason=exit_reason`.

- [ ] **Step 3: Full test sweep**

Run: `cd apps/strategy-api && uv run pytest -q`
Expected: PASS (default `None` preserves existing callers).

- [ ] **Step 4: Commit**

```bash
git add apps/strategy-api/src/strategy_api/domain/backtest/pnl.py
git commit -m "feat(backtest): thread exit_reason through TradeRecord"
```

---

### Task A4: BacktestRunner passes reason + flushes open positions at end

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/application/backtest_runner.py`
- Test: `apps/strategy-api/tests/unit/test_backtest_runner_exit_reason.py`

- [ ] **Step 1: Write a failing test**

Create `apps/strategy-api/tests/unit/test_backtest_runner_exit_reason.py`:

```python
"""Runner threads exit_reason into the final TradeRecord and flushes leftovers."""

from datetime import datetime, timedelta, UTC
from decimal import Decimal

from strategy_api.application.backtest_runner import BacktestRunner
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.strategies.base import Signal, Position


class _AlwaysFlat:
    key = "flat"
    def on_bar(self, bar, features, position):
        return Signal(target="flat", size=Decimal("0"))


class _OneShotLong:
    """Enter long on bar 0, hold forever (runner must flush at end)."""
    key = "oneshot"
    def __init__(self, cap):
        self.cap = cap
        self._fired = False
    def on_bar(self, bar, features, position):
        if not self._fired and position.side == "flat":
            self._fired = True
            return Signal(target="long", size=self.cap / bar.close)
        return Signal(target=position.side, size=position.size)


def _bar(close: str, t: datetime) -> FPCandle:
    return FPCandle(
        open_time=t - timedelta(minutes=1), close_time=t,
        open=Decimal(close), high=Decimal(close), low=Decimal(close), close=Decimal(close),
        total_volume=Decimal("0"), delta=Decimal("0"), levels=(), is_closed=True,
    )


def test_leftover_position_closes_as_end_of_window():
    t0 = datetime(2026, 1, 1, tzinfo=UTC)
    candles = [_bar("100", t0 + timedelta(minutes=i)) for i in range(1, 6)]
    runner = BacktestRunner(strategy=_OneShotLong(Decimal("10000")), starting_capital=Decimal("10000"))
    result = runner.run(candles=candles)
    assert len(result.trades) == 1
    assert result.trades[0].exit_reason == "end_of_window"
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `cd apps/strategy-api && uv run pytest tests/unit/test_backtest_runner_exit_reason.py -v`
Expected: FAIL — either no trade recorded or `exit_reason is None`.

- [ ] **Step 3: Update `run()` to thread reason + flush at end**

Edit `apps/strategy-api/src/strategy_api/application/backtest_runner.py`:

Replace the loop body that applies a pending signal with:

```python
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
```

Then after the for-loop, before building the result, flush any remaining open position. Replace the return block with:

```python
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
```

Add `from strategy_api.domain.backtest.fill import Fill` at the top if not already imported.

- [ ] **Step 4: Re-run the new test**

Run: `cd apps/strategy-api && uv run pytest tests/unit/test_backtest_runner_exit_reason.py -v`
Expected: PASS.

- [ ] **Step 5: Full regression**

Run: `cd apps/strategy-api && uv run pytest -q`
Expected: PASS. If a prior test relied on runs *not* flushing, it may need a small update — adjust only if the assertion explicitly counts trades.

- [ ] **Step 6: Commit**

```bash
git add apps/strategy-api/src/strategy_api/application/backtest_runner.py \
        apps/strategy-api/tests/unit/test_backtest_runner_exit_reason.py
git commit -m "feat(backtest): thread exit_reason + flush open positions at end"
```

---

### Task A5: API response exposes exit_reason + baseline

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/routes/schemas.py`
- Modify: `apps/strategy-api/src/strategy_api/api/routes/backtest.py`

- [ ] **Step 1: Extend `BacktestTradeOut` in schemas.py**

Find `class BacktestTradeOut(BaseModel)` (around line 140-155) and add a field:

```python
    exit_reason: str | None = None
```

Also update the `from_domain`-style construction in `backtest.py` (line ~111, inside the list comprehension that builds `trades=[...]`) to include `exit_reason=t.exit_reason`.

- [ ] **Step 2: Extend `BacktestExecuteResponse` in schemas.py**

Add two fields after `trade_count`:

```python
    baseline_return: DecimalStr
    baseline_pnl: DecimalStr
```

- [ ] **Step 3: Compute baseline in the execute route**

In `apps/strategy-api/src/strategy_api/api/routes/backtest.py::execute`, after `candles = await _load_candles_for_window(...)` and before `runner = BacktestRunner(...)`, add:

```python
    if candles:
        first_open = candles[0].open
        last_close = candles[-1].close
        baseline_return = (last_close - first_open) / first_open if first_open > 0 else Decimal("0")
        baseline_pnl = baseline_return * req.starting_capital
    else:
        baseline_return = Decimal("0")
        baseline_pnl = Decimal("0")
```

Then pass both into the returned `BacktestExecuteResponse(...)` at the end of the function.

- [ ] **Step 4: Smoke-test against live service**

Run (strategy-api at :8001 already up):

```bash
curl -sS -X POST http://localhost:8001/api/backtest/execute \
  -H 'content-type: application/json' \
  -d '{"symbol":"BTCUSDT","start":"2026-04-22T00:00:00Z","end":"2026-04-23T23:59:00Z","strategy":"divergence_v1","starting_capital":"10000"}' \
  | python3 -c "import json,sys; r=json.load(sys.stdin); print('baseline_return:', r['baseline_return']); print('baseline_pnl:', r['baseline_pnl']); print('first trade exit_reason:', r['trades'][0]['exit_reason'])"
```

Expected: three lines printed, baseline_return is a small fraction, baseline_pnl a small $ amount, exit_reason is one of `time_stop`/`opposite_signal`/`end_of_window`. (If `--reload` didn't pick up changes, kill + restart the uvicorn process.)

- [ ] **Step 5: Commit**

```bash
git add apps/strategy-api/src/strategy_api/api/routes/schemas.py \
        apps/strategy-api/src/strategy_api/api/routes/backtest.py
git commit -m "feat(api): return exit_reason + baseline return/pnl from /api/backtest/execute"
```

---

## Phase B — Prisma: add nullable columns

### Task B1: Schema + migration

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Create: one migration directory under `packages/db/prisma/migrations/`.

- [ ] **Step 1: Edit schema.prisma**

Add to the `BacktestRun` block (after line 176 where `tradeCount` lives):

```prisma
  baselineReturn  Decimal?
  baselinePnl     Decimal?
```

Add to the `BacktestTrade` block (after line 200 where `exitSnapshot` lives):

```prisma
  exitReason String?
```

- [ ] **Step 2: Generate the migration**

From the repo root:

```bash
cd packages/db && pnpm prisma migrate dev --name backtest_exit_reason_and_baseline --schema=prisma/schema.prisma
```

Expected: prisma creates `packages/db/prisma/migrations/<ts>_backtest_exit_reason_and_baseline/migration.sql` with three `ALTER TABLE ... ADD COLUMN ...` statements and applies it against the dev DB on port 5434.

- [ ] **Step 3: Verify columns exist**

```bash
docker exec folio-postgres psql -U folio -d folio -c "\d \"BacktestRun\"" | grep -E "baseline"
docker exec folio-postgres psql -U folio -d folio -c "\d \"BacktestTrade\"" | grep -E "exitReason"
```

Expected: three matching lines (baselineReturn, baselinePnl, exitReason).

- [ ] **Step 4: Regenerate the Prisma client**

```bash
cd packages/db && pnpm prisma generate
```

- [ ] **Step 5: Commit**

```bash
git add packages/db/prisma/schema.prisma packages/db/prisma/migrations/
git commit -m "feat(db): add backtest exit_reason, baseline_return, baseline_pnl"
```

---

## Phase C — Folio API: persist + expose new fields

### Task C1: POST route writes new fields

**Files:**
- Modify: `apps/folio/src/app/api/strategy/backtest/route.ts`

- [ ] **Step 1: Extend the response type and write mapping**

In `apps/folio/src/app/api/strategy/backtest/route.ts`, update `ExecuteResponseBody.trades[]` to include `exit_reason: string | null` and add `baseline_return: string` + `baseline_pnl: string` on `ExecuteResponseBody`.

In the `db.backtestTrade.createMany({...})` block, add `exitReason: t.exit_reason ?? null,` to the mapped record.

In the `db.backtestRun.update({...})` call (status="done" branch), add `baselineReturn: result.baseline_return,` and `baselinePnl: result.baseline_pnl,` to `data`.

- [ ] **Step 2: Restart the dev server if it's running**

Next.js App Router picks up API handler changes via HMR; no manual restart needed.

- [ ] **Step 3: Smoke test — submit a new backtest**

From a logged-in browser tab, submit a run at http://localhost:3001/strategy/order-flow/backtest (BTCUSDT, 2026-04-22 → 2026-04-23, divergence_v1, capital 10000). Then:

```bash
docker exec folio-postgres psql -U folio -d folio -c \
  "SELECT \"baselineReturn\", \"baselinePnl\" FROM \"BacktestRun\" ORDER BY \"createdAt\" DESC LIMIT 1;"
docker exec folio-postgres psql -U folio -d folio -c \
  "SELECT \"exitReason\", COUNT(*) FROM \"BacktestTrade\" WHERE \"runId\"=(SELECT id FROM \"BacktestRun\" ORDER BY \"createdAt\" DESC LIMIT 1) GROUP BY \"exitReason\";"
```

Expected: first query returns non-null values, second returns ≥1 row with a populated exit_reason.

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/app/api/strategy/backtest/route.ts
git commit -m "feat(folio): persist exit_reason + baseline on backtest submit"
```

---

### Task C2: GET-by-id returns new fields

**Files:**
- Modify: `apps/folio/src/app/api/strategy/backtest/[id]/route.ts`

- [ ] **Step 1: Update the response payload**

In `apps/folio/src/app/api/strategy/backtest/[id]/route.ts`, add to the top-level JSON response:

```ts
    baseline_return: run.baselineReturn ? run.baselineReturn.toString() : null,
    baseline_pnl: run.baselinePnl ? run.baselinePnl.toString() : null,
```

Inside the `trades: run.trades.map((t) => ({ ... }))` block, add:

```ts
      exit_reason: t.exitReason ?? null,
```

- [ ] **Step 2: Smoke test**

```bash
# id from the run you submitted in Task C1
RUN_ID=$(docker exec folio-postgres psql -U folio -d folio -tAc "SELECT id FROM \"BacktestRun\" ORDER BY \"createdAt\" DESC LIMIT 1;")
curl -sS "http://localhost:3001/api/strategy/backtest/$RUN_ID" -H "Cookie: $(cat ~/.folio-session-cookie 2>/dev/null || true)" | python3 -c "import json,sys; r=json.load(sys.stdin); print('baseline_return:', r.get('baseline_return')); print('sample exit_reason:', r['trades'][0].get('exit_reason'))" 2>&1 | head -5
```

If you don't have a saved cookie: log in at http://localhost:3001/login, then in the browser DevTools Network tab open the `/api/strategy/backtest/$RUN_ID` request and confirm the JSON contains `baseline_return` and `trades[0].exit_reason`.

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/app/api/strategy/backtest/\[id\]/route.ts
git commit -m "feat(folio): return exit_reason + baseline from backtest detail GET"
```

---

### Task C3: New `/api/folio/backtest-widgets` route

**Files:**
- Create: `apps/folio/src/app/api/folio/backtest-widgets/route.ts`

- [ ] **Step 1: Create the route file**

```ts
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { dashboardConfig: true },
  })

  const config = user?.dashboardConfig as Record<string, unknown> | null
  return NextResponse.json({
    widgets: config?.backtest_widgets ?? [],
    preset: config?.backtest_preset ?? 'default',
  })
}

export async function PUT(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  if (!body || !Array.isArray(body.widgets)) {
    return NextResponse.json({ error: 'Invalid widget config' }, { status: 400 })
  }

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { dashboardConfig: true },
  })
  const existingConfig = (user?.dashboardConfig as Record<string, unknown>) ?? {}

  await db.user.update({
    where: { id: session.user.id },
    data: {
      dashboardConfig: {
        ...existingConfig,
        backtest_widgets: body.widgets,
        backtest_preset: body.preset ?? 'custom',
      },
    },
  })

  return NextResponse.json({ success: true })
}
```

Note the keys: `backtest_widgets` and `backtest_preset` — do NOT overload `widgets`/`preset`, which belong to the folio dashboard.

- [ ] **Step 2: Smoke test — PUT/GET roundtrip**

In the browser DevTools Console (while logged in at localhost:3001):

```js
await fetch('/api/folio/backtest-widgets', {
  method: 'PUT',
  headers: {'content-type': 'application/json'},
  body: JSON.stringify({ widgets: [{ id: 'bt-verdict', enabled: true, order: 0 }], preset: 'custom' }),
}).then(r => r.json())

await fetch('/api/folio/backtest-widgets').then(r => r.json())
```

Expected: first call returns `{success: true}`; second returns your widgets array.

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/app/api/folio/backtest-widgets/
git commit -m "feat(folio): add /api/folio/backtest-widgets layout persistence"
```

---

## Phase D — Frontend scaffolding

### Task D1: Widget definitions registry

**Files:**
- Create: `apps/folio/src/lib/backtest-widgets.ts`

- [ ] **Step 1: Write the registry**

```ts
import type { WidgetDefinition, WidgetConfig } from '@/types'

export const BACKTEST_WIDGET_DEFINITIONS: WidgetDefinition[] = [
  { id: 'bt-verdict',       name: 'Verdict',             description: 'Auto-derived diagnosis + tuning suggestion', defaultEnabled: true, alwaysOn: true,  size: 'full' },
  { id: 'bt-stats',         name: 'Top-line stats',      description: 'Final equity, sharpe, win rate, etc.',      defaultEnabled: true, alwaysOn: true,  size: 'full' },
  { id: 'bt-equity',        name: 'Equity curve',        description: 'Line chart with drawdown envelope',         defaultEnabled: true,                    size: 'half' },
  { id: 'bt-entry-scatter', name: 'Entry quality',       description: 'cvd_slope_n vs trade pnl',                  defaultEnabled: true,                    size: 'half' },
  { id: 'bt-exit-reason',   name: 'Exit reason',         description: 'Why losing trades exited',                   defaultEnabled: true,                    size: 'half' },
  { id: 'bt-side-baseline', name: 'Side + baseline',     description: 'Long / short / buy-and-hold breakdown',     defaultEnabled: true,                    size: 'half' },
  { id: 'bt-trades',        name: 'Trades',              description: 'Full sortable trade table',                  defaultEnabled: true,                    size: 'full' },
]

export function buildDefaultBacktestConfigs(): WidgetConfig[] {
  return BACKTEST_WIDGET_DEFINITIONS.map((def, i) => ({
    id: def.id,
    enabled: def.defaultEnabled,
    order: i,
  }))
}

export function mergeBacktestConfigs(saved: WidgetConfig[]): WidgetConfig[] {
  const known = new Set(BACKTEST_WIDGET_DEFINITIONS.map((d) => d.id))
  const savedById = new Map(saved.map((c) => [c.id, c]))
  const merged: WidgetConfig[] = []
  for (const c of saved) {
    if (known.has(c.id)) merged.push({ ...c, order: merged.length })
  }
  for (const def of BACKTEST_WIDGET_DEFINITIONS) {
    if (!savedById.has(def.id)) {
      merged.push({ id: def.id, enabled: def.defaultEnabled, order: merged.length })
    }
  }
  return merged
}
```

- [ ] **Step 2: Type-check**

Run: `cd apps/folio && pnpm exec tsc --noEmit`
Expected: no errors (or errors not related to this file).

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/lib/backtest-widgets.ts
git commit -m "feat(folio): backtest widget definitions + default/merge helpers"
```

---

### Task D2: `buildVerdict()` pure function + tests

**Files:**
- Create: `apps/folio/src/lib/build-verdict.ts`
- Create: `apps/folio/src/lib/build-verdict.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/folio/src/lib/build-verdict.test.ts
import { describe, it, expect } from 'vitest'
import { buildVerdict, type VerdictInput } from './build-verdict'

function trade(side: 'long' | 'short', pnl: number, reason: string | null, bars: number) {
  const t0 = new Date('2026-04-22T00:00:00Z').getTime()
  return {
    entry_time: new Date(t0).toISOString(),
    exit_time: new Date(t0 + bars * 60_000).toISOString(),
    side, entry_price: '100', exit_price: '100', size: '1',
    pnl: String(pnl), fees: '0', entry_snapshot: null, exit_snapshot: null,
    exit_reason: reason,
  }
}

const baseParams = { max_holding_bars: 30, divergence_lookback: 8, slope_n: 20 }

describe('buildVerdict', () => {
  it('profitable run returns profitable kind with no paramDelta', () => {
    const r = buildVerdict({
      starting_capital: '10000',
      final_equity: '11000',
      trades: [trade('long', 500, 'opposite_signal', 10)],
      params: baseParams,
    } as VerdictInput)
    expect(r.kind).toBe('profitable')
    expect(r.paramDelta).toBeNull()
  })

  it('mostly time-stop losing exits suggests raising max_holding_bars', () => {
    const trades = [
      ...Array.from({ length: 8 }, () => trade('long', -10, 'time_stop', 30)),
      ...Array.from({ length: 2 }, () => trade('long', -5, 'opposite_signal', 8)),
    ]
    const r = buildVerdict({
      starting_capital: '10000', final_equity: '9000', trades, params: baseParams,
    } as VerdictInput)
    expect(r.kind).toBe('time_stop')
    expect(r.paramDelta).toEqual({ max_holding_bars: 60 })
  })

  it('mostly opposite-signal losing exits with short holding suggests raising lookback', () => {
    const trades = Array.from({ length: 10 }, () => trade('long', -5, 'opposite_signal', 2))
    const r = buildVerdict({
      starting_capital: '10000', final_equity: '9000', trades, params: baseParams,
    } as VerdictInput)
    expect(r.kind).toBe('whipsaw')
    expect(r.paramDelta).toEqual({ divergence_lookback: 16 })
  })

  it('no losing trades returns insufficient_data', () => {
    const r = buildVerdict({
      starting_capital: '10000', final_equity: '10000', trades: [], params: baseParams,
    } as VerdictInput)
    expect(r.kind).toBe('insufficient_data')
    expect(r.paramDelta).toBeNull()
  })
})
```

- [ ] **Step 2: Run the test (will fail: module not found)**

Run: `cd apps/folio && pnpm exec vitest run src/lib/build-verdict.test.ts`
Expected: FAIL — cannot find `./build-verdict`.

(If vitest isn't configured here yet, install it with `pnpm add -D vitest @vitest/ui` and add `"test": "vitest"` to `apps/folio/package.json`. If it already exists — most likely — just run.)

- [ ] **Step 3: Implement buildVerdict**

```ts
// apps/folio/src/lib/build-verdict.ts
export interface BacktestTradeLite {
  side: 'long' | 'short'
  pnl: string
  entry_time: string
  exit_time: string
  exit_reason: string | null
}

export interface VerdictParams {
  max_holding_bars: number
  divergence_lookback: number
  slope_n: number
}

export interface VerdictInput {
  starting_capital: string
  final_equity: string
  trades: BacktestTradeLite[]
  params: VerdictParams
}

export type VerdictKind = 'profitable' | 'time_stop' | 'whipsaw' | 'structural' | 'noisy' | 'insufficient_data'

export interface Verdict {
  kind: VerdictKind
  headline: string
  suggestion: string
  paramDelta: Partial<VerdictParams> | null
}

function barsHeld(t: BacktestTradeLite): number {
  return (new Date(t.exit_time).getTime() - new Date(t.entry_time).getTime()) / 60_000
}

export function buildVerdict(input: VerdictInput): Verdict {
  const start = parseFloat(input.starting_capital)
  const end = parseFloat(input.final_equity)
  const losing = input.trades.filter((t) => parseFloat(t.pnl) < 0)

  if (input.trades.length === 0) {
    return {
      kind: 'insufficient_data',
      headline: 'No trades generated for this run.',
      suggestion: 'Widen the date range or lower divergence_lookback so the signal can fire.',
      paramDelta: null,
    }
  }

  if (end >= start) {
    return {
      kind: 'profitable',
      headline: `Profitable run — final equity ${end.toFixed(0)} vs start ${start.toFixed(0)}.`,
      suggestion: 'Keep the current params; try extending the window to confirm it is not window-specific.',
      paramDelta: null,
    }
  }

  if (losing.length === 0) {
    return {
      kind: 'insufficient_data',
      headline: 'Losing run but no closed losing trades — likely an open-position edge case.',
      suggestion: 'Re-run after the next code change that flushes positions at end-of-window.',
      paramDelta: null,
    }
  }

  const countReason = (r: string) => losing.filter((t) => t.exit_reason === r).length
  const timeStopFrac = countReason('time_stop') / losing.length
  const oppositeFrac = countReason('opposite_signal') / losing.length
  const avgBars = losing.reduce((acc, t) => acc + barsHeld(t), 0) / losing.length

  if (timeStopFrac > 0.6) {
    const next = input.params.max_holding_bars * 2
    return {
      kind: 'time_stop',
      headline: `Losing run — ${(timeStopFrac * 100).toFixed(0)}% of losing trades hit the time-stop, not an opposite signal.`,
      suggestion: `Raise max_holding_bars from ${input.params.max_holding_bars} → ${next}.`,
      paramDelta: { max_holding_bars: next },
    }
  }

  if (oppositeFrac > 0.6 && avgBars < 3) {
    const next = input.params.divergence_lookback * 2
    return {
      kind: 'whipsaw',
      headline: `Losing run — most losing trades flipped to the opposite signal within ${avgBars.toFixed(1)} bars.`,
      suggestion: `Raise divergence_lookback from ${input.params.divergence_lookback} → ${next} to filter out noise.`,
      paramDelta: { divergence_lookback: next },
    }
  }

  const next = input.params.divergence_lookback * 2
  return {
    kind: 'noisy',
    headline: 'Losing run with mixed exit reasons — the signal is likely firing in the noise window.',
    suggestion: `Raise divergence_lookback from ${input.params.divergence_lookback} → ${next}.`,
    paramDelta: { divergence_lookback: next },
  }
}
```

- [ ] **Step 4: Run tests, expect green**

Run: `cd apps/folio && pnpm exec vitest run src/lib/build-verdict.test.ts`
Expected: 4 PASSED.

- [ ] **Step 5: Commit**

```bash
git add apps/folio/src/lib/build-verdict.ts apps/folio/src/lib/build-verdict.test.ts
git commit -m "feat(folio): buildVerdict pure function + tests"
```

---

## Phase E — Widget cards

### Task E1: VerdictCard

**Files:**
- Create: `apps/folio/src/components/strategy/backtest/VerdictCard.tsx`

- [ ] **Step 1: Write the component**

```tsx
'use client'

import type { Verdict } from '@/lib/build-verdict'

export interface VerdictCardProps {
  verdict: Verdict
  onRerun?: () => void   // parent wires a submit with paramDelta applied
  onExplain?: () => void
}

export function VerdictCard({ verdict, onRerun, onExplain }: VerdictCardProps) {
  const showRerun = verdict.paramDelta !== null

  return (
    <div
      className="card"
      style={{
        background: 'var(--warning-bg)',
        border: '1px solid var(--warning)',
        borderRadius: 12,
        padding: '20px 22px',
      }}
    >
      <div className="label" style={{ color: 'var(--warning)', marginBottom: 10 }}>
        Verdict · auto-derived
      </div>
      <div style={{ fontSize: 16, fontWeight: 400, lineHeight: 1.6, marginBottom: 12 }}>
        {verdict.headline}
      </div>
      <div style={{ fontSize: 13, color: 'var(--text-subtle)', lineHeight: 1.65, marginBottom: 16 }}>
        {verdict.suggestion}
      </div>
      {(showRerun || onExplain) && (
        <div style={{ display: 'flex', gap: 8 }}>
          {showRerun && (
            <button
              onClick={onRerun}
              className="pill"
              style={{ background: 'var(--text)', color: 'var(--bg)', border: '1px solid var(--text)', cursor: 'pointer' }}
            >
              Re-run with suggestion
            </button>
          )}
          {onExplain && (
            <button onClick={onExplain} className="pill" style={{ cursor: 'pointer' }}>
              Why this suggestion?
            </button>
          )}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Type-check**

Run: `cd apps/folio && pnpm exec tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/components/strategy/backtest/VerdictCard.tsx
git commit -m "feat(folio): VerdictCard component"
```

---

### Task E2: Extend EquityChart with optional drawdown envelope

**Files:**
- Modify: `apps/folio/src/components/strategy/EquityChart.tsx`

- [ ] **Step 1: Update the chart option to include a drawdown series when opt-in**

Replace the whole file body with:

```tsx
'use client'

import ReactECharts from 'echarts-for-react'

export interface EquityPoint {
  bar_time: string
  equity: string
}

export interface EquityChartProps {
  points: EquityPoint[]
  height?: number
  showDrawdown?: boolean
}

export function EquityChart({ points, height = 280, showDrawdown = false }: EquityChartProps) {
  if (points.length === 0) {
    return (
      <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 14 }}>—</div>
    )
  }

  const data = points.map((p) => [Date.parse(p.bar_time), parseFloat(p.equity)] as [number, number])
  let runningPeak = -Infinity
  const drawdown = data.map(([t, eq]) => {
    runningPeak = Math.max(runningPeak, eq)
    return [t, eq - runningPeak] as [number, number]
  })

  const option = {
    grid: { left: 50, right: 20, top: 20, bottom: 30 },
    xAxis: { type: 'time' },
    yAxis: { type: 'value', scale: true },
    tooltip: { trigger: 'axis' },
    series: [
      {
        type: 'line',
        name: 'Equity',
        data,
        showSymbol: false,
        smooth: false,
        lineStyle: { color: 'var(--text)', width: 1.5 },
      },
      ...(showDrawdown
        ? [{
            type: 'line' as const,
            name: 'Drawdown',
            data: drawdown,
            showSymbol: false,
            smooth: false,
            yAxisIndex: 0,
            lineStyle: { color: 'var(--negative)', width: 0, opacity: 0 },
            areaStyle: { color: 'var(--negative)', opacity: 0.1 },
            stack: undefined,
            z: -1,
          }]
        : [{
            type: 'line' as const,
            name: 'Equity area',
            data,
            showSymbol: false,
            smooth: false,
            lineStyle: { color: 'var(--positive)', width: 0, opacity: 0 },
            areaStyle: { color: 'var(--positive)', opacity: 0.08 },
            stack: undefined,
            z: -1,
          }]),
    ],
  }

  return <ReactECharts option={option} style={{ height }} />
}
```

- [ ] **Step 2: Visual smoke test**

Open http://localhost:3001/strategy/order-flow/backtest/<id> for the known-good run. The equity chart should render exactly as before (no visible change yet — `showDrawdown` defaults to false).

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/components/strategy/EquityChart.tsx
git commit -m "feat(folio): EquityChart optional drawdown envelope series"
```

---

### Task E3: EquityCurveCard

**Files:**
- Create: `apps/folio/src/components/strategy/backtest/EquityCurveCard.tsx`

- [ ] **Step 1: Write a thin wrapper**

```tsx
'use client'

import { EquityChart, type EquityPoint } from '@/components/strategy/EquityChart'

export function EquityCurveCard({ points }: { points: EquityPoint[] }) {
  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Equity curve · drawdown envelope</div>
      <EquityChart points={points} showDrawdown height={320} />
      <p style={{ fontSize: 13, color: 'var(--text-subtle)', lineHeight: 1.65, marginTop: 10 }}>
        Red shading = unrecovered drawdown from the running peak. A smooth monotonic bleed is a structural mismatch; jagged bursts suggest a regime break.
      </p>
    </>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/backtest/EquityCurveCard.tsx
git commit -m "feat(folio): EquityCurveCard wrapper"
```

---

### Task E4: StatsCard

**Files:**
- Create: `apps/folio/src/components/strategy/backtest/StatsCard.tsx`

- [ ] **Step 1: Write a light wrapper around existing BacktestStats**

```tsx
'use client'

import { BacktestStats, type BacktestStatsValues } from '@/components/strategy/BacktestStats'

export function StatsCard({ stats }: { stats: BacktestStatsValues | null }) {
  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Top-line stats</div>
      <BacktestStats stats={stats} />
    </>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/backtest/StatsCard.tsx
git commit -m "feat(folio): StatsCard wrapper"
```

---

### Task E5: ExitReasonCard

**Files:**
- Create: `apps/folio/src/components/strategy/backtest/ExitReasonCard.tsx`

- [ ] **Step 1: Write the component**

```tsx
'use client'

interface TradeLite { pnl: string; exit_reason: string | null }

function pct(n: number, d: number): number {
  return d === 0 ? 0 : n / d
}

export function ExitReasonCard({ trades }: { trades: TradeLite[] }) {
  const losing = trades.filter((t) => parseFloat(t.pnl) < 0)
  const n = losing.length
  const byReason = {
    time_stop: losing.filter((t) => t.exit_reason === 'time_stop').length,
    opposite_signal: losing.filter((t) => t.exit_reason === 'opposite_signal').length,
    end_of_window: losing.filter((t) => t.exit_reason === 'end_of_window').length,
  }

  if (n === 0) {
    return (
      <>
        <div className="label" style={{ marginBottom: 14 }}>Why losing trades exited</div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No losing trades in this run.</p>
      </>
    )
  }

  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Why losing trades exited</div>
      <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', background: 'var(--section-bg)' }}>
        <div style={{ background: 'var(--negative)', width: `${pct(byReason.time_stop, n) * 100}%` }} />
        <div style={{ background: 'var(--text-muted)', width: `${pct(byReason.opposite_signal, n) * 100}%` }} />
        <div style={{ background: 'var(--border)', width: `${pct(byReason.end_of_window, n) * 100}%` }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12, fontSize: 12 }}>
        <Legend color="var(--negative)" label="time-stop" count={byReason.time_stop} total={n} />
        <Legend color="var(--text-muted)" label="opposite signal" count={byReason.opposite_signal} total={n} />
        <Legend color="var(--border)" label="end-of-window" count={byReason.end_of_window} total={n} />
      </div>
      <p style={{ fontSize: 13, color: 'var(--text-subtle)', lineHeight: 1.65, marginTop: 12 }}>
        Time-stop dominance means the strategy runs out the clock without recognising the mistake; raise <code style={{ background: 'var(--section-bg)', padding: '1px 6px', borderRadius: 3 }}>max_holding_bars</code>. Opposite-signal dominance at short holding times means whipsaw; raise <code style={{ background: 'var(--section-bg)', padding: '1px 6px', borderRadius: 3 }}>divergence_lookback</code>.
      </p>
    </>
  )
}

function Legend({ color, label, count, total }: { color: string; label: string; count: number; total: number }) {
  const p = Math.round((count / total) * 100)
  return (
    <div>
      <span style={{ display: 'inline-block', width: 8, height: 8, background: color, borderRadius: 2, marginRight: 6 }} />
      <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{p}%</span>{' '}
      <span style={{ color: 'var(--text-subtle)' }}>{label} (n={count})</span>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/backtest/ExitReasonCard.tsx
git commit -m "feat(folio): ExitReasonCard"
```

---

### Task E6: SideBaselineCard

**Files:**
- Create: `apps/folio/src/components/strategy/backtest/SideBaselineCard.tsx`

- [ ] **Step 1: Write the component**

```tsx
'use client'

interface TradeLite { side: 'long' | 'short'; pnl: string }

function aggregate(trades: TradeLite[], side: 'long' | 'short') {
  const ours = trades.filter((t) => t.side === side)
  const n = ours.length
  const pnl = ours.reduce((acc, t) => acc + parseFloat(t.pnl), 0)
  const wins = ours.filter((t) => parseFloat(t.pnl) > 0).length
  const grossWin = ours.filter((t) => parseFloat(t.pnl) > 0).reduce((a, t) => a + parseFloat(t.pnl), 0)
  const grossLoss = Math.abs(ours.filter((t) => parseFloat(t.pnl) < 0).reduce((a, t) => a + parseFloat(t.pnl), 0))
  return {
    n,
    pnl,
    winRate: n === 0 ? 0 : wins / n,
    profitFactor: grossLoss === 0 ? Infinity : grossWin / grossLoss,
  }
}

export function SideBaselineCard({
  trades, baselinePnl, baselineReturn,
}: {
  trades: TradeLite[]
  baselinePnl: number | null
  baselineReturn: number | null
}) {
  const longs = aggregate(trades, 'long')
  const shorts = aggregate(trades, 'short')
  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Side breakdown + baseline</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <SideRow label="Long" agg={longs} />
        <SideRow label="Short" agg={shorts} />
        <BaselineRow pnl={baselinePnl} ret={baselineReturn} />
      </div>
    </>
  )
}

function SideRow({ label, agg }: { label: string; agg: ReturnType<typeof aggregate> }) {
  const color = agg.pnl >= 0 ? 'var(--positive)' : 'var(--negative)'
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 6 }}>
      <div>
        <div className="label">{label} (n={agg.n})</div>
        <div style={{ fontSize: 11, color: 'var(--text-subtle)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', marginTop: 3 }}>
          win {(agg.winRate * 100).toFixed(0)}% · pf {isFinite(agg.profitFactor) ? agg.profitFactor.toFixed(2) : '∞'}
        </div>
      </div>
      <div style={{ color, fontSize: 18, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontVariantNumeric: 'tabular-nums' }}>
        {agg.pnl >= 0 ? '+' : ''}${agg.pnl.toFixed(0)}
      </div>
    </div>
  )
}

function BaselineRow({ pnl, ret }: { pnl: number | null; ret: number | null }) {
  if (pnl === null || ret === null) {
    return (
      <div style={{ padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 6, borderLeft: '3px solid var(--positive)', color: 'var(--text-muted)', fontSize: 12 }}>
        Buy-and-hold baseline unavailable for this run.
      </div>
    )
  }
  const color = pnl >= 0 ? 'var(--positive)' : 'var(--negative)'
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 6, borderLeft: '3px solid var(--positive)' }}>
      <div>
        <div className="label" style={{ color: 'var(--positive)' }}>Buy-and-hold</div>
        <div style={{ fontSize: 11, color: 'var(--text-subtle)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', marginTop: 3 }}>
          market moved {(ret * 100).toFixed(2)}% over window
        </div>
      </div>
      <div style={{ color, fontSize: 18, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontVariantNumeric: 'tabular-nums' }}>
        {pnl >= 0 ? '+' : ''}${pnl.toFixed(0)}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/backtest/SideBaselineCard.tsx
git commit -m "feat(folio): SideBaselineCard"
```

---

### Task E7: EntryScatterCard (ECharts)

**Files:**
- Create: `apps/folio/src/components/strategy/backtest/EntryScatterCard.tsx`

- [ ] **Step 1: Write the component**

```tsx
'use client'

import ReactECharts from 'echarts-for-react'

interface TradeLite {
  pnl: string
  entry_snapshot: unknown | null
}

function extractSlope(snap: unknown): number | null {
  if (!snap || typeof snap !== 'object') return null
  const current = (snap as Record<string, unknown>).current
  if (!current || typeof current !== 'object') return null
  const v = (current as Record<string, unknown>).cvd_slope_n
  if (typeof v !== 'string' && typeof v !== 'number') return null
  const n = typeof v === 'number' ? v : parseFloat(v)
  return Number.isFinite(n) ? n : null
}

export function EntryScatterCard({ trades }: { trades: TradeLite[] }) {
  const wins: [number, number][] = []
  const losses: [number, number][] = []
  for (const t of trades) {
    const slope = extractSlope(t.entry_snapshot)
    if (slope === null) continue
    const pnl = parseFloat(t.pnl)
    if (pnl >= 0) wins.push([slope, pnl])
    else losses.push([slope, pnl])
  }

  if (wins.length + losses.length === 0) {
    return (
      <>
        <div className="label" style={{ marginBottom: 14 }}>Entry quality · cvd_slope vs pnl</div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No entry snapshots available for this run.</p>
      </>
    )
  }

  const option = {
    grid: { left: 50, right: 20, top: 20, bottom: 40 },
    xAxis: { type: 'value', name: 'cvd_slope_n', nameLocation: 'middle', nameGap: 28, scale: true },
    yAxis: { type: 'value', name: 'pnl', nameLocation: 'middle', nameGap: 40, scale: true },
    tooltip: { trigger: 'item', formatter: (p: { value: [number, number] }) => `slope ${p.value[0].toFixed(3)}<br/>pnl ${p.value[1].toFixed(2)}` },
    series: [
      { type: 'scatter', name: 'wins', data: wins, symbolSize: 6, itemStyle: { color: 'var(--positive)' } },
      { type: 'scatter', name: 'losses', data: losses, symbolSize: 6, itemStyle: { color: 'var(--negative)' } },
    ],
  }

  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Entry quality · cvd_slope vs pnl</div>
      <ReactECharts option={option} style={{ height: 300 }} />
      <p style={{ fontSize: 13, color: 'var(--text-subtle)', lineHeight: 1.65, marginTop: 10 }}>
        Losses clustered near slope=0 indicate the signal is firing inside the noise window — raise <code style={{ background: 'var(--section-bg)', padding: '1px 6px', borderRadius: 3 }}>divergence_lookback</code>.
      </p>
    </>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/backtest/EntryScatterCard.tsx
git commit -m "feat(folio): EntryScatterCard"
```

---

### Task E8: TradesTableCard (add exit_reason column)

**Files:**
- Modify: `apps/folio/src/components/strategy/BacktestTradeTable.tsx`
- Create: `apps/folio/src/components/strategy/backtest/TradesTableCard.tsx`

- [ ] **Step 1: Add optional exit_reason column to the existing table**

Open `apps/folio/src/components/strategy/BacktestTradeTable.tsx`. Add an `exit_reason?: string | null` field on the `BacktestTrade` interface. In the grid `<thead>`-equivalent add a column "exit reason"; in each row render `{t.exit_reason ?? '—'}`. Update the `gridTemplateColumns` string to add one extra column (e.g. `100px` at the end).

- [ ] **Step 2: Create TradesTableCard wrapper**

```tsx
// apps/folio/src/components/strategy/backtest/TradesTableCard.tsx
'use client'

import { BacktestTradeTable, type BacktestTrade } from '@/components/strategy/BacktestTradeTable'

export function TradesTableCard({ trades }: { trades: BacktestTrade[] }) {
  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Trades · {trades.length}</div>
      <BacktestTradeTable trades={trades} />
    </>
  )
}
```

- [ ] **Step 3: Visual smoke test**

Reload the detail page for the known-good run. The existing trade table should still render; you should now see a new "exit reason" column populated with `time_stop` / `opposite_signal` / `end_of_window` (or `—` for rows predating Phase A).

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/components/strategy/BacktestTradeTable.tsx \
        apps/folio/src/components/strategy/backtest/TradesTableCard.tsx
git commit -m "feat(folio): TradesTable gets exit_reason column + TradesTableCard"
```

---

## Phase F — Final page wiring

### Task F1: BacktestWidgetGrid orchestrator

**Files:**
- Create: `apps/folio/src/components/strategy/backtest/BacktestWidgetGrid.tsx`

- [ ] **Step 1: Write the grid component**

Mirror the `app/folio/page.tsx` dnd setup. This file is ~140 lines — write it in full:

```tsx
'use client'

import { useEffect, useState, type ReactNode } from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy } from '@dnd-kit/sortable'
import { SortableWidget } from '@/components/folio/dashboard/sortable-widget'
import { BACKTEST_WIDGET_DEFINITIONS, buildDefaultBacktestConfigs, mergeBacktestConfigs } from '@/lib/backtest-widgets'
import type { WidgetConfig } from '@/types'

export interface BacktestWidgetGridProps {
  renderChildren: (id: string) => ReactNode
}

export function BacktestWidgetGrid({ renderChildren }: BacktestWidgetGridProps) {
  const [configs, setConfigs] = useState<WidgetConfig[]>(buildDefaultBacktestConfigs)
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor))

  // Load saved layout once.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const r = await fetch('/api/folio/backtest-widgets')
        if (!r.ok) return
        const body = await r.json()
        if (!cancelled && Array.isArray(body.widgets) && body.widgets.length > 0) {
          setConfigs(mergeBacktestConfigs(body.widgets))
        }
      } catch {/* noop — defaults already in place */}
    })()
    return () => { cancelled = true }
  }, [])

  function persist(next: WidgetConfig[]) {
    setConfigs(next)
    void fetch('/api/folio/backtest-widgets', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ widgets: next, preset: 'custom' }),
    })
  }

  function onHide(id: string) {
    persist(configs.map((c) => (c.id === id ? { ...c, enabled: false } : c)))
  }

  function onResize(id: string) {
    const def = BACKTEST_WIDGET_DEFINITIONS.find((d) => d.id === id)
    if (!def) return
    persist(configs.map((c) => {
      if (c.id !== id) return c
      const current = c.size ?? def.size
      const nextSize = current === 'full' ? 'half' : 'full'
      return { ...c, size: nextSize }
    }))
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const oldI = configs.findIndex((c) => c.id === active.id)
    const newI = configs.findIndex((c) => c.id === over.id)
    if (oldI < 0 || newI < 0) return
    persist(arrayMove(configs, oldI, newI).map((c, i) => ({ ...c, order: i })))
  }

  const visible = configs.filter((c) => c.enabled)

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={visible.map((c) => c.id)} strategy={rectSortingStrategy}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
          {visible.map((c) => {
            const def = BACKTEST_WIDGET_DEFINITIONS.find((d) => d.id === c.id)
            if (!def) return null
            const size = c.size ?? def.size
            return (
              <SortableWidget
                key={c.id}
                id={c.id}
                title={def.name}
                size={size}
                alwaysOn={def.alwaysOn}
                onHide={onHide}
                onResize={onResize}
              >
                {renderChildren(c.id)}
              </SortableWidget>
            )
          })}
        </div>
      </SortableContext>
    </DndContext>
  )
}
```

- [ ] **Step 2: Type-check**

Run: `cd apps/folio && pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/components/strategy/backtest/BacktestWidgetGrid.tsx
git commit -m "feat(folio): BacktestWidgetGrid orchestrator (dnd + persist)"
```

---

### Task F2: Rewrite the detail page to host the grid

**Files:**
- Rewrite: `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx`

- [ ] **Step 1: Replace the page with a widget-grid host**

```tsx
'use client'

import Link from 'next/link'
import { use, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'

import type { BacktestStatsValues } from '@/components/strategy/BacktestStats'
import type { BacktestTrade } from '@/components/strategy/BacktestTradeTable'
import type { EquityPoint } from '@/components/strategy/EquityChart'

import { BacktestWidgetGrid } from '@/components/strategy/backtest/BacktestWidgetGrid'
import { VerdictCard } from '@/components/strategy/backtest/VerdictCard'
import { StatsCard } from '@/components/strategy/backtest/StatsCard'
import { EquityCurveCard } from '@/components/strategy/backtest/EquityCurveCard'
import { EntryScatterCard } from '@/components/strategy/backtest/EntryScatterCard'
import { ExitReasonCard } from '@/components/strategy/backtest/ExitReasonCard'
import { SideBaselineCard } from '@/components/strategy/backtest/SideBaselineCard'
import { TradesTableCard } from '@/components/strategy/backtest/TradesTableCard'
import { buildVerdict } from '@/lib/build-verdict'

interface BacktestDetail {
  id: string
  symbol: string
  start: string
  end: string
  strategy: string
  status: string
  error_message: string | null
  starting_capital?: string
  final_equity: string | null
  sharpe: number | null
  max_drawdown_pct: number | null
  win_rate: number | null
  profit_factor: number | null
  trade_count: number | null
  baseline_return: string | null
  baseline_pnl: string | null
  trades: BacktestTrade[]
  equity: EquityPoint[]
}

export default function BacktestDetailPage(props: { params: Promise<{ id: string }> }) {
  const { id } = use(props.params)
  const router = useRouter()
  const [run, setRun] = useState<BacktestDetail | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const r = await fetch(`/api/strategy/backtest/${id}`)
        if (!r.ok) {
          if (!cancelled) setError(r.status === 401 ? 'Please sign in again.' : `Load failed (${r.status}).`)
          return
        }
        const body = (await r.json()) as BacktestDetail
        if (!cancelled) setRun(body)
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Load failed.')
      }
    })()
    return () => { cancelled = true }
  }, [id])

  const stats: BacktestStatsValues | null = useMemo(() => {
    if (!run || run.status !== 'done' || run.final_equity === null) return null
    return {
      final_equity: run.final_equity,
      sharpe: run.sharpe ?? 0,
      max_drawdown_pct: run.max_drawdown_pct ?? 0,
      win_rate: run.win_rate ?? 0,
      profit_factor: run.profit_factor ?? 0,
      trade_count: run.trade_count ?? 0,
    }
  }, [run])

  const verdict = useMemo(() => {
    if (!run || run.status !== 'done' || run.final_equity === null) return null
    return buildVerdict({
      starting_capital: run.starting_capital ?? '10000',
      final_equity: run.final_equity,
      trades: run.trades.map((t) => ({
        side: t.side as 'long' | 'short',
        pnl: t.pnl,
        entry_time: t.entry_time,
        exit_time: t.exit_time,
        exit_reason: (t as unknown as { exit_reason?: string | null }).exit_reason ?? null,
      })),
      // TODO: receive params from the run record once we persist them; fall back to defaults.
      params: { max_holding_bars: 30, divergence_lookback: 8, slope_n: 20 },
    })
  }, [run])

  function handleRerun() {
    if (!verdict?.paramDelta || !run) return
    // Simple approach: bounce back to the submit page with query string hints.
    // Future task can wire a direct POST.
    const qs = new URLSearchParams({
      symbol: run.symbol,
      start: run.start,
      end: run.end,
      ...Object.fromEntries(Object.entries(verdict.paramDelta).map(([k, v]) => [k, String(v)])),
    })
    router.push(`/strategy/order-flow/backtest?${qs.toString()}`)
  }

  function renderChildren(id: string) {
    if (!run) return null
    switch (id) {
      case 'bt-verdict':
        return verdict
          ? <VerdictCard verdict={verdict} onRerun={handleRerun} />
          : <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Verdict unavailable for this run.</p>
      case 'bt-stats':
        return <StatsCard stats={stats} />
      case 'bt-equity':
        return <EquityCurveCard points={run.equity} />
      case 'bt-entry-scatter':
        return <EntryScatterCard trades={run.trades} />
      case 'bt-exit-reason':
        return <ExitReasonCard trades={run.trades} />
      case 'bt-side-baseline':
        return <SideBaselineCard
          trades={run.trades.map((t) => ({ side: t.side as 'long' | 'short', pnl: t.pnl }))}
          baselinePnl={run.baseline_pnl ? parseFloat(run.baseline_pnl) : null}
          baselineReturn={run.baseline_return ? parseFloat(run.baseline_return) : null}
        />
      case 'bt-trades':
        return <TradesTableCard trades={run.trades} />
      default:
        return null
    }
  }

  if (error) {
    return (
      <section style={{ maxWidth: 1100, margin: '0 auto', padding: '28px 24px' }}>
        <p style={{ color: 'var(--negative)' }}>{error}</p>
      </section>
    )
  }

  return (
    <section style={{ maxWidth: 1100, margin: '0 auto', padding: '28px 24px 48px', color: 'var(--text)' }}>
      <nav style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
        <Link href="/strategy/order-flow/backtest" style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'none' }}>← backtest</Link>
      </nav>
      <header style={{ padding: '20px 0 24px', borderBottom: '1px solid var(--border)', marginBottom: 24 }}>
        <div className="label">Strategy · Backtest · {id.slice(0, 8)}</div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: '-0.02em', margin: '8px 0 0' }}>
          {run ? `${run.symbol} · ${run.start.slice(0, 16).replace('T', ' ')} → ${run.end.slice(0, 16).replace('T', ' ')}` : 'Loading…'}
        </h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--text-subtle)', margin: '10px 0 0' }}>
          Status: {run?.status ?? '—'} {run?.error_message ? `· ${run.error_message}` : ''}
        </p>
      </header>

      {run && <BacktestWidgetGrid renderChildren={renderChildren} />}
    </section>
  )
}
```

- [ ] **Step 2: Visual smoke test**

- Reload http://localhost:3001/strategy/order-flow/backtest/cmod60pnz000hxciwmiphvabw
- Expected: Verdict card at top (yellow), Stats row, then four half-width cards (equity, scatter, exit reason, side+baseline) and a full-width trades table at the bottom.
- Hover any card — `⠿ ⤢ ✕` appear at the top-right (except `bt-verdict` and `bt-stats` which have no `✕`).
- Drag a half-width card into a new position — layout updates. Reload the page — the new order persists (proves the PUT landed).
- Click `⤢` on the equity card — it jumps to full-width.
- Click `✕` on exit-reason card — it hides with a 5-second undo (via existing `WidgetWrapper` toast, inherited from the dashboard).

- [ ] **Step 3: Type-check**

Run: `cd apps/folio && pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/app/strategy/[strategyId]/backtest/\[id\]/page.tsx
git commit -m "feat(folio): backtest detail page — verdict-first widget grid"
```

---

### Task F3: Final end-to-end check

- [ ] **Step 1: Submit a brand new backtest**

From http://localhost:3001/strategy/order-flow/backtest submit:
- Symbol: BTCUSDT
- Start: 2026-04-22T00:00
- End: 2026-04-23T23:59
- Strategy: divergence_v1
- Starting capital: 10000

Let it complete (<5 s), then open the detail page.

- [ ] **Step 2: Verify each card reads the new data**

For the submitted run:
- Verdict headline references a concrete % (e.g. "72% of losing trades hit the time-stop").
- Suggestion mentions one of `max_holding_bars` or `divergence_lookback` with a specific from → to.
- Exit reason card shows 3 legend rows summing to the losing-trade count (non-zero for at least one category).
- Side breakdown shows long + short totals; baseline card shows a non-null $ value and % return.
- Entry scatter renders dots colored sage (wins) + terracotta (losses).
- Trades table's rightmost column is populated (not all `—`).

- [ ] **Step 3: Verify layout persistence**

Drag cards into any new order, reload, verify the order sticks. Log out and back in — order still sticks.

- [ ] **Step 4: Final commit**

If any polish was needed in step 2 or 3, fix inline and commit:

```bash
git commit -am "chore(folio): polish after E2E backtest detail smoke test"
```

If nothing needed fixing — skip.

- [ ] **Step 5: Wrap-up**

Run full repo checks once, to confirm nothing broke elsewhere:

```bash
cd apps/strategy-api && uv run pytest -q
cd apps/folio && pnpm exec vitest run && pnpm exec tsc --noEmit
```

Expected: all green.

---

## Self-review notes (for the executor)

- **Two open questions** from the spec resolved during this plan:
  - "Does divergence_v1 currently distinguish end_of_window from opposite_signal?" → No; `end_of_window` is introduced by the runner's flush step in Task A4, keeping the strategy free of that concern.
  - "Should verdict hide on error runs?" → Handled by page gating: when `run.status !== 'done'`, `verdict` is `null` and the card renders a fallback message.
- **`starting_capital` round-trip**: the plan reads it from the run record (`run.starting_capital`) for the verdict. The existing `GET /api/strategy/backtest/[id]` does NOT currently return `startingCapital`. You will hit this in Task F2 — either add it to the GET response (a 2-line change) or leave the `?? '10000'` fallback. The page renders correctly either way; verdict math only needs it to classify profitable vs losing, which it can derive from `final_equity - 10000` for this dev scenario. Prefer the 2-line fix.
- **Vitest availability**: if `pnpm exec vitest` isn't configured in `apps/folio`, add dev-dep `vitest` + script `"test": "vitest"` before Task D2. Skip this check if it already runs.
- **Watch out**: the existing `BacktestTradeTable.tsx` may not exist in the exact shape referenced — read it first in Task E8 before editing.
