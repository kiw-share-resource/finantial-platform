# Order Flow Strategy MVP — Design Spec

**Status:** Draft
**Date:** 2026-04-18
**Author:** doltharit
**Scope:** First spec in a multi-spec roadmap. Establishes monorepo structure, strategy application shell, and working order book reconstruction from Binance WebSocket data.

---

## 1. Problem Statement

The financial-platform currently contains `folio-platform/`, a Next.js 16 portfolio tracker (accounts, holdings, transactions, price history). There is no strategy, signal generation, backtesting, or market-microstructure capability.

The user wants to add a quantitative strategy subsystem, beginning with an order-flow strategy and expanding to more strategies over time. Adding this inside the existing Next.js app is rejected because:

1. Strategy workloads (ingestion workers, book replay, backtests) are fundamentally different from a portfolio UI
2. The ecosystem for quant/ML work is Python (polars, numpy, numba, scikit-learn) — forcing TypeScript here will fight the tooling
3. Independent scaling and deployment is needed
4. The user explicitly expects this subsystem to grow large

## 2. Goals

**MVP goals (this spec):**
- Restructure the repo into a monorepo with two apps and shared packages
- Introduce a Python FastAPI backend (`strategy-api`) with a Next.js frontend (`strategy-ui`)
- Record live **Binance USD-M perpetual futures** (`fapi.binance.com`) L2 depth + trades + **liquidations** for BTCUSDT + ETHUSDT to MinIO Parquet
- Reconstruct the full L2 order book at any historical timestamp from recorded data
- Expose a minimal UI that shows live book, live liquidation feed, and replays historical book
- UI mood matches folio's MUJI aesthetic (warm cream, earth tones, generous whitespace — not a Bloomberg terminal)

**Explicit non-goals (future specs):**
- Multi-exchange support (Bybit, OKX) — `ExchangeAdapter` port is designed for it but only Binance is implemented in this spec
- CME futures (ES, NQ, CL) — requires paid data feed; separate future spec
- Spot markets — perps are where order flow hypotheses are strongest
- Order flow feature calculators (OFI, CVD, volume delta, footprint)
- Backtesting engine
- Strategy runner / signal generation
- Live/paper trading integration
- Unified auth between folio and strategy-ui
- ML models

## 3. Scope

**In scope:**
- Monorepo migration (move `folio-platform/` → `apps/folio/`)
- Tooling: pnpm workspaces + Turborepo (TS), uv (Python)
- Shared packages: `packages/db`, `packages/auth`, `packages/ui`
- New apps: `apps/strategy-api` (Python), `apps/strategy-ui` (Next.js)
- Binance USD-M perpetual futures WebSocket recorder worker (depth + trades + liquidations)
- MinIO Parquet storage for tick data
- Postgres metadata for recording sessions
- Domain library: order book reconstruction, liquidation event handling
- Minimal UI (MUJI aesthetic): live book view, live liquidation feed, historical replay with time scrubber
- Hexagonal architecture + TDD across all new code
- Two symbols: BTCUSDT-PERP, ETHUSDT-PERP

**Out of scope (will not ship in this spec):**
- Multi-exchange (Bybit, OKX) — adapter port designed for it, implementation deferred
- CME futures (ES, NQ, CL) — separate spec
- Spot market data
- Any trading signal or feature calculation
- Any backtest loop
- Auth on `strategy-ui`
- Mobile UI
- Production deployment / Kubernetes manifests (local Docker Compose only)

## 4. Target Users

Primary: the user (solo operator, learning ML/quant, infra/DevOps background).
Secondary: future contributors who will add strategies — the architecture must make adding a new strategy or exchange a small, localized change.

## 5. Architecture Overview

### 5.1 Repository Layout

```
financial-platform/
├── apps/
│   ├── folio/                           ← moved from folio-platform/ (git mv)
│   ├── strategy-api/                    ← NEW: Python FastAPI + recorder worker
│   └── strategy-ui/                     ← NEW: Next.js 16 + TS
├── packages/
│   ├── db/                              ← Prisma schema + generated client (shared by TS apps)
│   ├── auth/                            ← NextAuth config (shared by folio + strategy-ui in a later spec)
│   └── ui/                              ← Shared React components (Tailwind, theme)
├── docker-compose.yml                   ← postgres, minio, redis
├── pnpm-workspace.yaml
├── turbo.json
├── .github/workflows/                   ← CI (lint + test gates)
└── README.md
```

### 5.2 Tooling Decisions

| Concern | Choice | Rationale |
|---|---|---|
| TS monorepo manager | pnpm workspaces | Fast, disk-efficient, Next.js-friendly |
| TS build orchestration | Turborepo | Incremental builds, shared caches |
| Python deps | uv | Fast, modern, single tool for envs + lockfile |
| Python web framework | FastAPI | Async, typed, DI-native, ecosystem |
| Python data libs | polars, pyarrow, numba (hot path only) | Performance on tick data |
| Node version | 22 LTS | Next.js 16 baseline |
| Python version | 3.12 | Supported by all chosen libs |
| Local infra | Docker Compose | Postgres, MinIO, Redis (augment existing folio compose) |

### 5.3 High-Level Data Flow

```
Binance fapi WS ──► recorder (Python worker) ──► MinIO Parquet
  (depth,trades,        │                          (depth, trades, liquidations)
   liquidations)        │
                        ├──► Postgres: session metadata (start, end, URIs)
                        │
                        └──► (optional future) Redis pub/sub ──► live WS clients

strategy-ui (Next.js)
   │
   ├── HTTP ──► strategy-api (FastAPI)
   │              │
   │              ├── /book/snapshot?symbol=&ts=    ──► use case: BookAtTime
   │              │                                          │
   │              │                                          ├──► BookStore port (MinIO adapter)
   │              │                                          └──► SessionRepo port (PG adapter)
   │              │
   │              └── /sessions, /trades, /symbols
   │
   └── WS ──────► strategy-api /stream/book         ──► subscribes to recorder feed
```

### 5.4 Architectural Style — Hexagonal (Ports & Adapters)

**Principle:** business logic (domain) lives inside a circle. All I/O (HTTP, WebSocket, DB, filesystem, message bus) lives outside. The inside communicates with the outside only through named interfaces ("ports"). Concrete implementations ("adapters") live outside and implement the ports.

**Dependency rule:** dependencies point inward only. `adapters/` imports `ports/`. `application/` imports `domain/` and `ports/`. `domain/` imports nothing from outside itself.

```
┌──────────────────────────────────────────────────────┐
│  API / WebSocket / CLI  (drivers / inbound adapters) │
└──────────────────┬───────────────────────────────────┘
                   │ calls
┌──────────────────▼───────────────────────────────────┐
│  application/ (use cases — orchestration)            │
└─────┬──────────────────────────────────────┬─────────┘
      │ uses                                 │ uses
┌─────▼────────┐                       ┌─────▼─────────┐
│  domain/     │                       │  ports/       │
│  pure logic  │                       │  (Protocols)  │
└──────────────┘                       └─────▲─────────┘
                                             │ implemented by
                                       ┌─────┴─────────┐
                                       │  adapters/    │
                                       │  (outbound)   │
                                       │  MinIO / PG / │
                                       │  Binance WS   │
                                       └───────────────┘
```

## 6. Design Patterns Applied

Only the patterns that earn their keep. No singletons, no visitors, no decorator chains on domain, no CQRS.

| Pattern | Applied at | Purpose |
|---|---|---|
| **Hexagonal (meta)** | `strategy-api/` folder layout | Separate pure logic from I/O |
| **Strategy** | `domain/strategies/Strategy` ABC (stub in MVP) | Pluggable algorithm interface for future strategies |
| **Adapter** | `ports/exchange.py` + `adapters/binance/` | Swap exchanges without touching domain |
| **Repository** | `ports/session_repo.py`, `ports/book_store.py` | Hide Parquet/MinIO/Postgres from domain |
| **Observer / PubSub** | recorder → subscribers (UI WS + future feature workers) | Decouple producers from consumers |
| **Value Object** | `Price`, `Quantity`, `OrderBookSnapshot` — `@dataclass(frozen=True)` | Eliminate mutation-bug class in hot path |
| **Factory / Registry** | `ExchangeRegistry` (mirrors existing folio `ScannerRegistry`) | Build adapters by name for config-driven selection |
| **Dependency Injection** | FastAPI `Depends()` | Inject adapters into use cases; swap for fakes in tests |

**Stub-now-grow-later:** the `Strategy` ABC and registry are scaffolded in this MVP even though no concrete strategies are implemented. This establishes the seam so future strategies are trivial additions.

## 7. Detailed Layer Design

### 7.1 `strategy-api/` Internal Structure

```
strategy-api/
├── pyproject.toml
├── uv.lock
├── src/
│   ├── domain/                    ← pure, no I/O, no framework imports
│   │   ├── types.py               ← Price, Quantity, Side, Symbol (value objects)
│   │   ├── events.py              ← DepthEvent, TradeEvent, Snapshot
│   │   ├── book/
│   │   │   ├── order_book.py      ← OrderBook class (in-memory state)
│   │   │   ├── apply.py           ← apply_event(book, event) -> None
│   │   │   └── replay.py          ← replay(snap, events) -> Iterator[OrderBook]
│   │   └── strategies/
│   │       └── base.py            ← Strategy ABC (interface only in MVP)
│   │
│   ├── ports/                     ← abstract interfaces (Protocol / ABC)
│   │   ├── exchange.py            ← ExchangeAdapter protocol
│   │   ├── book_store.py          ← BookStore protocol
│   │   └── session_repo.py        ← SessionRepository protocol
│   │
│   ├── adapters/                  ← concrete I/O impls
│   │   ├── binance/
│   │   │   ├── websocket.py       ← depth + trade streams
│   │   │   ├── rest.py            ← snapshot endpoint
│   │   │   └── adapter.py         ← BinanceAdapter : ExchangeAdapter
│   │   ├── minio_book_store.py    ← MinIO/S3 + Parquet
│   │   └── pg_session_repo.py     ← asyncpg or SQLAlchemy async
│   │
│   ├── application/               ← use cases (orchestration, no rules)
│   │   ├── record_session.py      ← RecordSession use case
│   │   ├── book_at_time.py        ← BookAtTime use case
│   │   └── list_sessions.py
│   │
│   ├── api/                       ← FastAPI (inbound adapter)
│   │   ├── main.py                ← app factory, DI wiring
│   │   ├── routes/
│   │   │   ├── health.py
│   │   │   ├── sessions.py
│   │   │   ├── book.py
│   │   │   └── stream.py          ← WebSocket endpoint
│   │   └── dto.py                 ← pydantic response models
│   │
│   ├── workers/                   ← inbound adapter: long-lived processes
│   │   └── recorder.py            ← entrypoint, wires BinanceAdapter + MinIO store
│   │
│   └── config.py                  ← env parsing (pydantic-settings)
│
└── tests/
    ├── unit/                      ← mirrors src/; tests domain/ + application/ with fakes
    ├── integration/               ← real MinIO + PG via testcontainers
    ├── fakes/
    │   ├── in_memory_book_store.py
    │   ├── fake_exchange.py
    │   └── fixtures/
    │       ├── binance_snapshot_btc.json
    │       └── binance_events_btc.jsonl
    └── conftest.py
```

### 7.2 Domain — Order Book

**Types (`domain/types.py`):**
```python
from dataclasses import dataclass
from decimal import Decimal
from enum import IntEnum

class Side(IntEnum):
    BID = 0
    ASK = 1

@dataclass(frozen=True)
class Price:
    value: Decimal

@dataclass(frozen=True)
class Quantity:
    value: Decimal
```

**Events (`domain/events.py`):**
```python
@dataclass(frozen=True)
class DepthEvent:
    timestamp_ns: int
    symbol: str
    update_id: int
    side: Side
    price: Decimal
    quantity: Decimal       # 0 = remove price level

@dataclass(frozen=True)
class TradeEvent:
    timestamp_ns: int
    symbol: str
    trade_id: int
    price: Decimal
    quantity: Decimal
    is_buyer_maker: bool    # Binance convention

@dataclass(frozen=True)
class LiquidationEvent:
    timestamp_ns: int
    symbol: str
    side: Side              # side of the LIQUIDATED order (a long liq = sell)
    price: Decimal
    quantity: Decimal
    avg_price: Decimal      # average filled price
    order_status: str       # "FILLED", "PARTIALLY_FILLED", etc.

@dataclass(frozen=True)
class Snapshot:
    timestamp_ns: int
    symbol: str
    last_update_id: int
    bids: list[tuple[Decimal, Decimal]]   # sorted desc by price
    asks: list[tuple[Decimal, Decimal]]   # sorted asc by price
```

**Order book (`domain/book/order_book.py`):**
```python
from sortedcontainers import SortedDict

class OrderBook:
    def __init__(self, symbol: str):
        self.symbol = symbol
        self.bids: SortedDict[Decimal, Decimal] = SortedDict(lambda k: -k)
        self.asks: SortedDict[Decimal, Decimal] = SortedDict()
        self.last_update_id: int = -1

    @classmethod
    def from_snapshot(cls, snap: Snapshot) -> "OrderBook":
        book = cls(snap.symbol)
        for price, qty in snap.bids:
            book.bids[price] = qty
        for price, qty in snap.asks:
            book.asks[price] = qty
        book.last_update_id = snap.last_update_id
        return book

    def best_bid(self) -> tuple[Decimal, Decimal] | None: ...
    def best_ask(self) -> tuple[Decimal, Decimal] | None: ...
    def spread(self) -> Decimal | None: ...
    def depth(self, levels: int = 10) -> tuple[list, list]: ...
```

**Apply (`domain/book/apply.py`):**
```python
class StaleEventError(Exception): ...
class GapError(Exception): ...

def apply_event(book: OrderBook, event: DepthEvent) -> None:
    """Pure function. Mutates book in place."""
    if event.update_id <= book.last_update_id:
        raise StaleEventError(...)
    if event.update_id > book.last_update_id + 1 and book.last_update_id != -1:
        raise GapError(...)
    side_dict = book.bids if event.side == Side.BID else book.asks
    if event.quantity == 0:
        side_dict.pop(event.price, None)
    else:
        side_dict[event.price] = event.quantity
    book.last_update_id = event.update_id
```

**Replay (`domain/book/replay.py`):**
```python
def replay(snap: Snapshot, events: Iterable[DepthEvent]) -> Iterator[OrderBook]:
    book = OrderBook.from_snapshot(snap)
    for e in events:
        apply_event(book, e)
        yield book
```

### 7.3 Ports

**`ports/exchange.py`:**
```python
from typing import Protocol, AsyncIterator

class ExchangeAdapter(Protocol):
    name: str
    async def snapshot(self, symbol: str) -> Snapshot: ...
    async def depth_stream(self, symbol: str) -> AsyncIterator[DepthEvent]: ...
    async def trade_stream(self, symbol: str) -> AsyncIterator[TradeEvent]: ...
    async def liquidation_stream(self, symbol: str) -> AsyncIterator[LiquidationEvent]: ...
```

**`ports/book_store.py`:**
```python
from datetime import datetime

class BookStore(Protocol):
    async def write_snapshot(self, snap: Snapshot) -> str: ...        # returns URI
    async def write_events(self, events: list[DepthEvent]) -> str: ... # one Parquet file
    async def write_trades(self, trades: list[TradeEvent]) -> str: ...
    async def load_snapshot(self, symbol: str, before: datetime) -> Snapshot: ...
    async def load_events(self, symbol: str, start: datetime, end: datetime) -> AsyncIterator[DepthEvent]: ...
    async def load_trades(self, symbol: str, start: datetime, end: datetime) -> AsyncIterator[TradeEvent]: ...
```

**`ports/session_repo.py`:**
```python
class SessionRepository(Protocol):
    async def create(self, session: RecordingSession) -> None: ...
    async def close(self, session_id: str, ended_at: datetime, event_count: int) -> None: ...
    async def list(self, symbol: str | None = None) -> list[RecordingSession]: ...
    async def find_active(self, symbol: str) -> RecordingSession | None: ...
```

### 7.4 Adapters

**`adapters/binance/adapter.py`** implements `ExchangeAdapter` against **Binance USD-M Futures** (`fapi.binance.com`):
- `snapshot(symbol)` → REST `GET /fapi/v1/depth?symbol={s}&limit=1000`, returns `Snapshot`
- `depth_stream(symbol)` → WS `<symbol>@depth@100ms` on `fstream.binance.com`, yields `DepthEvent`
- `trade_stream(symbol)` → WS `<symbol>@aggTrade`, yields `TradeEvent`
- `liquidation_stream(symbol)` → WS `<symbol>@forceOrder`, yields `LiquidationEvent`
- Handles the Binance futures resync protocol (note: fapi uses `pu` previous-update-id field, slightly different from spot): on connect, buffer WS events; fetch snapshot; drop buffered events with `u < snapshot.lastUpdateId`; verify first kept event's `pu` matches previous `u`; then apply. On gap detection (pu mismatch), re-snapshot and open new session with `status=gap_recovered`.

**`adapters/minio_book_store.py`** implements `BookStore`:
- Writes Parquet via `pyarrow` to MinIO via `boto3` S3 client (MinIO is S3-compatible)
- Partitions by symbol/date: `s3://folio-strategy/binance/{symbol}/{YYYY-MM-DD}/`
- One 15-minute window per events file; snapshots on each recorder start or gap recovery

**`adapters/pg_session_repo.py`** implements `SessionRepository`:
- `asyncpg` directly (no ORM for this; simple CRUD)
- Prisma schema lives in `packages/db/prisma/schema.prisma`; Python reads the same DB

### 7.5 Application — Use Cases

**`application/book_at_time.py`:**
```python
class BookAtTime:
    def __init__(self, store: BookStore, sessions: SessionRepository):
        self.store = store
        self.sessions = sessions

    async def execute(self, symbol: str, ts: datetime) -> OrderBook:
        session = await self.sessions.find_containing(symbol, ts)
        if session is None:
            raise NoDataError(symbol, ts)
        snap = await self.store.load_snapshot(symbol, before=ts)
        events = self.store.load_events(symbol, start=snap.ts, end=ts)
        book = OrderBook.from_snapshot(snap)
        async for e in events:
            if e.timestamp_ns > ts.timestamp_ns: break
            apply_event(book, e)
        return book
```

**`application/record_session.py`:**
```python
class RecordSession:
    def __init__(self, exchange: ExchangeAdapter, store: BookStore, sessions: SessionRepository):
        ...
    async def run(self, symbol: str, flush_interval_s: int = 15):
        # Establish snapshot, open WS streams, buffer events,
        # flush buffered events to Parquet every flush_interval_s seconds,
        # update session metadata, handle reconnects, handle gaps by re-snapshotting.
```

### 7.6 Recorder Worker

Entry point: `python -m strategy_api.workers.recorder --symbols BTCUSDT,ETHUSDT`

Runs one `RecordSession` per symbol concurrently with `asyncio.gather()`. Each session maintains three concurrent streams (depth, aggTrade, forceOrder) and flushes buffers to Parquet every 15s. Reads config (MinIO URL, PG URL, Binance `fapi` + `fstream` URLs) from env. On SIGTERM, gracefully flushes buffers and closes sessions.

### 7.7 API Surface

Base URL: `http://localhost:8000`

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/health` | liveness | returns `{status: "ok"}` |
| GET | `/symbols` | list recorded symbols | from session repo |
| GET | `/sessions` | `?symbol=` recording sessions | metadata only |
| GET | `/book/snapshot` | `?symbol=&ts=` reconstructed L2 book | core MVP endpoint |
| GET | `/trades` | `?symbol=&from=&to=` trade prints in window | |
| GET | `/liquidations` | `?symbol=&from=&to=` liquidation events in window | |
| WS | `/stream/book` | `?symbol=` live book diffs | proxies recorder's in-memory state via in-process pubsub |
| WS | `/stream/liquidations` | `?symbol=` live liquidation events | same pubsub mechanism |

CORS: allow `http://localhost:3002` (strategy-ui). Auth: none in MVP.

### 7.8 UI — `strategy-ui/` (MUJI Aesthetic)

Next.js 16 + TS on port `3002`. Inherits the full folio MUJI theme via `packages/ui` and shared `globals.css` tokens.

**7.8.1 Design Principles (against trading-UI convention)**

| Convention | This project |
|---|---|
| Pitch black, neon accents | Warm cream `#FAF8F5` (light) / warm charcoal `#1C1A17` (dark) |
| Neon green / red | Sage `#7A9B76` / clay `#C4786A` (desaturated earth tones, reused from folio) |
| Flashing cells on update | Gentle 200 ms opacity fade on new levels / trades / liqs |
| Dense information grid | Generous whitespace; one focus area per screen |
| System monospace | `Inter` for labels + `JetBrains Mono` (tabular-nums) for prices/quantities |
| Solid bold quantity bars | Soft beige `rgba(...,0.2)` bars with 12px rounded corners |
| Liquidation = red flash | Liquidation = small sand-colored dot (`#C4A55A`) with 2s subtle pulse, logged into a quiet right-column feed |
| Bloomberg multi-panel | One-up focused layout; side panel for live feed |

**7.8.2 Routes**

**`/`** — home
- Lists recorded symbols and active sessions, reusing folio's `.card` + `.label` styles
- Active session indicator: a small sage dot + the word `recording` in `.label` style

**`/book/[symbol]`** — live book
- Large centered card (max-width ~720px)
- Top: big typographic price (mid), tabular-nums, 32px — spread shown as small `.label` below
- Below: `BookLadder` — two columns
  - Left column (bids): price right-aligned sage, quantity left-aligned as soft beige bar
  - Right column (asks): price left-aligned clay, quantity right-aligned as soft beige bar
  - 20 levels per side, 100 ms smooth diff animations
- Right sidebar: `LiquidationFeed` — quiet chronological log, each entry = dot + time + side + size + price
- Top right: `theme-toggle` (reused from folio)

**`/replay/[symbol]`** — historical replay
- Same layout as live, plus `TimeScrubber` beneath
- Date/time input in folio's form style (beige border, 12px radius)
- Scrubber: horizontal track (beige rail, sage filled portion, sand handle) with ±100ms, ±1s, ±10s step buttons
- Each scrub calls `GET /book/snapshot` — loading state shown as soft skeleton shimmer (not spinner)

**7.8.3 Components**

Local to `strategy-ui/src/components/`:
- `BookLadder` — the two-column ladder, 20 levels per side
- `DepthChart` — echarts area chart, cumulative depth; muji theme applied (palette: sage/clay/sand; no gridlines; no toolbox)
- `LiquidationFeed` — scrollable chronological list with subtle dot + pulse animation
- `TimeScrubber` — horizontal scrubber with step buttons

Shared from `packages/ui/`:
- `theme-toggle`, nav shell, `Card`, `Button`, `Input` — extracted during migration from folio, same visual language

**7.8.4 Typography & Numeric Rendering**
- All numbers use `font-variant-numeric: tabular-nums` to prevent digit-width jitter during rapid updates
- Prices: `JetBrains Mono`, 14px body / 32px hero
- Labels: `Inter`, 12px uppercase letter-spacing 0.5px (matches folio `.label`)
- Body: `Inter`, 14px
- No bold for regular prices; use weight 500 max

**7.8.5 Animation Budget**
- Opacity-only transitions on book updates: `transition: opacity 200ms ease`
- No bounce, no spring, no color flash
- Liquidation pulse: 2s opacity breath, stops after 2 cycles
- Everything else: instant

**7.8.6 echarts MUJI Theme**
A theme object registered once at app mount (`registerTheme('muji', {...})`), pulling colors from CSS variables so light/dark switch works:
- Background transparent
- Palette: `[sage, clay, sand, mutedText]`
- No gridlines, no toolbox, no title bar
- Axis labels: `.label` style
- Tooltips: ivory card with border `--border`, 12px radius

### 7.9 Shared Packages

**`packages/db`:**
- Move `folio-platform/prisma/` contents here
- Exports generated Prisma client and types
- New model `RecordingSession` added in this spec
- Add Python migration runner note: Python side reads same DB but doesn't own migrations — Prisma is source of truth

**`packages/auth`:**
- Extract NextAuth config from folio
- In this spec, folio uses it and strategy-ui does not (auth on strategy-ui deferred)

**`packages/ui`:**
- Extract theme toggle, `Card`, `Button`, and layout primitives from folio
- Used by both `folio` and `strategy-ui`

### 7.10 Data Model Changes

Added to `packages/db/prisma/schema.prisma`:

```prisma
model RecordingSession {
  id           String   @id @default(cuid())
  symbol       String
  exchange     String   @default("binance")
  startedAt    DateTime
  endedAt      DateTime?
  eventCount   BigInt   @default(0)
  snapshotUri  String?
  eventsUri    String?  // base prefix; individual files are {prefix}/events-{hhmm}.parquet
  tradesUri    String?
  status       String   // "live" | "closed" | "gap_recovered"
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@index([symbol, startedAt])
  @@index([status])
}
```

No changes to existing folio models in this spec.

### 7.11 Storage Layout (MinIO)

Bucket: `folio-strategy` (created during infra setup)

```
binance/
  BTCUSDT/
    2026-04-18/
      snapshot-140000.parquet           ← initial REST snapshot for this session
      events-1400.parquet               ← 14:00–14:15 depth events
      events-1415.parquet               ← 14:15–14:30 depth events
      ...
      trades-1400.parquet               ← 14:00–14:15 trades
      ...
  ETHUSDT/...
```

**Parquet schemas:**

*events:* `timestamp_ns int64, symbol string, update_id int64, side uint8, price decimal(28,10), quantity decimal(28,10)`

*trades:* `timestamp_ns int64, symbol string, trade_id int64, price decimal(28,10), quantity decimal(28,10), is_buyer_maker bool`

*snapshot:* `timestamp_ns int64, symbol string, last_update_id int64, side uint8, price decimal(28,10), quantity decimal(28,10)` (one row per price level)

All Parquet files compressed with ZSTD. Rationale for partitioning: replaying "book at 14:07" = load one snapshot + one 15-min events file = one S3 GET for each.

## 8. Error Handling

**Recorder:**
- WS disconnect → exponential backoff reconnect, re-snapshot, resync
- Gap in `update_id` → close current session with `status=gap_recovered`, open new session with fresh snapshot
- Binance rate limit on snapshot REST → backoff + retry with jitter; alert log if sustained
- MinIO write failure → retry in memory for N attempts; if still failing, crash the worker loud (prefer known data loss to silent corruption)
- PG unreachable → same: crash loud

**API:**
- Request for book at timestamp with no data → `404 NoDataError`
- Request for book at timestamp inside a `gap_recovered` session boundary → `409 DataGapError` with details
- Malformed request → `422` with pydantic validation detail
- Internal exceptions → `500` with request ID; full traceback in structured log

**UI:**
- API error → show inline error with retry button; never silently hide
- WS disconnect on live view → auto-reconnect with backoff, show "reconnecting" indicator

## 9. Testing Strategy (TDD-First)

**Rule:** no implementation code is written before a failing test. All domain code is unit-tested. All ports have in-memory fakes for use-case tests.

**Pyramid:**

```
  5%  E2E           Playwright: /replay page loads + scrubber works
 15%  Integration   Real MinIO + real Postgres via testcontainers-python
 80%  Unit          Pure domain + use cases with fakes; <1s suite target
```

**Coverage gates (CI):** 90% on `domain/` and `application/`, 70% overall. Enforced in GitHub Actions.

**Per-layer tests:**

| Layer | Test style | Tooling |
|---|---|---|
| `domain/book/` | Unit + property (hypothesis) | pytest, hypothesis |
| `domain/events.py`, `types.py` | Unit | pytest |
| `ports/` | No tests (interfaces only) | — |
| `application/` | Unit with fake ports | pytest, pytest-asyncio |
| `adapters/binance/` | Unit with recorded WS fixtures + integration with real endpoint (smoke only, not in CI) | pytest, vcrpy |
| `adapters/minio_book_store.py` | Integration with Testcontainers MinIO | pytest, testcontainers |
| `adapters/pg_session_repo.py` | Integration with Testcontainers Postgres | pytest, testcontainers |
| `api/` | Unit via FastAPI `TestClient` with DI overrides | pytest |
| `strategy-ui` components | Unit | vitest, @testing-library/react |
| Replay page | E2E smoke | Playwright |

**Property tests (hypothesis) for `OrderBook`:**
- Applying any sequence of valid events never produces a crossed book (`best_bid < best_ask` always)
- Snapshot → apply all events → snapshot roundtrip gives byte-identical snapshot
- Replay is deterministic: same inputs always produce same book states

**Golden-file tests for `OrderBook`:**
- Fixture: a real recorded 60-second window of BTCUSDT events + snapshot
- Expected: the final book state after applying all events (computed once, checked in)
- Any regression on `apply_event` breaks this test

**CI enforcement:** no merge if tests fail or coverage drops. Configured in GitHub Actions.

## 10. Performance Targets

- **Recorder:** handle 10k events/sec sustained per symbol without buffer overflow (Binance BTC peak is ~2k/sec; 5x headroom)
- **Book replay `state_at()`:** under 500 ms on local laptop for any timestamp within a 15-minute window (snapshot load + apply ~200k events)
- **API `/book/snapshot` end-to-end:** under 1 second p95
- **UI live book render:** 60 fps during active updates (throttle diff renders if needed)

Non-goals for MVP: sub-ms latency, distributed recording, sharded storage.

## 11. Observability (MVP Scope)

- **Logs:** structured JSON via `structlog` (Python) and `pino` (TS). All logs include `request_id`, `symbol`, `session_id` where relevant.
- **Metrics:** deferred to a later spec.
- **Tracing:** deferred.
- **Health checks:** `/health` endpoint on api; recorder exposes `/metrics` placeholder for future prometheus.

## 12. Security Considerations

- MVP is localhost-only. No auth on strategy-api.
- No API keys required for Binance public market data.
- MinIO credentials in `.env`, never committed. `.env.example` provided.
- No PII in any strategy data — only public market data.
- When strategy-ui gets auth in a later spec, it will reuse `packages/auth` (same NextAuth config as folio).

## 13. Rollout Plan

Because this is a greenfield subsystem, rollout is purely local-dev. The folio migration is the only risky step.

**Phase 1 — Monorepo scaffold (non-breaking to folio)**
- Create `apps/`, `packages/` directories empty
- Set up `pnpm-workspace.yaml`, `turbo.json`
- Verify folio still works when renamed via `git mv folio-platform apps/folio` and paths fixed
- Commit on green: `chore: restructure to monorepo, move folio to apps/folio`

**Phase 2 — Shared packages**
- Extract `packages/db` (move prisma/ from folio)
- Extract `packages/auth` (move next-auth config)
- Extract `packages/ui` (move shared components)
- Folio imports via workspace paths
- Verify folio still works end-to-end

**Phase 3 — strategy-api skeleton**
- Scaffold Python project with uv
- Domain layer first (TDD): types, events, OrderBook, apply, replay
- Ports defined
- Fakes for all ports
- Use cases (TDD) with fakes

**Phase 4 — strategy-api adapters**
- BinanceAdapter with recorded fixture tests
- MinioBookStore with testcontainers
- PgSessionRepo with testcontainers
- Wire it all into FastAPI with DI

**Phase 5 — Recorder worker**
- `workers/recorder.py` entry point
- End-to-end local test: record BTC for 5 minutes, verify files in MinIO, verify session row in PG

**Phase 6 — strategy-ui**
- Next.js scaffold on port 3002
- Home, live view, replay view
- `BookLadder`, `DepthChart`, `TimeScrubber` components
- Integration test: replay page loads historical book

**Phase 7 — CI + docs**
- GitHub Actions: lint + test for all apps
- Root README with monorepo dev instructions
- Per-app READMEs

## 14. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Folio migration breaks existing functionality | Med | High | Phased rollout, full manual smoke test after each phase, keep git history via `git mv` |
| Binance resync protocol subtly wrong → corrupted books | Med | High | Golden-file tests with real recorded sessions; property tests for invariants |
| MinIO/Parquet round-trip loses precision on decimals | Low | High | Use `decimal(28,10)` not float; roundtrip test checked into CI |
| Python/TS dual-language slows dev velocity | Low | Med | Clear ownership per directory; no shared libraries across languages; Prisma is source of truth for schema |
| Hexagonal boilerplate slows early progress | Low | Low | Accept it; the seam pays off fast as scope grows |
| Parquet files per 15-min window creates too many small files | Low | Med | Monitor; if problematic, compact to hourly files in a later spec |
| Recording one symbol 24/7 generates > expected data volume | Low | Low | BTCUSDT busiest: ~200 MB/day depth compressed; acceptable |

## 15. Success Criteria

The MVP is complete and acceptable when:

1. Running `docker compose up` + `pnpm dev` + `uv run python -m strategy_api.workers.recorder` from a fresh clone produces a working local stack
2. The recorder writes valid Parquet files to MinIO and session rows to Postgres for all three configured symbols
3. `GET /book/snapshot?symbol=BTCUSDT&ts=<recent>` returns a reconstructed book within 1 second
4. The replay UI at `/replay/BTCUSDT` loads, accepts a timestamp, and renders the correct L2 ladder
5. `uv run pytest` and `pnpm test` both pass with coverage gates met (90% domain, 70% overall)
6. The folio app continues to work exactly as before the migration (manual smoke: login, view dashboard, upload a file, add a transaction)
7. `docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md` is merged and this file is referenced from the root README

## 16. Multi-Spec Roadmap

This MVP is spec #1 of a planned sequence. Each subsequent spec is a focused unit of work with its own design doc, implementation plan, and review cycle. This table is the canonical order; re-ordering requires updating this doc.

| # | Spec | Scope | Depends on |
|---|---|---|---|
| **1** (this) | **Order Flow MVP** | Monorepo, Binance perps recorder, book replay, MUJI live+replay UI | — |
| 2 | **Order Flow Features** | OFI, CVD, volume delta, footprint calculators (pure domain + unit tests) | 1 |
| 3 | **Backtest Engine** | Historical event-driven replay, signal evaluation harness, PnL computation | 1, 2 |
| 4 | **Strategy Runner + Signals** | `Strategy` interface fully implemented; first strategy (order-flow v1) produces live signals | 1, 2, 3 |
| 5 | **Paper Trading** | `PaperOrder`/`PaperFill`/`PaperPosition` models, simulated fill engine, equity curve, trade journal UI | 1, 2, 4 |
| 6 | **Multi-Exchange** | Bybit adapter + OKX adapter (validates `ExchangeAdapter` port abstraction) | 1 |
| 7 | **Strategy UI Auth** | Unify NextAuth via `packages/auth`; protect strategy routes | 1 |
| 8 | **Observability** | Prometheus metrics, tracing, alerting on recorder gaps | 1 |
| 9 | **Live/Real Trading** | Real broker integration (IBKR or exchange-native); risk controls; kill switch | 5 |
| 10+ | **More Strategies** | Momentum, mean reversion, liquidation-based, etc. — each one spec each | 4 |

**Rules of the roadmap:**
- Each spec gets its own `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`
- Each spec gets its own implementation plan via the `writing-plans` skill
- No spec begins until the previous dependent spec is merged and verified
- If a spec turns out bigger than anticipated, split it — don't let scope creep happen inside a single spec
- The user (doltharit) approves each spec's design before implementation begins

## 17. Open Questions

None blocking. The following are explicitly deferred to future specs:

- Which feature set (OFI, CVD, volume delta, footprint) to implement first (spec #2)
- Backtest engine architecture (event-driven vs vectorized) (spec #3)
- Paper trading fill model: optimistic vs book-aware vs random-slip (spec #5)
- Multi-exchange normalization details when `BybitAdapter` reveals asymmetries (spec #6)
- ML pipeline integration

## 18. Strategy Primer — Core Concepts, Edge & Failure Modes

> This section is a learning companion for every strategy referenced in the roadmap (§16). For each strategy: (a) what it is, (b) why it can make money, (c) how it loses money, (d) the key math. Keep it beside the code while building.

### 18.1 Foundations — Market Microstructure

Before any strategy, the shared vocabulary:

- **Limit order** (maker): patient, posted at a price, waits to be filled → *adds* liquidity, pays no/negative fee on most exchanges.
- **Market order** (taker): impatient, crosses the spread → *removes* liquidity, pays taker fee.
- **Best bid / best ask / spread / depth / microprice:**
  - `microprice = (bid_px * ask_qty + ask_px * bid_qty) / (bid_qty + ask_qty)` — size-weighted mid, a better short-horizon predictor than mid.
- **Queue priority:** FIFO at each price level. Being early in queue = higher fill probability.
- **Why order flow contains information:** informed traders reveal themselves through *aggression* (taking liquidity), *size*, and *placement patterns*. Order flow is the closest thing to "who is trading, and how urgently."

**Two axes every strategy sits on:**

| Axis | Pole A | Pole B |
|---|---|---|
| Direction | Momentum (pressure continues) | Mean reversion (pressure exhausts) |
| Liquidity | Taker (pay spread, fast) | Maker (earn spread, wait) |

Every strategy in the roadmap is a point on this 2x2.

---

### 18.2 Order Flow Imbalance (OFI) — Spec #2

**Core idea:** the *change* in best-bid and best-ask depth is the purest directional pressure signal at the top of book. It is cleaner than trades alone because it also captures posted/pulled liquidity.

**Formula (Cont, Kukanov & Stoikov, 2014):**

```
OFI_t = e_t^b  −  e_t^a

                { +q_t^b                  if P_t^b  >  P_{t-1}^b     (bid improved)
e_t^b  =        {  q_t^b − q_{t-1}^b      if P_t^b  =  P_{t-1}^b     (same level refilled/pulled)
                { −q_{t-1}^b              if P_t^b  <  P_{t-1}^b     (bid moved down / pulled)

e_t^a  =  symmetric on the ask side, but with sign reversed.
```

Interpretation: positive OFI = net liquidity appearing on the bid or disappearing from the ask = upward pressure.

**How it makes money:**
- Positive OFI → microprice drifts up → mid-price follows on a 50–500 ms horizon.
- Enter in direction of `sign(OFI)` when `|OFI|` exceeds a threshold calibrated per symbol.
- Edge sources: slower participants haven't re-quoted yet; aggressive flow predicts short-term continuation.

**How it loses money:**
- In quiet regimes OFI is pure noise → chasing it death-by-a-thousand-fees.
- **Spoofing:** large bids posted and pulled without intent to fill → OFI becomes a lie.
- Execution slippage in thin books eats the entire edge.
- Decay: edge lives on 50–500 ms; any extra latency kills it.

**Math to learn:** OLS regression of `mid_return(t, t+Δ)` on `OFI_t`. R² will be tiny (0.01–0.05) but t-stats are huge over millions of events. Sign of the coefficient is the only thing that matters for the basic strategy.

---

### 18.3 Cumulative Volume Delta (CVD) — Spec #2

**Core idea:** aggregate aggressive-buy volume minus aggressive-sell volume. Tells you "who was in a hurry."

**Formula:**
```
Δ_t      = Σ  qty_i * sign_i           where sign_i = +1 if buyer-initiated, −1 if seller-initiated
                                       (on Binance: sign_i = −1 iff is_buyer_maker == True)
CVD_t    = Σ_{s≤t}  Δ_s
```

**How it makes money:**
- **Divergence:** price makes a new high but CVD doesn't → sellers absorbing → fade the rally.
- **Confirmation:** breakout + CVD accelerating → momentum continuation.
- **Absorption reads:** huge CVD with no price move → strong passive counterparty. Trading against the passive side usually gets rejected.

**How it loses money:**
- CVD alone lags. Used as the sole signal, it whipsaws.
- Off-exchange flow (CME, dark pools, OTC) is invisible — perp CVD can diverge from true aggregate flow.
- Liquidations print as enormous CVD spikes that are *mechanical*, not informed — mistaking them for conviction is expensive.

---

### 18.4 Volume Delta & Footprint — Spec #2

**Footprint (a.k.a. numbers bars):** for each price level inside each bar (say 1-minute), record `(buy_volume, sell_volume)`.

**How it makes money:**
- **Stacked imbalance:** 3+ consecutive prices where one side ≥ 3× the other = strong one-sided conviction.
- **Unfinished auction:** the extreme of a bar traded two-sided → likely revisited. One-sided at the extreme → finished / trend.
- **Point of Control (PoC):** the price with max volume in the session → acts as magnet / S-R.

**How it loses money:**
- Low-volume sessions: bars look decisive but sample is too small.
- Single-venue view misses the real auction (spot + perp + CME together).
- **Iceberg orders** hide true size → footprint systematically underestimates real absorption → you think there's absorption when there is, or isn't, far more than you see.

---

### 18.5 Order Flow v1 (First Live Strategy) — Spec #4

**Composition:** OFI + CVD slope + book-pressure + liquidation filter.

**Signal (schematic):**
```
long  = (OFI          >  θ_OFI)
    AND (CVD_slope    >  0 over lookback L)
    AND (book_pressure >  θ_BP)             # book_pressure = bid_depth_N / ask_depth_N
    AND (no long-liq cluster in last τ sec)

short = mirror
```

**Risk rules (starter):**
- 1 position at a time.
- Stop = max(2 × spread, 0.15% of price).
- Take-profit = 2 × stop (1 : 2 R).
- Daily loss halt: 3 stops → trading off for the day.

**How it makes money:** when all confirmations align, you're piggybacking on informed, aggressive flow while filtering out mechanical liquidation spikes.

**How it loses money:**
- **Threshold overfitting** — θ values tuned on backtest, useless live.
- **Regime change** — works in trending-vol regime, bleeds in chop.
- **Latency creep** — median fill latency > 100 ms → edge gone before you fill.
- **Fees + funding** — perp funding every 8 h can flip a small edge negative.

---

### 18.6 Backtest Engine Hazards — Spec #3

The backtest itself is a strategy input, not a neutral judge. Things that make it lie:

| Hazard | What it does | Mitigation |
|---|---|---|
| Look-ahead bias | Feature uses data not available at decision time | Timestamp everything in ns; never join on aligned bars |
| Survivorship bias | Dead symbols missing | Record every symbol from day 1; archive delistings |
| Data snooping | 100 variants tried, one "works" by chance | Walk-forward + purged K-fold + Bonferroni on p-values |
| Ignored costs | Fees, slippage, borrow, funding absent | Model explicitly; use conservative slippage curves |
| Capacity illusion | Works at $10k, breaks at $1M because your flow is the imbalance | Impact model: `slippage = k · (size / ADV)^α` |

**Key reference:** López de Prado's *Advances in Financial Machine Learning* — particularly the "Backtesting is not a research tool" chapter.

---

### 18.7 Paper Trading — Spec #5

Paper trading closes the sim-to-live gap. It makes money / loses money the *same way* the live strategy will, minus:

- **Fill realism** — optimistic fills (at mid) lie. Use book-aware fills: cross spread for taker, get filled only when a trade prints through your level for maker.
- **Queue position** — being at the front vs back of queue at the same price is a huge fill-rate difference; the naïve sim can't know. Conservative assumption: you are always at the back.
- **Latency** — inject realistic latency noise, not zero.

**Universal PnL accounting:** `PnL = Σ (fill_px − entry_px) · size − fees − funding`. Equity curve, drawdown distribution, time-under-water are all downstream.

---

### 18.8 Liquidation-Based Strategy — Spec #10+

**Core idea:** forced liquidations are non-discretionary flow. They push price past equilibrium mechanically, not because of new information. Fade them.

**Mechanics:**
- A long is liquidated → exchange market-sells the collateral → price drops.
- That drop can trip *more* liquidation prices below → cascade.
- Cascade exhausts when clustered liq prices run out → mean reversion.

**How it makes money:**
- Wait for a *cluster* (e.g. > $X notional of long-liqs in < Y seconds).
- Enter counter-trend as the cascade intensifies; scale in.
- Exit on first multi-second pause in liquidation prints.

**How it loses money:**
- Catching a falling knife — cascade extends further than historical distribution.
- Position sizing failure → you become the next liquidation.
- Slow fill → you are providing liquidity into a sustained directional move, not a blow-off.

**This is why we record `forceOrder` from day 1 of MVP** — it's the raw input for this strategy, and you cannot retro-fetch historical liquidations on Binance.

---

### 18.9 Momentum vs Mean Reversion — Spec #10+

These are not opposites. They are **the same return distribution viewed at different horizons.**

| Horizon | Typical behavior |
|---|---|
| microseconds – seconds | Momentum (order-flow continuation) |
| minutes | Mixed, regime-dependent |
| hours | Mean reversion (overshoot correction) |
| days – weeks | Momentum (trend-following factor) |
| months | Mean reversion (value / carry) |

You pick the horizon that matches your signal's half-life. The edge dies at both ends: too short → latency-bound; too long → overwhelmed by unrelated noise.

---

### 18.10 Universal Failure Modes (applies to *every* strategy)

1. **Overfitting** — backtest shines, live is noise. *Keep degrees of freedom tiny; walk forward.*
2. **Regime change** — edge has a half-life. *Monitor live Sharpe on a rolling window; kill switch on decay.*
3. **Capacity decay** — your own flow becomes the imbalance. *Model impact; cap size.*
4. **Infrastructure tax** — latency, outages, bad fills eat a huge chunk of theoretical edge.
5. **Behavioral** — override the system during drawdown → turn a statistical edge into a discretionary loss. *Never manual-override a systematic strategy mid-trade.*
6. **Fat tails** — drawdowns are worse than Gaussian implies. *Size for CVaR, not variance.*

---

### 18.11 Math & Stats You Actually Need

| Area | Why | Priority |
|---|---|---|
| Conditional expectation, Bayes | Every signal is `E[return | features]` | Must |
| OLS + robust SEs (HC, Newey-West) | Feature-return relationships | Must |
| Stationarity (ADF), autocorrelation | Know what you can regress on | Must |
| Bootstrap / permutation tests | Honest significance on overlapping samples | Must |
| Kelly fraction, CVaR | Sizing & drawdown control | Must |
| Cointegration | Pairs / stat-arb | Later |
| Purged K-fold CV (López de Prado) | Avoid label leakage in ML | Spec #4+ |
| Kyle's lambda, Almgren-Chriss | Market impact / execution | Spec #5+ |
| Hidden Markov regimes | Regime detection for kill switches | Spec #8+ |

**Books (depth-first, matches your learning profile):**
- Bouchaud, Bonart, Donier, Gould — *Trades, Quotes and Prices* (microstructure bible)
- López de Prado — *Advances in Financial Machine Learning* (ML pitfalls, purged CV, meta-labeling)
- Lehalle & Laruelle — *Market Microstructure in Practice* (execution)
- Narang — *Inside the Black Box* (systematic strategy overview, beginner-friendly)

---

### 18.12 Rules of Thumb Before Going Live

1. **Paper for at least 10× the longest typical trade horizon.** If trades last minutes, paper at least hours of active flow; if they last hours, paper for weeks.
2. **Live Sharpe < 0.5 × backtest Sharpe is normal.** If yours is better, you have a bug.
3. **The first month live, your PnL is noise.** Don't celebrate, don't panic, don't re-tune.
4. **Log everything.** Every signal, every decision input, every fill, every reject. A missing log during a weird event is the most expensive thing in quant.
5. **Kill switches are features, not afterthoughts.** Daily-loss, per-symbol-loss, max-position, staleness-of-data, latency-above-X.

---

## 19. Appendix — Command Cheat Sheet (target state)

```bash
# First-time setup
git clone ...
pnpm install
(cd apps/strategy-api && uv sync)
docker compose up -d
pnpm -F db prisma migrate dev

# Daily dev
docker compose up -d
pnpm -F folio dev                   # port 3001
pnpm -F strategy-ui dev             # port 3002
(cd apps/strategy-api && uv run uvicorn strategy_api.api.main:app --reload)
(cd apps/strategy-api && uv run python -m strategy_api.workers.recorder --symbols BTCUSDT,ETHUSDT)

# Tests
pnpm test                           # all TS apps
(cd apps/strategy-api && uv run pytest)
pnpm test:e2e                       # playwright

# DB migrations
pnpm -F db prisma migrate dev --name add_recording_session
```
