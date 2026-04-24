# Parameter Sweep Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users launch an N-axis Cartesian-grid sweep of backtest parameters (up to 64 runs), compare results across Table / Heatmap / Scatter views, and iteratively refine toward better regions via chained child sweeps.

**Architecture:** New `BacktestSweep` parent model references N `BacktestRun` children; browser-side orchestrator fires POSTs to the existing `/api/strategy/backtest` route at concurrency=4. Pure-function suggestion engine proposes refined grids (`widen` / `refine_around_peak` / `no_response`). Strategy-api is unchanged.

**Tech Stack:** Next.js 16 App Router · Prisma · echarts-for-react v6 · vitest · Muji theme tokens.

**Spec:** `docs/superpowers/specs/2026-04-25-parameter-sweep-design.md` (commit `cbc7f87`).

**Pre-flight assumptions (already true):**
- folio dev :3001, strategy-api :8001, Postgres :5434, MinIO :9002 all up.
- 364 days BTCUSDT (2025-04-25..2026-04-23) in MinIO.
- `BacktestRun.params` column exists (added in G1).
- `BacktestForm` already reads `useSearchParams()` (added in G1).
- Branch: `main`. Stay on main (user preference).
- `echarts-for-react`, `@dnd-kit/*` already in `apps/folio/package.json`. vitest at `tests/` (config glob `tests/**/*.test.{ts,tsx}`).
- Uncommitted working-tree changes under `apps/folio/{next.config.ts, src/app/layout.tsx, src/middleware.ts, public/theme-init.js}` MUST NOT be staged.

---

## File Map

**Database:**
- Modify: `packages/db/prisma/schema.prisma` (new `BacktestSweep` model, `sweepId` on `BacktestRun`).
- New migration under `packages/db/prisma/migrations/<timestamp>_backtest_sweep/`.

**Folio API (new directory):**
- Create: `apps/folio/src/app/api/strategy/sweep/route.ts` — GET list + POST create.
- Create: `apps/folio/src/app/api/strategy/sweep/[id]/route.ts` — GET detail + PATCH progress.
- Create: `apps/folio/src/app/api/strategy/sweep/[id]/refine/route.ts` — POST refine.
- Modify: `apps/folio/src/app/api/strategy/backtest/route.ts` — accept optional `sweepId` in POST body.

**Folio libs:**
- Create: `apps/folio/src/lib/sweep-runner.ts` — browser orchestrator.
- Create: `apps/folio/tests/lib/sweep-runner.test.ts`.
- Create: `apps/folio/src/lib/build-sweep-suggestion.ts` — suggestion engine.
- Create: `apps/folio/tests/lib/build-sweep-suggestion.test.ts`.
- Create: `apps/folio/src/lib/sweep-strategies.ts` — per-strategy axis registry.

**Folio frontend:**
- Create: `apps/folio/src/components/strategy/sweep/` (new directory with 6 component files).
  - `SweepForm.tsx` — launcher form.
  - `SweepHistoryList.tsx` — indented list.
  - `SweepProgressGrid.tsx` — per-cell status matrix.
  - `SweepTable.tsx` — sortable table + Pareto.
  - `SweepHeatmap.tsx` — ECharts heatmap (N=2 only).
  - `SweepScatter.tsx` — ECharts scatter with axis pickers.
  - `SweepRefineCard.tsx` — rationale + refine button.
  - `SweepTabs.tsx` — tab switcher shell.
- Create: `apps/folio/src/app/strategy/[strategyId]/sweep/page.tsx` — index + launcher.
- Create: `apps/folio/src/app/strategy/[strategyId]/sweep/[id]/page.tsx` — detail.
- Modify: `apps/folio/src/components/strategy/StrategySidebar.tsx` — add "Sweep" nav item.

---

## Phase A — Backend: schema + routes

### Task A1: Prisma migration — BacktestSweep + sweepId on BacktestRun

**Files:**
- Modify: `packages/db/prisma/schema.prisma`
- New migration dir under `packages/db/prisma/migrations/`

- [ ] **Step 1: Edit schema.prisma**

Append the new model block after the existing `BacktestRun` model (around line 205):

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
  axes            Json
  status          String
  completedCount  Int       @default(0)
  totalCount      Int
  parentSweepId   String?
  rationale       String?
  createdAt       DateTime  @default(now())
  completedAt     DateTime?

  user            User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  runs            BacktestRun[]
  parent          BacktestSweep?  @relation("SweepChain", fields: [parentSweepId], references: [id])
  children        BacktestSweep[] @relation("SweepChain")

  @@index([userId, createdAt])
}
```

Add to the `BacktestRun` model (after `params` field):

```prisma
  sweepId         String?
  sweep           BacktestSweep? @relation(fields: [sweepId], references: [id], onDelete: SetNull)
```

And add to the same block:

```prisma
  @@index([sweepId])
```

Also add to the `User` model's relation section (where `backtestRuns` lives):

```prisma
  backtestSweeps BacktestSweep[]
```

- [ ] **Step 2: Generate and apply migration**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/packages/db
pnpm prisma migrate dev --name backtest_sweep --schema=prisma/schema.prisma
```

Expected: migration directory created with ALTER/CREATE statements; applied to Postgres at :5434.

- [ ] **Step 3: Verify columns exist**

```bash
docker exec folio-postgres psql -U folio -d folio -c '\d "BacktestSweep"' | head -25
docker exec folio-postgres psql -U folio -d folio -c '\d "BacktestRun"' | grep -i sweepId
```

Expected: BacktestSweep table exists with all 15 columns; BacktestRun shows a `sweepId` column (text, nullable).

- [ ] **Step 4: Regenerate the Prisma client**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/packages/db && pnpm prisma generate
```

- [ ] **Step 5: Restart folio dev server so it picks up the new client**

```bash
pkill -f "next dev" 2>&1; sleep 2
cd /home/cldsv01/Documents/github_repo/financial-platform && pnpm dev &
```

Wait for the dev server to print `Ready in …ms`. Smoke-test:

```bash
curl -sS -o /dev/null -w "HTTP %{http_code}\n" http://localhost:3001/
```

Expected: 307 (redirect to /login — normal).

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add packages/db/prisma/schema.prisma packages/db/prisma/migrations/
git commit -m "feat(db): add BacktestSweep model + sweepId on BacktestRun"
```

---

### Task A2: POST /api/strategy/sweep — create sweep + enumerate cells

**Files:**
- Create: `apps/folio/src/app/api/strategy/sweep/route.ts`

- [ ] **Step 1: Write the route file**

```ts
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db, Prisma } from "@/lib/db";

const MAX_CELLS = 64;

interface CreateBody {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
  axes: Record<string, number[]>;
  label?: string;
  parentSweepId?: string;
  rationale?: string;
}

function cartesian(axes: Record<string, number[]>): Array<Record<string, number>> {
  const keys = Object.keys(axes);
  if (keys.length === 0) return [];
  const lists = keys.map((k) => axes[k]);
  const out: Array<Record<string, number>> = [];
  function recur(i: number, acc: Record<string, number>) {
    if (i === keys.length) { out.push({ ...acc }); return; }
    for (const v of lists[i]) { acc[keys[i]] = v; recur(i + 1, acc); }
  }
  recur(0, {});
  return out;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json()) as CreateBody;
  if (!body.axes || typeof body.axes !== "object") {
    return NextResponse.json({ error: "axes required" }, { status: 400 });
  }
  const axisNames = Object.keys(body.axes);
  if (axisNames.length < 1 || axisNames.length > 4) {
    return NextResponse.json({ error: "axes count must be 1..4" }, { status: 400 });
  }
  for (const name of axisNames) {
    const vals = body.axes[name];
    if (!Array.isArray(vals) || vals.length < 1 || vals.length > 8) {
      return NextResponse.json({ error: `${name}: values must be 1..8 numbers` }, { status: 400 });
    }
    for (const v of vals) {
      if (typeof v !== "number" || !Number.isFinite(v)) {
        return NextResponse.json({ error: `${name}: non-numeric value ${String(v)}` }, { status: 400 });
      }
    }
  }
  const cells = cartesian(body.axes);
  if (cells.length > MAX_CELLS) {
    return NextResponse.json({ error: `total cells ${cells.length} exceeds cap ${MAX_CELLS}` }, { status: 400 });
  }

  const sweep = await db.backtestSweep.create({
    data: {
      userId: session.user.id,
      label: body.label ?? null,
      symbol: body.symbol,
      startTime: new Date(body.start),
      endTime: new Date(body.end),
      strategyKey: body.strategy,
      startingCapital: body.starting_capital,
      axes: body.axes as Prisma.InputJsonValue,
      status: "queued",
      completedCount: 0,
      totalCount: cells.length,
      parentSweepId: body.parentSweepId ?? null,
      rationale: body.rationale ?? null,
    },
  });

  return NextResponse.json({
    id: sweep.id,
    totalCount: sweep.totalCount,
    runs: cells.map((params, index) => ({ index, params })),
  });
}
```

- [ ] **Step 2: Type-check**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "api/strategy/sweep" | head
```

Expected: empty (no new errors in this file).

- [ ] **Step 3: Smoke test — unauthenticated**

```bash
curl -sS -o /tmp/a2.json -w "HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/sweep -H 'content-type: application/json' -d '{}'
cat /tmp/a2.json
```

Expected: HTTP 401, body `{"error":"Unauthorized"}`.

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/app/api/strategy/sweep/route.ts
git commit -m "feat(folio): POST /api/strategy/sweep — create sweep + enumerate cells"
```

---

### Task A3: GET /api/strategy/sweep — list user's sweeps

**Files:**
- Modify: `apps/folio/src/app/api/strategy/sweep/route.ts` (add GET export)

- [ ] **Step 1: Append GET handler to the same file**

Add ABOVE the `POST` export:

```ts
export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sweeps = await db.backtestSweep.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      runs: {
        select: { sharpe: true, finalEquity: true },
      },
    },
  });

  return NextResponse.json(
    sweeps.map((s) => {
      const sharpes = s.runs.map((r) => r.sharpe).filter((v): v is number => typeof v === "number");
      const finals = s.runs
        .map((r) => (r.finalEquity ? parseFloat(r.finalEquity.toString()) : null))
        .filter((v): v is number => typeof v === "number");
      return {
        id: s.id,
        label: s.label,
        symbol: s.symbol,
        start: s.startTime.toISOString(),
        end: s.endTime.toISOString(),
        strategy: s.strategyKey,
        status: s.status,
        completed_count: s.completedCount,
        total_count: s.totalCount,
        parent_sweep_id: s.parentSweepId,
        created_at: s.createdAt.toISOString(),
        best_sharpe: sharpes.length ? Math.max(...sharpes) : null,
        best_final_equity: finals.length ? Math.max(...finals) : null,
      };
    }),
  );
}
```

- [ ] **Step 2: Smoke-test (401 without session)**

```bash
curl -sS -o /tmp/a3.json -w "HTTP %{http_code}\n" http://localhost:3001/api/strategy/sweep
cat /tmp/a3.json
```

Expected: HTTP 401.

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/app/api/strategy/sweep/route.ts
git commit -m "feat(folio): GET /api/strategy/sweep — list sweeps with best metrics"
```

---

### Task A4: GET /api/strategy/sweep/[id] — detail

**Files:**
- Create: `apps/folio/src/app/api/strategy/sweep/[id]/route.ts`

- [ ] **Step 1: Write the handler**

```ts
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const sweep = await db.backtestSweep.findFirst({
    where: { id, userId: session.user.id },
    include: {
      runs: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          params: true,
          status: true,
          finalEquity: true,
          sharpe: true,
          maxDrawdownPct: true,
          winRate: true,
          profitFactor: true,
          tradeCount: true,
          createdAt: true,
        },
      },
      parent: { select: { id: true, label: true, symbol: true, createdAt: true } },
      children: {
        select: { id: true, label: true, status: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!sweep) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({
    id: sweep.id,
    label: sweep.label,
    symbol: sweep.symbol,
    start: sweep.startTime.toISOString(),
    end: sweep.endTime.toISOString(),
    strategy: sweep.strategyKey,
    starting_capital: sweep.startingCapital.toString(),
    axes: sweep.axes,
    status: sweep.status,
    completed_count: sweep.completedCount,
    total_count: sweep.totalCount,
    parent: sweep.parent,
    children: sweep.children,
    rationale: sweep.rationale,
    created_at: sweep.createdAt.toISOString(),
    completed_at: sweep.completedAt?.toISOString() ?? null,
    runs: sweep.runs.map((r) => ({
      id: r.id,
      params: r.params,
      status: r.status,
      final_equity: r.finalEquity ? r.finalEquity.toString() : null,
      sharpe: r.sharpe,
      max_drawdown_pct: r.maxDrawdownPct,
      win_rate: r.winRate,
      profit_factor: r.profitFactor,
      trade_count: r.tradeCount,
      created_at: r.createdAt.toISOString(),
    })),
  });
}
```

- [ ] **Step 2: Smoke test**

```bash
curl -sS -o /tmp/a4.json -w "HTTP %{http_code}\n" http://localhost:3001/api/strategy/sweep/nonexistent
cat /tmp/a4.json
```

Expected: HTTP 401 (unauthenticated).

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/app/api/strategy/sweep/\[id\]/route.ts
git commit -m "feat(folio): GET /api/strategy/sweep/[id] — sweep detail + runs + chain"
```

---

### Task A5: PATCH /api/strategy/sweep/[id] — progress updates

**Files:**
- Modify: `apps/folio/src/app/api/strategy/sweep/[id]/route.ts` (append PATCH export)

- [ ] **Step 1: Append PATCH handler to the same file**

Add after the `GET` export:

```ts
interface PatchBody {
  status?: "queued" | "running" | "done" | "error";
  completedCount?: number;
  completedAt?: string | null;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const sweep = await db.backtestSweep.findFirst({ where: { id, userId: session.user.id }, select: { id: true } });
  if (!sweep) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = (await req.json()) as PatchBody;
  const data: { status?: string; completedCount?: number; completedAt?: Date | null } = {};
  if (body.status !== undefined) data.status = body.status;
  if (body.completedCount !== undefined) data.completedCount = body.completedCount;
  if (body.completedAt !== undefined) data.completedAt = body.completedAt ? new Date(body.completedAt) : null;

  const updated = await db.backtestSweep.update({
    where: { id },
    data,
    select: { id: true, status: true, completedCount: true, totalCount: true, completedAt: true },
  });

  return NextResponse.json({
    id: updated.id,
    status: updated.status,
    completed_count: updated.completedCount,
    total_count: updated.totalCount,
    completed_at: updated.completedAt?.toISOString() ?? null,
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/app/api/strategy/sweep/\[id\]/route.ts
git commit -m "feat(folio): PATCH /api/strategy/sweep/[id] — progress updates"
```

---

### Task A6: POST /api/strategy/sweep/[id]/refine — child sweep

**Files:**
- Create: `apps/folio/src/app/api/strategy/sweep/[id]/refine/route.ts`

- [ ] **Step 1: Write the handler**

```ts
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db, Prisma } from "@/lib/db";

const MAX_CELLS = 64;

interface RefineBody {
  axes: Record<string, number[]>;
  rationale: string;
  label?: string;
}

function cartesian(axes: Record<string, number[]>): Array<Record<string, number>> {
  const keys = Object.keys(axes);
  if (keys.length === 0) return [];
  const lists = keys.map((k) => axes[k]);
  const out: Array<Record<string, number>> = [];
  function recur(i: number, acc: Record<string, number>) {
    if (i === keys.length) { out.push({ ...acc }); return; }
    for (const v of lists[i]) { acc[keys[i]] = v; recur(i + 1, acc); }
  }
  recur(0, {});
  return out;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const parent = await db.backtestSweep.findFirst({
    where: { id, userId: session.user.id },
    select: { symbol: true, startTime: true, endTime: true, strategyKey: true, startingCapital: true },
  });
  if (!parent) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = (await req.json()) as RefineBody;
  const cells = cartesian(body.axes);
  if (cells.length < 1 || cells.length > MAX_CELLS) {
    return NextResponse.json({ error: `cells must be 1..${MAX_CELLS}` }, { status: 400 });
  }

  const child = await db.backtestSweep.create({
    data: {
      userId: session.user.id,
      label: body.label ?? null,
      symbol: parent.symbol,
      startTime: parent.startTime,
      endTime: parent.endTime,
      strategyKey: parent.strategyKey,
      startingCapital: parent.startingCapital,
      axes: body.axes as Prisma.InputJsonValue,
      status: "queued",
      completedCount: 0,
      totalCount: cells.length,
      parentSweepId: id,
      rationale: body.rationale,
    },
  });

  return NextResponse.json({
    id: child.id,
    totalCount: child.totalCount,
    runs: cells.map((p, index) => ({ index, params: p })),
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/app/api/strategy/sweep/\[id\]/refine/route.ts
git commit -m "feat(folio): POST /api/strategy/sweep/[id]/refine — child sweep from parent"
```

---

### Task A7: Existing POST /api/strategy/backtest accepts sweepId

**Files:**
- Modify: `apps/folio/src/app/api/strategy/backtest/route.ts`

- [ ] **Step 1: Read the existing file**

Confirm it has `ExecuteRequestBody` interface and a `db.backtestRun.create({ data: { ... } })` call.

- [ ] **Step 2: Extend the request interface + persist sweepId**

In the `ExecuteRequestBody` (or equivalent input type), add:

```ts
sweepId?: string;
```

In the `db.backtestRun.create({ data: { ... } })` call, add as a sibling of `userId`, `symbol`, etc:

```ts
sweepId: body.sweepId ?? null,
```

If the TS type for `body` doesn't currently include `sweepId`, cast the body shape in the handler like:

```ts
const body = (await req.json()) as ExecuteRequestBody & { sweepId?: string };
```

- [ ] **Step 3: Type-check**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "api/strategy/backtest/route" | head
```

Expected: empty.

- [ ] **Step 4: Smoke test — submit an ordinary backtest (no sweepId), confirm still works**

In a browser at http://localhost:3001 — navigate to `/strategy/order-flow/backtest`, submit a run. Confirm redirect to `/sweep/[id]` (WRONG — should be `/backtest/[id]`) and that backtest persists as before.

Actually: submit ordinary run, then query DB:

```bash
docker exec folio-postgres psql -U folio -d folio -c "SELECT id, \"sweepId\" FROM \"BacktestRun\" ORDER BY \"createdAt\" DESC LIMIT 1;"
```

Expected: most recent run has `sweepId = null` (NULL). Ordinary flow unaffected.

- [ ] **Step 5: Commit**

```bash
git add apps/folio/src/app/api/strategy/backtest/route.ts
git commit -m "feat(folio): POST /api/strategy/backtest accepts optional sweepId"
```

---

## Phase B — Orchestrator library

### Task B1: sweep-runner + vitest tests

**Files:**
- Create: `apps/folio/src/lib/sweep-runner.ts`
- Create: `apps/folio/tests/lib/sweep-runner.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/folio/tests/lib/sweep-runner.test.ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import { runSweep, type SweepCell } from "@/lib/sweep-runner";

const PAYLOAD = {
  symbol: "BTCUSDT",
  start: "2025-06-01T00:00:00Z",
  end: "2025-06-02T00:00:00Z",
  strategy: "divergence_v1",
  starting_capital: "10000",
};

describe("runSweep", () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it("completes all cells when concurrency=4 and 8 cells given", async () => {
    const fetchCalls: string[] = [];
    const spy = vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : (input as Request).url;
      fetchCalls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/api/strategy/backtest")) {
        return new Response(JSON.stringify({ id: `run-${fetchCalls.length}`, status: "done" }), { status: 200 });
      }
      return new Response("", { status: 200 });
    });
    const cells: SweepCell[] = Array.from({ length: 8 }, (_, i) => ({ index: i, params: { x: i } }));
    const progress: Array<[number, string]> = [];
    await runSweep("sweep1", cells, PAYLOAD, (i, s) => progress.push([i, s]), 4);

    expect(progress.filter(([, s]) => s === "done")).toHaveLength(8);
    // 8 POST /api/strategy/backtest + 8 PATCH increments + 1 final PATCH
    expect(fetchCalls.filter((c) => c.includes("POST /api/strategy/backtest"))).toHaveLength(8);
    expect(fetchCalls.filter((c) => c.includes("PATCH /api/strategy/sweep/sweep1"))).toHaveLength(9);
    spy.mockRestore();
  });

  it("marks a failed cell as 'error' but keeps other cells running", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : (input as Request).url;
      if (url.endsWith("/api/strategy/backtest")) {
        const body = JSON.parse((init?.body as string) ?? "{}");
        if (body.params?.x === 2) return new Response(JSON.stringify({ error: "boom" }), { status: 500 });
        return new Response(JSON.stringify({ id: "ok", status: "done" }), { status: 200 });
      }
      return new Response("", { status: 200 });
    });
    const cells: SweepCell[] = Array.from({ length: 4 }, (_, i) => ({ index: i, params: { x: i } }));
    const progress: Array<[number, string]> = [];
    await runSweep("s", cells, PAYLOAD, (i, s) => progress.push([i, s]), 2);

    const byCell = new Map(progress.map(([i, s]) => [i, s]));
    expect(byCell.get(0)).toBe("done");
    expect(byCell.get(1)).toBe("done");
    expect(byCell.get(2)).toBe("error");
    expect(byCell.get(3)).toBe("done");
  });

  it("does not exceed the given concurrency", async () => {
    let inflight = 0;
    let peak = 0;
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : (input as Request).url;
      if (url.endsWith("/api/strategy/backtest")) {
        inflight++; peak = Math.max(peak, inflight);
        await new Promise((r) => setTimeout(r, 20));
        inflight--;
        return new Response(JSON.stringify({ id: "x" }), { status: 200 });
      }
      return new Response("", { status: 200 });
    });
    const cells: SweepCell[] = Array.from({ length: 12 }, (_, i) => ({ index: i, params: { x: i } }));
    await runSweep("s", cells, PAYLOAD, () => {}, 3);
    expect(peak).toBeLessThanOrEqual(3);
  });
});
```

- [ ] **Step 2: Run to verify failure**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec vitest run tests/lib/sweep-runner.test.ts 2>&1 | tail -10
```

Expected: FAIL (cannot find `@/lib/sweep-runner`).

- [ ] **Step 3: Implement sweep-runner.ts**

```ts
// apps/folio/src/lib/sweep-runner.ts
export type CellStatus = "pending" | "running" | "done" | "error";

export interface SweepCell {
  index: number;
  params: Record<string, number>;
}

export interface SweepPayload {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
}

export type OnProgress = (index: number, status: CellStatus, runId?: string) => void;

async function patchProgress(
  sweepId: string,
  body: { status?: string; completedCount?: number; completedAt?: string | null },
): Promise<void> {
  await fetch(`/api/strategy/sweep/${sweepId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function runCell(
  sweepId: string,
  cell: SweepCell,
  payload: SweepPayload,
  onProgress: OnProgress,
): Promise<"done" | "error"> {
  onProgress(cell.index, "running");
  try {
    const r = await fetch("/api/strategy/backtest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...payload, params: cell.params, sweepId }),
    });
    if (!r.ok) {
      onProgress(cell.index, "error");
      return "error";
    }
    const body = (await r.json()) as { id?: string };
    onProgress(cell.index, "done", body.id);
    return "done";
  } catch {
    onProgress(cell.index, "error");
    return "error";
  }
}

export async function runSweep(
  sweepId: string,
  cells: SweepCell[],
  payload: SweepPayload,
  onProgress: OnProgress,
  concurrency = 4,
): Promise<{ done: number; error: number }> {
  let completed = 0;
  let errored = 0;
  const queue = [...cells];

  async function worker() {
    while (queue.length > 0) {
      const cell = queue.shift();
      if (!cell) break;
      const result = await runCell(sweepId, cell, payload, onProgress);
      if (result === "done") {
        completed++;
        await patchProgress(sweepId, { completedCount: completed });
      } else {
        errored++;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, cells.length) }, () => worker()));

  const finalStatus = completed === 0 && errored > 0 ? "error" : "done";
  await patchProgress(sweepId, { status: finalStatus, completedAt: new Date().toISOString() });

  return { done: completed, error: errored };
}
```

- [ ] **Step 4: Run tests, expect pass**

```bash
pnpm exec vitest run tests/lib/sweep-runner.test.ts 2>&1 | tail -10
```

Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add apps/folio/src/lib/sweep-runner.ts apps/folio/tests/lib/sweep-runner.test.ts
git commit -m "feat(folio): sweep-runner orchestrator (concurrency pool + progress)"
```

---

## Phase C — Suggestion engine

### Task C1: build-sweep-suggestion + vitest tests

**Files:**
- Create: `apps/folio/src/lib/build-sweep-suggestion.ts`
- Create: `apps/folio/tests/lib/build-sweep-suggestion.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// apps/folio/tests/lib/build-sweep-suggestion.test.ts
import { describe, it, expect } from "vitest";
import { buildSweepSuggestion, type SweepSuggestionInput } from "@/lib/build-sweep-suggestion";

function makeRun(params: Record<string, number>, sharpe: number | null) {
  return { params, sharpe };
}

describe("buildSweepSuggestion", () => {
  it("widens outward when all cells lost money and peak is at an outer edge", () => {
    const input: SweepSuggestionInput = {
      axes: { lookback: [4, 8, 16, 32] },
      runs: [
        makeRun({ lookback: 4 }, -2.1),
        makeRun({ lookback: 8 }, -1.5),
        makeRun({ lookback: 16 }, -0.9),
        makeRun({ lookback: 32 }, -0.4),
      ],
    };
    const s = buildSweepSuggestion(input);
    expect(s.kind).toBe("widen");
    expect(s.newAxes?.lookback).toEqual([64, 128]);
  });

  it("refines around an interior peak", () => {
    const input: SweepSuggestionInput = {
      axes: { lookback: [4, 8, 16, 32] },
      runs: [
        makeRun({ lookback: 4 }, 0.1),
        makeRun({ lookback: 8 }, 0.5),
        makeRun({ lookback: 16 }, 1.42),
        makeRun({ lookback: 32 }, 0.8),
      ],
    };
    const s = buildSweepSuggestion(input);
    expect(s.kind).toBe("refine_around_peak");
    expect(s.newAxes?.lookback).toEqual([8, 12, 16, 24, 32]);
  });

  it("returns no_response when sharpe is nearly constant", () => {
    const input: SweepSuggestionInput = {
      axes: { lookback: [4, 8, 16] },
      runs: [
        makeRun({ lookback: 4 }, 0.3),
        makeRun({ lookback: 8 }, 0.31),
        makeRun({ lookback: 16 }, 0.29),
      ],
    };
    const s = buildSweepSuggestion(input);
    expect(s.kind).toBe("no_response");
    expect(s.newAxes).toBeNull();
  });

  it("returns no_suggestion on a profitable mixed-interior sweep", () => {
    // peak is interior and profitable → we'd refine; arrange peak at boundary but positive
    const input: SweepSuggestionInput = {
      axes: { lookback: [4, 8] },
      runs: [makeRun({ lookback: 4 }, 0.5), makeRun({ lookback: 8 }, 1.0)],
    };
    const s = buildSweepSuggestion(input);
    // peak at boundary but not all negative → fall through to no_suggestion
    expect(s.kind).toBe("no_suggestion");
  });

  it("ignores runs with null sharpe", () => {
    const input: SweepSuggestionInput = {
      axes: { lookback: [4, 8] },
      runs: [makeRun({ lookback: 4 }, null), makeRun({ lookback: 8 }, null)],
    };
    const s = buildSweepSuggestion(input);
    expect(s.kind).toBe("no_suggestion");
  });
});
```

- [ ] **Step 2: Run — expect fail**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec vitest run tests/lib/build-sweep-suggestion.test.ts 2>&1 | tail -5
```

Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

```ts
// apps/folio/src/lib/build-sweep-suggestion.ts
export type SweepSuggestionKind = "widen" | "refine_around_peak" | "no_response" | "no_suggestion";

export interface SweepSuggestionInput {
  axes: Record<string, number[]>;
  runs: Array<{ params: Record<string, number>; sharpe: number | null }>;
}

export interface SweepSuggestion {
  kind: SweepSuggestionKind;
  newAxes: Record<string, number[]> | null;
  rationale: string;
}

function round(n: number): number {
  return Math.round(n);
}

export function buildSweepSuggestion(input: SweepSuggestionInput): SweepSuggestion {
  const done = input.runs.filter((r) => typeof r.sharpe === "number");
  if (done.length === 0) {
    return { kind: "no_suggestion", newAxes: null, rationale: "No completed runs to analyze." };
  }

  const sharpes = done.map((r) => r.sharpe as number);
  const maxS = Math.max(...sharpes);
  const minS = Math.min(...sharpes);
  const range = maxS - minS;
  const stddev = Math.sqrt(sharpes.reduce((acc, v) => acc + (v - (sharpes.reduce((a, x) => a + x, 0) / sharpes.length)) ** 2, 0) / sharpes.length);

  // no_response — very flat response
  if (range < 0.05 || stddev < 0.05 * range) {
    return {
      kind: "no_response",
      newAxes: null,
      rationale: `Sharpe spread across the grid is only ${range.toFixed(3)} — these params don't meaningfully change outcomes. Try a different param or window.`,
    };
  }

  const peak = done.find((r) => r.sharpe === maxS)!;
  const axisNames = Object.keys(input.axes);
  const peakAtMax: Record<string, boolean> = {};
  const peakAtMin: Record<string, boolean> = {};
  for (const name of axisNames) {
    const values = input.axes[name];
    const max = Math.max(...values);
    const min = Math.min(...values);
    peakAtMax[name] = peak.params[name] === max;
    peakAtMin[name] = peak.params[name] === min;
  }
  const onBoundary = axisNames.some((n) => peakAtMax[n] || peakAtMin[n]);

  // widen — all cells losing and peak at an outer edge
  if (maxS < 0 && onBoundary) {
    const newAxes: Record<string, number[]> = {};
    for (const name of axisNames) {
      const values = input.axes[name];
      const max = Math.max(...values);
      const min = Math.min(...values);
      if (peakAtMax[name]) newAxes[name] = [round(max * 2), round(max * 4)];
      else if (peakAtMin[name]) newAxes[name] = [Math.max(1, round(min / 2)), Math.max(1, round(min / 4))];
      else newAxes[name] = [peak.params[name]];
      // dedupe against existing
      newAxes[name] = newAxes[name].filter((v) => !values.includes(v));
    }
    return {
      kind: "widen",
      newAxes,
      rationale: `All cells lost money; best cell is at an outer edge. Extending outward from the peak.`,
    };
  }

  // refine_around_peak — peak is strictly interior on every axis
  if (!onBoundary) {
    const newAxes: Record<string, number[]> = {};
    for (const name of axisNames) {
      const sorted = [...input.axes[name]].sort((a, b) => a - b);
      const v = peak.params[name];
      const idx = sorted.indexOf(v);
      const prev = sorted[idx - 1];
      const next = sorted[idx + 1];
      const midL = round((prev + v) / 2);
      const midR = round((v + next) / 2);
      newAxes[name] = [prev, midL, v, midR, next].filter((x, i, arr) => arr.indexOf(x) === i);
    }
    return {
      kind: "refine_around_peak",
      newAxes,
      rationale: `Peak at ${JSON.stringify(peak.params)}; refining with finer neighbors around it.`,
    };
  }

  return {
    kind: "no_suggestion",
    newAxes: null,
    rationale: "Sweep is useful as-is; consider trying different symbol/window or other params.",
  };
}
```

- [ ] **Step 4: Run tests, expect pass**

```bash
pnpm exec vitest run tests/lib/build-sweep-suggestion.test.ts 2>&1 | tail -10
```

Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
git add apps/folio/src/lib/build-sweep-suggestion.ts apps/folio/tests/lib/build-sweep-suggestion.test.ts
git commit -m "feat(folio): buildSweepSuggestion pure function + tests"
```

---

## Phase D — Launcher + history

### Task D1: sweep-strategies registry

**Files:**
- Create: `apps/folio/src/lib/sweep-strategies.ts`

- [ ] **Step 1: Write the registry**

```ts
// apps/folio/src/lib/sweep-strategies.ts
export interface SweepableParam {
  key: string;
  label: string;
  defaultValues: number[];
  min?: number;
  max?: number;
  description?: string;
}

export const SWEEP_STRATEGIES: Record<string, SweepableParam[]> = {
  divergence_v1: [
    {
      key: "divergence_lookback",
      label: "divergence_lookback",
      defaultValues: [4, 8, 16, 32],
      min: 2, max: 100,
      description: "Pivot window. More values = noisier. Larger = rarer.",
    },
    {
      key: "max_holding_bars",
      label: "max_holding_bars",
      defaultValues: [15, 30, 60, 120],
      min: 1, max: 5000,
      description: "Time-stop in bars. Longer = more room for thesis to play out.",
    },
  ],
};
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/lib/sweep-strategies.ts
git commit -m "feat(folio): sweep strategy axis registry (divergence_v1)"
```

---

### Task D2: SweepForm component

**Files:**
- Create: `apps/folio/src/components/strategy/sweep/SweepForm.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/folio/src/components/strategy/sweep/SweepForm.tsx
"use client";

import { useMemo, useState } from "react";
import { SWEEP_STRATEGIES, type SweepableParam } from "@/lib/sweep-strategies";

const MAX_CELLS = 64;

export interface SweepFormValues {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
  axes: Record<string, number[]>;
}

export interface SweepFormProps {
  onSubmit: (v: SweepFormValues) => void;
  pending?: boolean;
}

function parseValues(s: string): number[] | null {
  const parts = s.split(",").map((x) => x.trim()).filter(Boolean);
  const nums: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isFinite(n)) return null;
    nums.push(n);
  }
  return nums.length ? nums : null;
}

export function SweepForm({ onSubmit, pending = false }: SweepFormProps) {
  const [strategy, setStrategy] = useState("divergence_v1");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [start, setStart] = useState("2025-04-25T00:00");
  const [end, setEnd] = useState("2026-04-23T23:59");
  const [capital, setCapital] = useState("10000");

  const params = SWEEP_STRATEGIES[strategy] ?? [];
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(params.map((p) => [p.key, true])),
  );
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(params.map((p) => [p.key, p.defaultValues.join(", ")])),
  );

  const axes: Record<string, number[]> = useMemo(() => {
    const out: Record<string, number[]> = {};
    for (const p of params) {
      if (!checked[p.key]) continue;
      const nums = parseValues(values[p.key] ?? "");
      if (!nums) continue;
      out[p.key] = nums;
    }
    return out;
  }, [checked, values, params]);

  const totalCells = Object.values(axes).reduce((acc, arr) => acc * arr.length, 1);
  const validCount = Object.keys(axes).length > 0;
  const overCap = totalCells > MAX_CELLS;
  const canLaunch = validCount && !overCap && !pending;

  function submit() {
    onSubmit({
      symbol,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      strategy,
      starting_capital: capital,
      axes,
    });
  }

  const inputStyle: React.CSSProperties = {
    padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 4,
    background: "var(--card)", color: "var(--text)", fontSize: 13,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  };

  return (
    <section className="card" style={{ padding: 20 }}>
      <div className="label" style={{ marginBottom: 14 }}>Launch a new sweep</div>
      <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center", marginBottom: 10 }}>
        <label className="label">Symbol</label>
        <input style={inputStyle} value={symbol} onChange={(e) => setSymbol(e.target.value)} />
        <label className="label">Strategy</label>
        <select style={inputStyle} value={strategy} onChange={(e) => setStrategy(e.target.value)}>
          {Object.keys(SWEEP_STRATEGIES).map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <label className="label">Start</label>
        <input style={inputStyle} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
        <label className="label">End</label>
        <input style={inputStyle} type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        <label className="label">Capital ($)</label>
        <input style={inputStyle} value={capital} onChange={(e) => setCapital(e.target.value)} />
      </div>

      <div className="label" style={{ margin: "18px 0 8px" }}>Axes · tick to sweep, comma-separated values</div>
      {params.map((p: SweepableParam) => (
        <div key={p.key} style={{ display: "grid", gridTemplateColumns: "28px 220px 1fr 80px", gap: 10, alignItems: "center", margin: "6px 0" }}>
          <input type="checkbox" checked={checked[p.key] ?? false} onChange={(e) => setChecked((c) => ({ ...c, [p.key]: e.target.checked }))} />
          <span style={{ fontSize: 13, color: "var(--text)" }}>{p.label}</span>
          <input style={{ ...inputStyle, opacity: checked[p.key] ? 1 : 0.4 }} disabled={!checked[p.key]}
                 value={values[p.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [p.key]: e.target.value }))} />
          <span style={{ fontSize: 12, color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {parseValues(values[p.key] ?? "")?.length ?? 0} values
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
          style={{ background: canLaunch ? "var(--text)" : "var(--section-bg)", color: canLaunch ? "var(--bg)" : "var(--text-muted)", border: "1px solid var(--border)", cursor: canLaunch ? "pointer" : "default" }}
        >
          {pending ? "Launching…" : "Launch"}
        </button>
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Type-check**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "sweep/SweepForm" | head
```

Expected: empty.

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/components/strategy/sweep/SweepForm.tsx
git commit -m "feat(folio): SweepForm launcher (axes + cell count + cap)"
```

---

### Task D3: SweepHistoryList component

**Files:**
- Create: `apps/folio/src/components/strategy/sweep/SweepHistoryList.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/folio/src/components/strategy/sweep/SweepHistoryList.tsx
"use client";

import Link from "next/link";

export interface SweepListItem {
  id: string;
  label: string | null;
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  status: string;
  completed_count: number;
  total_count: number;
  parent_sweep_id: string | null;
  created_at: string;
  best_sharpe: number | null;
  best_final_equity: number | null;
}

export interface SweepHistoryListProps {
  sweeps: SweepListItem[];
  strategyId: string;
}

export function SweepHistoryList({ sweeps, strategyId }: SweepHistoryListProps) {
  if (sweeps.length === 0) {
    return <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No sweeps yet. Launch your first one below.</p>;
  }

  // Group by parent to render children indented
  const byParent = new Map<string | null, SweepListItem[]>();
  for (const s of sweeps) {
    const key = s.parent_sweep_id;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(s);
  }

  const rows: Array<{ s: SweepListItem; depth: number }> = [];
  function visit(parentId: string | null, depth: number) {
    const children = byParent.get(parentId) ?? [];
    for (const child of children) {
      rows.push({ s: child, depth });
      visit(child.id, depth + 1);
    }
  }
  visit(null, 0);
  // any sweeps whose parent is missing from the list (e.g. pagination): render at depth 0
  for (const s of sweeps) {
    if (s.parent_sweep_id && !sweeps.some((x) => x.id === s.parent_sweep_id) && !rows.some((r) => r.s.id === s.id)) {
      rows.push({ s, depth: 0 });
    }
  }

  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4 }}>
      {rows.map(({ s, depth }) => (
        <li key={s.id}>
          <Link
            href={`/strategy/${strategyId}/sweep/${s.id}`}
            style={{
              display: "grid",
              gridTemplateColumns: "100px 1fr 80px 90px 100px 90px",
              gap: 10,
              alignItems: "center",
              padding: "8px 12px",
              paddingLeft: 12 + depth * 20,
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 4,
              color: "var(--text)",
              textDecoration: "none",
              fontSize: 13,
              fontVariantNumeric: "tabular-nums",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            }}
          >
            <span>{s.symbol}</span>
            <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>
              {s.label ? s.label + " · " : ""}{s.start.slice(0, 10)} → {s.end.slice(0, 10)}
            </span>
            <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em",
              color: s.status === "done" ? "var(--positive)" : s.status === "error" ? "var(--negative)" : "var(--text-muted)" }}>
              {s.status}
            </span>
            <span>{s.completed_count}/{s.total_count}</span>
            <span>{s.best_final_equity != null ? `$${Math.round(s.best_final_equity)}` : "—"}</span>
            <span style={{ color: "var(--text-subtle)", fontSize: 11 }}>
              Sharpe {s.best_sharpe?.toFixed(2) ?? "—"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/sweep/SweepHistoryList.tsx
git commit -m "feat(folio): SweepHistoryList with indented child chains"
```

---

### Task D4: Index page — `/strategy/[strategyId]/sweep/page.tsx`

**Files:**
- Create: `apps/folio/src/app/strategy/[strategyId]/sweep/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
// apps/folio/src/app/strategy/[strategyId]/sweep/page.tsx
"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { SweepForm, type SweepFormValues } from "@/components/strategy/sweep/SweepForm";
import { SweepHistoryList, type SweepListItem } from "@/components/strategy/sweep/SweepHistoryList";
import { runSweep, type SweepCell } from "@/lib/sweep-runner";

export default function SweepIndexPage(props: { params: Promise<{ strategyId: string }> }) {
  const { strategyId } = use(props.params);
  const router = useRouter();
  const [sweeps, setSweeps] = useState<SweepListItem[] | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetch("/api/strategy/sweep").then((r) => r.ok ? r.json() : []).then(setSweeps).catch(() => setSweeps([]));
  }, []);

  async function submit(v: SweepFormValues) {
    setPending(true);
    try {
      const r = await fetch("/api/strategy/sweep", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(v),
      });
      if (!r.ok) { setPending(false); return; }
      const body = (await r.json()) as { id: string; runs: SweepCell[] };
      router.push(`/strategy/${strategyId}/sweep/${body.id}`);
      void runSweep(body.id, body.runs, {
        symbol: v.symbol, start: v.start, end: v.end, strategy: v.strategy, starting_capital: v.starting_capital,
      }, () => {});
    } finally {
      setPending(false);
    }
  }

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <nav style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
        <Link href={`/strategy/${strategyId}`} style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>← strategy</Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div className="label">Strategy · Sweeps</div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>Parameter sweeps</h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
          Launch an N-axis grid of backtests; compare all cells; refine from the best.
        </p>
      </header>

      <h2 className="label" style={{ margin: "0 0 12px" }}>Past sweeps</h2>
      {sweeps === null ? (
        <div style={{ color: "var(--text-muted)" }}>Loading…</div>
      ) : (
        <SweepHistoryList sweeps={sweeps} strategyId={strategyId} />
      )}

      <div style={{ marginTop: 32 }}>
        <SweepForm onSubmit={submit} pending={pending} />
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Visual smoke test**

Visit http://localhost:3001/strategy/order-flow/sweep — page renders, history says "No sweeps yet", launcher form is below.

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/app/strategy/\[strategyId\]/sweep/page.tsx
git commit -m "feat(folio): sweep index page — history + launcher"
```

---

## Phase E — Detail components + page

### Task E1: SweepProgressGrid component

**Files:**
- Create: `apps/folio/src/components/strategy/sweep/SweepProgressGrid.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/folio/src/components/strategy/sweep/SweepProgressGrid.tsx
"use client";

import { Fragment } from "react";

export interface SweepProgressRow {
  params: Record<string, number>;
  status: string; // 'pending' | 'running' | 'done' | 'error'
}

export interface SweepProgressGridProps {
  axes: Record<string, number[]>;
  rows: SweepProgressRow[];
}

function glyph(status: string): string {
  if (status === "done") return "✓";
  if (status === "running") return "⟳";
  if (status === "error") return "✗";
  return "·";
}

function color(status: string): string {
  if (status === "done") return "var(--positive)";
  if (status === "running") return "var(--warning)";
  if (status === "error") return "var(--negative)";
  return "var(--text-muted)";
}

export function SweepProgressGrid({ axes, rows }: SweepProgressGridProps) {
  const axisNames = Object.keys(axes);
  const byParams = new Map(rows.map((r) => [JSON.stringify(r.params), r.status]));

  if (axisNames.length === 2) {
    const [a, b] = axisNames;
    return (
      <div className="card" style={{ padding: 16 }}>
        <div className="label" style={{ marginBottom: 10 }}>Progress · {a} × {b}</div>
        <div style={{ display: "grid", gridTemplateColumns: `80px repeat(${axes[b].length}, 1fr)`, gap: 4 }}>
          <div />
          {axes[b].map((v) => (
            <div key={v} style={{ fontSize: 11, color: "var(--text-muted)", textAlign: "center", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{a === b ? "" : `${b}=${v}`}</div>
          ))}
          {axes[a].map((av) => (
            <Fragment key={`row-${av}`}>
              <div style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{a}={av}</div>
              {axes[b].map((bv) => {
                const status = byParams.get(JSON.stringify({ [a]: av, [b]: bv })) ?? "pending";
                return (
                  <div key={`${av}-${bv}`} style={{ padding: 8, textAlign: "center", color: color(status), background: "var(--section-bg)", borderRadius: 4, fontSize: 14 }}>
                    {glyph(status)}
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>
    );
  }

  // fallback — flat list
  return (
    <div className="card" style={{ padding: 16 }}>
      <div className="label" style={{ marginBottom: 10 }}>Progress · {rows.filter((r) => r.status === "done").length} / {rows.length} done</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {rows.map((r, i) => (
          <span key={i} title={JSON.stringify(r.params)} style={{ padding: "4px 8px", borderRadius: 4, background: "var(--section-bg)", color: color(r.status), fontSize: 12, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {glyph(r.status)}
          </span>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/sweep/SweepProgressGrid.tsx
git commit -m "feat(folio): SweepProgressGrid (2D grid when N=2, flat otherwise)"
```

---

### Task E2: SweepTable with Pareto highlight

**Files:**
- Create: `apps/folio/src/components/strategy/sweep/SweepTable.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/folio/src/components/strategy/sweep/SweepTable.tsx
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface SweepTableRun {
  id: string;
  params: Record<string, number>;
  sharpe: number | null;
  final_equity: string | null;
  win_rate: number | null;
  profit_factor: number | null;
  trade_count: number | null;
}

export interface SweepTableProps {
  runs: SweepTableRun[];
  axisNames: string[];
  strategyId: string;
}

type SortKey = "sharpe" | "final_equity" | "win_rate" | "profit_factor" | "trade_count";

function paretoIndices(runs: SweepTableRun[]): Set<number> {
  // Pareto on (sharpe, final_equity) — both higher is better. Null values excluded.
  const points = runs.map((r, i) => ({
    i,
    s: r.sharpe ?? -Infinity,
    f: r.final_equity ? parseFloat(r.final_equity) : -Infinity,
  }));
  const out = new Set<number>();
  for (const p of points) {
    const dominated = points.some((q) => q !== p && q.s >= p.s && q.f >= p.f && (q.s > p.s || q.f > p.f));
    if (!dominated) out.add(p.i);
  }
  return out;
}

export function SweepTable({ runs, axisNames, strategyId }: SweepTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("sharpe");
  const [desc, setDesc] = useState(true);

  const sorted = useMemo(() => {
    const copy = [...runs];
    copy.sort((a, b) => {
      const av = (a as unknown as Record<string, number | string | null>)[sortKey];
      const bv = (b as unknown as Record<string, number | string | null>)[sortKey];
      const an = typeof av === "string" ? parseFloat(av) : (av ?? -Infinity);
      const bn = typeof bv === "string" ? parseFloat(bv) : (bv ?? -Infinity);
      return desc ? Number(bn) - Number(an) : Number(an) - Number(bn);
    });
    return copy;
  }, [runs, sortKey, desc]);

  const pareto = useMemo(() => paretoIndices(runs), [runs]);
  const runIdToOriginalIndex = useMemo(() => new Map(runs.map((r, i) => [r.id, i])), [runs]);

  function flip(k: SortKey) {
    if (sortKey === k) setDesc((d) => !d);
    else { setSortKey(k); setDesc(true); }
  }

  const HeaderCell = ({ k, label, align }: { k: SortKey; label: string; align?: "right" }) => (
    <th onClick={() => flip(k)} style={{ cursor: "pointer", textAlign: align ?? "left", padding: "8px 10px", borderBottom: "1px solid var(--border)", fontSize: 10, textTransform: "uppercase", letterSpacing: ".12em", color: "var(--text-muted)", fontWeight: 500 }}>
      {label} {sortKey === k ? (desc ? "↓" : "↑") : ""}
    </th>
  );

  return (
    <div className="card" style={{ padding: 0, overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontVariantNumeric: "tabular-nums", fontSize: 13 }}>
        <thead>
          <tr>
            {axisNames.map((n) => (
              <th key={n} style={{ textAlign: "left", padding: "8px 10px", borderBottom: "1px solid var(--border)", fontSize: 10, textTransform: "uppercase", letterSpacing: ".12em", color: "var(--text-muted)", fontWeight: 500 }}>{n}</th>
            ))}
            <HeaderCell k="sharpe" label="sharpe" align="right" />
            <HeaderCell k="final_equity" label="final $" align="right" />
            <HeaderCell k="win_rate" label="win %" align="right" />
            <HeaderCell k="profit_factor" label="pf" align="right" />
            <HeaderCell k="trade_count" label="trades" align="right" />
            <th style={{ width: 60 }} />
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const origIdx = runIdToOriginalIndex.get(r.id) ?? -1;
            const isPareto = pareto.has(origIdx);
            return (
              <tr key={r.id} style={{ background: isPareto ? "color-mix(in srgb, var(--positive) 8%, transparent)" : undefined }}>
                {axisNames.map((n) => <td key={n} style={{ padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>{r.params[n]}</td>)}
                <td style={{ textAlign: "right", padding: "6px 10px", borderBottom: "1px solid var(--section-bg)", color: (r.sharpe ?? 0) >= 0 ? "var(--positive)" : "var(--negative)" }}>{r.sharpe?.toFixed(2) ?? "—"}</td>
                <td style={{ textAlign: "right", padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>{r.final_equity ? `$${Math.round(parseFloat(r.final_equity))}` : "—"}</td>
                <td style={{ textAlign: "right", padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>{r.win_rate != null ? `${(r.win_rate * 100).toFixed(0)}%` : "—"}</td>
                <td style={{ textAlign: "right", padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>{r.profit_factor != null && isFinite(r.profit_factor) ? r.profit_factor.toFixed(2) : "—"}</td>
                <td style={{ textAlign: "right", padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>{r.trade_count ?? "—"}</td>
                <td style={{ padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>
                  <Link href={`/strategy/${strategyId}/backtest/${r.id}`} style={{ fontSize: 11, color: "var(--text-muted)" }}>open →</Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/sweep/SweepTable.tsx
git commit -m "feat(folio): SweepTable sortable + Pareto highlight"
```

---

### Task E3: SweepHeatmap component

**Files:**
- Create: `apps/folio/src/components/strategy/sweep/SweepHeatmap.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/folio/src/components/strategy/sweep/SweepHeatmap.tsx
"use client";

import ReactECharts from "echarts-for-react";
import { useState } from "react";

export interface SweepHeatmapRun {
  params: Record<string, number>;
  sharpe: number | null;
  final_equity: string | null;
  profit_factor: number | null;
}

export interface SweepHeatmapProps {
  axes: Record<string, number[]>;
  runs: SweepHeatmapRun[];
}

type Metric = "sharpe" | "final_equity" | "profit_factor";

function extract(r: SweepHeatmapRun, m: Metric): number | null {
  if (m === "sharpe") return r.sharpe;
  if (m === "final_equity") return r.final_equity ? parseFloat(r.final_equity) : null;
  if (m === "profit_factor") return r.profit_factor;
  return null;
}

export function SweepHeatmap({ axes, runs }: SweepHeatmapProps) {
  const [metric, setMetric] = useState<Metric>("sharpe");
  const axisNames = Object.keys(axes);
  if (axisNames.length !== 2) {
    return <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Heatmap requires exactly 2 swept axes. This sweep has {axisNames.length}.</p>;
  }
  const [xName, yName] = axisNames;
  const xs = axes[xName];
  const ys = axes[yName];
  const data: Array<[number, number, number]> = [];
  let minV = Infinity, maxV = -Infinity;
  for (const r of runs) {
    const v = extract(r, metric);
    if (v == null) continue;
    const xi = xs.indexOf(r.params[xName]);
    const yi = ys.indexOf(r.params[yName]);
    if (xi < 0 || yi < 0) continue;
    data.push([xi, yi, v]);
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const option = {
    tooltip: { position: "top", formatter: (p: { data: [number, number, number] }) => `${xName}=${xs[p.data[0]]}<br/>${yName}=${ys[p.data[1]]}<br/>${metric}: ${p.data[2].toFixed(3)}` },
    grid: { left: 80, right: 20, top: 20, bottom: 50 },
    xAxis: { type: "category", data: xs.map(String), name: xName, nameLocation: "middle", nameGap: 26 },
    yAxis: { type: "category", data: ys.map(String), name: yName, nameLocation: "middle", nameGap: 56 },
    visualMap: { min: minV === Infinity ? 0 : minV, max: maxV === -Infinity ? 1 : maxV, calculable: true, orient: "horizontal", left: "center", bottom: 8, inRange: { color: ["#C4786A", "#EDE8E3", "#7A9B76"] } },
    series: [{ type: "heatmap", data, label: { show: true, formatter: (p: { data: [number, number, number] }) => p.data[2].toFixed(2) } }],
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
        <select value={metric} onChange={(e) => setMetric(e.target.value as Metric)} style={{ padding: "4px 8px", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)", fontSize: 12 }}>
          <option value="sharpe">sharpe</option>
          <option value="final_equity">final $</option>
          <option value="profit_factor">profit factor</option>
        </select>
      </div>
      <div className="card" style={{ padding: 16 }}>
        <ReactECharts option={option} style={{ height: 360 }} />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/sweep/SweepHeatmap.tsx
git commit -m "feat(folio): SweepHeatmap (2-axis ECharts + metric picker)"
```

---

### Task E4: SweepScatter component

**Files:**
- Create: `apps/folio/src/components/strategy/sweep/SweepScatter.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/folio/src/components/strategy/sweep/SweepScatter.tsx
"use client";

import ReactECharts from "echarts-for-react";
import { useState } from "react";

export interface SweepScatterRun {
  params: Record<string, number>;
  sharpe: number | null;
  final_equity: string | null;
  profit_factor: number | null;
  trade_count: number | null;
}

export interface SweepScatterProps {
  axisNames: string[];
  runs: SweepScatterRun[];
}

const METRICS = ["sharpe", "final_equity", "profit_factor", "trade_count"] as const;
type Metric = typeof METRICS[number];

function extractMetric(r: SweepScatterRun, m: Metric): number | null {
  if (m === "sharpe") return r.sharpe;
  if (m === "final_equity") return r.final_equity ? parseFloat(r.final_equity) : null;
  if (m === "profit_factor") return r.profit_factor;
  if (m === "trade_count") return r.trade_count;
  return null;
}

export function SweepScatter({ axisNames, runs }: SweepScatterProps) {
  const [xAxis, setXAxis] = useState<string>(axisNames[0] ?? "");
  const [yMetric, setYMetric] = useState<Metric>("sharpe");
  const [color, setColor] = useState<string>("(none)");

  const selectStyle = { padding: "4px 8px", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)", fontSize: 12, marginLeft: 6 };

  const hasColor = color !== "(none)";
  const colorVals = hasColor ? Array.from(new Set(runs.map((r) => r.params[color]))).sort((a, b) => a - b) : [];
  const palette = ["#7A9B76", "#C4A55A", "#8A7F76", "#C4786A", "#5A8A8A", "#9B6B8F", "#6B8FC4", "#C4B0786A"];

  const series = hasColor
    ? colorVals.map((cv, i) => ({
        type: "scatter" as const,
        name: `${color}=${cv}`,
        data: runs.filter((r) => r.params[color] === cv).map((r) => [r.params[xAxis], extractMetric(r, yMetric)]).filter((p) => p[1] != null),
        itemStyle: { color: palette[i % palette.length] },
        symbolSize: 10,
      }))
    : [{ type: "scatter" as const, name: yMetric, data: runs.map((r) => [r.params[xAxis], extractMetric(r, yMetric)]).filter((p) => p[1] != null), itemStyle: { color: "var(--text)" }, symbolSize: 10 }];

  const option = {
    tooltip: { trigger: "item", formatter: (p: { seriesName: string; value: [number, number] }) => `${xAxis}=${p.value[0]}<br/>${yMetric}=${p.value[1]?.toFixed(3) ?? "—"}${hasColor ? `<br/>${p.seriesName}` : ""}` },
    legend: hasColor ? { top: 0 } : undefined,
    grid: { left: 60, right: 20, top: hasColor ? 40 : 20, bottom: 50 },
    xAxis: { type: "value", name: xAxis, nameLocation: "middle", nameGap: 26, scale: true },
    yAxis: { type: "value", name: yMetric, nameLocation: "middle", nameGap: 40, scale: true },
    series,
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10, fontSize: 12, color: "var(--text-muted)" }}>
        <label>X<select style={selectStyle} value={xAxis} onChange={(e) => setXAxis(e.target.value)}>{axisNames.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <label style={{ marginLeft: 12 }}>Y<select style={selectStyle} value={yMetric} onChange={(e) => setYMetric(e.target.value as Metric)}>{METRICS.map((m) => <option key={m} value={m}>{m}</option>)}</select></label>
        <label style={{ marginLeft: 12 }}>color<select style={selectStyle} value={color} onChange={(e) => setColor(e.target.value)}>
          <option>(none)</option>
          {axisNames.filter((n) => n !== xAxis).map((n) => <option key={n} value={n}>{n}</option>)}
        </select></label>
      </div>
      <div className="card" style={{ padding: 16 }}>
        <ReactECharts option={option} style={{ height: 360 }} />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/sweep/SweepScatter.tsx
git commit -m "feat(folio): SweepScatter with X/Y/color pickers (ECharts)"
```

---

### Task E5: SweepRefineCard component

**Files:**
- Create: `apps/folio/src/components/strategy/sweep/SweepRefineCard.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/folio/src/components/strategy/sweep/SweepRefineCard.tsx
"use client";

import type { SweepSuggestion } from "@/lib/build-sweep-suggestion";

export interface SweepRefineCardProps {
  suggestion: SweepSuggestion;
  onRefine: (newAxes: Record<string, number[]>, rationale: string) => void;
  pending?: boolean;
}

export function SweepRefineCard({ suggestion, onRefine, pending = false }: SweepRefineCardProps) {
  const canRefine = suggestion.kind !== "no_suggestion" && suggestion.kind !== "no_response" && suggestion.newAxes !== null;

  return (
    <div className="card" style={{ background: "var(--warning-bg)", border: "1px solid var(--warning)", borderRadius: 12, padding: "18px 20px" }}>
      <div className="label" style={{ color: "var(--warning)", marginBottom: 8 }}>Refine · auto-derived</div>
      <div style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 10 }}>
        <b>{suggestion.kind}</b> — {suggestion.rationale}
      </div>
      {canRefine && (
        <>
          <div style={{ fontSize: 12, color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", marginBottom: 12 }}>
            Proposed axes:
            <pre style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{JSON.stringify(suggestion.newAxes, null, 2)}</pre>
          </div>
          <button
            onClick={() => onRefine(suggestion.newAxes!, suggestion.rationale)}
            disabled={pending}
            className="pill"
            style={{ background: pending ? "var(--section-bg)" : "var(--text)", color: pending ? "var(--text-muted)" : "var(--bg)", border: "1px solid var(--border)", cursor: pending ? "default" : "pointer" }}
          >
            {pending ? "Refining…" : "Launch refinement"}
          </button>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/folio/src/components/strategy/sweep/SweepRefineCard.tsx
git commit -m "feat(folio): SweepRefineCard (rationale + refine button)"
```

---

### Task E6: Detail page — `/sweep/[id]/page.tsx`

**Files:**
- Create: `apps/folio/src/app/strategy/[strategyId]/sweep/[id]/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
// apps/folio/src/app/strategy/[strategyId]/sweep/[id]/page.tsx
"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { SweepProgressGrid, type SweepProgressRow } from "@/components/strategy/sweep/SweepProgressGrid";
import { SweepTable } from "@/components/strategy/sweep/SweepTable";
import { SweepHeatmap } from "@/components/strategy/sweep/SweepHeatmap";
import { SweepScatter } from "@/components/strategy/sweep/SweepScatter";
import { SweepRefineCard } from "@/components/strategy/sweep/SweepRefineCard";
import { buildSweepSuggestion } from "@/lib/build-sweep-suggestion";

interface SweepRun {
  id: string;
  params: Record<string, number>;
  status: string;
  final_equity: string | null;
  sharpe: number | null;
  max_drawdown_pct: number | null;
  win_rate: number | null;
  profit_factor: number | null;
  trade_count: number | null;
}

interface SweepDetail {
  id: string;
  label: string | null;
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
  axes: Record<string, number[]>;
  status: string;
  completed_count: number;
  total_count: number;
  parent: { id: string; label: string | null } | null;
  children: Array<{ id: string; label: string | null; status: string }>;
  rationale: string | null;
  runs: SweepRun[];
}

type Tab = "table" | "heatmap" | "scatter";

export default function SweepDetailPage(props: { params: Promise<{ strategyId: string; id: string }> }) {
  const { strategyId, id } = use(props.params);
  const router = useRouter();
  const [sweep, setSweep] = useState<SweepDetail | null>(null);
  const [tab, setTab] = useState<Tab>("table");
  const [refining, setRefining] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const r = await fetch(`/api/strategy/sweep/${id}`);
      if (!r.ok || cancelled) return;
      const body = (await r.json()) as SweepDetail;
      if (!cancelled) setSweep(body);
    }
    load();
    const t = setInterval(() => {
      // poll while running
      if (sweep?.status === "queued" || sweep?.status === "running") load();
    }, 2000);
    return () => { cancelled = true; clearInterval(t); };
  }, [id, sweep?.status]);

  const axisNames = useMemo(() => (sweep ? Object.keys(sweep.axes) : []), [sweep]);
  const suggestion = useMemo(() => {
    if (!sweep || sweep.status !== "done") return null;
    return buildSweepSuggestion({
      axes: sweep.axes,
      runs: sweep.runs.map((r) => ({ params: r.params, sharpe: r.sharpe })),
    });
  }, [sweep]);

  async function handleRefine(newAxes: Record<string, number[]>, rationale: string) {
    if (!sweep) return;
    setRefining(true);
    try {
      const r = await fetch(`/api/strategy/sweep/${sweep.id}/refine`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ axes: newAxes, rationale }),
      });
      if (!r.ok) return;
      const body = (await r.json()) as { id: string };
      router.push(`/strategy/${strategyId}/sweep/${body.id}`);
    } finally {
      setRefining(false);
    }
  }

  const progressRows: SweepProgressRow[] = useMemo(() => {
    if (!sweep) return [];
    return sweep.runs.map((r) => ({ params: r.params, status: r.status === "done" ? "done" : r.status === "error" ? "error" : r.status === "running" ? "running" : "pending" }));
  }, [sweep]);

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <nav style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
        <Link href={`/strategy/${strategyId}/sweep`} style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>← sweeps</Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div className="label">Strategy · Sweep · {id.slice(0, 8)}</div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>
          {sweep ? `${sweep.symbol} · ${sweep.start.slice(0, 10)} → ${sweep.end.slice(0, 10)}` : "Loading…"}
        </h1>
        {sweep && (
          <p style={{ fontSize: 13, color: "var(--text-subtle)", margin: "10px 0 0" }}>
            Status: {sweep.status} · {sweep.completed_count}/{sweep.total_count} complete
            {sweep.parent && <> · parent: <Link href={`/strategy/${strategyId}/sweep/${sweep.parent.id}`} style={{ color: "var(--text-muted)" }}>{sweep.parent.id.slice(0, 8)}</Link></>}
          </p>
        )}
      </header>

      {sweep && sweep.rationale && sweep.parent && (
        <div className="card" style={{ background: "var(--warning-bg)", border: "1px solid var(--warning)", padding: "14px 18px", marginBottom: 20 }}>
          <div className="label" style={{ color: "var(--warning)", marginBottom: 6 }}>Refined from parent</div>
          <div style={{ fontSize: 13 }}>{sweep.rationale}</div>
        </div>
      )}

      {sweep && (sweep.status === "queued" || sweep.status === "running") && (
        <div style={{ marginBottom: 20 }}>
          <SweepProgressGrid axes={sweep.axes} rows={progressRows} />
        </div>
      )}

      {sweep && sweep.status === "done" && suggestion && (
        <div style={{ marginBottom: 20 }}>
          <SweepRefineCard suggestion={suggestion} onRefine={handleRefine} pending={refining} />
        </div>
      )}

      {sweep && (
        <>
          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
            {([["table", "Table"], ["heatmap", "Heatmap"], ["scatter", "Scatter"]] as Array<[Tab, string]>).map(([k, label]) => {
              const disabled = k === "heatmap" && axisNames.length !== 2;
              const selected = tab === k;
              return (
                <button
                  key={k}
                  onClick={() => !disabled && setTab(k)}
                  disabled={disabled}
                  className="pill"
                  style={{ background: selected ? "var(--text)" : "var(--section-bg)", color: selected ? "var(--bg)" : disabled ? "var(--text-muted)" : "var(--text-subtle)", border: "1px solid var(--border)", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1 }}
                >
                  {label}{disabled && " (N=2 only)"}
                </button>
              );
            })}
          </div>
          {tab === "table" && <SweepTable runs={sweep.runs.map((r) => ({ id: r.id, params: r.params, sharpe: r.sharpe, final_equity: r.final_equity, win_rate: r.win_rate, profit_factor: r.profit_factor, trade_count: r.trade_count }))} axisNames={axisNames} strategyId={strategyId} />}
          {tab === "heatmap" && <SweepHeatmap axes={sweep.axes} runs={sweep.runs.map((r) => ({ params: r.params, sharpe: r.sharpe, final_equity: r.final_equity, profit_factor: r.profit_factor }))} />}
          {tab === "scatter" && <SweepScatter axisNames={axisNames} runs={sweep.runs.map((r) => ({ params: r.params, sharpe: r.sharpe, final_equity: r.final_equity, profit_factor: r.profit_factor, trade_count: r.trade_count }))} />}
        </>
      )}
    </section>
  );
}
```

- [ ] **Step 2: Type-check**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | grep -iE "sweep/\[id\]/page" | head
```

Expected: empty.

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/app/strategy/\[strategyId\]/sweep/\[id\]/page.tsx
git commit -m "feat(folio): sweep detail page — progress + refine + tabbed views"
```

---

## Phase F — Polish + end-to-end

### Task F1: Strategy sidebar link

**Files:**
- Modify: `apps/folio/src/components/strategy/StrategySidebar.tsx`

- [ ] **Step 1: Read the existing SECTIONS array**

- [ ] **Step 2: Insert a "Sweep" entry right after "Backtest"**

Find:
```ts
const SECTIONS: Section[] = [
  { slug: "chart", label: "Chart & features" },
  { slug: "docs", label: "Documentation" },
  { slug: "backtest", label: "Backtest" },
  { slug: "live", label: "Live trading", soon: true },
];
```

Replace with:
```ts
const SECTIONS: Section[] = [
  { slug: "chart", label: "Chart & features" },
  { slug: "docs", label: "Documentation" },
  { slug: "backtest", label: "Backtest" },
  { slug: "sweep", label: "Sweep" },
  { slug: "live", label: "Live trading", soon: true },
];
```

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/components/strategy/StrategySidebar.tsx
git commit -m "feat(folio): sidebar nav for sweep section"
```

---

### Task F2: End-to-end smoke test

- [ ] **Step 1: Full regression**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api && uv run pytest -q 2>&1 | tail -3
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec vitest run 2>&1 | tail -5
```

Expected: strategy-api ≥277 passed; folio vitest all green.

- [ ] **Step 2: Full repo type-check**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio && pnpm exec tsc --noEmit 2>&1 | tail -20
```

Expected: only pre-existing errors (`scan/route.ts`, `accounts/[id]/page.tsx`, `upload/page.tsx`, `activity.ts`, `user.ts`, `hvn.test.ts`). No new errors referencing any sweep file.

- [ ] **Step 3: Verify routes**

```bash
curl -sS -o /dev/null -w "POST sweep create: HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/sweep -H 'content-type: application/json' -d '{}'
curl -sS -o /dev/null -w "GET sweep list:   HTTP %{http_code}\n" http://localhost:3001/api/strategy/sweep
curl -sS -o /dev/null -w "GET sweep detail: HTTP %{http_code}\n" http://localhost:3001/api/strategy/sweep/nonexistent
curl -sS -o /dev/null -w "PATCH sweep:      HTTP %{http_code}\n" -X PATCH http://localhost:3001/api/strategy/sweep/nonexistent -H 'content-type: application/json' -d '{}'
curl -sS -o /dev/null -w "POST refine:      HTTP %{http_code}\n" -X POST http://localhost:3001/api/strategy/sweep/nonexistent/refine -H 'content-type: application/json' -d '{}'
```

Expected: all 5 return HTTP 401 (unauthenticated). No 404s, no 500s — routes all exist.

- [ ] **Step 4: Browser E2E smoke (authenticated)**

In your browser logged in at http://localhost:3001:
1. Navigate to http://localhost:3001/strategy/order-flow/sweep — page loads, shows "No sweeps yet", launcher below.
2. In the launcher: symbol=BTCUSDT, strategy=divergence_v1, start=2025-06-01T00:00, end=2025-06-04T23:59, capital=10000.
3. Check `divergence_lookback` with `4, 8, 16`; check `max_holding_bars` with `15, 30`. Total cells: 6. Est. time: ~15s.
4. Click Launch — redirect to `/sweep/<id>`, see the 2D progress grid (2×3) with all cells initially `·` (pending).
5. Within 15–30 seconds, watch the grid flip to `⟳` (running) then `✓` (done). Browser devtools Network should show ~6 POSTs to `/api/strategy/backtest` with 4 concurrent in flight at most, plus PATCH calls.
6. When all 6 complete, the progress grid vanishes and tabs appear: Table (selected), Heatmap, Scatter.
7. Click Heatmap — renders a 3×2 color grid.
8. Click Scatter — renders with X=divergence_lookback, Y=sharpe.
9. If the sweep succeeded profitable, see a `no_suggestion` refine card; if losing with boundary peak, see a `widen` card with a "Launch refinement" button. Click it → redirects to a new `/sweep/<child_id>` showing the parent's rationale.
10. Navigate back to `/sweep` — both sweeps listed; the child appears indented under the parent.

- [ ] **Step 5: If anything in Step 4 shows a bug, fix inline + commit. Otherwise, no commit (verification only).**

---

## Self-review notes (for the executor)

- **Parallelization**: Tasks A2–A6 all touch new files within `apps/folio/src/app/api/strategy/sweep/` — all different files after A1 lands, safe to dispatch in parallel. Tasks B1, C1, D1 touch disjoint libs; D2–D4 touch disjoint components (D4 imports D2/D3, so dispatch D2+D3 parallel, then D4 after). E1–E5 all disjoint; E6 consumes them. F1 fully independent.
- **Polling caveat** in the detail page: the `useEffect` depends on `sweep?.status`, which means each poll triggers a re-render and a new interval registration via a new useEffect — slightly wasteful but functionally fine. If the E2E in F2 shows spammy requests, swap in a `useRef` + single persistent interval.
- **Prisma regeneration** in A1: the folio dev server MUST be restarted before subsequent tasks can use the new types. Step 5 of A1 handles this.
- **sweepId on POST /api/strategy/backtest** (A7): the `BacktestForm` submits to this route. It does NOT know about sweeps. When the orchestrator runs a sweep cell, it uses the same route but passes `sweepId` explicitly — no UI change to BacktestForm needed.
