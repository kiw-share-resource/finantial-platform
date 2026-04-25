# Backtest Group Consolidation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fold the existing single-run Backtest flow and the N-axis Sweep flow into one **Backtest Group** concept. One launcher form (Single/Set toggle), one history list, one detail page (verdict for N=1, refine for N>1), and per-run drill-in for the existing widget grid. Window picker is a Dataset dropdown (not a hardcoded preset registry).

**Architecture:** Rename `BacktestSweep` → `BacktestGroup` and `BacktestRun.sweepId` → `groupId`. Backfill orphan single runs (sweepId=NULL) into 1-cell groups. Rename API namespace `/api/strategy/sweep/*` → `/api/strategy/backtest-group/*`. Rename frontend `Sweep*` components/libs → `BacktestGroup*`. Rewrite the launcher form with a Single/Set toggle + a forgiving DSL parser (literal lists, step/count, range, geometric). Replace the planned hardcoded Window registry with a `<DatasetPicker>` reading from `GET /api/datasets`. Add `BacktestGroup.datasetId` FK; populate `DatasetUsage` from it.

**Tech Stack:** Next.js 16 App Router · Prisma · PostgreSQL · echarts-for-react v6 · @dnd-kit · vitest · Muji theme tokens.

**Spec:** `docs/superpowers/specs/2026-04-25-backtest-group-consolidation-design.md` (commits `94004df`, `a217dfd`, `f2e9346`).

**Pre-flight assumptions (current state):**
- folio dev :3001, strategy-api :8001 (with `RETENTION_TRADE_DAYS=99999`), Postgres :5434, MinIO :9002.
- Dataset feature has shipped (`/api/datasets/*`, model `Dataset`, components under `apps/folio/src/components/admin/datasets/`).
- 6 seed datasets exist in DB (`seed_btc_full`, `seed_btc_2025q3`, `seed_btc_2025q4`, `seed_btc_2026q1`, `seed_btc_30d`, `seed_btc_7d`).
- 3-year BTCUSDT ingest is RUNNING in the background (bg task `bvwffqmmz`, monitor `b7mjwomcw`). Touching strategy-api WILL interrupt the ingest — this plan touches only folio + Prisma + Postgres, none of which affect the ingest.
- Branch `main` (user preference, no worktree).
- Uncommitted working-tree files that MUST stay unstaged: `apps/folio/next.config.ts`, `apps/folio/src/app/layout.tsx`, `apps/folio/src/middleware.ts`, `apps/folio/public/theme-init.js`.

---

## File Map

**Database**
- Modify: `packages/db/prisma/schema.prisma` (rename + new columns + Dataset FK).
- New migration: `packages/db/prisma/migrations/<ts>_backtest_group_rename_and_backfill/`.

**Folio API**
- Move: `apps/folio/src/app/api/strategy/sweep/*` → `apps/folio/src/app/api/strategy/backtest-group/*` (all 3 route files). Internal renames sweep→group, sweepId→groupId.
- Modify: `apps/folio/src/app/api/strategy/backtest/route.ts` — accept `groupId` (rename from `sweepId`), keep backward-compat alias for one cycle.
- Modify: `apps/folio/src/shared/auth/middleware.ts` — append `/api/strategy/backtest-group` to `PUBLIC_PATHS` (path-prefix match should already cover it via `/api/strategy`, but verify).

**Folio libs**
- Move + rename: `apps/folio/src/lib/sweep-runner.ts` → `apps/folio/src/lib/backtest-runner.ts`; tests at `apps/folio/tests/lib/backtest-runner.test.ts`.
- Move + rename: `apps/folio/src/lib/sweep-strategies.ts` → `apps/folio/src/lib/backtest-strategies.ts`.
- Stay as-is: `apps/folio/src/lib/build-sweep-suggestion.ts` — name reflects multi-run suggestion logic; only invoked when N>1.
- Create: `apps/folio/src/lib/parse-axis-values.ts` — DSL parser (literal lists, step/count, range, geometric) + tests.

**Folio components**
- Move + rename: `apps/folio/src/components/strategy/sweep/*` → `apps/folio/src/components/strategy/backtest-group/*`:
  - `SweepProgressGrid` → `BacktestGroupProgressGrid`
  - `SweepTable` → `BacktestRunsTable` (always-rendered for 1..N runs; Pareto only when N>1)
  - `SweepHeatmap` → `BacktestGroupHeatmap`
  - `SweepScatter` → `BacktestGroupScatter`
  - `SweepRefineCard` → `BacktestGroupRefineCard`
  - `SweepHistoryList` → `BacktestGroupHistoryList` (add `mode` badge column)
  - `SweepForm` → REWRITTEN as `BacktestGroupForm` with Single/Set toggle + DSL parser + Dataset picker
- Create: `apps/folio/src/components/strategy/backtest-group/DatasetPicker.tsx` — dropdown reading `GET /api/datasets`.

**Folio pages**
- Rewrite: `apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx` — list of GROUPS + launcher (was list of single runs).
- Move + rewrite: `apps/folio/src/app/strategy/[strategyId]/sweep/[id]/page.tsx` → `apps/folio/src/app/strategy/[strategyId]/backtest/[groupId]/page.tsx`. Rename param + branch on group.runs.length: N=1 → verdict card; N>1 → refine card. Always show runs table (1 row when single).
- Move: existing `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx` → `apps/folio/src/app/strategy/[strategyId]/backtest/[groupId]/run/[runId]/page.tsx`. The "verdict-first widget grid" moves under the group's drill-in.
- Delete: `apps/folio/src/app/strategy/[strategyId]/sweep/page.tsx` (subsumed by the rewritten /backtest list).
- Delete: `apps/folio/src/app/strategy/[strategyId]/sweep/[id]/page.tsx` (moved to /backtest/[groupId]).
- Modify: `apps/folio/next.config.ts` — add `/strategy/:s/sweep` and `/strategy/:s/sweep/:id` redirects to the new URLs.

**Folio nav + Dataset usage**
- Modify: `apps/folio/src/components/strategy/StrategySidebar.tsx` — remove "Sweep" entry.
- Rewrite: `apps/folio/src/components/admin/datasets/DatasetUsage.tsx` — fetch and display backtest groups whose `datasetId === <currentDatasetId>`.

---

## Phase A — Schema rename + backfill

### Task A1: Prisma migration — `BacktestSweep` → `BacktestGroup`, `sweepId` → `groupId`, `mode` column, `datasetId` FK, backfill orphans

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Create: `packages/db/prisma/migrations/<ts>_backtest_group_rename_and_backfill/migration.sql`

- [ ] **Step 1: Edit schema.prisma**

Find the `BacktestSweep` model and the `BacktestRun.sweepId` field. Make these edits:

Rename `model BacktestSweep` → `model BacktestGroup`. Inside, rename `parentSweepId` → `parentGroupId`. Update the `@relation("SweepChain", ...)` → `@relation("GroupChain", ...)`. Add a `mode String` field (no default — backfill SQL sets it). Add a `datasetId String?` field with `dataset Dataset? @relation(fields: [datasetId], references: [id], onDelete: SetNull)`. The block becomes:

```prisma
model BacktestGroup {
  id              String    @id @default(cuid())
  userId          String
  label           String?
  symbol          String
  startTime       DateTime
  endTime         DateTime
  strategyKey     String
  startingCapital Decimal
  axes            Json
  status          String
  completedCount  Int       @default(0)
  totalCount      Int
  parentGroupId   String?
  rationale       String?
  mode            String
  datasetId       String?
  createdAt       DateTime  @default(now())
  completedAt     DateTime?

  user            User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  runs            BacktestRun[]
  parent          BacktestGroup?   @relation("GroupChain", fields: [parentGroupId], references: [id])
  children        BacktestGroup[]  @relation("GroupChain")
  dataset         Dataset?         @relation(fields: [datasetId], references: [id], onDelete: SetNull)

  @@index([userId, createdAt])
  @@index([parentGroupId])
  @@index([datasetId])
}
```

In the `BacktestRun` model: rename `sweepId String?` → `groupId String?`. Update the relation line `sweep BacktestSweep? @relation(fields: [sweepId], ...)` → `group BacktestGroup? @relation(fields: [groupId], ...)`. Update `@@index([sweepId])` → `@@index([groupId])`.

In the `User` model: rename `backtestSweeps BacktestSweep[]` → `backtestGroups BacktestGroup[]`.

In the `Dataset` model: add `backtestGroups BacktestGroup[]` to the relation list.

- [ ] **Step 2: Generate the migration**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/packages/db
pnpm prisma migrate dev --name backtest_group_rename_and_backfill --schema=prisma/schema.prisma --create-only
```

Note `--create-only`: Prisma will generate the migration file but NOT apply it. We need to inspect and augment it with custom backfill SQL before applying.

If Prisma fails with "drift" or asks to reset the DB: STOP. Report BLOCKED.

- [ ] **Step 3: Inspect + augment the generated SQL**

Open the new `<ts>_backtest_group_rename_and_backfill/migration.sql`. Prisma will likely emit a destructive sequence (DROP TABLE BacktestSweep + CREATE TABLE BacktestGroup), which would lose all existing sweep rows. Replace the whole file with this hand-curated migration:

```sql
-- 1. Rename the table and indexes
ALTER TABLE "BacktestSweep" RENAME TO "BacktestGroup";
ALTER INDEX "BacktestSweep_pkey" RENAME TO "BacktestGroup_pkey";
ALTER INDEX "BacktestSweep_userId_createdAt_idx" RENAME TO "BacktestGroup_userId_createdAt_idx";

-- 2. Rename FK columns + constraint
ALTER TABLE "BacktestGroup" RENAME COLUMN "parentSweepId" TO "parentGroupId";
ALTER TABLE "BacktestGroup" RENAME CONSTRAINT "BacktestSweep_userId_fkey" TO "BacktestGroup_userId_fkey";
ALTER TABLE "BacktestGroup" RENAME CONSTRAINT "BacktestSweep_parentSweepId_fkey" TO "BacktestGroup_parentGroupId_fkey";

-- 3. Add new index for parent lookups
CREATE INDEX "BacktestGroup_parentGroupId_idx" ON "BacktestGroup"("parentGroupId");

-- 4. Add nullable columns: mode (filled by backfill), datasetId (FK)
ALTER TABLE "BacktestGroup" ADD COLUMN "mode" TEXT;
ALTER TABLE "BacktestGroup" ADD COLUMN "datasetId" TEXT;
ALTER TABLE "BacktestGroup" ADD CONSTRAINT "BacktestGroup_datasetId_fkey"
  FOREIGN KEY ("datasetId") REFERENCES "Dataset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "BacktestGroup_datasetId_idx" ON "BacktestGroup"("datasetId");

-- 5. Pre-existing groups are sweeps → mode='set'
UPDATE "BacktestGroup" SET "mode" = 'set' WHERE "mode" IS NULL;

-- 6. Rename BacktestRun column + index + FK constraint
ALTER TABLE "BacktestRun" RENAME COLUMN "sweepId" TO "groupId";
ALTER INDEX "BacktestRun_sweepId_idx" RENAME TO "BacktestRun_groupId_idx";
ALTER TABLE "BacktestRun" RENAME CONSTRAINT "BacktestRun_sweepId_fkey" TO "BacktestRun_groupId_fkey";

-- 7. Backfill: for each BacktestRun where groupId IS NULL, create a 1-cell BacktestGroup and link.
-- Each new group inherits the run's symbol/window/strategy/capital. axes is reconstructed from
-- params JSON (keys present in params become single-value lists, e.g. {"divergence_lookback":[8]}).
INSERT INTO "BacktestGroup"
  ("id", "userId", "label", "symbol", "startTime", "endTime", "strategyKey",
   "startingCapital", "axes", "status", "completedCount", "totalCount",
   "mode", "createdAt", "completedAt")
SELECT
  'bg_' || r."id",
  r."userId",
  'Legacy single run',
  r."symbol",
  r."startTime",
  r."endTime",
  r."strategyKey",
  r."startingCapital",
  COALESCE(
    (SELECT jsonb_object_agg(k, jsonb_build_array(v))
     FROM jsonb_each(r."params") AS x(k, v)
     WHERE jsonb_typeof(v) = 'number'),
    '{}'::jsonb
  ),
  'done',
  1,
  1,
  'single',
  r."createdAt",
  COALESCE(r."completedAt", r."createdAt")
FROM "BacktestRun" r
WHERE r."groupId" IS NULL;

UPDATE "BacktestRun" r
SET "groupId" = 'bg_' || r."id"
WHERE r."groupId" IS NULL;

-- 8. Make mode NOT NULL now that all rows have it
ALTER TABLE "BacktestGroup" ALTER COLUMN "mode" SET NOT NULL;
```

- [ ] **Step 4: Apply the migration**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/packages/db
pnpm prisma migrate dev --schema=prisma/schema.prisma
```

Expected: applies the hand-edited SQL.

- [ ] **Step 5: Verify**

```bash
docker exec folio-postgres psql -U folio -d folio -c '\d "BacktestGroup"' | head -30
docker exec folio-postgres psql -U folio -d folio -c 'SELECT mode, COUNT(*) FROM "BacktestGroup" GROUP BY mode;'
docker exec folio-postgres psql -U folio -d folio -c 'SELECT COUNT(*) AS orphan_runs FROM "BacktestRun" WHERE "groupId" IS NULL;'
```

Expected:
- BacktestGroup table exists with `parentGroupId`, `mode`, `datasetId` columns + 3 indexes + 4 FK constraints.
- mode counts: existing pre-rename groups have `set`; legacy single-runs have `single`.
- `orphan_runs` = 0.

- [ ] **Step 6: Regenerate Prisma client + restart folio dev**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/packages/db && pnpm prisma generate
pkill -f "next dev" 2>&1 || true
pkill -f "next-server" 2>&1 || true
sleep 3
cd /home/cldsv01/Documents/github_repo/financial-platform && nohup pnpm dev > /tmp/folio-dev-consolidation.log 2>&1 &
disown
sleep 12
curl -sS -o /dev/null -w "HTTP %{http_code}\n" http://localhost:3001/
```

Expected: HTTP 307. Note that strategy-api stays untouched — the 3-year ingest keeps running.

- [ ] **Step 7: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add packages/db/prisma/schema.prisma packages/db/prisma/migrations/
git commit -m "feat(db): rename BacktestSweep → BacktestGroup, add mode + datasetId, backfill orphan runs"
```

---

## Phase B — API renames

### Task B1: Move `/api/strategy/sweep/route.ts` → `/api/strategy/backtest-group/route.ts`, rename internals

**Files:**
- Move: `apps/folio/src/app/api/strategy/sweep/route.ts` → `apps/folio/src/app/api/strategy/backtest-group/route.ts`
- Side effect: the old `/api/strategy/sweep/route.ts` no longer exists; old URL will 404 until the redirect lands in Phase E.

- [ ] **Step 1: git mv the file**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
mkdir -p apps/folio/src/app/api/strategy/backtest-group
git mv apps/folio/src/app/api/strategy/sweep/route.ts apps/folio/src/app/api/strategy/backtest-group/route.ts
```

- [ ] **Step 2: Edit the moved file**

Open the file. Apply these find-and-replace operations (whole-token, case-sensitive):

- `db.backtestSweep` → `db.backtestGroup` (every occurrence)
- `parentSweepId` → `parentGroupId` (every occurrence)
- `BacktestSweep` → `BacktestGroup` (in any types/casts/comments)

In the POST handler, add **mode validation + coercion**. Insert this block right after the cells-cap check (after `if (cells.length > MAX_CELLS) ...` and before `const sweep = await db.backtestSweep.create(...)`):

```ts
  // Mode invariant: single ⇔ every axis count=1; coerce 'set' to 'single' if it qualifies.
  const allAxesSingleValued = axisNames.every((n) => body.axes[n].length === 1);
  let mode: "single" | "set" = (body as unknown as { mode?: "single" | "set" }).mode ?? "set";
  if (mode === "single" && !allAxesSingleValued) {
    return NextResponse.json({ error: "single mode requires every axis count=1" }, { status: 400 });
  }
  if (mode === "set" && allAxesSingleValued) mode = "single";
```

In the `db.backtestGroup.create({ data: { ... } })` payload, add:

```ts
      mode,
      datasetId: (body as unknown as { datasetId?: string }).datasetId ?? null,
```

In the GET handler list comprehension, change every reference from `parent_sweep_id` → `parent_group_id` and add `mode: g.mode` and `dataset_id: g.datasetId` to the response shape.

- [ ] **Step 3: Type-check + smoke**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "api/strategy/backtest-group|api/strategy/sweep" | head
curl -sS -o /tmp/b1.json -w "POST: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest-group -H 'content-type: application/json' -d '{}'
curl -sS -o /tmp/b1g.json -w "GET:  HTTP %{http_code}\n" http://localhost:3001/api/strategy/backtest-group
cat /tmp/b1.json /tmp/b1g.json
```

Expect: tsc empty (the OLD `sweep` path being deleted is fine — the Prisma rename means its compiled output no longer exists). Both routes return HTTP 401 (`/api/strategy/*` is in PUBLIC_PATHS, so route handler runs and returns 401).

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/api/strategy/sweep/ apps/folio/src/app/api/strategy/backtest-group/
git commit -m "feat(folio): /api/strategy/backtest-group — POST + GET (renamed from /sweep) + mode + datasetId"
```

---

### Task B2: Move `[id]/route.ts` (GET + PUT/PATCH/DELETE)

**Files:**
- Move: `apps/folio/src/app/api/strategy/sweep/[id]/route.ts` → `apps/folio/src/app/api/strategy/backtest-group/[id]/route.ts`

- [ ] **Step 1: git mv**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
mkdir -p apps/folio/src/app/api/strategy/backtest-group/\[id\]
git mv apps/folio/src/app/api/strategy/sweep/\[id\]/route.ts apps/folio/src/app/api/strategy/backtest-group/\[id\]/route.ts
```

- [ ] **Step 2: Edit the moved file**

Apply find-and-replace:
- `db.backtestSweep` → `db.backtestGroup`
- `parentSweepId` → `parentGroupId`
- `parent_sweep_id` → `parent_group_id`
- `BacktestSweep` → `BacktestGroup`

In the GET handler's response shape, add `mode: sweep.mode` (rename the local var `sweep` → `group` while you're there, but it's optional cosmetics), and `dataset_id: sweep.datasetId`.

- [ ] **Step 3: Smoke + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "backtest-group/\[id\]/route" | head
for M in GET PATCH DELETE PUT; do curl -sS -o /dev/null -w "$M: HTTP %{http_code}\n" -X "$M" http://localhost:3001/api/strategy/backtest-group/nonexistent -H 'content-type: application/json' -d '{}'; done
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/api/strategy/sweep/\[id\]/ apps/folio/src/app/api/strategy/backtest-group/\[id\]/
git commit -m "feat(folio): /api/strategy/backtest-group/[id] — GET + PATCH + (PUT/DELETE if present)"
```

Expect: each method returns 401 (auth gate).

---

### Task B3: Move `[id]/refine/route.ts`

**Files:**
- Move: `apps/folio/src/app/api/strategy/sweep/[id]/refine/route.ts` → `apps/folio/src/app/api/strategy/backtest-group/[id]/refine/route.ts`

- [ ] **Step 1: git mv + edit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
mkdir -p apps/folio/src/app/api/strategy/backtest-group/\[id\]/refine
git mv apps/folio/src/app/api/strategy/sweep/\[id\]/refine/route.ts apps/folio/src/app/api/strategy/backtest-group/\[id\]/refine/route.ts
```

Edit the moved file. Find-and-replace:
- `db.backtestSweep` → `db.backtestGroup`
- `parentSweepId` → `parentGroupId`
- `BacktestSweep` → `BacktestGroup`

In the create payload, add `mode: "set"` (refinements are always sets) and pass through `datasetId` if the parent had one:

```ts
  const child = await db.backtestGroup.create({
    data: {
      // ... existing fields ...
      mode: "set",
      datasetId: parent.datasetId ?? null,
    },
  });
```

(Add `datasetId: true` to the `parent` `select` clause earlier in the function.)

- [ ] **Step 2: Smoke + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "refine/route" | head
curl -sS -o /dev/null -w "POST refine: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest-group/nonexistent/refine -H 'content-type: application/json' -d '{}'
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/api/strategy/sweep/\[id\]/refine/ apps/folio/src/app/api/strategy/backtest-group/\[id\]/refine/
git commit -m "feat(folio): /api/strategy/backtest-group/[id]/refine — child sweep with mode=set + inherited datasetId"
```

Expect: 401.

---

### Task B4: `POST /api/strategy/backtest` accepts `groupId` (rename from `sweepId`)

**Files:**
- Modify: `apps/folio/src/app/api/strategy/backtest/route.ts`

- [ ] **Step 1: Read the file**

The route currently accepts `sweepId?: string` in its body and stamps it on the new `BacktestRun`. Both names need to map to the new `BacktestRun.groupId` column.

- [ ] **Step 2: Edit**

In the `ExecuteRequestBody` (or equivalent input type), rename `sweepId?: string` → `groupId?: string`. In the `db.backtestRun.create({ data: { ... } })` call, change:

```ts
sweepId: body.sweepId ?? null,
```

to:

```ts
groupId: body.groupId ?? body.sweepId ?? null,  // accept both during the transition
```

The `body.sweepId` fallback is a one-cycle backward compat for any in-flight client (e.g. an open browser tab from before the rename). New code uses `groupId` exclusively.

- [ ] **Step 3: Type-check + smoke**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "api/strategy/backtest/route" | head
curl -sS -o /dev/null -w "POST backtest: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest -H 'content-type: application/json' -d '{}'
```

Expect: tsc empty; HTTP 401.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/api/strategy/backtest/route.ts
git commit -m "feat(folio): POST /api/strategy/backtest — sweepId → groupId (with one-cycle alias)"
```

---

## Phase C — Library renames + DSL parser

### Task C1: `parse-axis-values.ts` + tests

**Files:**
- Create: `apps/folio/src/lib/parse-axis-values.ts`
- Create: `apps/folio/tests/lib/parse-axis-values.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/folio/tests/lib/parse-axis-values.test.ts
import { describe, it, expect } from "vitest";
import { parseAxisValues } from "@/lib/parse-axis-values";

describe("parseAxisValues — literal lists", () => {
  it("parses comma-separated", () => {
    expect(parseAxisValues("5, 10, 15")).toEqual({ values: [5, 10, 15] });
  });
  it("parses whitespace-separated", () => {
    expect(parseAxisValues("5 10 15")).toEqual({ values: [5, 10, 15] });
  });
  it("tolerates extra spaces and mixed separators", () => {
    expect(parseAxisValues("  5,10 , 15 ")).toEqual({ values: [5, 10, 15] });
  });
  it("dedupes and sorts ascending", () => {
    expect(parseAxisValues("10, 5, 10")).toEqual({ values: [5, 10] });
  });
});

describe("parseAxisValues — labeled shorthand", () => {
  it("parses 'start step N count M'", () => {
    expect(parseAxisValues("5 step 5 count 3")).toEqual({ values: [5, 10, 15] });
  });
  it("treats trailing number as count when 'count' keyword absent", () => {
    expect(parseAxisValues("5 step 5 3")).toEqual({ values: [5, 10, 15] });
  });
  it("rejects step=0 on linear", () => {
    expect(parseAxisValues("5 step 0 count 3").error).toBeDefined();
  });
});

describe("parseAxisValues — range syntax", () => {
  it("parses 'start..end step N'", () => {
    expect(parseAxisValues("5..15 step 5")).toEqual({ values: [5, 10, 15] });
  });
  it("implicit step 1 expands the integer range", () => {
    expect(parseAxisValues("5..8")).toEqual({ values: [5, 6, 7, 8] });
  });
});

describe("parseAxisValues — geometric", () => {
  it("parses 'start x factor count N'", () => {
    expect(parseAxisValues("5 x 3 count 5")).toEqual({ values: [5, 15, 45, 135, 405] });
  });
  it("rejects factor=1 (no progression)", () => {
    expect(parseAxisValues("5 x 1 count 5").error).toBeDefined();
  });
});

describe("parseAxisValues — caps and errors", () => {
  it("caps a literal list at 8", () => {
    const r = parseAxisValues("1, 2, 3, 4, 5, 6, 7, 8, 9, 10");
    expect(r.values).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r.truncated).toBe(true);
  });
  it("caps a range at 8 and reports", () => {
    const r = parseAxisValues("1..100");
    expect(r.values).toHaveLength(8);
    expect(r.truncated).toBe(true);
  });
  it("rejects all-non-numeric input", () => {
    expect(parseAxisValues("abc").error).toBeDefined();
  });
  it("rejects empty input", () => {
    expect(parseAxisValues("   ").error).toBeDefined();
  });
});
```

- [ ] **Step 2: Run — expect fail**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec vitest run tests/lib/parse-axis-values.test.ts 2>&1 | tail -5
```

Expect: module-not-found.

- [ ] **Step 3: Implement**

```ts
// apps/folio/src/lib/parse-axis-values.ts

export interface ParseResult {
  values?: number[];
  truncated?: boolean;
  error?: string;
}

const MAX_VALUES = 8;

function ok(values: number[], truncated = false): ParseResult {
  if (values.length === 0) return { error: "no values parsed" };
  const unique = Array.from(new Set(values)).sort((a, b) => a - b);
  if (unique.length > MAX_VALUES) {
    return { values: unique.slice(0, MAX_VALUES), truncated: true };
  }
  return { values: unique, truncated };
}

export function parseAxisValues(raw: string): ParseResult {
  const s = raw.trim();
  if (!s) return { error: "empty input" };

  // Range syntax: "start..end [step N]"
  const rangeMatch = s.match(/^(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)(?:\s+step\s+(-?\d+(?:\.\d+)?))?$/i);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    const step = rangeMatch[3] !== undefined ? Number(rangeMatch[3]) : 1;
    if (step === 0) return { error: "step cannot be 0" };
    if ((end - start) * step < 0) return { error: "step direction does not reach end" };
    const out: number[] = [];
    if (step > 0) {
      for (let v = start; v <= end + 1e-9 && out.length < MAX_VALUES + 1; v += step) out.push(v);
    } else {
      for (let v = start; v >= end - 1e-9 && out.length < MAX_VALUES + 1; v += step) out.push(v);
    }
    return ok(out, out.length > MAX_VALUES);
  }

  // Geometric: "start x factor count N"
  const geomMatch = s.match(/^(-?\d+(?:\.\d+)?)\s+(?:x|×)\s+(-?\d+(?:\.\d+)?)\s+count\s+(\d+)$/i);
  if (geomMatch) {
    const start = Number(geomMatch[1]);
    const factor = Number(geomMatch[2]);
    const count = Number(geomMatch[3]);
    if (factor === 1) return { error: "geometric factor cannot be 1" };
    if (count < 1) return { error: "count must be ≥ 1" };
    const out: number[] = [];
    let v = start;
    for (let i = 0; i < Math.min(count, MAX_VALUES); i++) {
      out.push(v);
      v *= factor;
    }
    return ok(out, count > MAX_VALUES);
  }

  // Linear shorthand: "start step N count M" or "start step N M"
  const linearMatch = s.match(/^(-?\d+(?:\.\d+)?)\s+step\s+(-?\d+(?:\.\d+)?)(?:\s+count)?\s+(\d+)$/i);
  if (linearMatch) {
    const start = Number(linearMatch[1]);
    const step = Number(linearMatch[2]);
    const count = Number(linearMatch[3]);
    if (step === 0) return { error: "step cannot be 0" };
    if (count < 1) return { error: "count must be ≥ 1" };
    const out: number[] = [];
    for (let i = 0; i < Math.min(count, MAX_VALUES); i++) out.push(start + step * i);
    return ok(out, count > MAX_VALUES);
  }

  // Literal: comma- and/or whitespace-separated numbers
  const tokens = s.split(/[\s,]+/).filter(Boolean);
  if (tokens.length === 0) return { error: "no values parsed" };
  const nums: number[] = [];
  for (const t of tokens) {
    const n = Number(t);
    if (!Number.isFinite(n)) return { error: `non-numeric token: ${t}` };
    nums.push(n);
  }
  const unique = Array.from(new Set(nums)).sort((a, b) => a - b);
  if (unique.length > MAX_VALUES) {
    return { values: unique.slice(0, MAX_VALUES), truncated: true };
  }
  return { values: unique };
}
```

- [ ] **Step 4: Run, expect pass**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec vitest run tests/lib/parse-axis-values.test.ts 2>&1 | tail -10
```

Expect: 14 passed (or whatever the count comes out to — all green).

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/lib/parse-axis-values.ts apps/folio/tests/lib/parse-axis-values.test.ts
git commit -m "feat(folio): parse-axis-values DSL — literal/step-count/range/geometric"
```

---

### Task C2: Rename `sweep-runner.ts` → `backtest-runner.ts` + tests

**Files:**
- Move: `apps/folio/src/lib/sweep-runner.ts` → `apps/folio/src/lib/backtest-runner.ts`
- Move: `apps/folio/tests/lib/sweep-runner.test.ts` → `apps/folio/tests/lib/backtest-runner.test.ts`

- [ ] **Step 1: git mv both files**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git mv apps/folio/src/lib/sweep-runner.ts apps/folio/src/lib/backtest-runner.ts
git mv apps/folio/tests/lib/sweep-runner.test.ts apps/folio/tests/lib/backtest-runner.test.ts
```

- [ ] **Step 2: Find-and-replace in both files**

In `apps/folio/src/lib/backtest-runner.ts`:
- Rename function `runSweep` → `runBacktestGroup`.
- Rename param `sweepId` → `groupId` everywhere (including in `runCell` body — note the POST body now sends `groupId` per Task B4, with the alias).
- Update the PATCH URL: `/api/strategy/sweep/${sweepId}` → `/api/strategy/backtest-group/${groupId}`.

In `apps/folio/tests/lib/backtest-runner.test.ts`:
- Update imports from `@/lib/sweep-runner` → `@/lib/backtest-runner`.
- Rename `runSweep` → `runBacktestGroup`.
- Update mocked PATCH URL string `"/api/strategy/sweep/sweep1"` → `"/api/strategy/backtest-group/sweep1"`.

- [ ] **Step 3: Run + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec vitest run tests/lib/backtest-runner.test.ts 2>&1 | tail -5
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/lib/sweep-runner.ts apps/folio/src/lib/backtest-runner.ts apps/folio/tests/lib/sweep-runner.test.ts apps/folio/tests/lib/backtest-runner.test.ts
git commit -m "refactor(folio): sweep-runner → backtest-runner (runSweep → runBacktestGroup)"
```

Expect: 3 passed.

---

### Task C3: Rename `sweep-strategies.ts` → `backtest-strategies.ts`

**Files:**
- Move: `apps/folio/src/lib/sweep-strategies.ts` → `apps/folio/src/lib/backtest-strategies.ts`

- [ ] **Step 1: git mv + rename exports**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git mv apps/folio/src/lib/sweep-strategies.ts apps/folio/src/lib/backtest-strategies.ts
```

In the moved file: rename `SWEEP_STRATEGIES` → `BACKTEST_STRATEGIES`. Update doc comments referencing "sweep" to use "backtest group" instead. The shape of `SweepableParam` is fine; rename the interface to `BacktestableParam` if you want to match — but it's not strictly required since the interface is internal. Pick whichever, be consistent.

- [ ] **Step 2: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/lib/sweep-strategies.ts apps/folio/src/lib/backtest-strategies.ts
git commit -m "refactor(folio): sweep-strategies → backtest-strategies (SWEEP_STRATEGIES → BACKTEST_STRATEGIES)"
```

The downstream consumers (BacktestGroupForm in Phase D) will import the new path.

---

## Phase D — Component renames + new launcher form

### Task D1: Bulk-rename plain `Sweep*` components (5 files: ProgressGrid, Heatmap, Scatter, RefineCard, Table)

These five components have minimal logic touching the rename. Bundle them into one task.

**Files:**
- Move all under `apps/folio/src/components/strategy/sweep/` → `apps/folio/src/components/strategy/backtest-group/`:
  - `SweepProgressGrid.tsx` → `BacktestGroupProgressGrid.tsx`
  - `SweepHeatmap.tsx` → `BacktestGroupHeatmap.tsx`
  - `SweepScatter.tsx` → `BacktestGroupScatter.tsx`
  - `SweepRefineCard.tsx` → `BacktestGroupRefineCard.tsx`
  - `SweepTable.tsx` → `BacktestRunsTable.tsx` (note this one renames the concept too — it's now used for 1..N runs)

- [ ] **Step 1: git mv 5 files**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
mkdir -p apps/folio/src/components/strategy/backtest-group
for pair in \
  "SweepProgressGrid.tsx:BacktestGroupProgressGrid.tsx" \
  "SweepHeatmap.tsx:BacktestGroupHeatmap.tsx" \
  "SweepScatter.tsx:BacktestGroupScatter.tsx" \
  "SweepRefineCard.tsx:BacktestGroupRefineCard.tsx" \
  "SweepTable.tsx:BacktestRunsTable.tsx"; do
  old=${pair%%:*}; new=${pair##*:}
  git mv apps/folio/src/components/strategy/sweep/$old apps/folio/src/components/strategy/backtest-group/$new
done
```

- [ ] **Step 2: Find-and-replace identifiers + types**

In each moved file, apply these whole-token find-and-replace operations:
- Component name: `SweepProgressGrid` → `BacktestGroupProgressGrid`, etc. Same for the props interface (`SweepProgressGridProps` → `BacktestGroupProgressGridProps`) and any subtype interfaces.
- For `BacktestRunsTable.tsx`: rename `SweepTable`/`SweepTableProps`/`SweepTableRun` → `BacktestRunsTable`/`BacktestRunsTableProps`/`BacktestRunsTableRun`. Logic unchanged — Pareto highlight only fires when there are ≥ 2 rows, which is already true since a 1-row table has no dominance to compute.

In `BacktestGroupRefineCard.tsx`: imports `SweepSuggestion` from `@/lib/build-sweep-suggestion`. The lib file stays (it's still the multi-run suggestion engine), so the import path is unchanged. Do NOT rename the type.

- [ ] **Step 3: tsc + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "components/strategy/backtest-group|components/strategy/sweep" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/sweep/ apps/folio/src/components/strategy/backtest-group/
git commit -m "refactor(folio): rename Sweep* components → BacktestGroup* (SweepTable → BacktestRunsTable)"
```

Expect: tsc errors WILL exist temporarily because consumers (the sweep pages) still reference old paths. They'll be resolved in Phase E. Confirm errors are ONLY in `app/strategy/[strategyId]/sweep/*` files (the legacy pages we're about to delete).

---

### Task D2: Rename `SweepHistoryList.tsx` → `BacktestGroupHistoryList.tsx` (with `mode` badge)

**Files:**
- Move: `apps/folio/src/components/strategy/sweep/SweepHistoryList.tsx` → `apps/folio/src/components/strategy/backtest-group/BacktestGroupHistoryList.tsx`

- [ ] **Step 1: git mv**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git mv apps/folio/src/components/strategy/sweep/SweepHistoryList.tsx apps/folio/src/components/strategy/backtest-group/BacktestGroupHistoryList.tsx
```

- [ ] **Step 2: Edit**

Rename `SweepHistoryList` → `BacktestGroupHistoryList`, `SweepHistoryListProps` → `BacktestGroupHistoryListProps`, `SweepListItem` → `BacktestGroupListItem`. Add `mode: 'single' | 'set'` to the item interface. Rename `parent_sweep_id` → `parent_group_id`.

In the link href, change `/sweep/${s.id}` → `/backtest/${s.id}` (the new URL).

In the row layout, add a small badge between the symbol and the date range:

```tsx
            <span style={{
              fontSize: 10, textTransform: "uppercase", letterSpacing: ".08em",
              padding: "2px 6px", border: "1px solid var(--border)", borderRadius: 9999,
              color: "var(--text-subtle)", background: "var(--section-bg)",
            }}>
              {s.mode}
            </span>
```

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/sweep/ apps/folio/src/components/strategy/backtest-group/
git commit -m "refactor(folio): SweepHistoryList → BacktestGroupHistoryList (+ mode badge)"
```

---

### Task D3: New `DatasetPicker` component

**Files:**
- Create: `apps/folio/src/components/strategy/backtest-group/DatasetPicker.tsx`

- [ ] **Step 1: Write the component**

```tsx
"use client";

import { useEffect, useState } from "react";

export interface DatasetOption {
  id: string;
  label: string;
  symbol: string;
  start: string;
  end: string;
  verified_at: string | null;
  total_days: number | null;
  present_days: number | null;
}

export interface DatasetPickerValue {
  // Either selected from the list, or "custom" (manual fields).
  kind: "dataset" | "custom";
  datasetId?: string;
  symbol: string;
  start: string;
  end: string;
}

export interface DatasetPickerProps {
  value: DatasetPickerValue;
  onChange: (v: DatasetPickerValue) => void;
}

const CUSTOM = "__custom__";

export function DatasetPicker({ value, onChange }: DatasetPickerProps) {
  const [datasets, setDatasets] = useState<DatasetOption[] | null>(null);

  useEffect(() => {
    fetch("/api/datasets")
      .then((r) => (r.ok ? r.json() : []))
      .then(setDatasets)
      .catch(() => setDatasets([]));
  }, []);

  function pick(id: string) {
    if (id === CUSTOM) {
      onChange({ kind: "custom", symbol: value.symbol, start: value.start, end: value.end });
      return;
    }
    const d = (datasets ?? []).find((x) => x.id === id);
    if (!d) return;
    onChange({ kind: "dataset", datasetId: d.id, symbol: d.symbol, start: d.start, end: d.end });
  }

  const selectStyle: React.CSSProperties = {
    padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 4,
    background: "var(--card)", color: "var(--text)", fontSize: 13,
  };
  const inputStyle: React.CSSProperties = {
    ...selectStyle, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  };

  if (datasets === null) {
    return <div style={{ color: "var(--text-muted)", fontSize: 12 }}>Loading datasets…</div>;
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center" }}>
      <label className="label">Dataset</label>
      <select
        style={selectStyle}
        value={value.kind === "dataset" && value.datasetId ? value.datasetId : CUSTOM}
        onChange={(e) => pick(e.target.value)}
      >
        <option value={CUSTOM}>Custom (manual)</option>
        {datasets.map((d) => (
          <option key={d.id} value={d.id}>
            {d.label} · {d.symbol} · {d.start.slice(0, 10)} → {d.end.slice(0, 10)}
            {d.verified_at && d.total_days ? ` · ${d.present_days}/${d.total_days}` : " · not verified"}
          </option>
        ))}
      </select>

      <label className="label">Symbol</label>
      <input
        style={inputStyle}
        value={value.symbol}
        readOnly={value.kind === "dataset"}
        onChange={(e) => onChange({ ...value, kind: "custom", datasetId: undefined, symbol: e.target.value })}
      />

      <label className="label">Start</label>
      <input
        style={inputStyle}
        type="datetime-local"
        value={value.start.slice(0, 16)}
        readOnly={value.kind === "dataset"}
        onChange={(e) => onChange({ ...value, kind: "custom", datasetId: undefined, start: e.target.value })}
      />

      <label className="label">End</label>
      <input
        style={inputStyle}
        type="datetime-local"
        value={value.end.slice(0, 16)}
        readOnly={value.kind === "dataset"}
        onChange={(e) => onChange({ ...value, kind: "custom", datasetId: undefined, end: e.target.value })}
      />
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/backtest-group/DatasetPicker.tsx
git commit -m "feat(folio): DatasetPicker — dropdown reading /api/datasets with Custom escape hatch"
```

---

### Task D4: Rewrite the launcher as `BacktestGroupForm` (replaces `SweepForm` and the old `BacktestForm`)

**Files:**
- Delete: `apps/folio/src/components/strategy/sweep/SweepForm.tsx`
- Delete: `apps/folio/src/components/strategy/BacktestForm.tsx` (the old single-run form)
- Create: `apps/folio/src/components/strategy/backtest-group/BacktestGroupForm.tsx`

- [ ] **Step 1: Delete old forms**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git rm apps/folio/src/components/strategy/sweep/SweepForm.tsx
git rm apps/folio/src/components/strategy/BacktestForm.tsx
```

- [ ] **Step 2: Write the new form**

```tsx
// apps/folio/src/components/strategy/backtest-group/BacktestGroupForm.tsx
"use client";

import { useMemo, useState } from "react";
import { BACKTEST_STRATEGIES } from "@/lib/backtest-strategies";
import { parseAxisValues } from "@/lib/parse-axis-values";
import { DatasetPicker, type DatasetPickerValue } from "@/components/strategy/backtest-group/DatasetPicker";

const MAX_CELLS = 64;

export interface BacktestGroupFormValues {
  symbol: string;
  start: string;        // ISO
  end: string;          // ISO
  strategy: string;
  starting_capital: string;
  axes: Record<string, number[]>;
  mode: "single" | "set";
  datasetId?: string;
}

export interface BacktestGroupFormProps {
  onSubmit: (v: BacktestGroupFormValues) => void;
  pending?: boolean;
}

type Mode = "single" | "set";

export function BacktestGroupForm({ onSubmit, pending = false }: BacktestGroupFormProps) {
  const [mode, setMode] = useState<Mode>("single");
  const [strategy, setStrategy] = useState("divergence_v1");
  const [capital, setCapital] = useState("10000");
  const [picker, setPicker] = useState<DatasetPickerValue>({
    kind: "custom",
    symbol: "BTCUSDT",
    start: "2025-04-25T00:00",
    end: "2026-04-23T23:59",
  });

  const params = BACKTEST_STRATEGIES[strategy] ?? [];

  // Single-mode state: one numeric value per param.
  const [singleValues, setSingleValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(params.map((p) => [p.key, String(p.defaultValues[0] ?? "")])),
  );
  // Set-mode state: a free-form text per param parsed by the DSL.
  const [setText, setSetText] = useState<Record<string, string>>(() =>
    Object.fromEntries(params.map((p) => [p.key, p.defaultValues.join(", ")])),
  );
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(params.map((p) => [p.key, true])),
  );

  // Compute axes per current mode.
  const { axes, errors } = useMemo(() => {
    const out: Record<string, number[]> = {};
    const errs: Record<string, string> = {};
    if (mode === "single") {
      for (const p of params) {
        if (!checked[p.key]) continue;
        const n = Number(singleValues[p.key] ?? "");
        if (!Number.isFinite(n)) { errs[p.key] = "not a number"; continue; }
        out[p.key] = [n];
      }
    } else {
      for (const p of params) {
        if (!checked[p.key]) continue;
        const r = parseAxisValues(setText[p.key] ?? "");
        if (r.error) { errs[p.key] = r.error; continue; }
        out[p.key] = r.values!;
      }
    }
    return { axes: out, errors: errs };
  }, [mode, params, checked, singleValues, setText]);

  const totalCells = Object.values(axes).reduce((acc, arr) => acc * arr.length, 1);
  const validCount = Object.keys(axes).length > 0;
  const overCap = totalCells > MAX_CELLS;
  const hasErrors = Object.keys(errors).length > 0;
  const canLaunch = validCount && !overCap && !hasErrors && !pending;

  function submit() {
    // Mode coercion: if set with all single-valued axes, server treats it as single.
    onSubmit({
      symbol: picker.symbol,
      start: new Date(picker.start).toISOString(),
      end: new Date(picker.end).toISOString(),
      strategy,
      starting_capital: capital,
      axes,
      mode,
      datasetId: picker.datasetId,
    });
  }

  const inputStyle: React.CSSProperties = {
    padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 4,
    background: "var(--card)", color: "var(--text)", fontSize: 13,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  };

  return (
    <section className="card" style={{ padding: 20 }}>
      <div className="label" style={{ marginBottom: 14 }}>New backtest group</div>

      {/* Mode toggle */}
      <div style={{ display: "flex", gap: 6, marginBottom: 18 }}>
        {(["single", "set"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className="pill"
            style={{
              background: mode === m ? "var(--text)" : "var(--section-bg)",
              color: mode === m ? "var(--bg)" : "var(--text-subtle)",
              border: "1px solid var(--border)",
              cursor: "pointer",
            }}
          >
            {m === "single" ? "Single run" : "Parameter set"}
          </button>
        ))}
      </div>

      <DatasetPicker value={picker} onChange={setPicker} />

      <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center", marginTop: 10 }}>
        <label className="label">Strategy</label>
        <select style={inputStyle} value={strategy} onChange={(e) => setStrategy(e.target.value)}>
          {Object.keys(BACKTEST_STRATEGIES).map((k) => (<option key={k} value={k}>{k}</option>))}
        </select>
        <label className="label">Capital ($)</label>
        <input style={inputStyle} value={capital} onChange={(e) => setCapital(e.target.value)} />
      </div>

      <div className="label" style={{ margin: "18px 0 8px" }}>
        Params · {mode === "single" ? "single value each" : "comma-separated, range, or step/count"}
      </div>
      {params.map((p) => (
        <div key={p.key} style={{ display: "grid", gridTemplateColumns: "28px 220px 1fr 80px", gap: 10, alignItems: "center", margin: "6px 0" }}>
          <input type="checkbox" checked={checked[p.key] ?? false} onChange={(e) => setChecked((c) => ({ ...c, [p.key]: e.target.checked }))} />
          <span style={{ fontSize: 13, color: "var(--text)" }}>{p.label}</span>
          {mode === "single" ? (
            <input style={{ ...inputStyle, opacity: checked[p.key] ? 1 : 0.4 }} disabled={!checked[p.key]}
                   value={singleValues[p.key] ?? ""} onChange={(e) => setSingleValues((v) => ({ ...v, [p.key]: e.target.value }))} />
          ) : (
            <input style={{ ...inputStyle, opacity: checked[p.key] ? 1 : 0.4 }} disabled={!checked[p.key]}
                   value={setText[p.key] ?? ""} onChange={(e) => setSetText((v) => ({ ...v, [p.key]: e.target.value }))} />
          )}
          <span style={{ fontSize: 12, color: errors[p.key] ? "var(--negative)" : "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {errors[p.key] ? errors[p.key] : axes[p.key] ? `${axes[p.key].length} val${axes[p.key].length === 1 ? "" : "s"}` : ""}
          </span>
        </div>
      ))}

      <div style={{ marginTop: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 13, color: overCap ? "var(--negative)" : "var(--text-subtle)" }}>
          Total cells: <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{totalCells}</span>
          {overCap && ` · exceeds cap of ${MAX_CELLS}`}
          {!overCap && validCount && ` · est. ${Math.ceil(totalCells * 10 / 4)}s at concurrency=4`}
        </div>
        <button
          onClick={submit}
          disabled={!canLaunch}
          className="pill"
          style={{
            background: canLaunch ? "var(--text)" : "var(--section-bg)",
            color: canLaunch ? "var(--bg)" : "var(--text-muted)",
            border: "1px solid var(--border)",
            cursor: canLaunch ? "pointer" : "default",
          }}
        >
          {pending ? "Launching…" : "Launch"}
        </button>
      </div>
    </section>
  );
}
```

- [ ] **Step 3: Type-check + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "BacktestGroupForm|BacktestForm|SweepForm" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/backtest-group/BacktestGroupForm.tsx \
        apps/folio/src/components/strategy/sweep/SweepForm.tsx \
        apps/folio/src/components/strategy/BacktestForm.tsx
git commit -m "feat(folio): BacktestGroupForm — Single/Set toggle + DSL parser + Dataset picker"
```

Expect: tsc errors about missing `BacktestForm` from page consumers — they'll be resolved in Phase E.

---

## Phase E — Pages

### Task E1: Rewrite `/strategy/[strategyId]/backtest/page.tsx` — list of GROUPS + launcher

**Files:**
- Rewrite: `apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx`

- [ ] **Step 1: Replace contents**

```tsx
"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { BacktestGroupForm, type BacktestGroupFormValues } from "@/components/strategy/backtest-group/BacktestGroupForm";
import { BacktestGroupHistoryList, type BacktestGroupListItem } from "@/components/strategy/backtest-group/BacktestGroupHistoryList";
import { runBacktestGroup, type SweepCell } from "@/lib/backtest-runner";

export default function BacktestIndexPage(props: { params: Promise<{ strategyId: string }> }) {
  const { strategyId } = use(props.params);
  const router = useRouter();
  const [groups, setGroups] = useState<BacktestGroupListItem[] | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetch("/api/strategy/backtest-group")
      .then((r) => (r.ok ? r.json() : []))
      .then(setGroups)
      .catch(() => setGroups([]));
  }, []);

  async function submit(v: BacktestGroupFormValues) {
    setPending(true);
    try {
      const r = await fetch("/api/strategy/backtest-group", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(v),
      });
      if (!r.ok) { setPending(false); return; }
      const body = (await r.json()) as { id: string; runs: SweepCell[] };
      router.push(`/strategy/${strategyId}/backtest/${body.id}`);
      void runBacktestGroup(body.id, body.runs, {
        symbol: v.symbol, start: v.start, end: v.end, strategy: v.strategy, starting_capital: v.starting_capital,
      }, () => {});
    } finally {
      setPending(false);
    }
  }

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div className="label">Strategy · Backtests</div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>Backtest groups</h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
          Single runs and N-axis grids. Launch one, drill into a run, refine into a follow-up.
        </p>
      </header>

      <h2 className="label" style={{ margin: "0 0 12px" }}>Past groups</h2>
      {groups === null ? (
        <div style={{ color: "var(--text-muted)" }}>Loading…</div>
      ) : (
        <BacktestGroupHistoryList groups={groups} strategyId={strategyId} />
      )}

      <div style={{ marginTop: 32 }}>
        <BacktestGroupForm onSubmit={submit} pending={pending} />
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "backtest/page" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/\[strategyId\]/backtest/page.tsx
git commit -m "feat(folio): /strategy/:s/backtest — list of groups + launcher"
```

---

### Task E2: Move existing per-run detail into `/backtest/[groupId]/run/[runId]/page.tsx`

**Files:**
- Move: `apps/folio/src/app/strategy/[strategyId]/backtest/[id]/page.tsx` → `apps/folio/src/app/strategy/[strategyId]/backtest/[groupId]/run/[runId]/page.tsx`

- [ ] **Step 1: Move + rename params**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
mkdir -p apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/run/\[runId\]
git mv apps/folio/src/app/strategy/\[strategyId\]/backtest/\[id\]/page.tsx apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/run/\[runId\]/page.tsx
rmdir apps/folio/src/app/strategy/\[strategyId\]/backtest/\[id\] 2>/dev/null || true
```

- [ ] **Step 2: Edit the moved file**

In the moved file, the `params` shape is now `{ strategyId, groupId, runId }`. Update:
- `props: { params: Promise<{ id: string }> }` → `props: { params: Promise<{ strategyId: string; groupId: string; runId: string }> }`
- `const { id } = use(props.params);` → `const { strategyId, groupId, runId } = use(props.params);`
- The fetch URL `/api/strategy/backtest/${id}` stays as-is, but pass `runId` instead of `id`: `/api/strategy/backtest/${runId}`.
- The "back" link should now point to the group: change any `← backtest` link to `href={`/strategy/${strategyId}/backtest/${groupId}`}` with label `← group`.
- Any internal `id` references for the run should become `runId`.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "backtest/\[" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/\[strategyId\]/backtest/
git commit -m "refactor(folio): per-run detail moves to /backtest/[groupId]/run/[runId]"
```

---

### Task E3: New group detail at `/backtest/[groupId]/page.tsx` (port from /sweep/[id])

**Files:**
- Move: `apps/folio/src/app/strategy/[strategyId]/sweep/[id]/page.tsx` → `apps/folio/src/app/strategy/[strategyId]/backtest/[groupId]/page.tsx`
- Delete: `apps/folio/src/app/strategy/[strategyId]/sweep/page.tsx` (subsumed by the new index)

- [ ] **Step 1: git mv detail page**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git mv apps/folio/src/app/strategy/\[strategyId\]/sweep/\[id\]/page.tsx apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/page.tsx
git rm apps/folio/src/app/strategy/\[strategyId\]/sweep/page.tsx
rmdir apps/folio/src/app/strategy/\[strategyId\]/sweep/\[id\] apps/folio/src/app/strategy/\[strategyId\]/sweep 2>/dev/null || true
```

- [ ] **Step 2: Edit the moved detail page**

Apply find-and-replace in the file:
- imports: `@/components/strategy/sweep/...` → `@/components/strategy/backtest-group/...`. Component names: `SweepProgressGrid` → `BacktestGroupProgressGrid`, `SweepTable` → `BacktestRunsTable`, `SweepHeatmap` → `BacktestGroupHeatmap`, `SweepScatter` → `BacktestGroupScatter`, `SweepRefineCard` → `BacktestGroupRefineCard`.
- params shape: `{ strategyId: string; id: string }` → `{ strategyId: string; groupId: string }`. Rename `id` → `groupId` everywhere in the file.
- API URL: `/api/strategy/sweep/${id}` → `/api/strategy/backtest-group/${groupId}` (both GET and PATCH; refine endpoint URL too).
- Back link: `/strategy/${strategyId}/sweep` → `/strategy/${strategyId}/backtest`.
- Per-run drill-in link inside the runs table: each row links to `/strategy/${strategyId}/backtest/${groupId}/run/${run.id}`.

Then add **mode-aware top card**: between the rationale banner and the progress grid, dispatch by `sweep.mode`:

Imports needed at top of the file:

```ts
import { VerdictCard } from "@/components/strategy/backtest/VerdictCard";
import { buildVerdict, type VerdictParams } from "@/lib/build-verdict";
```

Below the rationale banner block:

```tsx
{sweep && sweep.status === "done" && sweep.mode === "single" && sweep.runs.length === 1 && (() => {
  const r = sweep.runs[0];
  const verdict = buildVerdict({
    starting_capital: sweep.starting_capital,
    final_equity: r.final_equity ?? sweep.starting_capital,
    trades: [],  // detail page would need to load trades; for the group view we keep verdict surface only
    params: (r.params as unknown as VerdictParams) ?? { max_holding_bars: 30, divergence_lookback: 8, slope_n: 20 },
  });
  return (
    <div style={{ marginBottom: 20 }}>
      <VerdictCard verdict={verdict} onRerun={undefined} />
    </div>
  );
})()}
```

Note: the verdict-with-trades is owned by the per-run drill-in page (already shows trades). Here the group view shows only the headline; the user clicks the runs table row to drill into the full verdict-first widget grid.

The Refine card stays for `mode === 'set'`.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "strategy/sweep|strategy/backtest/\[groupId\]" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/\[strategyId\]/sweep/ apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/page.tsx
git commit -m "feat(folio): /backtest/[groupId] — unified detail (verdict for single, refine for set)"
```

---

### Task E4: `/sweep/*` legacy redirects + sidebar cleanup + StrategySidebar

**Files:**
- Modify: `apps/folio/next.config.ts` (add legacy redirects)
- Modify: `apps/folio/src/components/strategy/StrategySidebar.tsx` (remove "Sweep" entry; add nothing — Backtest already covers groups)
- Modify: `apps/folio/src/app/strategy/layout.tsx` (the section links list — remove `/admin/datasets` from STRATEGY_LINKS only if it was added for sweep? It wasn't; keep it.)

- [ ] **Step 1: Append redirects in next.config.ts**

In the `redirects()` array, append two entries (between the existing strategy redirects and the closing of the array):

```ts
      // Sweep was renamed to Backtest Group
      { source: "/strategy/:strategyId/sweep", destination: "/strategy/:strategyId/backtest", permanent: true },
      { source: "/strategy/:strategyId/sweep/:id", destination: "/strategy/:strategyId/backtest/:id", permanent: true },
```

Note: this file is currently in the "uncommitted, must not be staged" list. Confirm with the user before staging — if they want the redirect, it's fine to commit. Otherwise leave it (unstaged) and document that bookmarks to /sweep will 404.

- [ ] **Step 2: Edit StrategySidebar.tsx**

The `SECTIONS` array currently has a `{ slug: "sweep", label: "Sweep" }` entry. Remove it — the unified Backtest section now covers both single + set.

- [ ] **Step 3: Smoke + commit (only the sidebar, NOT next.config.ts unless explicitly approved)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "StrategySidebar" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/StrategySidebar.tsx
git commit -m "feat(folio): strategy sidebar — drop Sweep entry (subsumed by Backtest)"
```

If user approves staging next.config.ts, do it as a separate commit:

```bash
git add apps/folio/next.config.ts
git commit -m "feat(folio): redirect legacy /sweep paths to /backtest"
```

---

## Phase F — Polish

### Task F1: `DatasetUsage` populates from `/api/datasets/:id` (now includes group references)

**Files:**
- Modify: `apps/folio/src/app/api/datasets/[id]/route.ts` (extend GET to include backtest-group references)
- Rewrite: `apps/folio/src/components/admin/datasets/DatasetUsage.tsx`

- [ ] **Step 1: Extend the GET dataset detail route**

Open `apps/folio/src/app/api/datasets/[id]/route.ts`. In the `db.dataset.findFirst({...})` call, currently it doesn't include relation. Change to:

```ts
  const ds = await db.dataset.findFirst({
    where: { id, userId: session.user.id },
    include: {
      backtestGroups: {
        select: { id: true, label: true, status: true, mode: true, totalCount: true, completedCount: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 50,
      },
    },
  });
```

In the JSON response, add:

```ts
    backtest_groups: ds.backtestGroups.map((g) => ({
      id: g.id,
      label: g.label,
      status: g.status,
      mode: g.mode,
      total_count: g.totalCount,
      completed_count: g.completedCount,
      created_at: g.createdAt.toISOString(),
    })),
```

- [ ] **Step 2: Rewrite the DatasetUsage component**

```tsx
"use client";

import Link from "next/link";

interface UsageGroup {
  id: string;
  label: string | null;
  status: string;
  mode: "single" | "set";
  total_count: number;
  completed_count: number;
  created_at: string;
}

export interface DatasetUsageProps {
  groups: UsageGroup[];
  strategyId?: string;
}

export function DatasetUsage({ groups, strategyId = "order-flow" }: DatasetUsageProps) {
  if (groups.length === 0) {
    return (
      <section className="card" style={{ padding: 16 }}>
        <div className="label" style={{ marginBottom: 8 }}>Usage</div>
        <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No backtest groups reference this dataset yet.</p>
      </section>
    );
  }
  return (
    <section className="card" style={{ padding: 16 }}>
      <div className="label" style={{ marginBottom: 12 }}>Usage · {groups.length} backtest group{groups.length === 1 ? "" : "s"}</div>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {groups.map((g) => (
          <li key={g.id}>
            <Link href={`/strategy/${strategyId}/backtest/${g.id}`}
              style={{ display: "grid", gridTemplateColumns: "1fr 80px 100px 90px", gap: 12, alignItems: "center", padding: "8px 12px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 4, color: "var(--text)", textDecoration: "none", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
              <span>{g.label ?? <span style={{ color: "var(--text-muted)" }}>(unlabeled)</span>}</span>
              <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".08em", color: "var(--text-subtle)" }}>{g.mode}</span>
              <span style={{ color: "var(--text-subtle)", fontSize: 12, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                {g.completed_count}/{g.total_count} {g.status}
              </span>
              <span style={{ color: "var(--text-muted)", fontSize: 11 }}>
                {new Date(g.created_at).toLocaleDateString()}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

- [ ] **Step 3: Update the Dataset detail page consumer**

Open `apps/folio/src/app/admin/datasets/[id]/page.tsx`. The `DatasetDetail` interface needs a new field:

```ts
  backtest_groups: Array<{
    id: string;
    label: string | null;
    status: string;
    mode: "single" | "set";
    total_count: number;
    completed_count: number;
    created_at: string;
  }>;
```

In the JSX, replace the existing `<DatasetUsage datasetId={id} />` with:

```tsx
<DatasetUsage groups={ds.backtest_groups} />
```

Remove the `datasetId` prop usage since the component now takes `groups` directly.

- [ ] **Step 4: Type-check + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "DatasetUsage|admin/datasets/\[id\]/page|api/datasets/\[id\]/route" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/api/datasets/\[id\]/route.ts apps/folio/src/components/admin/datasets/DatasetUsage.tsx apps/folio/src/app/admin/datasets/\[id\]/page.tsx
git commit -m "feat(folio): DatasetUsage shows linked backtest groups"
```

---

## Phase G — End-to-end

### Task G1: Final smoke

Verification only.

- [ ] **Step 1: Regression**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api && uv run pytest -q 2>&1 | tail -3
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec vitest run 2>&1 | tail -5
```

Expect: strategy-api ≥277; folio vitest all green (count includes the new parse-axis-values tests).

- [ ] **Step 2: Type-check**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | tail -20
```

Expect: only pre-existing errors in `scan/route.ts`, `accounts/[id]/page.tsx`, `upload/page.tsx`, `activity.ts`, `user.ts`, `hvn.test.ts`. NO errors referencing any backtest-group, dataset, sweep (legacy), build-verdict, or build-sweep-suggestion paths.

- [ ] **Step 3: Routes**

```bash
for M in GET POST; do curl -sS -o /dev/null -w "$M /api/strategy/backtest-group: HTTP %{http_code}\n" -X "$M" http://localhost:3001/api/strategy/backtest-group -H 'content-type: application/json' -d '{}'; done
for M in GET PATCH DELETE; do curl -sS -o /dev/null -w "$M /api/strategy/backtest-group/nope: HTTP %{http_code}\n" -X "$M" http://localhost:3001/api/strategy/backtest-group/nope -H 'content-type: application/json' -d '{}'; done
curl -sS -o /dev/null -w "POST refine: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest-group/nope/refine -H 'content-type: application/json' -d '{}'
curl -sS -o /dev/null -w "POST backtest: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest -H 'content-type: application/json' -d '{}'
```

Expect: every line HTTP 401.

- [ ] **Step 4: Page renders**

```bash
for P in /strategy/order-flow/backtest /strategy/order-flow/backtest/nonexistent /strategy/order-flow/backtest/nonexistent/run/nonexistent; do
  curl -sS -o /dev/null -w "$P: HTTP %{http_code}\n" -L "http://localhost:3001$P"
done
```

Expect: HTTP 200 for all three.

- [ ] **Step 5: Browser walkthrough (manual)**

Logged-in browser at `http://localhost:3001/strategy/order-flow/backtest`:

1. List shows existing groups (the legacy single backtests are now visible as `single` mode + the prior sweeps as `set` mode).
2. Click the **Single** toggle in the launcher. Pick the `BTCUSDT — last 7 days` dataset from the dropdown — symbol/start/end fill and lock. Set divergence_lookback=8, max_holding_bars=30 (single values). Capital 10000. Click Launch → redirect to `/backtest/<groupId>`.
3. Group detail shows: 1 row in the runs table (the single run). Verdict card appears (since N=1). No Heatmap/Scatter tabs shown (gated to N>1). Click the row → navigates to `/backtest/<groupId>/run/<runId>` showing the full widget grid (equity curve, exit-reason, side+baseline, etc).
4. Back to /backtest, switch the launcher to **Set**. Pick the same dataset. Type `4, 8, 16, 32` in `divergence_lookback` and `15 step 15 4` in `max_holding_bars`. Total cells: 4 × 4 = 16. Click Launch → group detail shows the progress grid; cells turn green over ~15s.
5. When done, the Refine card auto-derives a suggestion. Heatmap + Scatter tabs are enabled. Click each — chart renders. Click any row → drill into per-run detail.
6. Visit `/admin/datasets/seed_btc_7d` — Usage section now lists the 2 groups you just made (single + set), each linking back to its detail.
7. Visit `/strategy/order-flow/sweep` — should redirect to `/strategy/order-flow/backtest` (HTTP 308 if the next.config redirect was committed, else 404 — depends on whether you took the optional next.config commit).

- [ ] **Step 6: Working tree**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform && git status --short
```

Expect: only the pre-existing uncommitted files plus untracked dirs.

---

## Self-review notes

### Spec coverage check

- Schema rename + backfill → A1.
- Mode + datasetId columns → A1.
- API namespace rename → B1, B2, B3.
- Backtest POST `groupId` field rename → B4.
- DSL parser → C1.
- Library renames → C2, C3.
- Component renames → D1, D2.
- DatasetPicker → D3.
- New launcher form with Single/Set toggle + DSL + DatasetPicker → D4.
- List + launcher page → E1.
- Per-run drill-in → E2.
- Group detail with mode-aware top card (verdict / refine) → E3.
- Sweep route deletion + redirects → E4.
- Sidebar cleanup → E4.
- DatasetUsage populates from BacktestGroup.datasetId → F1.
- Smoke → G1.

Nothing in the spec is unrepresented.

### Parallelization map

- **A1 must land first** (schema + Prisma client refresh).
- **After A1**, fully parallel: B1, B2, B3, B4, C1, C2, C3, D3 (DatasetPicker — independent component).
- **After B1+B2+B3 land**: E3 (group detail consumes the renamed routes); E4 (legacy redirects).
- **After D1+D2+D3+C1+C2+C3 land**: D4 (BacktestGroupForm consumes them).
- **After D4 lands**: E1 (index page consumes the form).
- **E2 is independent** of D-phase work — it only renames a moved file. Can start right after A1.
- **F1 is independent** of D/E phases (only touches dataset routes/page + component).
- **G1 is final**.

### Watch-outs

- **Strategy-api stays running.** No restart needed; this plan only touches folio + Prisma + Postgres.
- **Backfill SQL.** The hand-written migration assumes Prisma's auto-generated SQL would be destructive; if Prisma actually emits clean ALTER statements, you can fold them in instead of replacing the file. Inspect before applying.
- **`build-sweep-suggestion.ts` stays named.** The sweep suggestion logic only fires for multi-run groups, so the file name is accurate.
- **`SweepCell` type from runner.** It's exported as `SweepCell` from `backtest-runner.ts` (we renamed the function but not the cell type). If you want a perfectly clean rename, additionally rename `SweepCell` → `BacktestCell` and update consumers — list it as an optional follow-up cleanup.
- **One-cycle backward-compat alias** in B4: `body.groupId ?? body.sweepId`. Keep it for one merge cycle, then remove.
- **The Single-mode verdict card on group detail (E3)** uses `trades: []` — placeholder; full verdict happens on the per-run drill-in. This is intentional: the group page shows headline only; deep diagnostics on drill-in.
