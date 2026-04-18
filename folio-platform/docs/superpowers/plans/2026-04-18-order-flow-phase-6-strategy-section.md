# Order Flow MVP — Phase 6: Strategy Section in Folio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fill in the strategy section of folio — `app/strategy/*` routes, `domains/strategy/` domain logic, `infrastructure/strategy/` adapters, and `components/strategy/` UI — so that `/strategy/book/BTCUSDT`, `/strategy/replay/BTCUSDT`, and `/strategy/sessions` render real data served by `apps/strategy-api/`.

**Architecture:** Hexagonal on the TS side. `domains/strategy/` is pure (entities, value objects, use-cases, ports). `infrastructure/strategy/` implements the ports against the Python strategy-api over HTTP + WebSocket. UI components in `components/strategy/` consume use-cases via server components (SSR) for initial render and WebSockets directly in client components for live updates. **No import ever reaches across to `domains/folio/` or `components/folio/` — cross-section data goes through HTTP only.**

**Tech Stack:** Next.js 16 App Router, React 19 server components, Vitest 4 + @testing-library/react, Playwright, echarts-for-react for DepthChart. Tailwind 4 + the folio MUJI theme.

**Spec:** `docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md` (§5.2, §7, §13 Phase 6)

**Prerequisites:**
- Phases 1–5 merged or on the same branch stack.
- `apps/strategy-api/` running locally on `:8000`, recorder populated with at least a few minutes of BTCUSDT data in MinIO.
- `docker compose up -d` brings up postgres + minio + redis.
- Phase 2's skeleton is in place: `src/domains/strategy/`, `src/infrastructure/strategy/`, `src/components/strategy/`, `/strategy/layout.tsx`, placeholder `/strategy/page.tsx`.

---

## Scope

**In scope:**
- `domains/strategy/` — `OrderBookView`, `LiquidationEventVm`, `SessionVm` entities; `Price`, `Quantity`, `Spread` value objects (branded types); use-cases `LoadBookSnapshot`, `LoadReplaySnapshot`, `ListSessions`, `StreamBook`, `StreamLiquidations`; ports `BookApiClient`, `StreamClient`.
- In-memory fakes for ports (in `tests/strategy/fakes/`).
- `infrastructure/strategy/http/` — `FetchBookApiClient` implementing `BookApiClient` against `/api/strategy/*`.
- `infrastructure/strategy/websocket/` — `WsStreamClient` implementing `StreamClient` against `ws://localhost:8000/stream/*`.
- `app/api/strategy/` proxy routes: `book/route.ts`, `sessions/route.ts`, `liquidations/route.ts`. Each calls the Python strategy-api with a server-side fetch.
- `app/strategy/` pages (real content):
  - `page.tsx` — strategy landing (active symbols, recent liquidations, system health).
  - `book/[symbol]/page.tsx` — live book view.
  - `replay/[symbol]/page.tsx` — historical replay with scrubber.
  - `sessions/page.tsx` — recorded sessions list.
- `components/strategy/` — `BookLadder`, `DepthChart`, `LiquidationFeed`, `TimeScrubber`, `SymbolPicker`.
- `tests/strategy/{unit,use-cases,integration}/` — TDD across every layer.
- `tests/e2e/strategy.spec.ts` — Playwright smoke: landing → replay → scrubber works.

**Out of scope:**
- Feature calculators (OFI, CVD, etc.) — Spec #2.
- Backtest engine — Spec #3.
- Strategy runner / signals — Spec #4.
- Paper trading — Spec #5.
- Anything folio-facing (e.g., "Strategy PnL widget on folio dashboard") — defer to Spec #5 when PaperPosition exists.
- Mobile / responsive polish beyond "not obviously broken".

---

## Phase Layout

| Group | Tasks | Deliverable |
|---|---|---|
| A — Domain (TDD) | 1–5 | Entities, value objects, ports, use-cases with fakes — fast unit tests pass |
| B — Infrastructure | 6–8 | HTTP adapter, WS adapter; integration tests against mocked strategy-api |
| C — API proxy routes | 9–11 | `/api/strategy/{book,sessions,liquidations}/route.ts` pass through to Python |
| D — UI components | 12–17 | `BookLadder`, `DepthChart`, `LiquidationFeed`, `TimeScrubber`, `SymbolPicker` — unit tested |
| E — Pages | 18–22 | strategy landing + `book/[symbol]` + `replay/[symbol]` + `sessions` with real data |
| F — E2E + commit | 23–25 | Playwright smoke; strategy section commit |

---

## Group A — Domain (TDD)

### Task 1: Value objects — `Price`, `Quantity`, `Spread`

**Files:**
- Create: `apps/folio/src/domains/strategy/value-objects/price.ts`
- Create: `apps/folio/src/domains/strategy/value-objects/quantity.ts`
- Create: `apps/folio/src/domains/strategy/value-objects/spread.ts`
- Test: `apps/folio/tests/strategy/unit/value-objects/price.test.ts`
- Test: `apps/folio/tests/strategy/unit/value-objects/spread.test.ts`

Rationale: branded types over raw `number` prevent accidentally passing a `Quantity` where `Price` is required. Branded types have zero runtime cost.

- [ ] **Step 1: Failing test — `price.test.ts`**

```ts
import { describe, it, expect } from "vitest"
import { makePrice, formatPrice, type Price } from "@/domains/strategy/value-objects/price"

describe("Price", () => {
  it("preserves decimal precision to 10 digits", () => {
    const p = makePrice("65432.1234567890")
    expect(formatPrice(p)).toBe("65432.1234567890")
  })

  it("rejects NaN and non-finite", () => {
    expect(() => makePrice("NaN")).toThrow()
    expect(() => makePrice("Infinity")).toThrow()
  })

  it("rejects negative", () => {
    expect(() => makePrice("-1")).toThrow()
  })
})
```

Run: `pnpm -F folio test tests/strategy/unit/value-objects/price.test.ts` — expected FAIL (module not found).

- [ ] **Step 2: Minimal implementation — `price.ts`**

```ts
import type { Branded } from "@/shared/types/branded"

export type Price = Branded<string, "Price">

export function makePrice(raw: string): Price {
  if (!/^\d+(\.\d{1,10})?$/.test(raw)) {
    throw new Error(`invalid price: ${raw}`)
  }
  return raw as Price
}

export function formatPrice(p: Price): string {
  // Pad to exactly 10 decimal places for stable display.
  const [whole, frac = ""] = (p as string).split(".")
  return `${whole}.${frac.padEnd(10, "0")}`
}
```

- [ ] **Step 3: Re-run test — expect PASS**

- [ ] **Step 4: Repeat for `Quantity` and `Spread`**

Mirror structure; `Quantity` may be `"0"` (cancel/pull level); `Spread = ask - bid`, requires subtraction using string-safe Decimal math (use `bignumber.js` or `decimal.js`; add to folio deps: `pnpm -F folio add decimal.js`).

- [ ] **Step 5: Commit**

```bash
git add apps/folio/src/domains/strategy/value-objects apps/folio/tests/strategy/unit/value-objects
git commit -m "feat(strategy): branded Price/Quantity/Spread value objects with TDD"
```

### Task 2: Entities — `OrderBookView`, `LiquidationEventVm`, `SessionVm`

**Files:**
- Create: `apps/folio/src/domains/strategy/entities/{order-book-view,liquidation-event-vm,session-vm}.ts`
- Test: `apps/folio/tests/strategy/unit/entities/*.test.ts`

Each entity is an immutable read-model DTO suitable for rendering. No methods that mutate.

- [ ] **Step 1: Failing test for `OrderBookView`**

```ts
import { describe, it, expect } from "vitest"
import { makeOrderBookView } from "@/domains/strategy/entities/order-book-view"

describe("OrderBookView", () => {
  it("builds from a 20-level snapshot", () => {
    const vm = makeOrderBookView({
      symbol: "BTCUSDT",
      timestampNs: 1_713_456_789_000_000_000n,
      bids: [["65000", "1.5"], ["64999", "2.0"]],
      asks: [["65001", "1.0"], ["65002", "2.5"]],
    })
    expect(vm.symbol).toBe("BTCUSDT")
    expect(vm.bestBid.priceRaw).toBe("65000")
    expect(vm.bestAsk.priceRaw).toBe("65001")
    expect(vm.midRaw).toBe("65000.5000000000")
    expect(vm.spreadRaw).toBe("1.0000000000")
  })
})
```

- [ ] **Step 2: Implement `order-book-view.ts` using the value objects + `decimal.js` for mid/spread math.**

- [ ] **Step 3: Write tests for `LiquidationEventVm` and `SessionVm` with minimal implementations.**

- [ ] **Step 4: Commit.**

### Task 3: Ports — `BookApiClient`, `StreamClient`

**Files:**
- Create: `apps/folio/src/domains/strategy/ports/book-api-client.ts`
- Create: `apps/folio/src/domains/strategy/ports/stream-client.ts`

- [ ] **Step 1: `ports/book-api-client.ts`**

```ts
import type { OrderBookView } from "@/domains/strategy/entities/order-book-view"
import type { SessionVm } from "@/domains/strategy/entities/session-vm"
import type { LiquidationEventVm } from "@/domains/strategy/entities/liquidation-event-vm"

export interface BookApiClient {
  getBookSnapshot(symbol: string, tsNs?: bigint): Promise<OrderBookView>
  listSessions(symbol?: string): Promise<SessionVm[]>
  listLiquidations(symbol: string, fromNs: bigint, toNs: bigint): Promise<LiquidationEventVm[]>
}
```

- [ ] **Step 2: `ports/stream-client.ts`**

```ts
import type { OrderBookView } from "@/domains/strategy/entities/order-book-view"
import type { LiquidationEventVm } from "@/domains/strategy/entities/liquidation-event-vm"

export interface StreamClient {
  subscribeBook(symbol: string, onUpdate: (v: OrderBookView) => void): () => void   // returns unsubscribe
  subscribeLiquidations(symbol: string, onEvent: (e: LiquidationEventVm) => void): () => void
}
```

No tests for ports alone (interfaces).

### Task 4: Fakes

**Files:**
- Create: `apps/folio/tests/strategy/fakes/in-memory-book-api-client.ts`
- Create: `apps/folio/tests/strategy/fakes/in-memory-stream-client.ts`

- [ ] **Step 1: `in-memory-book-api-client.ts`**

```ts
import type { BookApiClient } from "@/domains/strategy/ports/book-api-client"
import type { OrderBookView } from "@/domains/strategy/entities/order-book-view"
import type { SessionVm } from "@/domains/strategy/entities/session-vm"
import type { LiquidationEventVm } from "@/domains/strategy/entities/liquidation-event-vm"

export class InMemoryBookApiClient implements BookApiClient {
  snapshots = new Map<string, OrderBookView>()  // keyed by `${symbol}:${tsNs ?? "latest"}`
  sessions: SessionVm[] = []
  liquidations: LiquidationEventVm[] = []

  async getBookSnapshot(symbol: string, tsNs?: bigint): Promise<OrderBookView> {
    const key = `${symbol}:${tsNs?.toString() ?? "latest"}`
    const v = this.snapshots.get(key)
    if (!v) throw new Error(`no snapshot for ${key}`)
    return v
  }
  async listSessions(symbol?: string): Promise<SessionVm[]> {
    return symbol ? this.sessions.filter(s => s.symbol === symbol) : this.sessions
  }
  async listLiquidations(symbol: string, fromNs: bigint, toNs: bigint): Promise<LiquidationEventVm[]> {
    return this.liquidations.filter(l =>
      l.symbol === symbol && l.timestampNs >= fromNs && l.timestampNs <= toNs
    )
  }
}
```

- [ ] **Step 2: `in-memory-stream-client.ts` with a tiny pub/sub.**

### Task 5: Use cases — `LoadBookSnapshot`, `LoadReplaySnapshot`, `ListSessions`

**Files:**
- Create: `apps/folio/src/domains/strategy/use-cases/{load-book-snapshot,load-replay-snapshot,list-sessions}.ts`
- Test: `apps/folio/tests/strategy/use-cases/*.test.ts`

TDD one at a time.

- [ ] **Step 1: Failing test for `LoadBookSnapshot`**

```ts
import { describe, it, expect } from "vitest"
import { LoadBookSnapshot } from "@/domains/strategy/use-cases/load-book-snapshot"
import { InMemoryBookApiClient } from "../../fakes/in-memory-book-api-client"
import { makeOrderBookView } from "@/domains/strategy/entities/order-book-view"

describe("LoadBookSnapshot", () => {
  it("fetches latest book when no timestamp supplied", async () => {
    const client = new InMemoryBookApiClient()
    const vm = makeOrderBookView({
      symbol: "BTCUSDT",
      timestampNs: 1_713_000_000_000_000_000n,
      bids: [["65000", "1"]], asks: [["65001", "1"]],
    })
    client.snapshots.set("BTCUSDT:latest", vm)

    const useCase = new LoadBookSnapshot(client)
    expect(await useCase.execute({ symbol: "BTCUSDT" })).toBe(vm)
  })

  it("fetches book at timestamp when provided", async () => {
    /* ... */
  })
})
```

- [ ] **Step 2: Minimal impl.**

```ts
import type { BookApiClient } from "@/domains/strategy/ports/book-api-client"
import type { OrderBookView } from "@/domains/strategy/entities/order-book-view"

export class LoadBookSnapshot {
  constructor(private readonly client: BookApiClient) {}

  async execute(input: { symbol: string; atTsNs?: bigint }): Promise<OrderBookView> {
    return this.client.getBookSnapshot(input.symbol, input.atTsNs)
  }
}
```

- [ ] **Step 3: Repeat for `LoadReplaySnapshot` (wraps `getBookSnapshot` with defined `atTsNs`) and `ListSessions`.**

- [ ] **Step 4: Commit.**

---

## Group B — Infrastructure Adapters

### Task 6: `FetchBookApiClient`

**Files:**
- Create: `apps/folio/src/infrastructure/strategy/http/fetch-book-api-client.ts`
- Test: `apps/folio/tests/strategy/integration/fetch-book-api-client.test.ts`

Implement `BookApiClient` by calling the Next.js proxy endpoints (`/api/strategy/*`), which in turn call Python strategy-api.

- [ ] **Step 1: Test against `msw` (mock service worker) or a manual fetch mock**

Add dev dep if needed: `pnpm -F folio add -D msw`.

```ts
import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { setupServer } from "msw/node"
import { http, HttpResponse } from "msw"
import { FetchBookApiClient } from "@/infrastructure/strategy/http/fetch-book-api-client"

const server = setupServer(
  http.get("/api/strategy/book/snapshot", ({ request }) => {
    const url = new URL(request.url)
    expect(url.searchParams.get("symbol")).toBe("BTCUSDT")
    return HttpResponse.json({
      symbol: "BTCUSDT",
      timestampNs: "1713000000000000000",
      bids: [["65000","1"]], asks: [["65001","1"]],
    })
  })
)

beforeAll(() => server.listen())
afterAll(() => server.close())

describe("FetchBookApiClient", () => {
  it("fetches and builds OrderBookView", async () => {
    const client = new FetchBookApiClient({ baseUrl: "" })
    const vm = await client.getBookSnapshot("BTCUSDT")
    expect(vm.symbol).toBe("BTCUSDT")
    expect(vm.bestBid.priceRaw).toBe("65000")
  })
})
```

- [ ] **Step 2: Implement**

```ts
import type { BookApiClient } from "@/domains/strategy/ports/book-api-client"
import { makeOrderBookView } from "@/domains/strategy/entities/order-book-view"
import type { OrderBookView } from "@/domains/strategy/entities/order-book-view"

export class FetchBookApiClient implements BookApiClient {
  constructor(private readonly opts: { baseUrl: string }) {}

  async getBookSnapshot(symbol: string, tsNs?: bigint): Promise<OrderBookView> {
    const url = new URL(`${this.opts.baseUrl}/api/strategy/book/snapshot`, "http://placeholder")
    url.searchParams.set("symbol", symbol)
    if (tsNs !== undefined) url.searchParams.set("tsNs", tsNs.toString())
    const res = await fetch(url.pathname + url.search, { cache: "no-store" })
    if (!res.ok) throw new Error(`book snapshot failed: ${res.status}`)
    const dto = await res.json()
    return makeOrderBookView({
      symbol: dto.symbol,
      timestampNs: BigInt(dto.timestampNs),
      bids: dto.bids, asks: dto.asks,
    })
  }

  async listSessions(symbol?: string) { /* analogous */ }
  async listLiquidations(symbol: string, fromNs: bigint, toNs: bigint) { /* analogous */ }
}
```

### Task 7: `WsStreamClient`

**Files:**
- Create: `apps/folio/src/infrastructure/strategy/websocket/ws-stream-client.ts`
- Test: `apps/folio/tests/strategy/integration/ws-stream-client.test.ts`

Use the browser `WebSocket` API (or `ws` in tests). Subscribe callback, auto-reconnect with exponential backoff.

- [ ] **Step 1: Implement with reconnect + heartbeat. Test with a local ws server fixture.**

### Task 8: Commit Group B

```bash
git commit -m "feat(strategy): HTTP + WS infrastructure adapters for BookApiClient and StreamClient"
```

---

## Group C — API Proxy Routes

### Task 9: `/api/strategy/book/snapshot/route.ts`

**Files:**
- Create: `apps/folio/src/app/api/strategy/book/snapshot/route.ts`
- Test: `apps/folio/tests/strategy/integration/api-routes/book-snapshot.test.ts`

Server-side fetch to strategy-api; forward query params; forward JSON response. No auth forwarding in MVP — auth happens at the Next.js middleware layer.

- [ ] **Step 1: Implementation**

```ts
import { env } from "@/shared/config/env"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const symbol = url.searchParams.get("symbol")
  const tsNs = url.searchParams.get("tsNs")
  if (!symbol) return new Response("symbol required", { status: 400 })

  const upstream = new URL(`${env.STRATEGY_API_URL}/book/snapshot`)
  upstream.searchParams.set("symbol", symbol)
  if (tsNs) upstream.searchParams.set("ts_ns", tsNs)

  const res = await fetch(upstream, { cache: "no-store" })
  return new Response(res.body, {
    status: res.status,
    headers: { "content-type": res.headers.get("content-type") ?? "application/json" },
  })
}
```

### Task 10: `/api/strategy/sessions/route.ts` and `/api/strategy/liquidations/route.ts`

Same pattern. Test with msw.

### Task 11: Commit Group C

---

## Group D — UI Components (TDD with @testing-library/react)

### Task 12: `BookLadder`

**Files:**
- Create: `apps/folio/src/components/strategy/book-ladder.tsx`
- Test: `apps/folio/tests/strategy/unit/components/book-ladder.test.tsx`

Props: `{ view: OrderBookView }`. Renders two columns (bids left, asks right), 20 levels each, prices `tabular-nums`, soft-beige quantity bars scaled to max level quantity.

- [ ] **Step 1: Failing test: renders 20 levels per side, highlights spread**
- [ ] **Step 2: Implement, Tailwind MUJI classes**
- [ ] **Step 3: Test passes**

### Task 13: `DepthChart`

- Uses `echarts-for-react` with a pre-registered `muji` theme (palette: sage / clay / sand; no gridlines; no toolbox).
- Area chart of cumulative depth (x=price, y=cumulative quantity).

### Task 14: `LiquidationFeed`

- Vertical list of recent liqs. Each item: sand-colored pulse dot, time, side ("long liq" / "short liq"), size, price.
- Pulse animation runs 2 cycles then stops (opacity breath).

### Task 15: `TimeScrubber`

- Horizontal rail (beige), filled portion (sage), draggable handle (sand).
- Step buttons: ±100ms, ±1s, ±10s.
- Emits `onScrub(tsNs: bigint)` after drag-end (not during, to avoid flooding the server).

### Task 16: `SymbolPicker`

- Dropdown of available symbols (from `ListSessions`).
- Sets the symbol in URL: `/strategy/book/<symbol>`.

### Task 17: Commit Group D

---

## Group E — Pages

### Task 18: `/strategy/page.tsx` — strategy landing

- Lists active symbols (cards with sage "recording" dot).
- Recent liquidations feed (last 10 across all symbols).
- System health bar (recorder session start, last event time).

### Task 19: `/strategy/book/[symbol]/page.tsx` — live book

- Server component fetches initial snapshot via `LoadBookSnapshot`.
- Client component `LiveBook` subscribes via `WsStreamClient`, updates every tick.
- Right sidebar: `LiquidationFeed` for the symbol.

### Task 20: `/strategy/replay/[symbol]/page.tsx` — historical replay

- Same `BookLadder` + `DepthChart` as live, below adds `TimeScrubber`.
- Scrub emits new timestamp; calls `LoadReplaySnapshot(symbol, atTsNs)`; re-renders ladder.
- Loading state: soft skeleton shimmer (no spinner).

### Task 21: `/strategy/sessions/page.tsx` — recorded sessions

- Table of all recording sessions with start, end, symbol, event count, status.
- Click session row → links to `/strategy/replay/<symbol>?tsNs=<session.startTsNs>`.

### Task 22: Commit Group E

---

## Group F — E2E + Commit

### Task 23: Playwright E2E smoke

**Files:**
- Create: `apps/folio/tests/e2e/strategy.spec.ts`

```ts
import { test, expect } from "@playwright/test"

test("replay page loads and scrubber works", async ({ page }) => {
  await page.goto("http://localhost:3001/strategy/replay/BTCUSDT")
  await expect(page.locator("h1")).toContainText("BTCUSDT")
  await expect(page.locator("[data-testid='book-ladder']")).toBeVisible()

  // Scrub back by -1s
  await page.locator("[data-testid='scrub-minus-1s']").click()
  await expect(page.locator("[data-testid='book-ladder']")).toBeVisible()
})
```

Requires a running dev stack + recorded data. Document in README: this E2E is only green against a populated MinIO.

### Task 24: Run full suite

```bash
pnpm -F folio test
pnpm -F folio test:e2e
pnpm -F folio lint
pnpm -F folio exec -- next build
```

Expected: all green (assuming the pre-existing `seed.mts` bug has been fixed in a separate hygiene PR by now).

### Task 25: Commit + handoff

```bash
git commit -m "$(cat <<'EOF'
feat(strategy): add strategy section with TDD'd domain, adapters, and UI

- domains/strategy/: entities, value objects, use-cases, ports + fakes (hexagonal + TDD)
- infrastructure/strategy/: FetchBookApiClient (HTTP), WsStreamClient (WebSocket)
- app/api/strategy/*: proxy routes to Python strategy-api on :8000
- app/strategy/: landing, /book/[symbol], /replay/[symbol], /sessions
- components/strategy/: BookLadder, DepthChart, LiquidationFeed, TimeScrubber, SymbolPicker
- Playwright E2E: /strategy/replay/BTCUSDT loads and scrubber works

All strategy code lives under src/*/strategy/. ESLint no-restricted-paths
keeps it isolated from folio. Cross-section data flow (if any) is HTTP-only.

Spec: docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md §13 Phase 6

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Rollback

Per-task commits make rollback granular. If Group D's UI breaks but Group A–C are solid, revert only Group D commits and re-attempt.

Full rollback:
```bash
git reset --hard <sha-before-phase-6>
```

---

## Risk Notes

| Risk | Mitigation |
|---|---|
| Prices/quantities lose precision through JSON | All numbers transit as strings; `decimal.js` for any math; tests assert exact string equality |
| WebSocket reconnect storms on dev restart | Exponential backoff with jitter in `WsStreamClient`; max retries; surface "disconnected" state to UI |
| Scrubber flooding strategy-api | Emit `onScrub` on drag-end + debounce 200ms, not during drag |
| echarts bundle inflates `/strategy/*` pages | Dynamic import: `const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false })` |
| MUJI aesthetic diverges between folio and strategy | Extract all colors to CSS variables in `globals.css`; both sections read the same tokens |
| Boundary lint fails because a strategy component imports folio utility | Fix by duplicating the utility into `components/strategy/utils.ts` — do not weaken the rule |
