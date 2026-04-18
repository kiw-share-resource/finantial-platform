# Order Flow Phase 4b-2 — Multi-Symbol Support Design

**Date:** 2026-04-19
**Status:** design approved, awaiting implementation plan
**Builds on:** Phase 4b-1 (`2026-04-19-order-flow-phase-4b-1-binance-adapter-design.md`) — real Binance adapter, single symbol

---

## 1. Goal

Let the strategy-api serve multiple symbols simultaneously and let the user switch between them in the chart UI. Scope is bounded to a fixed whitelist of 4–6 symbols configured via env var.

No new exchange work, no schema changes, no new domain types — purely a wiring change on top of the existing single-symbol pipeline.

## 2. Scope

### 2.1 In scope

- A `SymbolRegistry` that holds one `CandleManager` + one `BinanceTradeAdapter` per whitelisted symbol
- Lifespan starts every whitelisted manager in parallel at boot (backfill + live run)
- `STRATEGY_SYMBOLS` env var (comma-separated) with default `BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT`
- `GET /api/symbols` — returns the whitelist to the frontend
- `/api/candles` and `/ws/candles/{symbol}` routes look up the correct manager; reject unknown symbols
- Frontend: `/strategy/[symbol]` header gets a symbol picker; `/strategy` index shows one chip per whitelisted symbol
- Unit tests for the registry, the new route, the picker component, and the unknown-symbol path
- Manual end-to-end: switch symbols in the browser and confirm chart reflects each

### 2.2 Out of scope (deferred)

- **Dynamic symbol list from Binance `exchangeInfo`** — would be Phase 4b-2.5 if we ever want autocomplete
- **Per-symbol `bucketSize` tuning** — hardcoded 10 (USDT) for now; ETH/SOL tick sizes suggest tighter buckets would look better. Future phase: per-symbol chart config
- **Per-symbol session recording** — still Phase 4b-3
- **Auth on strategy-api routes** — Phase 4b-4
- **Lazy / TTL manager lifecycle** — we run all whitelisted symbols eagerly; no teardown logic
- **Symbol search / autocomplete** — whitelist is small enough for a plain dropdown

## 3. Architecture

```
┌────────────────────────────────────────────────────────────────┐
│  strategy-api — lifespan startup                                │
│                                                                 │
│    symbols = parse(os.environ["STRATEGY_SYMBOLS"]               │
│                     ?? "BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT")       │
│                                                                 │
│    registry = SymbolRegistry()                                  │
│    for sym in symbols:                                          │
│      adapter, rest = build_adapter(env, symbol=sym)             │
│      manager = CandleManager(adapter)                           │
│      if rest: await manager.backfill(rest, sym, hours=1)        │
│      task = asyncio.create_task(manager.run())                  │
│      registry.add(sym, manager=manager, task=task, rest=rest)   │
│                                                                 │
│    app.state.symbol_registry = registry                         │
│                                                                 │
│  Lifespan shutdown:                                             │
│    for entry in registry:                                       │
│      entry.task.cancel()                                        │
│      await entry.task  (suppress CancelledError)                │
│      if entry.rest: await entry.rest.aclose()                   │
│                                                                 │
│  Routes:                                                        │
│    GET /api/symbols   → registry.symbols()                      │
│    GET /api/candles?symbol=X&limit=N → registry.get(X)          │
│                         → 400 if X not in registry              │
│    WS  /ws/candles/{symbol}          → registry.get(symbol)     │
│                         → 1008 close if symbol not in registry  │
└────────────────────────────────────────────────────────────────┘
```

**Why eager:** 4–6 symbols at startup means ~4–6 parallel REST backfills (finishes in ~20–40s total with async concurrency) and ~4–6 persistent Binance WS connections (cheap). No idle/TTL logic, no "first-viewer cold start" delay. Resource cost is trivial at this scale.

**Why one `SymbolRegistry` object:** single owner of lifetimes, clear test surface, single place to look up manager by symbol.

## 4. Components

### 4.1 `SymbolRegistry` — `apps/strategy-api/src/strategy_api/api/symbol_registry.py` (new)

Owns the per-symbol `(manager, task, rest)` tuples.

```python
@dataclass(frozen=True)
class SymbolEntry:
    manager: CandleManager
    task: asyncio.Task[None]
    rest: BinanceRestClient | None  # None when EXCHANGE=synthetic


class SymbolRegistry:
    def __init__(self) -> None: ...
    def add(self, symbol: str, *, manager: CandleManager,
            task: asyncio.Task[None], rest: BinanceRestClient | None) -> None: ...
    def get(self, symbol: str) -> SymbolEntry | None: ...
    def symbols(self) -> list[str]: ...
    def __iter__(self) -> Iterator[SymbolEntry]: ...
```

Lookup is case-sensitive; symbols are stored as uppercase (we normalise on `add`).

### 4.2 `parse_symbols` — parse + validate env var

A free function (co-located in `symbol_registry.py`):

```python
DEFAULT_SYMBOLS: tuple[str, ...] = ("BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT")


def parse_symbols(raw: str | None) -> list[str]:
    """Split CSV, strip whitespace, uppercase, dedupe preserving order.

    Empty/missing → list(DEFAULT_SYMBOLS). Zero-symbol result after
    parsing (e.g. ",,") → ValueError.
    """
```

### 4.3 Lifespan — `apps/strategy-api/src/strategy_api/api/main.py` (modify)

Replaces the single-manager setup with a loop over `parse_symbols`. Backfills run concurrently via `asyncio.gather`. Each manager starts its own `run()` task. All entries go into the registry; registry lives at `app.state.symbol_registry`.

The existing `build_adapter(env, symbol)` factory is reused as-is — no changes there.

### 4.4 Routes — `apps/strategy-api/src/strategy_api/api/routes/candles.py` (modify)

Both handlers look up the manager via `app.state.symbol_registry.get(symbol)`:

- `GET /api/candles?symbol=X`: if `registry.get(X)` is None → raise `HTTPException(400, detail=f"symbol {X!r} not configured")`. Otherwise return `manager.get_closed(limit)`.
- `WS /ws/candles/{symbol}`: if `registry.get(symbol)` is None → `await ws.close(code=1008, reason="unsupported symbol")`.

### 4.5 New route — `apps/strategy-api/src/strategy_api/api/routes/symbols.py` (new)

```python
@router.get("/api/symbols")
async def list_symbols(request: Request) -> list[str]:
    registry: SymbolRegistry = request.app.state.symbol_registry
    return registry.symbols()
```

### 4.6 Frontend — `apps/folio/src/app/strategy/[symbol]/page.tsx` (modify)

- Adds a `SymbolPicker` component in the header (next to the Bid×Ask / Volume toggle)
- Fetches `/api/symbols` once on mount (via `useEffect`); picker renders options from that list
- Selecting a symbol calls `router.push(/strategy/${symbol})` → full re-mount of the chart (WS reconnects to the new symbol's manager)
- If the current URL `symbol` isn't in the fetched list, render a "Symbol not supported" fallback with a link back to `/strategy`

### 4.7 Frontend — `apps/folio/src/components/strategy/SymbolPicker.tsx` (new)

Small controlled React component:

```typescript
interface SymbolPickerProps {
  symbols: string[]
  current: string
  onChange: (symbol: string) => void
}
```

Renders as a native `<select>` styled to match the interval pills — tiny, accessible, zero dependencies.

### 4.8 Frontend — `apps/folio/src/app/strategy/page.tsx` (modify)

Order Flow card gets a row of symbol chips (`BTCUSDT / ETHUSDT / SOLUSDT / BNBUSDT`) each linking to its chart. Symbols are fetched from `/api/symbols` server-side (the page is already an RSC) with a fallback to the known default list if the API call fails.

## 5. Environment

Documented in `apps/strategy-api/.env.example`:

```
# Comma-separated whitelist of symbols (case-insensitive).
# Each gets its own CandleManager + Binance WS/REST at startup.
STRATEGY_SYMBOLS=BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT
```

`apps/folio/docker-compose.yml` gets a matching `STRATEGY_SYMBOLS` line on the `strategy-api` service for clarity; defaults to the same value if unset.

The legacy `STRATEGY_SYMBOL` (singular) env from 4b-1 is dropped from `.env.example` and documented as removed. If present at startup we log a one-line warning.

## 6. Testing

All unit-level, no live Binance calls.

| File | Purpose | ~N tests |
|---|---|---|
| `tests/unit/api/test_symbol_registry.py` | `parse_symbols` default, CSV parsing, dedupe, uppercase, empty → raises; `SymbolRegistry.add/get/symbols/iter` | 6 |
| `tests/unit/api/test_candles_route_multi_symbol.py` | GET with unknown symbol → 400; GET with known returns that symbol's candles; WS with unknown closes 1008 | 3 |
| `tests/unit/api/test_symbols_route.py` | `GET /api/symbols` returns registry list | 1 |
| `apps/folio/tests/strategy/SymbolPicker.test.tsx` | Renders options; calls onChange on selection | 2 |
| Existing 109 + 61 | No regressions | (unchanged) |

## 7. Definition of done

1. `uv run pytest -q` — ~119 tests, all green
2. `pnpm test -- tests/strategy` — 63 tests, all green (61 baseline + 2 new)
3. Start strategy-api with default env → log shows "backfilled N candles for BTCUSDT", same for ETH / SOL / BNB
4. `curl /api/symbols` returns `["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT"]`
5. Browser at `/strategy/BTCUSDT` → picker shows 4 symbols → click ETHUSDT → URL changes, chart populates with ETH prices (~$3,000 range today), WS forming updates continue
6. Browser at `/strategy/DOGEUSDT` → friendly "symbol not supported" page with link back
7. `pnpm build` + `pnpm lint` clean; `ruff check` clean on new Python files

## 8. Risks and mitigations

- **Parallel backfill hammers Binance 429** — 4 backfills running simultaneously, each ~5 paginated REST calls. Rate limit is 2400 req/min weighted; well under. If hit, the Phase 4b-1 retry logic (3 attempts, 2s/4s/8s backoff) absorbs it.
- **Startup delay** — eager backfill means lifespan "startup complete" arrives after all 4 backfills finish. Target: <30s. If too slow, we can make backfill happen after `yield` (service becomes available sooner, candles fill in a few seconds later).
- **Per-symbol bucket size looks bad for ETH/SOL** — ETH ticks at $0.01, our bucket is $10; ETH candles will have only ~5–10 visible price levels per minute. Acceptable for v1; flag for Phase 4b-2.5.
- **Symbol collision with existing WS paths** — none; the path already takes `{symbol}` as a URL param.

## 9. Open questions

None — all decisions resolved during brainstorming.
