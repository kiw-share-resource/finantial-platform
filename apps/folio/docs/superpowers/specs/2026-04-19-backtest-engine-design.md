# Spec #3 — Backtest Engine (bar-level, one built-in strategy)

**Date:** 2026-04-19
**Status:** Design — awaiting user review before plan is written.
**Depends on:** Spec #1 (MVP), Spec #2 (Order-flow features).
**Precedes:** Spec #4 (Strategy Runner + Signals), Spec #5 (Paper Trading).

---

## 1. Goal

Replay recorded 1-minute candles from MinIO Parquet, reconstruct the same 8 features the live path produces, run a built-in `divergence_v1` strategy over them, simulate next-bar-open fills, track PnL + equity, and surface the results in a `/strategy/backtest/*` UI. One-day BTCUSDT backtest completes in under two seconds and the final equity figure matches a hand-calculated reference to the cent.

The engine is deliberately minimal — a proving ground for the `Strategy` interface that Spec #4 formalises and the fill engine Spec #5 replaces.

## 2. Scope

### In
- Bar-level event-driven replay over `load_daily_candles()` output.
- `Strategy` protocol with one concrete implementation (`divergence_v1`).
- Fill model: next-bar-open, zero slippage, 5 bps taker fee per fill.
- PnL accounting: realized + unrealized MTM, equity curve per bar-close.
- Single-position state machine (flat / long / short); cover-and-flip on direction change.
- Summary statistics: Sharpe, max drawdown, win rate, profit factor, trade count.
- Persistence: Postgres tables `BacktestRun`, `BacktestTrade`, `BacktestEquityPoint`.
- API surface: `POST /api/backtest`, `GET /api/backtest/{id}`, `GET /api/backtest` (list).
- UI: `/strategy/backtest` (form + list), `/strategy/backtest/[id]` (equity chart + trade table + stats).

### Out
- Multi-strategy comparison, grid search, walk-forward CV — deferred to a later spec.
- Funding costs, shorting fees, margin, leverage, liquidation — Spec #5.
- Trade-level replay / sub-bar fills / queue position / latency — Spec #5.
- Multi-symbol runs (one symbol per run in v1).
- Live → paper linkage — Spec #5.
- User-authored strategies (only `divergence_v1` ships) — Spec #4.
- Background worker / pg-boss job — Spec #3 runs inline; revisit if runs exceed 30 s.

## 3. Architecture

```
apps/strategy-api/src/strategy_api/
├── domain/
│   ├── strategies/
│   │   ├── base.py               # Strategy Protocol, Signal, Position dataclasses
│   │   └── divergence_v1.py      # pure built-in strategy
│   └── backtest/
│       ├── fill.py               # next_bar_open_fill() pure function
│       ├── pnl.py                # equity update, PnL accounting
│       └── stats.py              # sharpe, max_dd, win_rate, profit_factor
├── application/
│   └── backtest_runner.py        # BacktestRunner — orchestrates replay + strategy + fill
└── api/routes/
    └── backtest.py               # POST /api/backtest, GET /api/backtest[/{id}]

apps/folio/src/
├── app/strategy/backtest/
│   ├── page.tsx                  # list + new-run form
│   └── [id]/page.tsx             # results view
└── components/strategy/
    ├── BacktestForm.tsx
    ├── EquityChart.tsx           # echarts line
    ├── BacktestStats.tsx         # Sharpe/DD/WR/PF cards
    └── BacktestTradeTable.tsx

packages/db/prisma/schema.prisma  # + BacktestRun, BacktestTrade, BacktestEquityPoint
```

**Flow.** A `POST /api/backtest` creates a `BacktestRun` row (`status='running'`) and fires an `asyncio.create_task(_run_backtest(id))`. The task loads daily-aggregated candles for the window (already stored by the recorder), steps through them in order, feeds each into a fresh `FeatureAggregator` (to reconstruct `FeatureSnapshot` identically to the live path), asks the strategy for a `Signal`, reconciles it against the current `Position`, applies a fill at the next bar's open price, and updates equity. Trades and equity points accumulate in memory and are bulk-inserted at the end. The row is flipped to `status='done'` with the summary stats.

**Feature-reconstruction fidelity.** Only `FeatureAggregator.on_close(candle)` is called — never `on_trade()`. Seven of the eight features are bar-level (cvd included, because the bar's per-level buy/sell volumes sum to the same delta the trade stream would). The remaining feature, `delta_trade`, is a per-trade snapshot and has no meaning in bar-level replay; v1 strategies do not consume it. Spec #5 restores `on_trade()` for sub-bar fills.

**Boundary discipline.** `domain/strategies/` and `domain/backtest/` are pure — no I/O, no Prisma, no async. The runner in `application/` does the I/O (Parquet load, DB write) and wires pure pieces together. This is the same layering Spec #2 uses for features.

## 4. Data model

```prisma
model BacktestRun {
  id              String   @id @default(cuid())
  userId          String
  symbol          String
  startTime       DateTime
  endTime         DateTime
  strategyKey     String   // "divergence_v1"
  startingCapital Decimal
  status          String   // 'queued' | 'running' | 'done' | 'error'
  progressPct     Int      @default(0)
  errorMessage    String?

  // Summary stats — nullable until status=done
  finalEquity     Decimal?
  sharpe          Float?
  maxDrawdownPct  Float?
  winRate         Float?
  profitFactor    Float?
  tradeCount      Int?

  createdAt       DateTime @default(now())
  completedAt     DateTime?

  user    User                   @relation(fields: [userId], references: [id])
  trades  BacktestTrade[]
  equity  BacktestEquityPoint[]

  @@index([userId, createdAt])
}

model BacktestTrade {
  id            String   @id @default(cuid())
  runId         String
  entryTime     DateTime
  exitTime      DateTime
  side          String   // 'long' | 'short'
  entryPrice    Decimal
  exitPrice     Decimal
  size          Decimal
  pnl           Decimal  // realized PnL net of fees
  fees          Decimal

  run           BacktestRun @relation(fields: [runId], references: [id], onDelete: Cascade)

  @@index([runId, entryTime])
}

model BacktestEquityPoint {
  id       String   @id @default(cuid())
  runId    String
  barTime  DateTime
  equity   Decimal   // starting capital + realized PnL + unrealized MTM
  position String   // 'flat' | 'long' | 'short' at bar close

  run      BacktestRun @relation(fields: [runId], references: [id], onDelete: Cascade)

  @@index([runId, barTime])
}
```

## 5. Strategy interface

```python
# domain/strategies/base.py
from decimal import Decimal
from typing import Literal, Protocol

from strategy_api.domain.candles import FPCandle
from strategy_api.domain.features import FeatureSnapshot

Side = Literal["flat", "long", "short"]

@dataclass(frozen=True)
class Signal:
    target: Side
    size: Decimal          # notional size in base units; ignored when target='flat'

@dataclass(frozen=True)
class Position:
    side: Side
    size: Decimal
    entry_price: Decimal
    entry_time: datetime

class Strategy(Protocol):
    key: str                    # stable identifier (e.g. "divergence_v1")

    def on_bar(
        self,
        bar: FPCandle,
        features: FeatureSnapshot,
        position: Position,
    ) -> Signal: ...
```

`divergence_v1`:
- Enter long on `features.current.divergence == 'bullish'` and `position.side == 'flat'`. Size = `starting_capital / entry_price`.
- Enter short on `'bearish'` and flat.
- Exit (flip to flat) on the opposite divergence signal, or after N=30 bars in position (configurable; default 30).

Pure function of the inputs. No internal randomness, no timestamps read from the clock.

## 6. Fill & PnL

**Fill model.** Given a `Signal` emitted at `close_t`, the engine opens / closes / flips the position at `open_{t+1}`. If the signal arrives on the last bar of the window, it is dropped (no fill — replay is over). Every fill deducts `price * size * 0.0005` in fees.

**PnL accounting.**
- **Realized PnL** accumulates on every exit or flip: `(exit_px − entry_px) * size * (+1 long | −1 short) − fees`.
- **Unrealized PnL** is marked-to-market each bar close at `bar.close`.
- **Equity** = `starting_capital + realized + unrealized`, recorded as a `BacktestEquityPoint` at every bar close.

**Sharpe** uses bar-level log returns of the equity curve, annualised with √(525,600) (minute-level √ factor — 525,600 minutes/year). **Max DD** is the largest peak-to-trough equity drop as a percentage. **Win rate** = winning trades / total trades. **Profit factor** = Σ(winning PnL) / |Σ(losing PnL)|.

## 7. API surface

```
POST   /api/backtest              → { id }          (fires async task)
GET    /api/backtest              → list (user's runs, newest first)
GET    /api/backtest/{id}         → run + trades + equity points
```

`POST` body:
```json
{
  "symbol": "BTCUSDT",
  "start": "2026-04-15T00:00:00Z",
  "end":   "2026-04-16T00:00:00Z",
  "strategy": "divergence_v1",
  "starting_capital": "10000"
}
```

All routes gated by the folio Next.js middleware (same pattern as `/api/strategy`). `GET` responses are user-scoped — a run belongs to its creator.

## 8. UI

- `/strategy/backtest` — two sections: a form (symbol picker, two datetime inputs, strategy dropdown with one option, capital), and a list of past runs with status pill, window, final equity, created timestamp.
- `/strategy/backtest/[id]` — equity line chart (echarts), summary cards (Sharpe, Max DD, Win Rate, Profit Factor, Trade Count, Final Equity), trade table (entry/exit time + price, side, size, pnl, fees). Polls `GET /api/backtest/{id}` every 1 s while `status='running'`, stops when `status='done'` or `'error'`.

Styling: Muji minimal, same tokens as `/strategy/order-flow` and the footprint chart card.

## 9. Testing

- **Unit — pure domain.** `divergence_v1` golden tests (given feature stream X → signals Y). `next_bar_open_fill` edge cases (last bar, flip). `pnl.update_equity` with long / short / flat legs. `stats.sharpe / max_dd / win_rate / profit_factor` with hand-computed fixtures.
- **Property — Hypothesis.** Equity curve is always `starting_capital + sum(realized) + unrealized` at every step. Sum of trade PnLs equals `final_equity − starting_capital`. Flipping a symmetric market twice returns equity to within epsilon of the starting value (sanity).
- **Integration.** `BacktestRunner` on a synthetic 60-bar fixture: strategy returns long → short → flat, verify trades + equity curve end-to-end. One test loads a real day of fixture Parquet and asserts the run completes, trade count matches a manually-counted expectation, and `final_equity` is deterministic across runs.
- **API.** `POST /api/backtest` creates a row. `GET /api/backtest/{id}` polls through `running → done`. `GET /api/backtest` returns user's own runs only.
- **Frontend (vitest).** `BacktestForm` submits the right payload. `EquityChart` renders a line for N points. `BacktestStats` renders six cards. `BacktestTradeTable` renders one row per trade.

## 10. Migration & dependencies

- New Prisma migration: `add_backtest_tables`. Three models, three indices.
- No new Python deps — `pyarrow`, `pydantic`, `fastapi` already present. Existing `FeatureAggregator`, `load_daily_candles`, `FPCandle` are used as-is.
- No new folio deps — `echarts-for-react` is already in use for the footprint chart.

## 11. Done criteria

- [ ] `uv run pytest -q` green on strategy-api. New tests cover strategy, fill, pnl, stats, runner, and API routes.
- [ ] `pnpm -F folio test` green. New tests cover the four components above.
- [ ] Migration applied to the dev DB; `BacktestRun` table present.
- [ ] Manual: submit a 24-hour BTCUSDT run from the form → results page renders inside 5 s → equity chart, trade table, and stats populate → numbers reproduce on a second run.
- [ ] A 24-hour BTCUSDT run completes end-to-end in under 2 seconds of wall clock.
- [ ] Final equity matches a hand-calculated reference to the cent for a three-trade fixture.

## 12. Future work hooked here

- **Spec #4** swaps `divergence_v1` for a strategy registry and adds a `StrategyPreference` table. The `Strategy` protocol stays stable.
- **Spec #5** replaces `next_bar_open_fill` with a trade-level fill engine (queue position + latency). Adds funding, shorting fees, margin. The `BacktestRunner` becomes a backtest-mode adapter over the same paper-trading engine.
- **Later** grid search + walk-forward CV sit on top of this spec without changing `Strategy` or the data model — they just run the same runner many times over sub-windows.
