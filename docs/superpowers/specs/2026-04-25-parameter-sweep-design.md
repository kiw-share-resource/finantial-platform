# Parameter Sweep — Design Spec

**Status:** design, not implemented
**Owner:** doltharit
**Date:** 2026-04-25
**Builds on:** `2026-04-25-backtest-detail-redesign-design.md` (verdict-first backtest detail) and the `BacktestRun.params` column added in commit `6c5c018`.

## Problem

The existing backtest flow produces one run per submission. Users who want to know "which param value gives the best result" must submit each combination by hand and mentally aggregate. The verdict card suggests one delta at a time; it doesn't explore a space. A sweep feature lets a user launch an N-axis parameter grid, compare results across the grid, and iteratively refine toward better parameter regions.

## Goal

A new page lets a user:
1. Launch an N-axis Cartesian-grid sweep (up to 64 cells) over a chosen strategy, symbol, and window.
2. Watch progress per cell as runs execute.
3. See all runs compared in a sortable table, a 2-axis heatmap (when applicable), and a metric-vs-param scatter — all at once via tabs.
4. Accept an auto-derived refinement suggestion to spawn a child sweep with a more promising grid, while the original sweep stays discoverable.
5. Browse past sweeps in a history list, with parent-child chains visible.

## Non-goals

- Cross-symbol or cross-strategy sweeps (one symbol + strategy + window per sweep).
- Server-side queued jobs. The sweep orchestrator runs in the browser tab; closing the tab halts pending runs (they can be resumed when reopening the sweep).
- Hyperparameter optimization beyond Cartesian grids (no Bayesian, genetic, or gradient-based search).
- More than 64 cells per sweep (hard cap). Above that, refine via chained sweeps.
- Sweep deletion (archive by hiding from history in a future pass).

## Design principles

- **Reuse, don't rebuild.** Same Muji theme tokens, same ECharts library, same Prisma patterns, same `BacktestRun` storage. A sweep is a parent row over existing runs.
- **Browser is the orchestrator.** Strategy-api stays a dumb execution endpoint. Folio's Next.js server persists sweep metadata; the browser tab fires child runs concurrently against the existing `/api/backtest/execute`.
- **First-class sweeps.** Sweeps are rows you can label, link to, and refine from. Chained refinements form a lineage.
- **One launcher, one detail, one history — all on one URL family.** `/strategy/order-flow/sweep` is the index and launcher; `/strategy/order-flow/sweep/:id` is detail.

## Architecture

### Data model

```prisma
model BacktestSweep {
  id              String    @id @default(cuid())
  userId          String
  label           String?
  symbol          String
  startTime       DateTime
  endTime         DateTime
  strategyKey     String
  startingCapital Decimal
  axes            Json      // { "divergence_lookback": [4,8,16,32], "max_holding_bars": [15,30,60,120] }
  status          String    // 'queued' | 'running' | 'done' | 'error'
  completedCount  Int       @default(0)
  totalCount      Int
  parentSweepId   String?
  rationale       String?   // set when parentSweepId is non-null — explains why this refinement was chosen
  createdAt       DateTime  @default(now())
  completedAt     DateTime?

  user            User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  runs            BacktestRun[]
  parent          BacktestSweep?  @relation("SweepChain", fields: [parentSweepId], references: [id])
  children        BacktestSweep[] @relation("SweepChain")

  @@index([userId, createdAt])
}

model BacktestRun {
  // ...existing fields...
  sweepId         String?
  sweep           BacktestSweep? @relation(fields: [sweepId], references: [id], onDelete: SetNull)

  @@index([sweepId])
}
```

Single migration: `backtest_sweep`. All new columns are nullable; existing runs continue to render.

### Folio API routes

All under `apps/folio/src/app/api/strategy/sweep/`:

- `POST /api/strategy/sweep` — body: `{symbol, start, end, strategyKey, startingCapital, axes, label?, parentSweepId?, rationale?}`. Validates axes (1..4 params, 1..8 values each, total cells ≤ 64). Creates the `BacktestSweep` row with status=`queued`. Returns `{id, runs: [{index, params}]}` — the flattened Cartesian product the client will execute.
- `GET /api/strategy/sweep` — lists user's sweeps ordered by `createdAt desc`, includes parent-chain via `parentSweepId`. Returns aggregate metrics (`best_sharpe`, `best_final_equity`) computed from child runs.
- `GET /api/strategy/sweep/:id` — returns the sweep row + all child `BacktestRun`s (with their `params`, `finalEquity`, `sharpe`, etc.) + parent row and immediate children array.
- `POST /api/strategy/sweep/:id/refine` — body: `{axes, rationale}`. Creates a child sweep with `parentSweepId=:id`. Returns `{sweepId}`. The browser then launches it.
- `PATCH /api/strategy/sweep/:id` — body: partial `{status?, completedCount?, completedAt?}`. Used by the orchestrator after each cell completes (`completedCount += 1`) and once the pool drains (`status = 'done'|'error'`, `completedAt`). Validates the sweep belongs to the session user.

The existing `POST /api/strategy/backtest` route gains one optional field — `sweepId` — which gets stamped onto the created `BacktestRun`. No other behavior change.

### Execution model

A browser-side orchestrator in `apps/folio/src/lib/sweep-runner.ts`:

```ts
export type SweepCell = { index: number; params: Record<string, number> }
export type CellStatus = 'pending' | 'running' | 'done' | 'error'

export async function runSweep(
  sweepId: string,
  cells: SweepCell[],
  payload: { symbol: string; start: string; end: string; strategy: string; starting_capital: string },
  onProgress: (index: number, status: CellStatus, runId?: string) => void,
  concurrency = 4,
): Promise<void>
```

Implementation: a fixed-size worker pool over `cells`. Each worker calls:

```ts
POST /api/strategy/backtest
body: { ...payload, params: cell.params, sweepId }
```

On success: `onProgress(index, 'done', runId)` and `PATCH /api/strategy/sweep/:id { completedCount: completedCount+1 }`. On error: `onProgress(index, 'error')` and continue to the next cell; `completedCount` is NOT bumped on error (so `totalCount - completedCount` reflects how many cells remain or errored).

After all workers drain, the orchestrator calls `PATCH /api/strategy/sweep/:id { status: 'done' | 'error', completedAt: now }`. Status is `'error'` only if every cell errored; partial success stays `'done'` with a trailing `completedCount < totalCount`.

**Resumability**: if the browser tab closes mid-sweep, the sweep row stays `running` with some `completedCount < totalCount`. On next visit to `/sweep/:id`, the detail page reads which cells have a corresponding `BacktestRun` and offers a `Resume` button that replays the orchestrator for missing cells only.

**Hard cap enforcement**: `totalCount = product of axis lengths`. The POST route rejects with 400 if `totalCount > 64`. The launcher UI disables the Launch button when the preview exceeds the cap.

### Launcher UX

One page `/strategy/order-flow/sweep` with:
1. **History section** (top) — flat chronological list of user's sweeps, children indented under parents.
2. **Launcher form** (bottom) — symbol dropdown, strategy dropdown, date range, starting capital, axis selector.

Axis selector: a list of strategy-supported numeric params (derived from a client-side registry keyed by `strategyKey`). For each param: checkbox to include + a comma-separated text input for values. Below: preview card showing `totalCount` and estimated time (`totalCount × 10s / concurrency`). If total exceeds 64, a red note disables Launch.

Valid example: `divergence_lookback = 4, 8, 16, 32` + `max_holding_bars = 15, 30, 60, 120` → 16 cells, ~40s parallel.

### Sweep detail page

Route: `/strategy/order-flow/sweep/:id`. Structure:

1. **Header** — sweep label (or "Sweep · #<short-id>"), symbol · window · strategy · status, parent/children chain navigation.
2. **Rationale card** (only if `parentSweepId` is non-null) — shows the text from `rationale` explaining why this refinement was chosen. Uses the `--warning-bg` style from `VerdictCard`.
3. **Progress grid** (only while status=`running`) — matrix of cell status glyphs (`pending`, `running`, `done`, `error`). For N=2 axes: rendered as a 2D grid. For N=1: a single row. For N≥3: a flat list of `params → status` rows.
4. **Comparison tabs** (default Table):
   - **Table**: every run as a row. Columns: each axis param + sharpe, final_equity %, win_rate, profit_factor, trade_count, [link]. Sortable on any column. Pareto front rows tinted `--positive` at 8% opacity.
   - **Heatmap**: enabled only when N=2. A 2D grid; color = chosen metric (dropdown: sharpe / final_equity / profit_factor). Cells are clickable → navigate to that run's detail.
   - **Scatter**: ECharts scatter. Dropdowns: X axis (any swept param), Y axis (any metric), optional color (second swept param). Each point clickable.
5. **Refine card** (only when status=`done`) — runs `buildSweepSuggestion(sweep)`. If kind ≠ `no_suggestion`, displays the suggested axes + rationale and a `Launch refinement` button that POSTs to `/api/strategy/sweep/:id/refine` and routes to the new child sweep.

### Suggestion engine

Pure function `apps/folio/src/lib/build-sweep-suggestion.ts`:

```ts
export type SweepSuggestion = {
  kind: 'widen' | 'refine_around_peak' | 'no_response' | 'no_suggestion'
  newAxes: Record<string, number[]> | null
  rationale: string
}

export function buildSweepSuggestion(input: {
  axes: Record<string, number[]>,
  runs: Array<{ params: Record<string, number>, sharpe: number | null }>,
}): SweepSuggestion
```

**Rule cascade** (first match wins):

Use the `sharpe` field as the optimization metric for all rules. Ignore runs with `status ≠ 'done'` or `sharpe === null`.

1. **`widen`** — every done run has `sharpe < 0`, AND the run with the highest sharpe (the "peak") has at least one parameter value that is equal to the min or max of its axis. Rationale: "All cells lost money; best corner is at [axis=value]; extending past the edge in that direction." `newAxes`: for every axis where the peak sits at the max, add two values: `2×current_max` and `4×current_max`. For every axis where the peak sits at the min: add `current_min/2` and `current_min/4` (floor at 1). Non-boundary axes are reset to just the peak's value (single-point). Capped at 8 new values per axis; skip axes whose computed extensions duplicate existing values.

2. **`refine_around_peak`** — peak is interior on every axis (no axis value equals that axis's min or max). Rationale: "Peak at [params]; adding finer neighbors." `newAxes`: for each axis, take the peak's value `v` and its two immediate neighbors `prev < v < next`. Add the midpoints `(prev+v)/2` and `(v+next)/2`, rounded to integers. The new grid contains the 5 values `{prev, midpoint_left, v, midpoint_right, next}` per axis.

3. **`no_response`** — the standard deviation of `sharpe` across done runs is less than 5% of the range `max(sharpe) - min(sharpe)` OR the range itself is below `0.05`. Rationale: "Sweep shows no meaningful response to these params — consider a different param, a longer window, or a different symbol." `newAxes: null`.

4. **`no_suggestion`** — otherwise. User should adjust the sweep setup themselves.

Testable via `vitest` with canned grid shapes; no rendering dependency.

### History list

The index page's history table is flat chronologically, but child sweeps render indented one level under their parent. Each row shows: short id, symbol, window, status, `N/M` completed, best sharpe, best final equity, link. Parent rows expose a "see chain" affordance; clicking navigates to the parent's detail.

## Theme + widget reuse

- Muji tokens throughout (same as backtest detail redesign).
- `.card`, `.label`, `.pill` from `globals.css`.
- ECharts (`echarts-for-react` v6) for heatmap + scatter, matching the existing `EquityChart` pattern.
- No `@dnd-kit` here; sweep pages use a fixed layout (they're more linear than the run-detail dashboard).

## Required changes summary

**Prisma:**
- `BacktestSweep` new model; `BacktestRun.sweepId` new column. Single migration `backtest_sweep`.

**Strategy-api:** none. Sweep is entirely orchestrated by folio.

**Folio API:** 4 new routes under `apps/folio/src/app/api/strategy/sweep/`; 1 added field (`sweepId`) in the existing `POST /api/strategy/backtest` body.

**Folio frontend:**
- `lib/sweep-runner.ts` — orchestrator.
- `lib/build-sweep-suggestion.ts` + tests — suggestion engine.
- `lib/sweep-strategies.ts` — per-strategy param registry (for the axis selector). Initial entry: `divergence_v1 → [divergence_lookback, max_holding_bars]`.
- `app/strategy/[strategyId]/sweep/page.tsx` — index + launcher.
- `app/strategy/[strategyId]/sweep/[id]/page.tsx` — detail.
- New components under `components/strategy/sweep/`:
  - `SweepForm.tsx` — launcher.
  - `SweepHistoryList.tsx` — with indented child rendering.
  - `SweepProgressGrid.tsx` — status matrix.
  - `SweepTable.tsx` — sortable run table + Pareto tint.
  - `SweepHeatmap.tsx` — ECharts heatmap.
  - `SweepScatter.tsx` — ECharts scatter with axis pickers.
  - `SweepRefineCard.tsx` — rationale + button.

## Testing

- `buildSweepSuggestion` unit tests — one case per branch (`widen`, `refine_around_peak`, `no_response`, `no_suggestion`).
- `sweep-runner` unit tests — mock `fetch`; assert concurrency=4, queue fully drains, error in one cell doesn't block others.
- Prisma migration smoke — create a sweep + 4 runs, reload, confirm relation round-trips.
- One happy-path E2E test: submit a 4-cell sweep through the launcher against the real backend, confirm all 4 cells complete, confirm the table renders.

## Rollout

Single branch, no feature flag. The feature is strictly additive — existing backtest pages and API keep working. Users discover `/strategy/order-flow/sweep` via a nav link added to the strategy sidebar.

## Open questions

- Should sweep-level metrics (`best_sharpe`, `best_final_equity`) be materialized on the `BacktestSweep` row or computed from children on read? **Decision during implementation**: compute on read until it becomes a perf issue; the sweep row grows a materialized column when measured necessary.
- Historical data coverage: the 1-year BTCUSDT ingest completed (364/364 days). Sweeps over windows longer than 7 days are now viable. 2026-04-24 and later are not yet posted to binance.vision; windows ending after 2026-04-23 will load partial data.
- What happens if two browser tabs both open a sweep in `running` state? Each would independently try to replay missing cells. Mitigation: the POST create-run route is already idempotent-ish (Prisma `create` generates unique ids, no duplicate check). Worst case: both tabs fire the same cell twice → two runs with the same `sweepId` + identical params. Low-probability; accept as known gap, flagged in the implementation plan for a later per-cell lock.
