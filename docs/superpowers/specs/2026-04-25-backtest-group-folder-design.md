# Backtest Group as Persistent Folder — Design

**Status:** Approved (2026-04-25). Supersedes the single-launch group model shipped earlier the same day.

**Goal:** Turn `BacktestGroup` into a long-lived research folder. Multiple separate launches accumulate inside a group over time, and the group aggregates runs across all of them — so "what's the best parameter set I've found for divergence_v1 on BTCUSDT 2025" stays a coherent question across sessions.

**Non-goals:**
- Cross-strategy or cross-dataset comparisons inside a single group. Different strategy or different data → different group.
- Editing a launch after it runs. Launches are immutable once submitted (status transitions only).
- Renaming or merging groups. Out of scope for first cut.
- Deleting individual runs. Delete the launch (cascades to its runs) or the group (cascades everything).

---

## Architecture

Three levels: **Group → Launch → Run**.

- A **Group** is a folder. It locks the *context* (strategy, dataset) so its launches are comparable.
- A **Launch** is one batch submission — a single click of "Launch". 1 cell (single mode) or N cells (set mode).
- A **Run** is one parameter combination's execution. Identical to today.

The current `BacktestGroup` table (just shipped this morning) maps directly onto the new `BacktestLaunch`. We rename it and add a new `BacktestGroup` table on top.

---

## Data model

### `BacktestGroup` (NEW — the folder)

| field | type | notes |
|---|---|---|
| id | String @id @default(cuid()) | |
| name | String | required — user-supplied folder name |
| description | String? | optional research notes |
| userId | String | owner FK |
| strategyId | String | string slug (e.g. `divergence_v1`) — locked at create time |
| datasetId | String? | FK → Dataset, ON DELETE SET NULL. Locked at create time. NULL means "ad-hoc data" (custom symbol+window, not tied to a Dataset row). |
| symbol | String | mirror of dataset.symbol when datasetId is set; explicit otherwise. Locked. |
| createdAt | DateTime @default(now()) | |
| updatedAt | DateTime @updatedAt | bumps on each new launch — used for "last activity" sort |
| @@index([userId, createdAt]) | | listing |
| @@index([datasetId]) | | for DatasetUsage |

### `BacktestLaunch` (renamed from current `BacktestGroup`)

| field | type | notes |
|---|---|---|
| id | String @id @default(cuid()) | |
| groupId | String | FK → BacktestGroup, ON DELETE CASCADE |
| mode | String | `'single' \| 'set'` |
| label | String? | optional per-launch tag |
| status | String | `'pending' \| 'running' \| 'done' \| 'error'` |
| axes | Json | per-axis value lists |
| totalCount | Int | |
| completedCount | Int | |
| startingCapital | String | per-launch — capital can vary |
| start | DateTime | window start |
| end | DateTime | window end |
| parentLaunchId | String? | refine chain (was `parentSweepId` → `parentGroupId`) — points to *sibling* launch in the same group |
| rationale | String? | refine reason |
| createdAt | DateTime @default(now()) | |
| @@index([groupId, createdAt]) | | listing within group |
| @@index([parentLaunchId]) | | refine chain |

### `BacktestRun`

Unchanged shape; one rename:
- `groupId` → `launchId` (FK → BacktestLaunch, ON DELETE CASCADE)

---

## Routes

```
/strategy/:s/backtest                                    list of groups + "+ New group" button
/strategy/:s/backtest/[groupId]                          group detail (consolidated)
/strategy/:s/backtest/[groupId]/launch/[launchId]        launch detail (today's group page)
/strategy/:s/backtest/[groupId]/launch/[launchId]/run/[runId]   per-run drill-in
```

API mirrors the URL shape:

```
GET  /api/strategy/backtest-group                        list groups
POST /api/strategy/backtest-group                        create empty group (name + strategyId + datasetId|symbol)
GET  /api/strategy/backtest-group/[id]                   group detail with launches[] and consolidated runs
PATCH /api/strategy/backtest-group/[id]                  rename / edit description
DELETE /api/strategy/backtest-group/[id]                 cascade-delete

POST /api/strategy/backtest-group/[id]/launch            create + enumerate a launch inside this group
GET  /api/strategy/backtest-group/[id]/launch/[lid]      launch detail (today's GET /api/strategy/backtest-group/[id])
PATCH /api/strategy/backtest-group/[id]/launch/[lid]     status updates
POST /api/strategy/backtest-group/[id]/launch/[lid]/refine    spawn sibling refined launch in same group

POST /api/strategy/backtest                              still the per-cell executor; body now carries launchId (groupId is implied transitively)
```

The old `POST /api/strategy/backtest-group` (which today creates group+runs in one shot) becomes "create empty group". The "create launch" endpoint is what does the cell enumeration.

---

## UX per page

### `/backtest` — group list

Header: "Backtest groups". `+ New group` button on the right.

Each row: `name · strategy · dataset (or "ad-hoc") · N launches · last activity`. Click → group detail.

`+ New group` opens a small modal:
- **Name** (required)
- **Description** (optional)
- **Strategy** (dropdown of registered strategies)
- **Dataset picker** (the existing `DatasetPicker` from D3, with the Custom escape hatch — chooses dataset *or* symbol+window, except in this case the window isn't part of group identity, just the symbol)
- Submit → POST → redirect to the new group's detail page (no launches yet → empty state)

### `/backtest/[groupId]` — group detail (consolidated)

Header: name + description, "edit" pencil. Below: locked context strip: `Strategy: divergence_v1 · Dataset: 30 days BTCUSDT (or "Ad-hoc BTCUSDT")`.

Tabs:
1. **Launches** (default) — table of launches in this group, descending by createdAt: `mode · cells · status · window · capital · created`. Click → launch detail. Each row shows a small inline progress (e.g. `12/16 done`) for in-flight launches.
2. **All runs** — flat aggregate table across every run in every launch of this group. Columns: `params · launch (chip) · final equity · sharpe · win rate · trade count · profit factor`. Sortable. Click any row → per-run drill-in.
3. **Charts** — group-level Scatter (every run as a point, with launch-color encoding); Heatmap *only* if every launch in the group sweeps the same 2-axis set, otherwise hidden with the message "Heatmap requires all launches to sweep the same 2 axes" — punt on the more general case.
4. **Refine suggestion** — runs `buildSweepSuggestion` over **all** runs in the group, not just one launch. Shows a recommended next-launch params with a `Launch this refinement` button.

`+ New launch` button (sticky at bottom or in header). Opens the launcher form (`BacktestGroupForm` — to be renamed `BacktestLaunchForm`), with strategy/dataset/symbol *disabled and pre-filled* from the group. Editable: window (start/end), starting capital, mode toggle, axes, label.

Empty state: "No launches yet. Click + New launch to get started."

### `/backtest/[groupId]/launch/[launchId]` — launch detail

Identical to today's group detail. Verdict card for `mode === 'single' && runs.length === 1`. Refine card for `mode === 'set'`. Progress grid + Heatmap (if 2 axes) + Scatter (if ≥2 axes — wait, actually Scatter works on metrics not axes; let it always show). Runs table with drill-in links pointing to the new run path.

### `/backtest/[groupId]/launch/[launchId]/run/[runId]` — per-run drill-in

Same widget grid as today's `/backtest/[groupId]/run/[runId]` from E2.

---

## Consolidated views (the "by id" requirement)

The group page is the consolidation point. Specifically:

- **All runs tab** — single SQL query: `SELECT runs WHERE launch.groupId = :id ORDER BY createdAt DESC`. Server side, no per-launch round-trip.
- **Group-level Scatter** — every run plotted; color or shape encodes launch. Lets you eyeball whether one launch is a clear winner over another, or whether the parameter frontier shifts between launches.
- **Group-level Refine** — `buildSweepSuggestion` operates on the union of all runs in the group, so it sees the full historical surface. The suggested next launch is informed by *everything you've tried in this group*, not just the most recent launch.
- **Best-so-far** — header strip on the group page surfaces the run with the highest sharpe (or any agreed metric — sharpe is the default per the existing verdict logic). One-line summary: `Best: sharpe 1.42, run 9b3f, divergence_lookback=8 max_holding_bars=30 (launch "first sweep")`. Clickable.

---

## Migration

Single Prisma migration. Hand-curated SQL for the rename + backfill, similar to A1 from this morning.

1. **Rename table:** `ALTER TABLE "BacktestGroup" RENAME TO "BacktestLaunch"`. Rename FKs/indexes accordingly. Rename `BacktestRun.groupId` → `launchId`. Rename `BacktestLaunch.parentGroupId` → `parentLaunchId`.
2. **Create new `BacktestGroup` table** with the folder schema.
3. **Backfill — synthesize one Group per orphan Launch:**
   ```sql
   INSERT INTO "BacktestGroup" (id, name, userId, strategyId, datasetId, symbol, createdAt, updatedAt)
   SELECT 'g_' || l.id,
          COALESCE(l.label, 'Group ' || substr(l.id, 1, 8)),
          l."userId",
          l.strategy,
          l."datasetId",
          l.symbol,
          l."createdAt",
          l."createdAt"
   FROM "BacktestLaunch" l
   WHERE l."groupId" IS NULL;

   UPDATE "BacktestLaunch" l
   SET "groupId" = 'g_' || l.id
   WHERE l."groupId" IS NULL;
   ```
4. **`SET NOT NULL`** on `BacktestLaunch.groupId` after backfill.
5. The `mode`/`status`/`axes`/`totalCount`/`completedCount`/`start`/`end`/`startingCapital` columns *stay* on `BacktestLaunch` — no data movement needed.

Each existing single-mode launch (the legacy single-backtest rows that A1 already wrapped in 1-cell groups) gets its own folder with the launch's label as folder name. User can rename or merge later (out of scope here).

---

## Refine policy

- Refine card on a launch detail spawns a **sibling launch** in the *same group*. `parentLaunchId` chains them.
- The refine endpoint becomes: `POST /api/strategy/backtest-group/:id/launch/:lid/refine` → creates a new launch under the same group, copies strategy+dataset+symbol from the group (already locked), copies window from the parent launch, takes axes from the suggestion.
- Group-level Refine suggestion (Charts tab) does the same thing but fed by ALL runs in the group, with no `parentLaunchId` (or with `parentLaunchId = most-recent-launch.id`, TBD — pick whichever is easier; users probably don't care).

---

## Out-of-scope, parked for a follow-up

- Cross-group comparison (e.g. "show me divergence_v1 vs ema_cross side by side"). Would need a cross-group dashboard.
- Group archival / status (active vs done). For now every group is just "active".
- Run tagging / starring. Useful but not yet.
- Group-level sharing / export.

---

## Risk + cost

- **18 commits worth of work just landed today**, redoing screen layout for the third time. The data model rename of `BacktestGroup → BacktestLaunch` is straightforward (single migration), but the UI churn is real: every `BacktestGroup*` component file becomes `BacktestLaunch*`, every URL changes shape. Estimate ~12-15 tasks, similar to this morning's plan.
- **The DSL parser, DatasetPicker, history list, charts, runs table, and per-run drill-in all stay** — only the *outer wrapper* (page routes + form orchestration + history list + group-level aggregation) is new.
- **No data loss** — every existing run keeps its place, just under a new parent shape.
