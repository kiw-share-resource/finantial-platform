# Order Flow Phase 4b-1 — Real Binance Adapter Design

**Date:** 2026-04-19
**Status:** design approved, awaiting implementation plan
**Supersedes:** the "Real Binance WebSocket/REST adapter" bullet in `2026-04-18-order-flow-phase-4a-design.md` §6 (Out of scope)
**Leaves intact:** every domain type, application service, FastAPI route, and frontend component from Phase 4a

---

## 1. Goal

Swap `SyntheticTradeGenerator` for a real Binance USD-M futures aggTrade stream so the order-flow chart shows live market data. Keep the synthetic generator available for offline development and tests. No changes to the `ExchangeAdapter` port, no changes to `candle_aggregator`, no changes to the frontend.

## 2. Why this matters

- **User-visible**: the chart goes from a tech demo (synthetic random walk) to a real tool — actual BTC prices, real bid/ask imbalances, real volume clusters.
- **Engineering**: validates the hex-architecture port/adapter boundary. A single-adapter swap delivers the change; nothing in domain, application, or frontend shifts. Existing tests stay green.

## 3. Scope

### 3.1 In scope

- New `BinanceTradeAdapter` — async WS client against `wss://fstream.binance.com/ws/{symbol}@aggTrade`, satisfying `ExchangeAdapter.trade_stream`.
- New `BinanceRestClient` — thin httpx wrapper around `GET /fapi/v1/aggTrades` for historical backfill.
- New `CandleManager.backfill(symbol, hours=1)` method that hydrates the in-memory closed-candle buffer at startup.
- Lifespan picks the adapter based on the `EXCHANGE` environment variable (`binance` default, `synthetic` for offline dev).
- Reconnection with exponential backoff on WS drops / network errors.
- Unit tests for every new code path (no live Binance calls in CI).

### 3.2 Out of scope (deferred to later sub-phases)

- **Multi-symbol** (lifespan hardcodes `BTCUSDT`) — Phase **4b-2**
- **Session recording / persistence** (in-memory only in 4b-1) — Phase **4b-3**
- **Auth on strategy-api** (FastAPI stays open) — Phase **4b-4**
- **Adapter-health indicator on the frontend chart header** — currently the header reflects browser↔strategy-api WS state only; it does not show whether strategy-api is connected to Binance. Small follow-up (adapter exposes `state`, CandleManager adds `upstream` field to WS messages, header renders it). Deferred so 4b-1 stays tight.
- **Depth / liquidation streams** — other `ExchangeAdapter` methods raise `NotImplementedError` for now
- **Historical backfill beyond ~1h** — acceptable but slow via REST; durable history is a 4b-3 concern
- **Rate-limit handling beyond a single retry** — out of scope
- **Actual trade execution** — separate future phase (strategy signals + order placement)

## 4. Architecture

```
┌────────────────────────────────────────────────────────────────┐
│  strategy-api process (long-lived, 24/7 target)                 │
│                                                                 │
│  ┌──────────────────┐          ┌──────────────────────────┐     │
│  │   api/main.py    │ reads    │  EXCHANGE env var        │     │
│  │   (lifespan)     │──────────│  "binance" (default)     │     │
│  └────────┬─────────┘          │  "synthetic"             │     │
│           │ instantiates       └──────────────────────────┘     │
│           ▼                                                     │
│  ┌──────────────────────────────────────────────┐               │
│  │  ExchangeAdapter Protocol (unchanged)        │               │
│  │    .trade_stream(symbol) → AsyncIterator     │               │
│  └─────────┬──────────────────────┬─────────────┘               │
│            │                       │                            │
│     ┌──────▼──────────┐    ┌───────▼─────────────────────┐      │
│     │  Synthetic      │    │  BinanceTradeAdapter (NEW)  │      │
│     │  (existing)     │    │   WS @aggTrade + reconnect  │      │
│     └─────────────────┘    └─────────────────────────────┘      │
│                                                                 │
│  Lifespan also instantiates (when EXCHANGE=binance):            │
│                            ┌─────────────────────┐              │
│                            │ BinanceRestClient   │              │
│                            │  (NEW) — passed to  │              │
│                            │  CandleManager      │              │
│                            │  .backfill()        │              │
│                            └─────────────────────┘              │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  CandleManager                                           │   │
│  │   .backfill(symbol, hours=1)   ← NEW, called once       │   │
│  │   .start()                     ← existing, starts WS    │   │
│  │   in-memory closed-candle + forming buffer (unchanged)  │   │
│  └──────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────┘
```

**Runtime lifecycle** of one `strategy-api` process:

1. Startup: read `EXCHANGE` env → pick adapter → `backfill()` runs once → `start()` opens the WS
2. Running forever: WS yields aggTrades → `CandleManager` aggregates into 1m FPCandles → broadcasts to connected browser clients
3. Binance WS drop (they force-close every 24h): adapter auto-reconnects with exponential backoff; candles keep flowing with at most a few seconds gap
4. Process restart: in-memory buffer is lost; backfill on startup recovers the last hour. Older history is not retained (that's 4b-3's job)

## 5. Components

### 5.1 `BinanceTradeAdapter` — `apps/strategy-api/src/strategy_api/adapters/binance_trade_adapter.py`

Implements `ExchangeAdapter.trade_stream(symbol)`. Other protocol methods raise `NotImplementedError`.

**Connection**
- Endpoint: `wss://fstream.binance.com/ws/{symbol_lower}@aggTrade`
- Library: `websockets` (pulled in transitively by `uvicorn[standard]`, promote to direct dep)
- One long-lived connection per adapter instance

**Message shape** (Binance `@aggTrade`):
```json
{
  "e": "aggTrade",
  "E": 1700000000000,
  "T": 1700000000000,
  "s": "BTCUSDT",
  "a": 42,
  "p": "65000.50",
  "q": "0.125",
  "f": 100,
  "l": 102,
  "m": false
}
```

Mapped to the existing `TradeEvent` dataclass:
- `T` → `timestamp_ns` (multiplied by 1_000_000)
- `s` → `symbol`
- `a` → `trade_id`
- `Decimal(p)` → `price`
- `Decimal(q)` → `quantity`
- `m` → `is_buyer_maker`

**Reconnection**
- On `ConnectionClosed` or any network exception: log at WARN, sleep with exponential backoff (1 → 2 → 4 → 8 → 16 → 30s cap), reconnect
- Backoff resets to 1s on successful reconnect
- The `AsyncIterator` never terminates — trade stream is expected to run forever

**Invalid messages**
- JSON parse error, missing field, or wrong `e` value: log at WARN, skip, continue

**Backpressure**
- Relies on the WS library's internal buffer; if `CandleManager` falls behind, read-blocking naturally applies backpressure. No explicit queue.

### 5.2 `BinanceRestClient` — `apps/strategy-api/src/strategy_api/adapters/binance_rest.py`

**Endpoint**: `GET https://fapi.binance.com/fapi/v1/aggTrades`

Params: `symbol`, `startTime` (ms), `endTime` (ms), `limit=1000`.

**Public method**:

```python
async def get_agg_trades(
    self, symbol: str, start_ms: int, end_ms: int,
) -> list[dict]: ...
```

Paginates internally: each response returns up to 1000 trades ordered oldest→newest; next request uses `last_trade.T + 1` as `startTime`. Stops when all trades up to `end_ms` are fetched.

**Retry**: one retry on 429 or 5xx with 1s backoff; re-raises after that.

**Library**: `httpx.AsyncClient` (promote from dev-only to runtime dep).

### 5.3 `CandleManager.backfill(rest, symbol, hours=1)` — `apps/strategy-api/src/strategy_api/api/deps.py` (modify)

Signature:

```python
async def backfill(
    self,
    rest: BinanceRestClient,
    symbol: str,
    hours: int = 1,
) -> None: ...
```

Called once in the FastAPI lifespan, **before** `start()`:

```python
manager = CandleManager(adapter, interval_s=60.0)
await manager.backfill(rest=rest, symbol="BTCUSDT", hours=1)  # NEW
await manager.start()                                          # existing
```

Implementation:

1. Compute `start_ms = now_utc_ms - hours*3600*1000`, floor-aligned to the UTC minute boundary (we use UTC throughout — matches Binance time and avoids DST weirdness)
2. Call `rest.get_agg_trades(symbol, start_ms, now_utc_ms)`
3. Convert each raw dict to `TradeEvent`
4. Group trades by 1-minute UTC window (`floor(timestamp_ns, 60*1e9)`)
5. For each window in order, call the existing `aggregate(trades, open_time, close_time)` → `FPCandle`
6. Push each candle onto `self._closed_candles`

**No WS broadcasts during backfill** — the WS task has not started, so no subscribed clients exist yet. The first client that connects after `start()` receives everything via the existing snapshot message.

**Failure handling**: if backfill raises (network error, Binance down), log at WARN and return. The live WS stream still starts; the chart begins with an empty buffer and fills as new candles close.

### 5.4 Lifespan wiring — `apps/strategy-api/src/strategy_api/api/main.py` (modify)

```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    exchange = os.getenv("EXCHANGE", "binance")
    if exchange == "binance":
        rest = BinanceRestClient(base_url=os.getenv("BINANCE_REST_URL", "https://fapi.binance.com"))
        adapter = BinanceTradeAdapter(
            ws_url=os.getenv("BINANCE_WS_URL", "wss://fstream.binance.com/ws"),
            symbol=Symbol("BTCUSDT"),
        )
    elif exchange == "synthetic":
        adapter = SyntheticTradeGenerator(symbol=Symbol("BTCUSDT"))
        rest = None
    else:
        raise ValueError(f"Unknown EXCHANGE={exchange!r}; expected 'binance' or 'synthetic'")

    manager = CandleManager(adapter, interval_s=60.0, forming_push_interval_s=5.0)
    backfill_hours = int(os.getenv("BINANCE_BACKFILL_HOURS", "1"))
    if rest is not None and backfill_hours > 0:
        try:
            await manager.backfill(rest=rest, symbol="BTCUSDT", hours=backfill_hours)
        except Exception:
            logger.warning("backfill failed; starting with empty buffer", exc_info=True)
    await manager.start()
    try:
        app.state.manager = manager
        yield
    finally:
        await manager.stop()
```

## 6. Environment

Documented in `apps/strategy-api/.env.example`:

```
EXCHANGE=binance                                   # 'binance' (default) or 'synthetic'
BINANCE_WS_URL=wss://fstream.binance.com/ws
BINANCE_REST_URL=https://fapi.binance.com
BINANCE_BACKFILL_HOURS=1                           # 0 disables backfill
```

## 7. Dependencies

`apps/strategy-api/pyproject.toml`:

**Promote** `httpx>=0.28` from `[dependency-groups].dev` to `[project].dependencies`.

**Add** to `[project].dependencies`: `websockets>=12`.

**Add** to `[dependency-groups].dev`: `respx>=0.21` for REST mocking in tests.

## 8. Testing

All unit tests — no live Binance calls in CI.

| File | Purpose | ~N tests |
|---|---|---|
| `tests/unit/adapters/test_binance_rest.py` | REST client: pagination, retry, end-time bound | 5 |
| `tests/unit/adapters/test_binance_trade_adapter.py` | WS message parsing, Decimal correctness, skip malformed | 4 |
| `tests/unit/adapters/test_binance_trade_adapter_reconnect.py` | Exponential backoff, reset on success | 3 |
| `tests/unit/api/test_candle_manager_backfill.py` | Hydrate closed buffer, minute-boundary grouping, empty window, failure → live continues | 4 |
| `tests/unit/api/test_lifespan_adapter_selection.py` | `EXCHANGE` env var routing, default, invalid value | 4 |

Plus one fixture: `tests/fixtures/binance_agg_trades.json` — ~20 recorded aggTrade messages captured from a real session.

**Existing tests remain green**: 82 baseline tests including `SyntheticTradeGenerator`, `candle_aggregator`, `CandleManager`, and the `/api/candles` route.

## 9. Definition of done

1. `uv run pytest -q` shows all existing + new tests passing (~82 + ~20 = ~100)
2. With `EXCHANGE=binance` (default) and internet available:
   - `uv run uvicorn strategy_api.api.main:app` starts cleanly
   - Logs include "backfilled N candles" within ~5s
   - `curl http://127.0.0.1:8001/api/candles?symbol=BTCUSDT&limit=60` returns ~60 real-price candles spanning the last hour
   - WS `ws://127.0.0.1:8001/ws/candles/BTCUSDT` streams forming candles with real-market data
   - Browser at `/strategy/BTCUSDT` shows a populated chart immediately (no "connecting…" persist)
3. With `EXCHANGE=synthetic` the service behaves exactly as Phase 4a
4. Manually block the Binance IP for 10 seconds (e.g. firewall rule): service logs reconnect attempts; once unblocked, live stream resumes with no process restart (at most a few seconds' gap in new candles)

## 10. Risks and mitigations

- **Binance rate limits a backfill under heavy load** → one retry per request, fail soft (empty backfill, live still works)
- **WS 24h forced disconnect** → exponential backoff reconnect is the standard handling, same as every other Binance WS consumer
- **Clock drift between server and Binance** → backfill uses server time; small skew won't matter since `start_ms` is floor-aligned to the minute
- **`websockets` library version quirks** → pin `>=12` (stable API since v11)
- **In-memory buffer lost on restart** → acknowledged, fixed in 4b-3

## 11. Open questions

None — all decisions resolved during brainstorming (see §1-§10 above).
