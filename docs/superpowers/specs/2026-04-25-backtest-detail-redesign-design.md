# Backtest Detail Page — Verdict-First Redesign

**Status:** design, not implemented
**Owner:** doltharit
**Date:** 2026-04-25
**Supersedes:** current `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx`

## Problem

The current backtest detail page shows only `final_equity`, `sharpe`, `max_drawdown_pct`, `win_rate`, `profit_factor`, `trade_count`, an equity curve, and a trade table. A user staring at a losing run cannot answer:

1. Why did it lose?
2. What should I change to improve it?

The page is data-rich but diagnosis-poor. Raw metrics do not point at a next action.

## Goal

Every widget on the page either states the diagnosis or supplies evidence for it. After a 30-second scan, the user can identify one concrete knob to tune.

## Non-goals

- Parameter sweeps (run N backtests across a grid) — future separate page.
- Multi-run comparison — future separate page.
- Strategies other than `divergence_v1` — structure is strategy-agnostic, but verdict/suggestion logic is `divergence_v1`-specific in this iteration.

## Design principles

- **Verdict-first:** the top of the page is a 1-sentence diagnosis plus 1 suggested parameter change, both auto-derived from trade data. All other widgets exist to support or refute it.
- **Every widget carries interpretation:** each card has a sentence explaining what the picture means and what to do. Not dashboards — answers.
- **Reuse folio's existing widget system:** same `@dnd-kit`-based draggable/resizable grid as `app/folio/page.tsx`. No new interaction patterns.
- **Folio Muji theme:** `--positive` sage, `--negative` terracotta, `--warning` muted gold. No gradients, no bright accents. `ui-monospace` with `tabular-nums` for all numbers.

## Architecture

### Page layout

```
┌─ page header (symbol · window · params) ────────────┐
│                                                      │
│  [+ Add widget]  [Reset layout]                     │
│                                                      │
├─ widget grid (2-col, @dnd-kit sortable) ────────────┤
│  Verdict (full, alwaysOn)                           │
│  Stats (full, alwaysOn)                             │
│  EquityCurve (half)  |  EntryScatter (half)         │
│  ExitReason  (half)  |  SideBaseline (half)         │
│  TradesTable (full)                                 │
└──────────────────────────────────────────────────────┘
```

### Components

- **`BacktestWidgetGrid`** — new. Thin wrapper around `DndContext` + `SortableContext` mirroring the structure used in `app/folio/page.tsx`. Reads user's saved layout, renders widgets in configured order, persists drag/resize/hide.
- **`WidgetWrapper`** — reused directly from `apps/folio/src/components/folio/dashboard/widget-wrapper.tsx`. No changes.
- **`SortableWidget`** — reused directly from `apps/folio/src/components/folio/dashboard/sortable-widget.tsx`. No changes.
- **Seven widget components**, each in `apps/folio/src/components/strategy/backtest/` (new directory):
  1. `VerdictCard.tsx`
  2. `StatsCard.tsx` — repackages existing `BacktestStats` inside a `WidgetWrapper`.
  3. `EquityCurveCard.tsx` — extends existing `EquityChart` with drawdown envelope series.
  4. `EntryScatterCard.tsx` — new, `cvd_slope_n` vs trade `pnl` scatter.
  5. `ExitReasonCard.tsx` — new, CSS-only 3-segment bar + legend.
  6. `SideBaselineCard.tsx` — new, three metric rows (long / short / buy-and-hold).
  7. `TradesTableCard.tsx` — repackages existing `BacktestTradeTable` with `exit_reason` column added.

### Widget registry

New file `apps/folio/src/lib/backtest-widgets.ts`, mirroring `apps/folio/src/lib/widgets.ts`:

```ts
export const BACKTEST_WIDGET_DEFINITIONS: WidgetDefinition[] = [
  { id: 'bt-verdict',      name: 'Verdict',              defaultEnabled: true,  alwaysOn: true,  size: 'full' },
  { id: 'bt-stats',        name: 'Top-line stats',       defaultEnabled: true,  alwaysOn: true,  size: 'full' },
  { id: 'bt-equity',       name: 'Equity curve',         defaultEnabled: true,                    size: 'half' },
  { id: 'bt-entry-scatter',name: 'Entry-state quality',  defaultEnabled: true,                    size: 'half' },
  { id: 'bt-exit-reason',  name: 'Exit reason',          defaultEnabled: true,                    size: 'half' },
  { id: 'bt-side-baseline',name: 'Side + baseline',      defaultEnabled: true,                    size: 'half' },
  { id: 'bt-trades',       name: 'Trades table',         defaultEnabled: true,                    size: 'full' },
]
```

Same `WidgetDefinition` / `WidgetConfig` types as the folio dashboard. No type churn.

## Data contract

### Verdict logic (client-side)

`VerdictCard` receives the full `BacktestDetail` and runs a small decision tree:

```
losing_trades = trades where pnl < 0
time_stop_frac = count(t: t.exit_reason === 'time_stop') / |losing_trades|
opposite_frac  = count(t: t.exit_reason === 'opposite_signal') / |losing_trades|

if final_equity >= starting_capital:
    emit "Profitable run" verdict, suggest holding current params
elif time_stop_frac > 0.6:
    emit time-stop verdict, suggest raising max_holding_bars from X → 2X
elif opposite_frac > 0.6 and avg bars_held < 3:
    emit "whipsaw" verdict, suggest raising divergence_lookback from X → 2X
elif |equity cumulative drawdown| monotonic for > 70% of bars:
    emit structural mismatch verdict, suggest trying a different window
else:
    emit "noisy signal" verdict, suggest raising divergence_lookback
```

Exact thresholds tunable in a single `buildVerdict()` function. Return shape (so the button can submit directly, no string parsing):

```ts
type Verdict = {
  kind: 'profitable' | 'time_stop' | 'whipsaw' | 'structural' | 'noisy' | 'insufficient_data'
  headline: string    // rendered in the card, e.g. "72% of losing trades hit the time-stop…"
  suggestion: string  // human-readable, e.g. "Raise max_holding_bars from 30 → 60."
  paramDelta: Partial<BacktestParams> | null  // the concrete object to POST with the re-run
}
```

`paramDelta: null` for `profitable` and `insufficient_data` — the re-run button is hidden in those cases.

### Required strategy-api changes

Exit reason is the only new piece of data. Everything else the widgets need already flows through.

1. **`domain/backtest/Trade`**: add `exit_reason: Literal["time_stop", "opposite_signal", "end_of_window"]`.
2. **`application/backtest_runner.py`**: set `exit_reason` when constructing each `Trade` — the runner already distinguishes these paths internally; we just surface it.
3. **`api/routes/schemas.py::BacktestTradeOut`**: add `exit_reason: str`.
4. **`api/routes/schemas.py::BacktestExecuteResponse`**: add `baseline_return: Decimal` (buy-and-hold return over the window as a fraction), `baseline_pnl: Decimal` (absolute $ profit if you had bought at window open and sold at window close at `starting_capital` size). Computed from the first and last candle's `open` / `close` in `_load_candles_for_window`.

### Required folio changes

1. **Prisma schema**: `BacktestTrade.exitReason String?` (nullable — old rows have no reason). Migration `add_exit_reason`.
2. **Prisma schema**: `BacktestRun.baselineReturn Decimal?` and `BacktestRun.baselinePnl Decimal?`. Migration `add_baseline`.
3. **`POST /api/strategy/backtest`** route handler: map new response fields into DB writes.
4. **`GET /api/strategy/backtest/:id`** route handler: include `exit_reason` on each trade and `baseline_return` / `baseline_pnl` on the run.
5. **New route `/api/folio/backtest-widgets`** (GET + PUT), read/write `User.dashboardConfig.backtest_widgets` and `.backtest_preset`. Mirrors existing `/api/folio/widgets` byte-for-byte. Do NOT overload the existing route.

### Persistence scope

Per-user (same layout across every run the user opens). Stored at `User.dashboardConfig.backtest_widgets` alongside the existing `widgets` key.

## Reuse vs. new code

| Existing, reused unchanged | Extended | New |
|---|---|---|
| `WidgetWrapper` | `EquityChart` (adds drawdown series) | 7 `Card` components |
| `SortableWidget` | `BacktestStats` (wrapped in `WidgetWrapper`) | `BacktestWidgetGrid` |
| `@dnd-kit` setup pattern | `BacktestTradeTable` (adds exit_reason col) | `buildVerdict()` function |
| `WidgetDefinition` / `WidgetConfig` types | | `backtest-widgets.ts` registry |
| `.card` / `.label` / `.pill` utility classes | | `/api/folio/backtest-widgets` route |
| `PASTEL` tokens from `globals.css` | | Prisma migrations |

## Testing

- **Runner unit test**: BacktestRunner emits `exit_reason` for each exit branch (time_stop, opposite_signal, end_of_window). Existing fake-trade fixtures are enough.
- **Verdict logic unit test**: feed canned `BacktestDetail` shapes at each decision-tree branch, assert returned verdict string and suggested param delta. Pure function, trivial to test.
- **Baseline math test**: given a known first-candle open and last-candle close, `baseline_return` matches `(last_close - first_open) / first_open`.
- **Widget persistence**: PUT layout → GET returns same layout, cross-session.
- **No snapshot tests for visual output** — theme tokens make those brittle.

## Accessibility / UX notes

- Drag handle reachable via keyboard (dnd-kit supports this out of the box with `KeyboardSensor`).
- Verdict text must be readable without color (the color is a decoration — the text states the diagnosis).
- Hide with undo toast identical to folio dashboard — 5-second window, `--warning` colored link.

## Rollout

Single PR. No feature flag — the redesign replaces the existing page; the old `BacktestStats` + `EquityChart` + `BacktestTradeTable` are all reused (just wrapped), so the scope of change in those components is small.

Backend additions (`exit_reason`, `baseline_*`) are additive and nullable, so existing rows continue to render (verdict falls back to "Insufficient data — re-run" for rows without `exit_reason`).

## Open questions

- Should `bt-verdict` be hidden when the run has `status === 'error'`? Probably yes — show a dedicated error widget instead. Decide during implementation; low stakes.
- Does `divergence_v1` currently distinguish `end_of_window` from `opposite_signal`? Check in `BacktestRunner` during implementation; if not, add the distinction.
