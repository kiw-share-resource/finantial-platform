# Backtest Group Consolidation — Design Spec

**Status:** design, not implemented
**Owner:** doltharit
**Date:** 2026-04-25
**Supersedes:** the separate `/strategy/:id/backtest` (single-run) and `/strategy/:id/sweep` (parameter-grid) flows.
**Builds on:** `2026-04-25-backtest-detail-redesign-design.md` (verdict-first run detail) and `2026-04-25-parameter-sweep-design.md` (sweep model + runner + suggestion engine).

## Problem

The app has two parallel flows that answer the same question — "run a backtest and see what happened":

1. **Single backtest**: `BacktestForm` → `POST /api/strategy/backtest` → one `BacktestRun` row → verdict-first widget-grid detail page.
2. **Parameter sweep**: `SweepForm` → `POST /api/strategy/sweep` → one `BacktestSweep` row (with N children) → progress grid + comparison tabs detail page.

A single backtest is literally a 1-cell sweep. Keeping two forms, two list pages, two detail pages, two API surfaces, and two mental models is redundant. Users have to choose up front which flow to enter; there is no way to expand a single into a set without re-submitting; bookmarks split awkwardly.

## Goal

Collapse both flows into a single concept called a **Backtest Group**. Every backtest — single or multi-cell — is a group. The launcher has a `Single / Set` toggle. The history is one list. The detail page adapts: it always shows a runs table; it conditionally renders a verdict card (N=1) or refine card (N>1); it enables Heatmap (N=2 axes) and Scatter (N≥2) tabs; per-run drill-down opens the existing verdict-first widget grid page.

## Non-goals

- No behavior changes inside strategy-api. The execute endpoint is unchanged.
- No new suggestion logic. Existing `buildVerdict` (single-run) and `buildSweepSuggestion` (grid) stay as-is and are selected by a thin wrapper based on group size.
- No cross-strategy groups. One symbol + strategy + window per group (unchanged from sweep).
- No deletion or archival UI in this pass.
- No zipped / non-Cartesian sweeps. Product of per-axis values, as today.

## Design principles

- **One mental model.** Every saved backtest is a Group. Singles are 1-cell groups. The word "sweep" disappears from code, DB, URLs, and UI.
- **Keep the existing pages' good parts.** The per-run widget grid (equity curve, drawdown, exit reason, CVD scatter, side breakdown, trades table) stays; it becomes a drill-in from a Group's runs table instead of a top-level destination.
- **Explicit value-set input per axis.** Set mode accepts a comma- or space-separated list of numbers per axis (the actual values to sweep — no generator). Live preview confirms what was parsed and counted. Cap at 8 values per axis. Single mode is one numeric field per axis. The UI is explicit, matching the real data shape users type anyway.

## Architecture

### URL structure

```
/strategy/:sid/backtest                          # list (all groups) + launcher
/strategy/:sid/backtest/:groupId                 # group detail (runs table + verdict/refine + tabs)
/strategy/:sid/backtest/:groupId/run/:runId      # per-run drill-in (existing widget grid, wrapped)
```

Legacy URL handling (server-side redirects):
- `/strategy/:sid/sweep` → `/strategy/:sid/backtest`
- `/strategy/:sid/sweep/:id` → `/strategy/:sid/backtest/:id`
- `/strategy/:sid/backtest/:oldRunId` that doesn't exist as a Group → look up as a `BacktestRun`; if found, redirect to `/strategy/:sid/backtest/<run.groupId>/run/<oldRunId>`. If the run has no group after migration, redirect to the new all-groups list.

Ambiguity between group IDs and run IDs (both are cuid) is resolved by trying Group first, then falling back to Run lookup.

### Data model

Rename `BacktestSweep` → `BacktestGroup`. Rename `BacktestRun.sweepId` → `BacktestRun.groupId`. Rename the Prisma relations, named relation `"SweepChain"` → `"GroupChain"`, indexes, FK names. `axes Json` stays; for Single-mode rows, `axes` is serialized as an object mapping the fixed params to a single-value array (e.g. `{ "divergence_lookback": [8], "max_holding_bars": [30] }`) and `totalCount` is the cartesian product (1 for Single mode).

Add `mode String` on `BacktestGroup`. Values: `"single"` | `"set"`. Derivable from axes (all lengths=1 → single), but stored explicitly so list-row Type badges don't have to rehydrate `axes` JSON. Populated at creation time.

Migration: every existing `BacktestRun` with `sweepId IS NULL` gets backfilled into a fresh 1-cell `BacktestGroup` with its own `axes` reconstructed from the run's `params` JSON. `groupId` on each run is set to the new group. Written as a data migration step within the schema migration.

### Folio API

Replace the sweep route namespace with backtest-group:

- `POST /api/strategy/backtest-group` — body: `{symbol, start, end, strategyKey, startingCapital, mode, axes, label?, parentGroupId?, rationale?}`. Validates 1..4 axes × 1..8 values × total ≤ 64. **Mode invariant**: if `mode="single"`, every axis must have exactly one value (otherwise 400 with `single mode requires every axis count=1`); if `mode="set"`, no extra constraint but if every axis has count=1 the server may coerce `mode` to `"single"` silently (documented in the response). Creates the row, returns `{id, totalCount, mode, runs: [{index, params}]}`.
- `GET /api/strategy/backtest-group` — list user's groups, most-recent first, with `mode`, `best_sharpe`, `best_final_equity`.
- `GET /api/strategy/backtest-group/:id` — group detail + runs + parent/children chain.
- `POST /api/strategy/backtest-group/:id/refine` — creates a child group with `parentGroupId=:id` and `mode="set"` (refinements are always sets).
- `PATCH /api/strategy/backtest-group/:id` — progress/status updates, unchanged semantics.
- The existing `POST /api/strategy/backtest` (individual run submit) stays — the orchestrator still hits it once per cell with `groupId` in the body.

Legacy routes `/api/strategy/sweep/*` are retired. If external tooling references them (none known), add a short-lived thin alias. For the internal dev-only app we're running, just delete them after the rename.

### Client orchestrator

`lib/sweep-runner.ts` is renamed to `lib/backtest-runner.ts` and its signature becomes:

```ts
runBacktestGroup(groupId, cells, payload, onProgress, concurrency)
```

For Single mode groups, `cells` has length 1 and concurrency is 1 (no point spawning 4 workers for 1 cell). Behavior otherwise identical.

### Launcher form

One component `BacktestGroupForm` replaces both `BacktestForm` and `SweepForm`. Layout:

```
Header: New backtest group
[ Single ] [ Set ]           ← mode toggle (Single highlighted by default)

Symbol  [ BTCUSDT ]
Strategy [ divergence_v1 ▼ ]
Window   [ Preset: Last 30 days ▼ ]   or  [ 2025-04-25 ] → [ 2026-04-23 ]
Capital [ 10,000 ]

Params:
  divergence_lookback
    (Single mode)  [ 8 ]
    (Set mode)     [ 5, 10, 15 ]          preview: 3 values [5, 10, 15]
  max_holding_bars
    (Single mode)  [ 30 ]
    (Set mode)     [ 30 ]                 preview: 1 value [30]  · axis pinned

Total cells: 3 × 1 = 3  · est. ~8s at concurrency=4
[Launch]
```

**Window picker.** A dropdown of admin-curated presets plus a "Custom…" option that reveals the two date-pickers. Presets live in a code-defined registry `apps/folio/src/lib/backtest-windows.ts` with entries of the form `{ key, label, resolve: () => { start: Date, end: Date } }`. Initial presets (evaluated lazily at submit time against the current clock):

| Key | Label | Resolves to |
|---|---|---|
| `last-7d` | Last 7 days | `[now - 7d, now]` |
| `last-30d` | Last 30 days | `[now - 30d, now]` |
| `last-90d` | Last 90 days | `[now - 90d, now]` |
| `ytd` | Year to date | `[Jan 1 current year, now]` |
| `last-12m` | Last 12 months | `[now - 365d, now]` |
| `all-available` | All available data | `[earliest ingested day, now]` |
| `2026-q1` | 2026 Q1 | `[2026-01-01, 2026-03-31]` |
| `2025-full` | 2025 (full year) | `[2025-01-01, 2025-12-31]` |

Selecting a preset populates the two date fields (still visible + editable) with the resolved range; switching to Custom just unlocks them for free edit. Presets are declarative — no runtime admin UI to manage them; new presets land via code changes to the registry.

In Single mode, each param has one numeric input; the form sends `axes = { param: [value] }` for each.

In Set mode, each param has a single text input accepting comma- or space-separated numbers. A live preview next to the input shows `N values [...]` with the parsed list; invalid input shows an inline "parse error" message and disables Launch. Count=1 on an axis means that axis is pinned (equivalent to the Single-mode value, written `[30]`). When **every** axis has count=1 in Set mode, the form silently records `mode="single"` on submit — the toggle is a UI convenience, the real mode is derived from `axes` at submit time.

Parsing rules: the axis input is a small forgiving DSL. The parser tries these forms in order; first match wins.

| Input | Parsed | Notes |
|---|---|---|
| `5, 10, 15` | `[5, 10, 15]` | comma-separated literal |
| `5 10 15` | `[5, 10, 15]` | whitespace-separated literal |
| `  5,10 , 15 ` | `[5, 10, 15]` | extra spaces tolerated |
| `5 step 5 count 3` | `[5, 10, 15]` | labeled linear shorthand |
| `5 step 5 3` | `[5, 10, 15]` | shorthand: trailing numeric = count |
| `5..15 step 5` | `[5, 10, 15]` | range syntax (inclusive) |
| `5..15` | `[5, 6, 7, ..., 15]` | implicit step 1 — capped/rejected if it would exceed 8 values |
| `5 x 3 count 5` | `[5, 15, 45, 135, 405]` | geometric shorthand (start × factor^i) |

After parsing, the list is always **deduplicated and sorted ascending**, then capped at 8 values. Invalid input (non-numeric leftovers, unknown keywords, step=0 on linear, factor=1 on geometric) fails with a user-visible error and disables Launch. The server re-parses and re-validates defensively — clients cannot bypass caps by sending a raw 20-value array.

Keywords `step`, `count`, `x` (or `×`), and `..` are all case-insensitive.

### History list

One component `BacktestGroupList`. Rows show: symbol · window · mode badge (`single` or `set`) · status · completed/total · best Sharpe · best final equity · link. Refinement chains indent children under parents, same as today. A "Single" group shows `1/1` completed. The mode badge is a small pill in `--section-bg` color (same for both types; the label itself says it).

### Detail page — uniform skeleton

`/strategy/:sid/backtest/:groupId`:

1. **Header** — group metadata, parent/children chain links.
2. **Rationale banner** — rendered only if `parentGroupId` is non-null (unchanged from sweep).
3. **"Next step" card** — dispatches by mode:
   - `mode === "single"`: `VerdictCard` driven by `buildVerdict` against the single run's trades (existing component, unchanged).
   - `mode === "set"`: `RefineCard` driven by `buildSweepSuggestion` against the grid (existing component, unchanged).
4. **Progress grid** — only while status ∈ {queued, running}. Grid shape depends on axis count (existing component, unchanged).
5. **Stats card** — for Single, shows the existing `BacktestStats` widget (final_equity, sharpe, max_dd, win_rate, profit_factor, trade_count) for that one run. For Set, shows the **best** run's stats with a note "(best of N)".
6. **Tabs** — Table (always), Heatmap (enabled when axis count = 2 AND mode = set), Scatter (enabled when mode = set).
   - **Table**: always-present runs table. For Single mode, it's a 1-row table. For Set, N rows sorted with Pareto front tinted `--positive`. Each row is clickable → per-run drill-in.
7. **Per-run drill-in** at `.../run/:runId` — the existing verdict-first widget grid page (equity curve with drawdown, exit-reason, side+baseline, CVD scatter, trades table). Unchanged. Breadcrumb in the header routes back to the group.

### Components renamed

| Old | New |
|---|---|
| `SweepForm` | `BacktestGroupForm` (merged with `BacktestForm` behaviors) |
| `SweepHistoryList` | `BacktestGroupList` |
| `SweepProgressGrid` | `BacktestGroupProgressGrid` |
| `SweepTable` | `BacktestRunsTable` (always-rendered, handles 1..N rows) |
| `SweepHeatmap` | `BacktestGroupHeatmap` |
| `SweepScatter` | `BacktestGroupScatter` |
| `SweepRefineCard` | `BacktestGroupRefineCard` |
| `sweep-runner.ts` | `backtest-runner.ts` |
| `sweep-strategies.ts` | `backtest-strategies.ts` |
| `build-sweep-suggestion.ts` | `build-sweep-suggestion.ts` (file name stays — it's the SWEEP suggestion engine; it only runs for multi-run groups) |

`BacktestForm` is deleted; its single-value numeric inputs become the Single-mode sub-layout inside `BacktestGroupForm`.

### Retired files

- `apps/folio/src/components/strategy/BacktestForm.tsx` — replaced.
- `apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx` (old) — replaced by the new group-list + launcher version.
- `apps/folio/src/app/strategy/[strategyId]/sweep/*` — all deleted; routes move under `/backtest/*`.
- `apps/folio/src/app/api/strategy/sweep/*` — all deleted; routes move under `/api/strategy/backtest-group/*`.

### Kept unchanged

- `strategy-api`: no changes.
- `apps/folio/src/app/api/strategy/backtest/route.ts` (individual run submit): no changes. Already accepts `sweepId` (to be renamed to `groupId` in a field rename).
- `apps/folio/src/lib/build-verdict.ts` + `build-sweep-suggestion.ts`: no changes (just dispatched from the Next-step card by mode).
- `apps/folio/src/components/strategy/backtest/*`: all per-run widget components (VerdictCard, EquityCurveCard, ExitReasonCard, etc) stay and continue to power the per-run drill-in page.

## Migration

Single Prisma migration `backtest_group_rename_and_backfill`:

1. `ALTER TABLE "BacktestSweep" RENAME TO "BacktestGroup"`.
2. `ALTER TABLE "BacktestRun" RENAME COLUMN "sweepId" TO "groupId"`.
3. Rename FK constraints and indexes to match the new names.
4. Add a new non-nullable `mode` column on `BacktestGroup` with default `'set'` for existing rows.
5. For every existing `BacktestRun` WHERE `groupId IS NULL`:
   - Construct `axes = { param: [value], ... }` from the run's `params` JSON, falling back to `{}` if `params` is null.
   - Insert a new `BacktestGroup` with: same `userId`, `symbol`, `startTime`, `endTime`, `strategyKey`, `startingCapital`; `mode='single'`; `status='done'` (these are historical runs); `totalCount=1`; `completedCount=1`; `completedAt = run.createdAt`; `label = 'Legacy single run'`.
   - Set `run.groupId` to the new group's id.
6. Make `BacktestRun.groupId` NOT NULL after backfill (safety; all runs belong to a group post-migration).

Rollback policy: migration is one-way. If it fails mid-run, we have a dev database only — restore from a manual `pg_dump` taken before the migration.

## Testing

- **Prisma migration smoke** — run migration against a dev DB seeded with a mix of legacy single runs (`sweepId=NULL`) and sweep children (`sweepId` set), confirm all rows end up with a valid `groupId` and single-run parents are created correctly.
- **Unit test: `axesFromParams`** — given `{ divergence_lookback: 8, max_holding_bars: 30 }` returns `{ divergence_lookback: [8], max_holding_bars: [30] }`. Used by migration backfill and by Single-mode form submit. Three cases: normal, missing-param, empty-params.
- **Unit test: `parseAxisValues`** — covers each DSL form:
  - Literal: `"5, 10, 15"`, `"5 10 15"`, `"  5,10 , 15 "` → `[5, 10, 15]`.
  - Linear shorthand: `"5 step 5 count 3"` and `"5 step 5 3"` → `[5, 10, 15]`.
  - Range: `"5..15 step 5"` → `[5, 10, 15]`; `"5..8"` (implicit step 1) → `[5, 6, 7, 8]`.
  - Geometric: `"5 x 3 count 5"` → `[5, 15, 45, 135, 405]`.
  - Dedup + sort: `"10, 5, 10"` → `[5, 10]`.
  - Cap: `"1..100"` (implicit step 1 = 100 values) rejects or truncates to 8 with a warning.
  - Invalid: `"abc"`, `"5 step foo"`, `"5 step 0 count 3"` all fail.
- **Existing tests** — `sweep-runner.test.ts` renames to `backtest-runner.test.ts`; `build-sweep-suggestion.test.ts` stays; `build-verdict.test.ts` stays. All continue passing with the API-rename changes.
- **E2E browser walkthrough**: submit Single → see verdict card + 1-row table; refine the Single into a Set (re-run with suggestion becomes "launch a Set sweep" — covered by the existing refine path with count>1 values).

## Rollout

Single branch, single PR. Strictly additive + rename — no feature flag. Old `/sweep/*` URLs 307 to the new paths; legacy dev bookmarks keep working for one version.

## Open questions

- **Does the Single-mode form preserve the "Re-run with suggestion" URL prefill currently implemented on `BacktestForm`?** Yes — the new form reads `useSearchParams()` the same way, just scoped to Single-mode field parsing. Decision: carry the prefill forward during migration; a verdict card's Re-run button still lands you in a pre-filled Single-mode form.
- **What about groups of 1 that the user manually creates via Single mode — do they get a Verdict card?** Yes. That's the point of the unified detail page.
- **Per-run drill-in from a Single-mode group is just the same single run's detail — is it weird to have two views (group's summary + per-run widget grid) for essentially the same data?** Slightly redundant but honest: the group page is an overview, the per-run page is the deep dive. If the redundancy becomes annoying, we can make the per-run drill-in expand inline on the group page. Skip for now.
