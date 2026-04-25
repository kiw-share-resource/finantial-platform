# Backtest Group as Persistent Folder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split today's `BacktestGroup` into a 3-level model — `BacktestGroup` (folder, locks strategy + dataset + symbol) → `BacktestLaunch` (one batch submission, owns mode/axes/window/capital) → `BacktestRun` (unchanged) — and rebuild the index/detail pages so launches accumulate inside a long-lived group.

**Architecture:** Hand-curated Prisma migration renames the existing `BacktestGroup` table to `BacktestLaunch` and adds a new parent `BacktestGroup` table. One synthesized folder is backfilled per existing launch row (id = `g_<launch.id>`). Every `BacktestGroup*` component file in folio is moved/renamed to `BacktestLaunch*` (since "group" now means the folder). New folder-level components (`NewGroupModal`, `GroupList`, `GroupContextHeader`, `BestSoFarStrip`, `AllRunsTable`) are added under a *new* `components/strategy/backtest-group/` folder. Routes gain a `/launch/[launchId]` segment between group and run.

**Tech Stack:** Prisma + Postgres :5434 · Next.js 16 App Router :3001 · vitest · existing folio components (DatasetPicker, parse-axis-values DSL, build-verdict, build-sweep-suggestion all stay as-is)

---

## Pre-flight

Working tree before A1 must contain only the 4 known uncommitted files (`apps/folio/next.config.ts`, `apps/folio/src/app/layout.tsx`, `apps/folio/src/middleware.ts`, `apps/folio/public/theme-init.js`) plus untracked dirs (`.claude/`, `LEARNING_PATH.md`, `Statusline_solution.md`, `apps/strategy-api/data/`, `docs/superpowers/plans/2026-04-25-backtest-detail-redesign.md`, `document/`, `packages/db/verify.{js,mjs}`, `verify.mjs`). Confirm with `git status --short`. Do NOT stage these.

The 3-year BTCUSDT ingest is running in the background. Touching strategy-api would interrupt it. This plan is folio + Prisma + Postgres only.

Branch: `main` (no worktree). Per-task explicit `git add` (never `-A`) to avoid index-race contamination.

---

## File Structure

**Schema + migration:**
- Modify: `packages/db/prisma/schema.prisma`
- Create: `packages/db/prisma/migrations/<ts>_backtest_launch_split/migration.sql`

**API routes (all under `apps/folio/src/app/api/strategy/`):**
- `backtest-group/route.ts` — POST rewritten to create empty group; GET shape unchanged.
- `backtest-group/[id]/route.ts` — GET reshapes to return `launches[]`; PATCH supports name/description.
- `backtest-group/[id]/launch/route.ts` — NEW: POST creates + enumerates a launch.
- `backtest-group/[id]/launch/[launchId]/route.ts` — NEW: GET launch detail; PATCH status/counts.
- `backtest-group/[id]/launch/[launchId]/refine/route.ts` — moved from old refine path.
- `backtest/route.ts` — body field `groupId` → `launchId` (with one-cycle alias).

**Lib:**
- `apps/folio/src/lib/backtest-runner.ts` — `runBacktestGroup` → `runBacktestLaunch`; param `groupId` → `launchId`; PATCH URL → `/api/strategy/backtest-group/${groupId}/launch/${launchId}` (so the runner needs both ids).
- `apps/folio/tests/lib/backtest-runner.test.ts` — assertions updated.

**Components — moved (existing `backtest-group/` → new `backtest-launch/`):**
- `BacktestGroupForm.tsx` → `BacktestLaunchForm.tsx` (+ `locked` prop for folder-locked fields)
- `BacktestGroupHistoryList.tsx` → `BacktestLaunchHistoryList.tsx`
- `BacktestGroupProgressGrid.tsx` → `BacktestLaunchProgressGrid.tsx`
- `BacktestGroupHeatmap.tsx` → `BacktestLaunchHeatmap.tsx`
- `BacktestGroupScatter.tsx` → `BacktestLaunchScatter.tsx`
- `BacktestGroupRefineCard.tsx` → `BacktestLaunchRefineCard.tsx`
- `BacktestRunsTable.tsx` → moves to `backtest-launch/`, gains a `groupId` prop alongside `launchId`

**Components — stay or new in `backtest-group/`:**
- `DatasetPicker.tsx` — stays (used at folder creation)
- `NewGroupModal.tsx` — NEW
- `GroupList.tsx` — NEW
- `GroupContextHeader.tsx` — NEW
- `BestSoFarStrip.tsx` — NEW
- `AllRunsTable.tsx` — NEW

**Pages (all under `apps/folio/src/app/strategy/[strategyId]/backtest/`):**
- `page.tsx` — REWRITE: list of groups + New-group launcher
- `[groupId]/page.tsx` — REWRITE: group detail (Launches / All runs / Charts tabs + New-launch trigger)
- `[groupId]/launch/[launchId]/page.tsx` — MOVED from current `[groupId]/page.tsx` (launch detail)
- `[groupId]/launch/[launchId]/run/[runId]/page.tsx` — MOVED from current `[groupId]/run/[runId]/page.tsx`

**Admin (DatasetUsage):**
- Modify: `apps/folio/src/app/api/datasets/[id]/route.ts` — list groups (with launch counts) instead of launches directly.
- Modify: `apps/folio/src/components/admin/datasets/DatasetUsage.tsx` — render groups.
- Modify: `apps/folio/src/app/admin/datasets/[id]/page.tsx` — `backtest_groups` shape gains `launch_count`.

---

## Phase A — Schema + migration

### Task A1: Prisma migration — rename `BacktestGroup` → `BacktestLaunch`, add new `BacktestGroup` table, backfill folders

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- Create: `packages/db/prisma/migrations/<ts>_backtest_launch_split/migration.sql`

- [ ] **Step 1: Confirm clean working tree (other than the 4 known files)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform && git status --short
```

If tracked files other than the 4 in the pre-flight list show as modified, stop and ask the user.

- [ ] **Step 2: Edit `packages/db/prisma/schema.prisma`**

Find the existing `model BacktestGroup { ... }` block and rename it to `BacktestLaunch`. In the same block:
- Rename field `parentGroupId String?` → `parentLaunchId String?`
- Rename relation field `parent BacktestGroup? @relation("ParentChild", fields: [parentGroupId], references: [id])` → `parent BacktestLaunch? @relation("ParentChild", fields: [parentLaunchId], references: [id])`
- Rename relation field `children BacktestGroup[] @relation("ParentChild")` → `children BacktestLaunch[] @relation("ParentChild")`
- ADD a new field `groupId String` (NOT NULL — backfill will populate)
- ADD a new relation `group BacktestGroup @relation(fields: [groupId], references: [id], onDelete: Cascade)`
- KEEP all existing fields (mode, axes, status, totalCount, completedCount, startingCapital, start, end, label, rationale, datasetId, symbol, strategy, userId, createdAt). The `datasetId`/`symbol`/`strategy`/`userId` columns on the launch will become read-only redundancies after the new BacktestGroup table is the source of truth — leave them in place for migration safety; they can be cleaned up in a follow-up.
- Update `@@index([parentGroupId])` → `@@index([parentLaunchId])`. Add `@@index([groupId, createdAt])`.

In the existing `model BacktestRun { ... }` block:
- Rename `groupId` → `launchId`
- Rename relation `group BacktestGroup @relation(...)` → `launch BacktestLaunch @relation(fields: [launchId], references: [id], onDelete: Cascade)`
- Update `@@index([groupId])` → `@@index([launchId])`

In the existing `model User { ... }` block: rename `backtestGroups BacktestGroup[]` → `backtestLaunches BacktestLaunch[]` and ADD `backtestGroups BacktestGroup[]` (the new relation). Both back-relations live on the user.

In the existing `model Dataset { ... }` block: rename `backtestGroups BacktestGroup[]` → `backtestLaunches BacktestLaunch[]` and ADD `backtestGroups BacktestGroup[]`.

ADD a new model at the end of the file:

```prisma
model BacktestGroup {
  id           String   @id @default(cuid())
  name         String
  description  String?
  userId       String
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  strategyId   String
  datasetId    String?
  dataset      Dataset? @relation(fields: [datasetId], references: [id], onDelete: SetNull)
  symbol       String
  launches     BacktestLaunch[]
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@index([userId, createdAt])
  @@index([datasetId])
}
```

- [ ] **Step 3: Create the migration file by hand**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
TS=$(date -u +%Y%m%d%H%M%S)
mkdir -p packages/db/prisma/migrations/${TS}_backtest_launch_split
```

Write `packages/db/prisma/migrations/<ts>_backtest_launch_split/migration.sql` with this exact content (substitute the actual timestamp):

```sql
-- 1. Rename the existing BacktestGroup table to BacktestLaunch (preserves data)
ALTER TABLE "BacktestGroup" RENAME TO "BacktestLaunch";
ALTER TABLE "BacktestLaunch" RENAME CONSTRAINT "BacktestGroup_pkey" TO "BacktestLaunch_pkey";
ALTER TABLE "BacktestLaunch" RENAME CONSTRAINT "BacktestGroup_userId_fkey" TO "BacktestLaunch_userId_fkey";
ALTER TABLE "BacktestLaunch" RENAME CONSTRAINT "BacktestGroup_datasetId_fkey" TO "BacktestLaunch_datasetId_fkey";
ALTER TABLE "BacktestLaunch" RENAME CONSTRAINT "BacktestGroup_parentGroupId_fkey" TO "BacktestLaunch_parentLaunchId_fkey";
ALTER TABLE "BacktestLaunch" RENAME COLUMN "parentGroupId" TO "parentLaunchId";
ALTER INDEX "BacktestGroup_parentGroupId_idx" RENAME TO "BacktestLaunch_parentLaunchId_idx";
ALTER INDEX "BacktestGroup_datasetId_idx" RENAME TO "BacktestLaunch_datasetId_idx";

-- 2. Rename BacktestRun.groupId → launchId
ALTER TABLE "BacktestRun" RENAME COLUMN "groupId" TO "launchId";
ALTER TABLE "BacktestRun" RENAME CONSTRAINT "BacktestRun_groupId_fkey" TO "BacktestRun_launchId_fkey";
ALTER INDEX "BacktestRun_groupId_idx" RENAME TO "BacktestRun_launchId_idx";

-- 3. Create the new BacktestGroup table (folder)
CREATE TABLE "BacktestGroup" (
  "id"          TEXT NOT NULL PRIMARY KEY,
  "name"        TEXT NOT NULL,
  "description" TEXT,
  "userId"      TEXT NOT NULL,
  "strategyId"  TEXT NOT NULL,
  "datasetId"   TEXT,
  "symbol"      TEXT NOT NULL,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BacktestGroup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE,
  CONSTRAINT "BacktestGroup_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "Dataset"("id") ON DELETE SET NULL
);
CREATE INDEX "BacktestGroup_userId_createdAt_idx" ON "BacktestGroup"("userId", "createdAt");
CREATE INDEX "BacktestGroup_datasetId_idx" ON "BacktestGroup"("datasetId");

-- 4. Add BacktestLaunch.groupId column (nullable for backfill)
ALTER TABLE "BacktestLaunch" ADD COLUMN "groupId" TEXT;

-- 5. Backfill: synthesize one BacktestGroup row per existing launch
INSERT INTO "BacktestGroup" ("id", "name", "userId", "strategyId", "datasetId", "symbol", "createdAt", "updatedAt")
SELECT 'g_' || l."id",
       COALESCE(l."label", 'Group ' || substr(l."id", 1, 8)),
       l."userId",
       l."strategy",
       l."datasetId",
       l."symbol",
       l."createdAt",
       l."createdAt"
FROM "BacktestLaunch" l
WHERE l."groupId" IS NULL;

-- 6. Link launches to their synthesized group
UPDATE "BacktestLaunch" l
   SET "groupId" = 'g_' || l."id"
 WHERE l."groupId" IS NULL;

-- 7. Set BacktestLaunch.groupId NOT NULL + FK + index
ALTER TABLE "BacktestLaunch" ALTER COLUMN "groupId" SET NOT NULL;
ALTER TABLE "BacktestLaunch" ADD CONSTRAINT "BacktestLaunch_groupId_fkey"
  FOREIGN KEY ("groupId") REFERENCES "BacktestGroup"("id") ON DELETE CASCADE;
CREATE INDEX "BacktestLaunch_groupId_createdAt_idx" ON "BacktestLaunch"("groupId", "createdAt");
```

- [ ] **Step 4: Apply the migration**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/packages/db && pnpm prisma migrate deploy
cd /home/cldsv01/Documents/github_repo/financial-platform/packages/db && pnpm prisma generate
```

Expected: `migrate deploy` reports `1 migration applied`. `generate` re-emits the client.

- [ ] **Step 5: Verify the schema state**

```bash
psql postgresql://folio:folio@localhost:5434/folio -c '\d "BacktestGroup"'
psql postgresql://folio:folio@localhost:5434/folio -c '\d "BacktestLaunch"'
psql postgresql://folio:folio@localhost:5434/folio -c 'SELECT COUNT(*) FROM "BacktestGroup"'
psql postgresql://folio:folio@localhost:5434/folio -c 'SELECT COUNT(*) FROM "BacktestLaunch" WHERE "groupId" IS NULL'
psql postgresql://folio:folio@localhost:5434/folio -c 'SELECT COUNT(*) FROM "BacktestRun" WHERE "launchId" IS NULL'
```

Expected: BacktestGroup and BacktestLaunch row counts equal (1:1 backfill); zero orphan launches; zero orphan runs.

- [ ] **Step 6: Restart folio dev so the new Prisma client takes effect**

```bash
# Find the folio dev pid and bounce it. Adjust to match how the user manages their dev server.
pgrep -af "next dev" | head
# kill and restart however the existing process was launched
```

If you do not know how to restart the dev server, ASK the user before proceeding. The HTTP smoke checks below depend on dev pointing at the new schema.

```bash
curl -sS -o /dev/null -w "HTTP %{http_code}\n" http://localhost:3001/
```

Expected: HTTP 307 (redirect to /folio).

- [ ] **Step 7: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add packages/db/prisma/schema.prisma packages/db/prisma/migrations/
git commit -m "feat(db): split BacktestGroup → Group/Launch; backfill one folder per launch"
```

---

## Phase B — API

All B-tasks assume A1 has landed. They modify disjoint files and can run fully parallel.

### Task B1: Rewrite `POST /api/strategy/backtest-group` to create an empty group

**Files:**
- Modify: `apps/folio/src/app/api/strategy/backtest-group/route.ts`

- [ ] **Step 1: Read the existing file**

It currently does: parse axes, enumerate cells, create BacktestGroup row, insert N BacktestRun rows. We are replacing it with a *much* simpler endpoint.

- [ ] **Step 2: Replace the POST handler body**

Keep the existing `GET` handler (which returns the user's groups list — see Task B2 for the shape change). Replace the entire `POST` function body with:

```ts
export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: { name?: string; description?: string; strategyId?: string; datasetId?: string | null; symbol?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }

  const name = (body.name ?? "").trim();
  const strategyId = (body.strategyId ?? "").trim();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
  if (!strategyId) return NextResponse.json({ error: "strategyId required" }, { status: 400 });

  // Resolve symbol: from dataset if provided, else from body.symbol.
  let symbol = (body.symbol ?? "").trim();
  if (body.datasetId) {
    const ds = await db.dataset.findFirst({
      where: { id: body.datasetId, userId: session.user.id },
      select: { symbol: true },
    });
    if (!ds) return NextResponse.json({ error: "dataset not found" }, { status: 404 });
    symbol = ds.symbol;
  }
  if (!symbol) return NextResponse.json({ error: "symbol required when datasetId is null" }, { status: 400 });

  const group = await db.backtestGroup.create({
    data: {
      name,
      description: body.description ?? null,
      userId: session.user.id,
      strategyId,
      datasetId: body.datasetId ?? null,
      symbol,
    },
    select: { id: true, name: true, strategyId: true, datasetId: true, symbol: true, createdAt: true },
  });

  return NextResponse.json({
    id: group.id,
    name: group.name,
    strategy_id: group.strategyId,
    dataset_id: group.datasetId,
    symbol: group.symbol,
    created_at: group.createdAt.toISOString(),
  });
}
```

(Imports already present in the file — `getSession`, `db`, `NextResponse` — leave them alone; remove any axes/enumeration helpers that are now unused.)

- [ ] **Step 3: Smoke**

```bash
curl -sS -o /tmp/b1.json -w "POST: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest-group -H 'content-type: application/json' -d '{}'
cat /tmp/b1.json
```

Expected: HTTP 401 (no session). Body irrelevant.

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/app/api/strategy/backtest-group/route.ts
git commit -m "feat(folio): POST /api/strategy/backtest-group — create empty folder (no enumeration)"
```

---

### Task B2: `GET` and `PATCH` `/api/strategy/backtest-group/[id]` reshaped

**Files:**
- Modify: `apps/folio/src/app/api/strategy/backtest-group/[id]/route.ts`
- Also: update `GET /api/strategy/backtest-group` (the LIST endpoint in `route.ts`) to return the new folder shape.

- [ ] **Step 1: Update the LIST endpoint shape (in `apps/folio/src/app/api/strategy/backtest-group/route.ts`)**

Replace the existing `GET` body (it currently reads from `db.backtestGroup` which is the new folder table — but the existing query selects launch fields like `mode`, `axes`, `totalCount`. Those fields no longer exist on BacktestGroup; they live on BacktestLaunch. Reshape the response.) Use this:

```ts
export async function GET() {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const groups = await db.backtestGroup.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      _count: { select: { launches: true } },
      launches: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  return NextResponse.json(
    groups.map((g) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      strategy_id: g.strategyId,
      dataset_id: g.datasetId,
      symbol: g.symbol,
      launch_count: g._count.launches,
      last_activity: (g.launches[0]?.createdAt ?? g.createdAt).toISOString(),
      created_at: g.createdAt.toISOString(),
    })),
  );
}
```

- [ ] **Step 2: Update `[id]/route.ts` GET to return group + launches**

Replace the GET handler with:

```ts
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;

  const group = await db.backtestGroup.findFirst({
    where: { id, userId: session.user.id },
    include: {
      launches: {
        select: {
          id: true, mode: true, status: true, label: true,
          totalCount: true, completedCount: true, startingCapital: true,
          start: true, end: true, axes: true, parentLaunchId: true, rationale: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!group) return NextResponse.json({ error: "not found" }, { status: 404 });

  return NextResponse.json({
    id: group.id,
    name: group.name,
    description: group.description,
    strategy_id: group.strategyId,
    dataset_id: group.datasetId,
    symbol: group.symbol,
    created_at: group.createdAt.toISOString(),
    launches: group.launches.map((l) => ({
      id: l.id,
      mode: l.mode,
      status: l.status,
      label: l.label,
      total_count: l.totalCount,
      completed_count: l.completedCount,
      starting_capital: l.startingCapital,
      start: l.start.toISOString(),
      end: l.end.toISOString(),
      axes: l.axes,
      parent_launch_id: l.parentLaunchId,
      rationale: l.rationale,
      created_at: l.createdAt.toISOString(),
    })),
  });
}
```

- [ ] **Step 3: Replace PATCH to support name/description only**

```ts
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  let body: { name?: string; description?: string | null };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }

  const updated = await db.backtestGroup.updateMany({
    where: { id, userId: session.user.id },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
    },
  });
  if (updated.count === 0) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
```

Delete any DELETE/PUT handlers or update them to operate on the folder (DELETE cascades all launches via the FK).

- [ ] **Step 4: Smoke**

```bash
curl -sS -o /dev/null -w "GET list: HTTP %{http_code}\n" http://localhost:3001/api/strategy/backtest-group
curl -sS -o /dev/null -w "GET id:   HTTP %{http_code}\n" http://localhost:3001/api/strategy/backtest-group/nope
curl -sS -o /dev/null -w "PATCH:    HTTP %{http_code}\n" -X PATCH http://localhost:3001/api/strategy/backtest-group/nope -H 'content-type: application/json' -d '{}'
```

Expected: HTTP 401 for all (auth gate).

- [ ] **Step 5: Commit**

```bash
git add apps/folio/src/app/api/strategy/backtest-group/route.ts apps/folio/src/app/api/strategy/backtest-group/\[id\]/route.ts
git commit -m "feat(folio): GET list / GET detail / PATCH on /api/strategy/backtest-group — folder shape"
```

---

### Task B3: New `POST /api/strategy/backtest-group/[id]/launch` — create + enumerate

**Files:**
- Create: `apps/folio/src/app/api/strategy/backtest-group/[id]/launch/route.ts`

- [ ] **Step 1: Lift the cell-enumeration logic out of the old POST**

Open `apps/folio/src/app/api/strategy/backtest-group/route.ts` git history (use `git show HEAD~N:...` to see the version before B1 if needed) — the POST contained an axes-validator + cell-enumerator + create-launch + insert-runs sequence. That logic now belongs in this new file, scoped under a group.

- [ ] **Step 2: Create the new route**

```ts
// apps/folio/src/app/api/strategy/backtest-group/[id]/launch/route.ts
import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { getSession } from "@/server/auth";

const MAX_CELLS = 64;

interface LaunchBody {
  mode?: "single" | "set";
  label?: string;
  axes?: Record<string, number[]>;
  start?: string;
  end?: string;
  starting_capital?: string;
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id: groupId } = await ctx.params;

  const group = await db.backtestGroup.findFirst({
    where: { id: groupId, userId: session.user.id },
    select: { id: true, strategyId: true, symbol: true, datasetId: true },
  });
  if (!group) return NextResponse.json({ error: "group not found" }, { status: 404 });

  let body: LaunchBody;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }

  const axes = body.axes ?? {};
  const axisNames = Object.keys(axes).filter((n) => Array.isArray(axes[n]) && axes[n].length > 0);
  if (axisNames.length === 0) return NextResponse.json({ error: "no axes provided" }, { status: 400 });

  // Cartesian product
  let cells: Array<Record<string, number>> = [{}];
  for (const name of axisNames) {
    const next: Array<Record<string, number>> = [];
    for (const partial of cells) for (const v of axes[name]) next.push({ ...partial, [name]: v });
    cells = next;
  }
  if (cells.length > MAX_CELLS) return NextResponse.json({ error: `cells (${cells.length}) exceeds cap ${MAX_CELLS}` }, { status: 400 });

  const allAxesSingleValued = axisNames.every((n) => axes[n].length === 1);
  let mode: "single" | "set" = body.mode ?? "set";
  if (mode === "single" && !allAxesSingleValued) {
    return NextResponse.json({ error: "single mode requires every axis count=1" }, { status: 400 });
  }
  if (mode === "set" && allAxesSingleValued) mode = "single";

  if (!body.start || !body.end) return NextResponse.json({ error: "start/end required" }, { status: 400 });
  const start = new Date(body.start);
  const end = new Date(body.end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return NextResponse.json({ error: "invalid start/end" }, { status: 400 });
  }
  const startingCapital = (body.starting_capital ?? "10000").toString();

  const launch = await db.backtestLaunch.create({
    data: {
      groupId: group.id,
      mode,
      label: body.label ?? null,
      status: "running",
      axes,
      totalCount: cells.length,
      completedCount: 0,
      startingCapital,
      start, end,
      // legacy redundancies — keep them filled for now:
      strategy: group.strategyId,
      symbol: group.symbol,
      datasetId: group.datasetId,
      userId: session.user.id,
    },
    select: { id: true },
  });

  const runs = await Promise.all(
    cells.map((params) =>
      db.backtestRun.create({
        data: {
          launchId: launch.id,
          status: "pending",
          params,
          startingCapital,
          symbol: group.symbol,
          start, end,
          strategy: group.strategyId,
          userId: session.user.id,
        },
        select: { id: true, params: true },
      }),
    ),
  );

  // bump group.updatedAt
  await db.backtestGroup.update({ where: { id: group.id }, data: { updatedAt: new Date() } });

  return NextResponse.json({
    id: launch.id,
    group_id: group.id,
    mode,
    total_count: cells.length,
    runs: runs.map((r) => ({ id: r.id, params: r.params })),
  });
}
```

NOTE: the legacy redundancy fields (`strategy`, `symbol`, `datasetId`, `userId` on BacktestLaunch) are preserved exactly because they exist on the renamed table — leave them populated for now. A follow-up cleanup can drop them.

- [ ] **Step 3: Smoke**

```bash
curl -sS -o /dev/null -w "POST launch: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest-group/nope/launch -H 'content-type: application/json' -d '{}'
```

Expected: HTTP 401.

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/app/api/strategy/backtest-group/\[id\]/launch/route.ts
git commit -m "feat(folio): POST /api/strategy/backtest-group/[id]/launch — create + enumerate"
```

---

### Task B4: `GET` + `PATCH` `/api/strategy/backtest-group/[id]/launch/[launchId]`

**Files:**
- Create: `apps/folio/src/app/api/strategy/backtest-group/[id]/launch/[launchId]/route.ts`
- Delete: `apps/folio/src/app/api/strategy/backtest-group/[id]/route.ts`'s old launch-detail body if it carried it (it shouldn't after B2 — verify).

- [ ] **Step 1: Move the launch-detail logic**

Today, `GET /api/strategy/backtest-group/[id]` returns the launch-detail shape (mode/axes/runs/...). After B2 it returns the *folder* shape. The launch-detail logic moves here.

- [ ] **Step 2: Write the new route**

```ts
// apps/folio/src/app/api/strategy/backtest-group/[id]/launch/[launchId]/route.ts
import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { getSession } from "@/server/auth";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string; launchId: string }> }) {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id: groupId, launchId } = await ctx.params;

  const launch = await db.backtestLaunch.findFirst({
    where: { id: launchId, groupId, userId: session.user.id },
    include: {
      runs: { orderBy: { id: "asc" } },
      parent: { select: { id: true, label: true, mode: true } },
      group: { select: { id: true, name: true, strategyId: true, datasetId: true, symbol: true } },
    },
  });
  if (!launch) return NextResponse.json({ error: "not found" }, { status: 404 });

  return NextResponse.json({
    id: launch.id,
    group_id: launch.groupId,
    group: launch.group ? {
      id: launch.group.id, name: launch.group.name,
      strategy_id: launch.group.strategyId, dataset_id: launch.group.datasetId, symbol: launch.group.symbol,
    } : null,
    mode: launch.mode,
    status: launch.status,
    label: launch.label,
    rationale: launch.rationale,
    parent: launch.parent ? { id: launch.parent.id, label: launch.parent.label, mode: launch.parent.mode } : null,
    parent_launch_id: launch.parentLaunchId,
    starting_capital: launch.startingCapital,
    start: launch.start.toISOString(),
    end: launch.end.toISOString(),
    total_count: launch.totalCount,
    completed_count: launch.completedCount,
    axes: launch.axes,
    runs: launch.runs.map((r) => ({
      id: r.id, status: r.status, params: r.params,
      final_equity: r.finalEquity ?? null,
      sharpe: r.sharpe ?? null,
      max_drawdown_pct: r.maxDrawdownPct ?? null,
      win_rate: r.winRate ?? null,
      profit_factor: r.profitFactor ?? null,
      trade_count: r.tradeCount ?? null,
    })),
    created_at: launch.createdAt.toISOString(),
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; launchId: string }> }) {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id: groupId, launchId } = await ctx.params;
  let body: { status?: string; completed_count?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }

  const updated = await db.backtestLaunch.updateMany({
    where: { id: launchId, groupId, userId: session.user.id },
    data: {
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.completed_count !== undefined ? { completedCount: body.completed_count } : {}),
    },
  });
  if (updated.count === 0) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
```

(Adapt field names — `finalEquity` etc. — to whatever Prisma actually generates. The previous version of the file used the same names, copy them.)

- [ ] **Step 3: Smoke**

```bash
curl -sS -o /dev/null -w "GET:   HTTP %{http_code}\n" http://localhost:3001/api/strategy/backtest-group/nope/launch/nope
curl -sS -o /dev/null -w "PATCH: HTTP %{http_code}\n" -X PATCH http://localhost:3001/api/strategy/backtest-group/nope/launch/nope -H 'content-type: application/json' -d '{}'
```

Expected: HTTP 401.

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/app/api/strategy/backtest-group/\[id\]/launch/\[launchId\]/route.ts
git commit -m "feat(folio): GET + PATCH /api/strategy/backtest-group/[id]/launch/[launchId]"
```

---

### Task B5: Move refine to `/api/strategy/backtest-group/[id]/launch/[launchId]/refine`

**Files:**
- Move: `apps/folio/src/app/api/strategy/backtest-group/[id]/refine/route.ts` → `apps/folio/src/app/api/strategy/backtest-group/[id]/launch/[launchId]/refine/route.ts`

- [ ] **Step 1: git mv**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
mkdir -p apps/folio/src/app/api/strategy/backtest-group/\[id\]/launch/\[launchId\]/refine
git mv apps/folio/src/app/api/strategy/backtest-group/\[id\]/refine/route.ts apps/folio/src/app/api/strategy/backtest-group/\[id\]/launch/\[launchId\]/refine/route.ts
```

- [ ] **Step 2: Edit the moved file**

The handler currently reads `parentSweepId` (already renamed to `parentGroupId` then `parentLaunchId` after A1) and creates a child *group* (now child *launch*). Change the params destructure to `{ id: groupId, launchId }`. The DB calls now use `db.backtestLaunch.create({ data: { ..., groupId, parentLaunchId: launchId, ... } })`. The child launch lives in the **same group** as the parent.

```ts
const parent = await db.backtestLaunch.findFirst({
  where: { id: launchId, groupId, userId: session.user.id },
  select: { id: true, mode: true, startingCapital: true, start: true, end: true, group: { select: { id: true, strategyId: true, symbol: true, datasetId: true } } },
});
if (!parent) return NextResponse.json({ error: "parent not found" }, { status: 404 });

// ... existing refinement-suggestion logic produces newAxes ...

const child = await db.backtestLaunch.create({
  data: {
    groupId: parent.group.id,
    mode: "set",
    parentLaunchId: parent.id,
    rationale,
    status: "running",
    axes: newAxes,
    totalCount: cells.length,
    completedCount: 0,
    startingCapital: parent.startingCapital,
    start: parent.start, end: parent.end,
    strategy: parent.group.strategyId,
    symbol: parent.group.symbol,
    datasetId: parent.group.datasetId,
    userId: session.user.id,
  },
  select: { id: true },
});
```

(Insert child runs the same way as today; preserve the existing per-cell creation loop.)

- [ ] **Step 3: Smoke**

```bash
curl -sS -o /dev/null -w "POST refine: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest-group/nope/launch/nope/refine -H 'content-type: application/json' -d '{}'
```

Expected: HTTP 401.

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/app/api/strategy/backtest-group/\[id\]/refine/ apps/folio/src/app/api/strategy/backtest-group/\[id\]/launch/\[launchId\]/refine/
git commit -m "feat(folio): refine moves under /launch/[launchId] — sibling launch in same group"
```

---

### Task B6: `POST /api/strategy/backtest` — `groupId` → `launchId`

**Files:**
- Modify: `apps/folio/src/app/api/strategy/backtest/route.ts`

- [ ] **Step 1: Edit**

In the request body type, rename `groupId?: string` → `launchId?: string`. Update the `db.backtestRun.create` call:

```ts
launchId: body.launchId ?? (body as { groupId?: string }).groupId ?? null,  // accept both for one cycle
```

- [ ] **Step 2: Smoke**

```bash
curl -sS -o /dev/null -w "POST: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest -H 'content-type: application/json' -d '{}'
```

Expected: HTTP 401.

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/app/api/strategy/backtest/route.ts
git commit -m "feat(folio): POST /api/strategy/backtest — groupId → launchId (one-cycle alias)"
```

---

## Phase C — Lib + component renames

### Task C1: `lib/backtest-runner` — `runBacktestGroup` → `runBacktestLaunch`

**Files:**
- Modify: `apps/folio/src/lib/backtest-runner.ts`
- Modify: `apps/folio/tests/lib/backtest-runner.test.ts`

- [ ] **Step 1: Edit the runner**

In `apps/folio/src/lib/backtest-runner.ts`:
- Rename function `runBacktestGroup` → `runBacktestLaunch`.
- Change the signature: `runBacktestLaunch(groupId: string, launchId: string, cells: SweepCell[], commonPayload: { ... }, onProgress: (n: number) => void)`. The runner now needs both ids because the PATCH URL is `/api/strategy/backtest-group/${groupId}/launch/${launchId}` and the per-cell POST body sends `launchId` (per B6).
- Update the PATCH URL to `/api/strategy/backtest-group/${groupId}/launch/${launchId}`.
- Update the per-cell POST body to send `launchId` (renamed from `groupId`).

- [ ] **Step 2: Edit the tests**

In `apps/folio/tests/lib/backtest-runner.test.ts`:
- Update import: `runBacktestGroup` → `runBacktestLaunch`.
- Add a `groupId` argument to the runner call (use `"group1"`).
- Update the mocked PATCH URL string from `"/api/strategy/backtest-group/sweep1"` to `"/api/strategy/backtest-group/group1/launch/sweep1"`.
- Update the per-cell mocked POST body to expect `launchId` instead of `groupId`.

- [ ] **Step 3: Run tests**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec vitest run tests/lib/backtest-runner.test.ts 2>&1 | tail -5
```

Expected: 3 passed.

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/lib/backtest-runner.ts apps/folio/tests/lib/backtest-runner.test.ts
git commit -m "refactor(folio): backtest-runner — runBacktestGroup → runBacktestLaunch (takes groupId+launchId)"
```

---

### Task C2: Move `components/strategy/backtest-group/*` (launch-level) → `backtest-launch/`

**Files:**
- Move + rename:
  - `BacktestGroupForm.tsx` → `backtest-launch/BacktestLaunchForm.tsx`
  - `BacktestGroupHistoryList.tsx` → `backtest-launch/BacktestLaunchHistoryList.tsx`
  - `BacktestGroupProgressGrid.tsx` → `backtest-launch/BacktestLaunchProgressGrid.tsx`
  - `BacktestGroupHeatmap.tsx` → `backtest-launch/BacktestLaunchHeatmap.tsx`
  - `BacktestGroupScatter.tsx` → `backtest-launch/BacktestLaunchScatter.tsx`
  - `BacktestGroupRefineCard.tsx` → `backtest-launch/BacktestLaunchRefineCard.tsx`
  - `BacktestRunsTable.tsx` → `backtest-launch/BacktestRunsTable.tsx` (keep name; gains `groupId` prop alongside `launchId`)

DatasetPicker.tsx STAYS in `backtest-group/` (it is used at folder creation, see D1).

- [ ] **Step 1: git mv all 7 files**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
mkdir -p apps/folio/src/components/strategy/backtest-launch
for pair in \
  "BacktestGroupForm.tsx:BacktestLaunchForm.tsx" \
  "BacktestGroupHistoryList.tsx:BacktestLaunchHistoryList.tsx" \
  "BacktestGroupProgressGrid.tsx:BacktestLaunchProgressGrid.tsx" \
  "BacktestGroupHeatmap.tsx:BacktestLaunchHeatmap.tsx" \
  "BacktestGroupScatter.tsx:BacktestLaunchScatter.tsx" \
  "BacktestGroupRefineCard.tsx:BacktestLaunchRefineCard.tsx" \
  "BacktestRunsTable.tsx:BacktestRunsTable.tsx"; do
  old=${pair%%:*}; new=${pair##*:}
  git mv apps/folio/src/components/strategy/backtest-group/$old apps/folio/src/components/strategy/backtest-launch/$new
done
```

- [ ] **Step 2: Apply identifier renames in each moved file**

Whole-token find-and-replace:
- `BacktestGroupForm` → `BacktestLaunchForm` (incl. `BacktestGroupFormProps`, `BacktestGroupFormValues`)
- `BacktestGroupHistoryList` → `BacktestLaunchHistoryList` (incl. props, `BacktestGroupListItem` → `BacktestLaunchListItem`)
- `BacktestGroupProgressGrid` → `BacktestLaunchProgressGrid` (incl. `BacktestGroupProgressRow` → `BacktestLaunchProgressRow`)
- `BacktestGroupHeatmap` → `BacktestLaunchHeatmap` (incl. props/run types)
- `BacktestGroupScatter` → `BacktestLaunchScatter`
- `BacktestGroupRefineCard` → `BacktestLaunchRefineCard`

In `BacktestRunsTable.tsx`:
- Add `groupId: string` to `BacktestRunsTableProps`.
- Update the per-row drill-in `href`: replace `/strategy/${strategyId}/backtest/${groupId}/run/${r.id}` with `/strategy/${strategyId}/backtest/${groupId}/launch/${launchId}/run/${r.id}`. The component already has `launchId` (renamed from the previous `groupId` prop in this file — confirm). If `launchId` was named `groupId` before, rename it.

In `BacktestLaunchForm.tsx`:
- ADD a new optional prop `locked?: { strategy?: string; symbol?: string; datasetLabel?: string }`. When `locked.strategy` is present, the strategy `<select>` is rendered as a read-only `<input>` with that value (or hidden and the value forced into form state). When `locked.symbol` is present, the symbol field of `DatasetPicker` is read-only. When the form is used at the launch level inside a group, the page passes `locked={ strategy: group.strategy_id, symbol: group.symbol, datasetLabel: ... }`.

- [ ] **Step 3: Type-check (filtered)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "backtest-launch|backtest-group" | head -20
```

Expect: errors WILL exist temporarily because consumer pages still import `@/components/strategy/backtest-group/...`. They get fixed in Phase E.

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/components/strategy/backtest-group/ apps/folio/src/components/strategy/backtest-launch/
git commit -m "refactor(folio): move BacktestGroup* components → backtest-launch/ (folder name freed for new folder-level components)"
```

---

## Phase D — New folder-level components

All D-tasks land in the new (now-empty) `apps/folio/src/components/strategy/backtest-group/` folder. They can be developed in parallel; pages in Phase E import them.

### Task D1: `NewGroupModal` — create-folder dialog

**Files:**
- Create: `apps/folio/src/components/strategy/backtest-group/NewGroupModal.tsx`

- [ ] **Step 1: Write the component**

```tsx
"use client";

import { useState } from "react";
import { DatasetPicker, type DatasetPickerValue } from "@/components/strategy/backtest-group/DatasetPicker";
import { BACKTEST_STRATEGIES } from "@/lib/backtest-strategies";

export interface NewGroupSubmit {
  name: string;
  description?: string;
  strategyId: string;
  datasetId?: string;
  symbol: string;
}

export interface NewGroupModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (v: NewGroupSubmit) => Promise<void> | void;
}

export function NewGroupModal({ open, onClose, onSubmit }: NewGroupModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [strategy, setStrategy] = useState<string>(Object.keys(BACKTEST_STRATEGIES)[0] ?? "divergence_v1");
  const [picker, setPicker] = useState<DatasetPickerValue>({
    kind: "custom", symbol: "BTCUSDT", start: "2025-04-25T00:00", end: "2026-04-23T23:59",
  });
  const [pending, setPending] = useState(false);
  if (!open) return null;

  const canSubmit = name.trim().length > 0 && strategy && picker.symbol && !pending;

  async function submit() {
    if (!canSubmit) return;
    setPending(true);
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim() || undefined,
        strategyId: strategy,
        datasetId: picker.kind === "dataset" ? picker.datasetId : undefined,
        symbol: picker.symbol,
      });
    } finally { setPending(false); }
  }

  const inputStyle: React.CSSProperties = {
    padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 4,
    background: "var(--card)", color: "var(--text)", fontSize: 13,
  };

  return (
    <div role="dialog" aria-modal="true"
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", zIndex: 50 }}
      onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 6, padding: 24, width: 520, maxWidth: "90vw" }}>
        <div className="label" style={{ marginBottom: 14 }}>New backtest group</div>

        <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center" }}>
          <label className="label">Name</label>
          <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. divergence v1 — Q1 2025" />
          <label className="label">Description</label>
          <textarea style={{ ...inputStyle, minHeight: 60, fontFamily: "inherit" }} value={description} onChange={(e) => setDescription(e.target.value)} />
          <label className="label">Strategy</label>
          <select style={inputStyle} value={strategy} onChange={(e) => setStrategy(e.target.value)}>
            {Object.keys(BACKTEST_STRATEGIES).map((k) => (<option key={k} value={k}>{k}</option>))}
          </select>
        </div>

        <div style={{ marginTop: 12 }}>
          <DatasetPicker value={picker} onChange={setPicker} />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
          <button className="pill" onClick={onClose} style={{ background: "var(--section-bg)", color: "var(--text-muted)", border: "1px solid var(--border)", cursor: "pointer" }}>Cancel</button>
          <button className="pill" onClick={submit} disabled={!canSubmit}
            style={{ background: canSubmit ? "var(--text)" : "var(--section-bg)", color: canSubmit ? "var(--bg)" : "var(--text-muted)", border: "1px solid var(--border)", cursor: canSubmit ? "pointer" : "default" }}>
            {pending ? "Creating…" : "Create group"}
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/backtest-group/NewGroupModal.tsx
git commit -m "feat(folio): NewGroupModal — create empty backtest group"
```

---

### Task D2: `GroupList` — folder list for /backtest index

**Files:**
- Create: `apps/folio/src/components/strategy/backtest-group/GroupList.tsx`

- [ ] **Step 1: Write the component**

```tsx
"use client";

import Link from "next/link";

export interface GroupListItem {
  id: string;
  name: string;
  description: string | null;
  strategy_id: string;
  dataset_id: string | null;
  symbol: string;
  launch_count: number;
  last_activity: string;
}

export interface GroupListProps {
  groups: GroupListItem[];
  strategyId: string;
}

export function GroupList({ groups, strategyId }: GroupListProps) {
  if (groups.length === 0) {
    return (
      <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "16px 0" }}>
        No groups yet — click <strong>+ New group</strong> to create your first.
      </div>
    );
  }
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
      {groups.map((g) => (
        <li key={g.id}>
          <Link href={`/strategy/${strategyId}/backtest/${g.id}`}
            style={{ display: "grid", gridTemplateColumns: "1fr 130px 100px 90px 110px", gap: 12, alignItems: "center",
                     padding: "10px 12px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 4,
                     color: "var(--text)", textDecoration: "none", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
            <span><strong style={{ fontWeight: 500 }}>{g.name}</strong>{g.description ? <span style={{ color: "var(--text-muted)" }}> · {g.description}</span> : null}</span>
            <span style={{ color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{g.strategy_id}</span>
            <span style={{ color: "var(--text-subtle)" }}>{g.symbol}</span>
            <span style={{ color: "var(--text-subtle)" }}>{g.launch_count} launch{g.launch_count === 1 ? "" : "es"}</span>
            <span style={{ color: "var(--text-muted)", fontSize: 11 }}>{new Date(g.last_activity).toLocaleDateString()}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/backtest-group/GroupList.tsx
git commit -m "feat(folio): GroupList — folder rows for /backtest index"
```

---

### Task D3: `GroupContextHeader` + `BestSoFarStrip`

**Files:**
- Create: `apps/folio/src/components/strategy/backtest-group/GroupContextHeader.tsx`
- Create: `apps/folio/src/components/strategy/backtest-group/BestSoFarStrip.tsx`

- [ ] **Step 1: GroupContextHeader.tsx**

```tsx
"use client";

export interface GroupContextHeaderProps {
  name: string;
  description?: string | null;
  strategyId: string;
  symbol: string;
  datasetLabel?: string | null;
  onEdit?: () => void;
}

export function GroupContextHeader({ name, description, strategyId, symbol, datasetLabel, onEdit }: GroupContextHeaderProps) {
  return (
    <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
      <div className="label">Backtest group</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>{name}</h1>
        {onEdit ? (
          <button onClick={onEdit} className="pill" style={{ background: "var(--section-bg)", color: "var(--text-muted)", border: "1px solid var(--border)", cursor: "pointer", fontSize: 11 }}>edit</button>
        ) : null}
      </div>
      {description ? <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>{description}</p> : null}
      <div style={{ display: "flex", gap: 16, marginTop: 14, fontSize: 12, color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
        <span>strategy: {strategyId}</span>
        <span>symbol: {symbol}</span>
        <span>data: {datasetLabel ?? "ad-hoc"}</span>
      </div>
    </header>
  );
}
```

- [ ] **Step 2: BestSoFarStrip.tsx**

```tsx
"use client";

import Link from "next/link";

export interface BestSoFarRun {
  run_id: string;
  launch_id: string;
  launch_label: string | null;
  sharpe: number | null;
  final_equity: string | null;
  params: Record<string, number>;
}

export interface BestSoFarStripProps {
  best: BestSoFarRun | null;
  strategyId: string;
  groupId: string;
}

export function BestSoFarStrip({ best, strategyId, groupId }: BestSoFarStripProps) {
  if (!best) return null;
  const paramStr = Object.entries(best.params).map(([k, v]) => `${k}=${v}`).join(" ");
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 14px", background: "var(--section-bg)", border: "1px solid var(--border)", borderRadius: 4, fontSize: 12, marginBottom: 18 }}>
      <span style={{ color: "var(--text-subtle)", textTransform: "uppercase", letterSpacing: ".08em" }}>Best so far</span>
      <span style={{ color: "var(--text)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
        sharpe {best.sharpe?.toFixed(2) ?? "—"} · equity {best.final_equity ?? "—"} · {paramStr}
      </span>
      <Link href={`/strategy/${strategyId}/backtest/${groupId}/launch/${best.launch_id}/run/${best.run_id}`}
        style={{ marginLeft: "auto", color: "var(--text-subtle)", textDecoration: "none" }}>
        Open run →
      </Link>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/components/strategy/backtest-group/GroupContextHeader.tsx apps/folio/src/components/strategy/backtest-group/BestSoFarStrip.tsx
git commit -m "feat(folio): GroupContextHeader + BestSoFarStrip"
```

---

### Task D4: `AllRunsTable` — flat aggregated table across launches

**Files:**
- Create: `apps/folio/src/components/strategy/backtest-group/AllRunsTable.tsx`

- [ ] **Step 1: Write the component**

```tsx
"use client";

import Link from "next/link";

export interface AllRunsRow {
  id: string;
  launch_id: string;
  launch_label: string | null;
  launch_mode: "single" | "set";
  status: string;
  params: Record<string, number>;
  final_equity: string | null;
  sharpe: number | null;
  win_rate: number | null;
  profit_factor: number | null;
  trade_count: number | null;
  max_drawdown_pct: number | null;
}

export interface AllRunsTableProps {
  rows: AllRunsRow[];
  strategyId: string;
  groupId: string;
}

const headerStyle: React.CSSProperties = { textAlign: "left", padding: "8px 10px", borderBottom: "1px solid var(--border)", fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase", letterSpacing: ".08em" };
const cellStyle: React.CSSProperties = { padding: "8px 10px", borderBottom: "1px solid var(--border)", fontSize: 12, fontVariantNumeric: "tabular-nums", color: "var(--text)" };

function fmt(n: number | null, digits = 2) { return n == null ? "—" : n.toFixed(digits); }

export function AllRunsTable({ rows, strategyId, groupId }: AllRunsTableProps) {
  if (rows.length === 0) return <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "16px 0" }}>No runs yet.</div>;
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
      <thead>
        <tr>
          <th style={headerStyle}>Params</th>
          <th style={headerStyle}>Launch</th>
          <th style={headerStyle}>Equity</th>
          <th style={headerStyle}>Sharpe</th>
          <th style={headerStyle}>Win%</th>
          <th style={headerStyle}>PF</th>
          <th style={headerStyle}>Trades</th>
          <th style={headerStyle}>MaxDD%</th>
          <th style={headerStyle}>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td style={cellStyle}>
              <Link href={`/strategy/${strategyId}/backtest/${groupId}/launch/${r.launch_id}/run/${r.id}`}
                style={{ color: "var(--text)", textDecoration: "none" }}>
                {Object.entries(r.params).map(([k, v]) => `${k}=${v}`).join(" ")}
              </Link>
            </td>
            <td style={cellStyle}>{r.launch_label ?? r.launch_id.slice(0, 6)} · {r.launch_mode}</td>
            <td style={cellStyle}>{r.final_equity ?? "—"}</td>
            <td style={cellStyle}>{fmt(r.sharpe)}</td>
            <td style={cellStyle}>{r.win_rate == null ? "—" : (r.win_rate * 100).toFixed(1)}</td>
            <td style={cellStyle}>{fmt(r.profit_factor)}</td>
            <td style={cellStyle}>{r.trade_count ?? "—"}</td>
            <td style={cellStyle}>{fmt(r.max_drawdown_pct)}</td>
            <td style={cellStyle}>{r.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/backtest-group/AllRunsTable.tsx
git commit -m "feat(folio): AllRunsTable — flat cross-launch run table"
```

---

## Phase E — Pages

### Task E1: Rewrite `/backtest/page.tsx` — list of GROUPS

**Files:**
- Rewrite: `apps/folio/src/app/strategy/[strategyId]/backtest/page.tsx`

- [ ] **Step 1: Replace contents**

```tsx
"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { GroupList, type GroupListItem } from "@/components/strategy/backtest-group/GroupList";
import { NewGroupModal, type NewGroupSubmit } from "@/components/strategy/backtest-group/NewGroupModal";

export default function BacktestIndexPage(props: { params: Promise<{ strategyId: string }> }) {
  const { strategyId } = use(props.params);
  const router = useRouter();
  const [groups, setGroups] = useState<GroupListItem[] | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    fetch("/api/strategy/backtest-group")
      .then((r) => (r.ok ? r.json() : []))
      .then(setGroups)
      .catch(() => setGroups([]));
  }, []);

  async function createGroup(v: NewGroupSubmit) {
    const r = await fetch("/api/strategy/backtest-group", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(v),
    });
    if (!r.ok) return;
    const body = (await r.json()) as { id: string };
    router.push(`/strategy/${strategyId}/backtest/${body.id}`);
  }

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24, display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <div>
          <div className="label">Strategy · Backtests</div>
          <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>Backtest groups</h1>
          <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
            One folder per strategy/data combo. Launches accumulate inside; runs roll up.
          </p>
        </div>
        <button onClick={() => setModalOpen(true)} className="pill"
          style={{ background: "var(--text)", color: "var(--bg)", border: "1px solid var(--border)", cursor: "pointer" }}>
          + New group
        </button>
      </header>

      {groups === null ? <div style={{ color: "var(--text-muted)" }}>Loading…</div> : <GroupList groups={groups} strategyId={strategyId} />}

      <NewGroupModal open={modalOpen} onClose={() => setModalOpen(false)} onSubmit={createGroup} />
    </section>
  );
}
```

- [ ] **Step 2: Type-check + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "backtest/page" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/\[strategyId\]/backtest/page.tsx
git commit -m "feat(folio): /backtest — list of groups + New-group modal"
```

---

### Task E2: New `/backtest/[groupId]/page.tsx` — group detail with tabs

**Files:**
- Rewrite: `apps/folio/src/app/strategy/[strategyId]/backtest/[groupId]/page.tsx`

This page **replaces** the existing one (which was the launch detail). The launch detail moves down a level in E3.

- [ ] **Step 1: Read the current `[groupId]/page.tsx`** to understand what fields it expects from the API; keep the local types compatible with the new `GET /api/strategy/backtest-group/[id]` shape from B2.

- [ ] **Step 2: Replace contents**

```tsx
"use client";

import { use, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { GroupContextHeader } from "@/components/strategy/backtest-group/GroupContextHeader";
import { BestSoFarStrip, type BestSoFarRun } from "@/components/strategy/backtest-group/BestSoFarStrip";
import { AllRunsTable, type AllRunsRow } from "@/components/strategy/backtest-group/AllRunsTable";
import { BacktestLaunchForm, type BacktestLaunchFormValues } from "@/components/strategy/backtest-launch/BacktestLaunchForm";
import { runBacktestLaunch, type SweepCell } from "@/lib/backtest-runner";

interface GroupDetail {
  id: string;
  name: string;
  description: string | null;
  strategy_id: string;
  dataset_id: string | null;
  symbol: string;
  launches: Array<{
    id: string;
    mode: "single" | "set";
    status: string;
    label: string | null;
    total_count: number;
    completed_count: number;
    starting_capital: string;
    start: string;
    end: string;
    axes: Record<string, number[]>;
    parent_launch_id: string | null;
    rationale: string | null;
    created_at: string;
  }>;
}

type Tab = "launches" | "runs" | "charts";

export default function GroupDetailPage(props: { params: Promise<{ strategyId: string; groupId: string }> }) {
  const { strategyId, groupId } = use(props.params);
  const router = useRouter();
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [tab, setTab] = useState<Tab>("launches");
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [allRuns, setAllRuns] = useState<AllRunsRow[]>([]);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetch(`/api/strategy/backtest-group/${groupId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setGroup)
      .catch(() => setGroup(null));
  }, [groupId]);

  // Aggregate runs across launches by fetching each launch's detail.
  useEffect(() => {
    if (!group) return;
    Promise.all(group.launches.map((l) =>
      fetch(`/api/strategy/backtest-group/${groupId}/launch/${l.id}`).then((r) => (r.ok ? r.json() : null)),
    )).then((details) => {
      const rows: AllRunsRow[] = [];
      for (const d of details) {
        if (!d) continue;
        for (const r of d.runs ?? []) {
          rows.push({
            id: r.id,
            launch_id: d.id,
            launch_label: d.label,
            launch_mode: d.mode,
            status: r.status,
            params: r.params,
            final_equity: r.final_equity,
            sharpe: r.sharpe,
            win_rate: r.win_rate,
            profit_factor: r.profit_factor,
            trade_count: r.trade_count,
            max_drawdown_pct: r.max_drawdown_pct,
          });
        }
      }
      setAllRuns(rows);
    });
  }, [group, groupId]);

  const best = useMemo<BestSoFarRun | null>(() => {
    let bestRow: AllRunsRow | null = null;
    for (const r of allRuns) {
      if (r.sharpe == null) continue;
      if (!bestRow || (bestRow.sharpe ?? -Infinity) < r.sharpe) bestRow = r;
    }
    if (!bestRow) return null;
    return {
      run_id: bestRow.id, launch_id: bestRow.launch_id, launch_label: bestRow.launch_label,
      sharpe: bestRow.sharpe, final_equity: bestRow.final_equity, params: bestRow.params,
    };
  }, [allRuns]);

  async function submitLaunch(v: BacktestLaunchFormValues) {
    if (!group) return;
    setPending(true);
    try {
      const r = await fetch(`/api/strategy/backtest-group/${groupId}/launch`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode: v.mode,
          label: undefined,
          axes: v.axes,
          start: v.start, end: v.end,
          starting_capital: v.starting_capital,
        }),
      });
      if (!r.ok) { setPending(false); return; }
      const body = (await r.json()) as { id: string; runs: SweepCell[] };
      router.push(`/strategy/${strategyId}/backtest/${groupId}/launch/${body.id}`);
      void runBacktestLaunch(groupId, body.id, body.runs, {
        symbol: group.symbol, start: v.start, end: v.end, strategy: group.strategy_id, starting_capital: v.starting_capital,
      }, () => {});
    } finally {
      setPending(false);
    }
  }

  if (!group) return <section style={{ padding: 32 }}>Loading…</section>;

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <GroupContextHeader name={group.name} description={group.description}
        strategyId={group.strategy_id} symbol={group.symbol}
        datasetLabel={group.dataset_id ? group.dataset_id : null} />

      <BestSoFarStrip best={best} strategyId={strategyId} groupId={groupId} />

      <div style={{ display: "flex", gap: 6, marginBottom: 18 }}>
        {(["launches", "runs", "charts"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className="pill"
            style={{ background: tab === t ? "var(--text)" : "var(--section-bg)", color: tab === t ? "var(--bg)" : "var(--text-subtle)", border: "1px solid var(--border)", cursor: "pointer" }}>
            {t === "launches" ? "Launches" : t === "runs" ? "All runs" : "Charts"}
          </button>
        ))}
        <button onClick={() => setLauncherOpen((o) => !o)} className="pill"
          style={{ marginLeft: "auto", background: "var(--text)", color: "var(--bg)", border: "1px solid var(--border)", cursor: "pointer" }}>
          {launcherOpen ? "Close" : "+ New launch"}
        </button>
      </div>

      {launcherOpen && (
        <div style={{ marginBottom: 24 }}>
          <BacktestLaunchForm onSubmit={submitLaunch} pending={pending}
            locked={{ strategy: group.strategy_id, symbol: group.symbol }} />
        </div>
      )}

      {tab === "launches" && (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {group.launches.length === 0 ? (
            <li style={{ color: "var(--text-muted)", fontSize: 13 }}>No launches yet.</li>
          ) : group.launches.map((l) => (
            <li key={l.id}>
              <Link href={`/strategy/${strategyId}/backtest/${groupId}/launch/${l.id}`}
                style={{ display: "grid", gridTemplateColumns: "1fr 80px 100px 120px 110px", gap: 12, alignItems: "center", padding: "10px 12px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 4, color: "var(--text)", textDecoration: "none", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
                <span>{l.label ?? <span style={{ color: "var(--text-muted)" }}>(unlabeled)</span>}</span>
                <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".08em", color: "var(--text-subtle)" }}>{l.mode}</span>
                <span style={{ color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{l.completed_count}/{l.total_count} {l.status}</span>
                <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>{new Date(l.start).toLocaleDateString()} → {new Date(l.end).toLocaleDateString()}</span>
                <span style={{ color: "var(--text-muted)", fontSize: 11 }}>{new Date(l.created_at).toLocaleString()}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {tab === "runs" && <AllRunsTable rows={allRuns} strategyId={strategyId} groupId={groupId} />}

      {tab === "charts" && (
        <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "16px 0" }}>
          Charts (group-level Scatter, Heatmap when launches share 2 axes) — see follow-up.
        </div>
      )}
    </section>
  );
}
```

- [ ] **Step 2: Type-check + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "backtest/\[groupId\]/page" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/page.tsx
git commit -m "feat(folio): /backtest/[groupId] — folder detail with tabs + launcher"
```

---

### Task E3: Move launch detail to `/backtest/[groupId]/launch/[launchId]/page.tsx`

**Files:**
- The current `apps/folio/src/app/strategy/[strategyId]/backtest/[groupId]/page.tsx` was REWRITTEN in E2. Its previous content (the launch detail) is in git history at `HEAD~1:apps/folio/src/app/strategy/[strategyId]/backtest/[groupId]/page.tsx` — restore it to a new location.
- Move/restore: → `apps/folio/src/app/strategy/[strategyId]/backtest/[groupId]/launch/[launchId]/page.tsx`

- [ ] **Step 1: Restore the old launch-detail page to the new path**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
mkdir -p apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/launch/\[launchId\]
git show HEAD~1:apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/page.tsx > apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/launch/\[launchId\]/page.tsx
```

(`HEAD~1` is whatever commit precedes your E2 commit — adjust if needed.)

- [ ] **Step 2: Edit the restored file**

Apply find-and-replace + adaptations:
- Component imports: `@/components/strategy/backtest-group/...` → `@/components/strategy/backtest-launch/...` for: `BacktestLaunchProgressGrid`, `BacktestLaunchHeatmap`, `BacktestLaunchScatter`, `BacktestLaunchRefineCard`. (Identifiers also renamed — see C2.)
- `BacktestRunsTable` import: now `@/components/strategy/backtest-launch/BacktestRunsTable`. The component takes `groupId` and `launchId` — pass both.
- `params` shape: `{ strategyId, groupId }` → `{ strategyId, groupId, launchId }`.
- API URL: `/api/strategy/backtest-group/${groupId}` → `/api/strategy/backtest-group/${groupId}/launch/${launchId}` for GET and PATCH.
- Refine URL: `/api/strategy/backtest-group/${groupId}/refine` → `/api/strategy/backtest-group/${groupId}/launch/${launchId}/refine`. Refine response `body.id` is the new sibling launch id; redirect to `/strategy/${strategyId}/backtest/${groupId}/launch/${body.id}`.
- Per-run drill-in URL inside `BacktestRunsTable`: passing `launchId` is enough — the table builds `/strategy/${strategyId}/backtest/${groupId}/launch/${launchId}/run/${r.id}`.
- Back link: `/strategy/${strategyId}/backtest` → `/strategy/${strategyId}/backtest/${groupId}` with label `← group`.

- [ ] **Step 3: Type-check + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "launch/\[launchId\]/page" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/launch/
git commit -m "feat(folio): /backtest/[groupId]/launch/[launchId] — launch detail (verdict / refine / charts)"
```

---

### Task E4: Move per-run drill-in to `/backtest/[groupId]/launch/[launchId]/run/[runId]/page.tsx`

**Files:**
- Move: `apps/folio/src/app/strategy/[strategyId]/backtest/[groupId]/run/[runId]/page.tsx` → `apps/folio/src/app/strategy/[strategyId]/backtest/[groupId]/launch/[launchId]/run/[runId]/page.tsx`

- [ ] **Step 1: git mv**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
mkdir -p apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/launch/\[launchId\]/run/\[runId\]
git mv apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/run/\[runId\]/page.tsx apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/launch/\[launchId\]/run/\[runId\]/page.tsx
rmdir apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/run/\[runId\] apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/run 2>/dev/null || true
```

- [ ] **Step 2: Edit the moved file**

Update params:
- `props.params: Promise<{ strategyId; groupId; runId }>` → `Promise<{ strategyId; groupId; launchId; runId }>`.
- Back link: `/strategy/${strategyId}/backtest/${groupId}` → `/strategy/${strategyId}/backtest/${groupId}/launch/${launchId}` with label `← launch`.

- [ ] **Step 3: Type-check + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "run/\[runId\]/page" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/run/ apps/folio/src/app/strategy/\[strategyId\]/backtest/\[groupId\]/launch/\[launchId\]/run/
git commit -m "feat(folio): per-run drill-in moves under /launch/[launchId]"
```

---

## Phase F — DatasetUsage update

### Task F1: `DatasetUsage` shows linked **groups** (with launch counts)

**Files:**
- Modify: `apps/folio/src/app/api/datasets/[id]/route.ts`
- Modify: `apps/folio/src/components/admin/datasets/DatasetUsage.tsx`
- Modify: `apps/folio/src/app/admin/datasets/[id]/page.tsx`

- [ ] **Step 1: API**

In `apps/folio/src/app/api/datasets/[id]/route.ts`, replace the include block:

```ts
include: {
  backtestGroups: {
    select: {
      id: true, name: true, strategyId: true,
      _count: { select: { launches: true } },
      launches: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  },
},
```

In the JSON response:

```ts
backtest_groups: ds.backtestGroups.map((g) => ({
  id: g.id,
  name: g.name,
  strategy_id: g.strategyId,
  launch_count: g._count.launches,
  last_activity: (g.launches[0]?.createdAt ?? g.createdAt).toISOString(),
  created_at: g.createdAt.toISOString(),
})),
```

- [ ] **Step 2: Component rewrite**

Replace `apps/folio/src/components/admin/datasets/DatasetUsage.tsx`:

```tsx
"use client";

import Link from "next/link";

interface UsageGroup {
  id: string;
  name: string;
  strategy_id: string;
  launch_count: number;
  last_activity: string;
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
      <div className="label" style={{ marginBottom: 12 }}>Usage · {groups.length} group{groups.length === 1 ? "" : "s"}</div>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {groups.map((g) => (
          <li key={g.id}>
            <Link href={`/strategy/${strategyId}/backtest/${g.id}`}
              style={{ display: "grid", gridTemplateColumns: "1fr 130px 110px 90px", gap: 12, alignItems: "center", padding: "8px 12px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 4, color: "var(--text)", textDecoration: "none", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
              <span>{g.name}</span>
              <span style={{ color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{g.strategy_id}</span>
              <span style={{ color: "var(--text-subtle)" }}>{g.launch_count} launch{g.launch_count === 1 ? "" : "es"}</span>
              <span style={{ color: "var(--text-muted)", fontSize: 11 }}>{new Date(g.last_activity).toLocaleDateString()}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

- [ ] **Step 3: Consumer page**

In `apps/folio/src/app/admin/datasets/[id]/page.tsx`, update the inline `DatasetDetail.backtest_groups` type to:

```ts
backtest_groups: Array<{
  id: string;
  name: string;
  strategy_id: string;
  launch_count: number;
  last_activity: string;
  created_at: string;
}>;
```

The JSX call (`<DatasetUsage groups={ds.backtest_groups} />`) is unchanged.

- [ ] **Step 4: Type-check + commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "DatasetUsage|admin/datasets/\[id\]/page|api/datasets/\[id\]/route" | head
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/api/datasets/\[id\]/route.ts apps/folio/src/components/admin/datasets/DatasetUsage.tsx apps/folio/src/app/admin/datasets/\[id\]/page.tsx
git commit -m "feat(folio): DatasetUsage — list folder groups with launch counts"
```

---

## Phase G — Smoke

### Task G1: End-to-end smoke

Verification only.

- [ ] **Step 1: Tests**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec vitest run 2>&1 | tail -5
```

Expected: all green.

- [ ] **Step 2: Type-check**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | tail -25
```

Expected: only the 9 pre-existing errors (`scan/route.ts` ×4, `accounts/[id]/page.tsx`, `upload/page.tsx`, `activity.ts`, `user.ts`, `hvn.test.ts`). No errors mentioning `backtest`, `launch`, `group`, `dataset`.

- [ ] **Step 3: Routes**

```bash
curl -sS -o /dev/null -w "GET    /api/strategy/backtest-group:                      HTTP %{http_code}\n" http://localhost:3001/api/strategy/backtest-group
curl -sS -o /dev/null -w "POST   /api/strategy/backtest-group:                      HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest-group -H 'content-type: application/json' -d '{}'
curl -sS -o /dev/null -w "GET    /api/strategy/backtest-group/nope:                 HTTP %{http_code}\n" http://localhost:3001/api/strategy/backtest-group/nope
curl -sS -o /dev/null -w "PATCH  /api/strategy/backtest-group/nope:                 HTTP %{http_code}\n" -X PATCH http://localhost:3001/api/strategy/backtest-group/nope -H 'content-type: application/json' -d '{}'
curl -sS -o /dev/null -w "POST   /api/strategy/backtest-group/nope/launch:          HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest-group/nope/launch -H 'content-type: application/json' -d '{}'
curl -sS -o /dev/null -w "GET    /api/strategy/backtest-group/nope/launch/nope:     HTTP %{http_code}\n" http://localhost:3001/api/strategy/backtest-group/nope/launch/nope
curl -sS -o /dev/null -w "POST   /api/strategy/backtest-group/nope/launch/nope/refine: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest-group/nope/launch/nope/refine -H 'content-type: application/json' -d '{}'
curl -sS -o /dev/null -w "POST   /api/strategy/backtest:                            HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/backtest -H 'content-type: application/json' -d '{}'
```

Expected: every line HTTP 401.

- [ ] **Step 4: Pages**

```bash
for P in /strategy/order-flow/backtest /strategy/order-flow/backtest/nope /strategy/order-flow/backtest/nope/launch/nope /strategy/order-flow/backtest/nope/launch/nope/run/nope; do
  curl -sS -o /dev/null -w "$P: HTTP %{http_code}\n" -L "http://localhost:3001$P"
done
```

Expected: HTTP 200 for all four.

- [ ] **Step 5: Browser walkthrough (manual — needs the user)**

Logged-in browser at `http://localhost:3001/strategy/order-flow/backtest`:
1. Index shows the auto-backfilled groups (one per legacy launch). Click into one.
2. Group detail shows the **Launches** tab (one row), the **All runs** tab (the runs from that one launch), and the launcher hidden behind `+ New launch`.
3. Click `+ New launch`. The form's strategy and symbol are disabled (locked from group). Enter axes (e.g. `divergence_lookback: 4, 8` and `max_holding_bars: 30`). Click Launch → stays on the group page; the new launch appears as a second row in the **Launches** tab.
4. Click the new launch row → `/launch/[launchId]` shows progress grid + verdict/refine.
5. Click any run → drill-in.
6. Back to `/backtest`. Click `+ New group` → modal. Pick a different dataset, name it. Submit → redirect to the new (empty) group. Add a launch.
7. Visit `/admin/datasets/seed_btc_7d` — Usage shows your new groups by name.

- [ ] **Step 6: Working tree**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform && git status --short
```

Expected: only the pre-existing uncommitted files plus untracked dirs.

---

## Self-review notes

### Spec coverage check

- Group / Launch / Run 3-level model → A1 (schema), B1+B3+B4 (folder/launch endpoints), C2+E2/E3/E4 (UI levels).
- Locked-at-group strategy + dataset + symbol → A1 (schema), B1 (POST validates), D1 (modal collects), E2 (form passes `locked`).
- Launches list per group, All-runs flat table, Best-so-far → D2/D4/D3 + E2.
- Charts tab placeholder for group-level Scatter/Heatmap → E2 (stub message). The cross-launch charts themselves are deferred — flagged in the "Charts" tab body.
- Refine spawns sibling launch in same group → B5.
- Migration synthesizes one folder per orphan launch → A1.
- DatasetUsage shows groups with launch counts → F1.
- Smoke → G1.

Two spec items are **deliberately stubbed** in this plan and noted in G1 step 5 / E2:
1. **Group-level Scatter/Heatmap with launch-color encoding.** The Charts tab renders a placeholder. Building these requires extending `BacktestLaunchScatter` and `BacktestLaunchHeatmap` to optionally accept multi-launch data with launch-color encoding. Track as a follow-up.
2. **Group-level Refine (suggestion fed by all runs in the group, not just one launch).** Same reason — needs a new endpoint or feeding the existing one different data. Today's per-launch Refine still works on the per-launch detail page.

Both are pure additions on top of a working v1 — call them out in the spec as deferred so the implementer doesn't add scope.

### Placeholder scan

- A1 step 3: `<ts>` is meant to be substituted with the actual timestamp produced by `date -u +%Y%m%d%H%M%S` (shown in the bash command). Acceptable — the implementer fills it.
- B4 step 2 says "Adapt field names — `finalEquity` etc.". This is because the existing `BacktestRun` Prisma fields may already be camelCase in the schema; the implementer reads the schema and uses what's there. Acceptable.

### Type consistency

- `runBacktestLaunch(groupId, launchId, cells, payload, onProgress)` defined in C1, called in E2. Match.
- `BacktestLaunchForm.locked?: { strategy?, symbol?, datasetLabel? }` defined in C2 step 2, used in E2. Match.
- `GroupListItem` shape defined in D2, used in E1. Match.
- `AllRunsRow` shape defined in D4, populated in E2. Match.

### Parallelization map

- **A1 must land first** (schema + Prisma client + dev-server bounce).
- **After A1**, fully parallel: B1, B2, B3, B4, B5, B6, C1.
- **C2 must follow B-phase** if any B-task imports component types (none should — APIs are decoupled from React components — so C2 can also run after A1).
- **Actually C2 can run in parallel with B1-B6** since the renamed files don't touch API code.
- **D1, D2, D3, D4 fully parallel** (independent files in the new `backtest-group/` folder).
- **After C2 + D1+D2 land**: E1 (uses GroupList + NewGroupModal).
- **After C2 + D1-D4 + B-phase land**: E2.
- **After C2 + B5 land**: E3.
- **After E3's path is in place**: E4 can move alongside.
- **F1 independent** of D/E.
- **G1 final**.

### Watch-outs

- **Strategy-api stays running.** This plan is folio + Prisma + Postgres only.
- **Index-race contamination.** Use only EXPLICIT `git add` paths in every task. This morning's plan saw 2 cases where a concurrent commit swept up another agent's staged files.
- **`updatedAt` on the new BacktestGroup** is bumped manually inside B3 (`POST /launch`) — Prisma's `@updatedAt` only fires on row mutations, not on child inserts, so we touch `updatedAt` ourselves to keep "last activity" correct.
- **Legacy redundancy fields** (`strategy`, `symbol`, `datasetId`, `userId` on BacktestLaunch). Kept populated for migration safety. A follow-up cleanup can drop them once nothing reads from them.
- **`runBacktestLaunch` PATCH URL** changes from a simple `/api/strategy/backtest-group/${id}` to nested `${groupId}/launch/${launchId}` — the runner must accept BOTH ids.
