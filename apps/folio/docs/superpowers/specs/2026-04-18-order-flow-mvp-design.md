# Order Flow Strategy MVP — Design Spec

**Status:** Draft
**Date:** 2026-04-18
**Author:** doltharit
**Scope:** First spec in a multi-spec roadmap. Establishes monorepo structure, strategy application shell, and working order book reconstruction from Binance WebSocket data.

---

## 1. Problem Statement

The financial-platform currently contains `folio-platform/`, a Next.js 16 portfolio tracker (accounts, holdings, transactions, price history). There is no strategy, signal generation, backtesting, or market-microstructure capability.

The user wants to add a quantitative strategy subsystem, beginning with an order-flow strategy and expanding to more strategies over time.

**What we split, and why:**

1. **Python backend split — yes.** Strategy compute (recorder, book replay, feature calculators, backtests) lives in Python. Reasons: the quant/ML ecosystem (polars, numpy, numba, scikit-learn) is Python; these are long-lived processes with a different deployment/restart profile than a stateless Next.js app; TypeScript would fight the tooling for hot-path numerical code.

2. **UI split — no.** Originally this spec proposed a second Next.js app (`strategy-ui`) on its own port. That was over-engineering for a solo operator. Instead, one Next.js app (`apps/folio/`) owns **both** user experiences — portfolio and strategy — under symmetric route groups (`/folio/*` and `/strategy/*`). The user experiences two distinct "apps" via a landing-page chooser + nav switcher, but the codebase is a single deployable with enforced internal boundaries ("modular monolith").

3. **Growth path preserved.** If the strategy UI ever needs to split out (mobile app, external consumers, different release cadence), the per-section folders (`src/domains/strategy/`, `src/components/strategy/`, `src/app/strategy/`) are a same-day extraction because the boundaries are lint-enforced from day 1.

## 2. Goals

**MVP goals (this spec):**
- Restructure the repo into a monorepo: `apps/folio/` (Next.js), `apps/strategy-api/` (Python), and minimal `packages/db` (Prisma schema shared across TS + as source-of-truth for Python).
- Introduce a Python FastAPI service (`strategy-api`) with an internal recorder worker.
- **Extend the existing Next.js app** (`apps/folio/`) to host both portfolio and strategy UIs under symmetric route groups `/folio/*` and `/strategy/*`, fronted by a landing page chooser at `/`.
- Enforce **bounded context isolation** inside `apps/folio/`: `src/domains/folio/`, `src/domains/strategy/`, `src/components/folio/`, `src/components/strategy/`, `src/infrastructure/folio/`, `src/infrastructure/strategy/` — none may import from each other; only `src/shared/` (Shared Kernel: auth, identity, theme, config, UI primitives) is common.
- Record live **Binance USD-M perpetual futures** (`fapi.binance.com`) L2 depth + trades + **liquidations** for BTCUSDT + ETHUSDT to MinIO Parquet.
- Reconstruct the full L2 order book at any historical timestamp from recorded data.
- Ship live book, live liquidation feed, and historical replay pages under `/strategy/*`.
- UI mood matches folio's MUJI aesthetic across both sections (warm cream, earth tones, generous whitespace — not a Bloomberg terminal).

**Explicit non-goals (future specs):**
- Multi-exchange support (Bybit, OKX) — `ExchangeAdapter` port is designed for it but only Binance is implemented in this spec
- CME futures (ES, NQ, CL) — requires paid data feed; separate future spec
- Spot markets — perps are where order flow hypotheses are strongest
- Order flow feature calculators (OFI, CVD, volume delta, footprint)
- Backtesting engine
- Strategy runner / signal generation
- Live/paper trading integration
- Per-user strategy preferences / signals (strategy section is user-scoped for auth but recorder itself is a singleton in MVP)
- Splitting `/strategy/*` out into its own Next.js app (deferred indefinitely; folder structure makes this a same-day job if ever needed)
- ML models

## 3. Scope

**In scope:**
- Monorepo migration (move `folio-platform/` → `apps/folio/`); pnpm workspaces + Turborepo; uv for Python.
- `packages/db/` — extract Prisma schema from folio into a shared package.
- `apps/strategy-api/` — new Python FastAPI service + recorder worker.
- `apps/folio/` internal restructure:
  - Bounded-context folders: `src/domains/{folio,strategy}/`, `src/infrastructure/{folio,strategy,shared}/`, `src/components/{ui,landing,folio,strategy}/`, `src/shared/` (Shared Kernel).
  - URL migration: folio routes move from root to `/folio/*`; `/` becomes landing page; `/strategy/*` is new.
  - ESLint `no-restricted-paths` rules enforcing cross-section non-import.
  - Shared Kernel: `src/shared/{auth,identity,theme,config,observability,types}/` — literally identical concepts across sections.
- Binance USD-M perpetual futures WebSocket recorder worker (depth + trades + liquidations).
- MinIO Parquet storage for tick data.
- Postgres metadata for recording sessions (new `RecordingSession` model).
- Domain library (Python): order book reconstruction, liquidation event handling, hexagonal architecture, TDD.
- Minimal strategy UI (MUJI aesthetic): live book view, live liquidation feed, historical replay with time scrubber.
- Two symbols: BTCUSDT-PERP, ETHUSDT-PERP.

**Out of scope (will not ship in this spec):**
- Multi-exchange (Bybit, OKX) — adapter port designed for it, implementation deferred.
- CME futures (ES, NQ, CL) — separate spec.
- Spot market data.
- Any trading signal or feature calculation.
- Any backtest loop.
- Mobile UI.
- Production deployment / Kubernetes manifests (local Docker Compose only).
- Splitting the strategy UI into a standalone app (a non-goal by design).

## 4. Target Users

Primary: the user (solo operator, learning ML/quant, infra/DevOps background).
Secondary: future contributors who will add strategies — the architecture must make adding a new strategy or exchange a small, localized change.

## 5. Architecture Overview

### 5.1 Repository Layout

```
financial-platform/
├── apps/
│   ├── folio/                          ← Next.js 16 app (portfolio + strategy UIs + landing)
│   │                                     moved from folio-platform/ via git mv
│   └── strategy-api/                   ← NEW: Python FastAPI + recorder worker
│
├── packages/
│   └── db/                             ← Prisma schema (source of truth for both TS + Python)
│                                         Python reads via asyncpg; Prisma owns all migrations
│
├── docker-compose.yml                   ← postgres, minio, redis
├── pnpm-workspace.yaml
├── turbo.json
├── .github/workflows/                   ← CI (lint + test + ESLint boundaries gates)
└── README.md
```

**Key decisions locked in this spec:**
- Only **one** Next.js app. Two user experiences ("folio" and "strategy") delivered via symmetric route groups, not via two separate processes.
- Only **one** shared package: `packages/db`. No `packages/auth` or `packages/ui` in MVP — auth and UI primitives live inside `apps/folio/src/shared/` and `apps/folio/src/components/ui/` respectively. Extraction happens only when a *third* consumer appears.
- The Python backend (`apps/strategy-api`) is fully separate. It owns the recorder, book replay, and all quant compute.

### 5.2 Inside `apps/folio/src/` — Bounded Contexts + Shared Kernel

```
apps/folio/src/
│
├── app/                                ← Next.js App Router (URLs)
│   ├── layout.tsx                      ← root: HTML, theme provider, session provider
│   ├── page.tsx                        ← "/" LANDING PAGE (app chooser)
│   ├── login/page.tsx
│   │
│   ├── folio/                          ← portfolio section
│   │   ├── layout.tsx                  (folio chrome: airy, max-w-6xl)
│   │   ├── page.tsx                    (was "/")
│   │   ├── accounts/{page,[id]}.tsx
│   │   ├── investments/page.tsx
│   │   ├── upload/page.tsx
│   │   └── settings/page.tsx
│   │
│   ├── strategy/                       ← strategy section
│   │   ├── layout.tsx                  (strategy chrome: dense, max-w-1400, symbol picker)
│   │   ├── page.tsx                    (strategy landing: active symbols, recent liqs)
│   │   ├── book/[symbol]/page.tsx
│   │   ├── replay/[symbol]/page.tsx
│   │   └── sessions/page.tsx
│   │
│   └── api/
│       ├── auth/[...nextauth]/route.ts ← shared
│       ├── folio/                      (was /api/*; redirected for back-compat)
│       │   ├── accounts/route.ts
│       │   ├── holdings/route.ts
│       │   ├── transactions/route.ts
│       │   ├── platforms/route.ts
│       │   ├── widgets/route.ts
│       │   ├── scan/route.ts
│       │   └── prices/route.ts
│       └── strategy/                   ← proxy endpoints to strategy-api
│           ├── book/route.ts
│           ├── sessions/route.ts
│           └── liquidations/route.ts
│
├── domains/                            ← PURE domain logic (no I/O, no framework)
│   ├── folio/
│   │   ├── entities/                   (Account, Holding, Transaction, WidgetConfig)
│   │   ├── value-objects/              (Money, Currency, Percentage — folio semantics)
│   │   ├── use-cases/                  (AddHolding, UpdateBalance, ScanStatement, ...)
│   │   ├── ports/                      (HoldingRepo, TransactionRepo, ScannerProvider ifaces)
│   │   └── index.ts                    (public API — exports use-cases + entities only)
│   └── strategy/
│       ├── entities/                   (OrderBookView, LiquidationEventVm, SessionVm)
│       ├── value-objects/              (Price, Quantity, Spread — strategy semantics, Decimal 10dp)
│       ├── use-cases/                  (LoadReplaySnapshot, StreamBook, ListSessions, ...)
│       ├── ports/                      (BookApiClient, StreamClient ifaces)
│       └── index.ts
│
├── infrastructure/                     ← ADAPTERS (I/O implementations)
│   ├── folio/
│   │   └── prisma/                     (PrismaHoldingRepo etc. implement folio ports)
│   ├── strategy/
│   │   ├── http/                       (FetchBookApiClient — calls strategy-api via HTTP)
│   │   └── websocket/                  (WsStreamClient — live book/liq feeds)
│   └── shared/
│       ├── next-auth.ts                (NextAuth wiring; used by shared/auth/ façade)
│       ├── logger.ts                   (pino wrapper)
│       └── env.ts                      (strongly-typed env loading)
│
├── components/                         ← PRESENTATIONAL UI
│   ├── ui/                             ← shared primitives (no domain knowledge)
│   │   ├── button.tsx, card.tsx, input.tsx
│   │   ├── nav.tsx, app-switcher.tsx, user-menu.tsx
│   │   ├── theme-toggle.tsx, theme-provider.tsx
│   ├── landing/                        ← landing page components only
│   │   ├── app-card.tsx, recent-activity.tsx
│   ├── folio/                          ← folio-only components
│   │   ├── accounts/{account-card, holding-edit-form, ...}.tsx
│   │   ├── investments/{portfolio-summary, holdings-by-asset, ...}.tsx
│   │   ├── upload/{drop-zone, model-selector, scan-progress, ...}.tsx
│   │   ├── dashboard/{period-selector, sortable-widget, net-worth, ...}.tsx
│   │   └── charts/{spending-heatmap, portfolio-area, ...}.tsx
│   └── strategy/                       ← strategy-only components
│       ├── book-ladder.tsx, depth-chart.tsx
│       ├── liquidation-feed.tsx, time-scrubber.tsx
│       └── symbol-picker.tsx
│
├── shared/                             ← SHARED KERNEL — literally identical across sections
│   ├── auth/
│   │   ├── session.ts                  (getSession, requireUser, requireRole)
│   │   └── middleware.ts               (route guards for /folio/* and /strategy/*)
│   ├── identity/
│   │   └── user.ts                     (canonical User type, re-exported from Prisma)
│   ├── theme/
│   │   ├── theme-provider.tsx
│   │   └── use-theme.ts
│   ├── config/env.ts
│   ├── observability/logger.ts
│   └── types/
│       ├── branded.ts, result.ts
│   └── README.md                       (allow-list: what may be added to shared/ and why)
│
├── hooks/                              ← shared hooks (rare; keep tiny)
├── lib/                                ← tiny utilities (currency format, date format — split per-section if they diverge)
└── styles/{globals,theme}.css

tests/
├── folio/{unit,use-cases,integration}/
├── strategy/{unit,use-cases,integration}/
├── shared/ui/
└── e2e/{folio,strategy,landing}.spec.ts
```

**Boundary invariants** (enforced by ESLint `no-restricted-paths`):

1. `domains/folio` and `domains/strategy` never import from each other.
2. `components/folio` and `components/strategy` never import from each other.
3. `domains/*` imports nothing from `app/`, `components/`, `infrastructure/`, `hooks/`.
4. `shared/` is a leaf — nothing in `shared/` imports from `domains/`, `components/folio`, `components/strategy`, or `app/`.
5. Cross-section data flow happens through HTTP (`/api/folio/*` ↔ `/api/strategy/*`), never through direct import of the other domain.

### 5.3 URL Structure

| URL | Purpose |
|---|---|
| `/` | Landing page (app chooser) |
| `/login` | Login (shared) |
| `/folio` | Folio dashboard (was `/`) |
| `/folio/accounts`, `/folio/accounts/[id]` | was `/accounts/...` |
| `/folio/investments` | was `/investments` |
| `/folio/upload` | was `/upload` |
| `/folio/settings` | was `/settings` |
| `/strategy` | Strategy landing |
| `/strategy/book/[symbol]` | Live book |
| `/strategy/replay/[symbol]` | Historical replay |
| `/strategy/sessions` | Recorded sessions list |
| `/api/auth/*` | NextAuth |
| `/api/folio/*` | Folio APIs (was `/api/*`; `next.config.ts` redirects old paths permanently) |
| `/api/strategy/*` | Strategy API proxy → Python strategy-api on port 8000 |

### 5.4 Tooling Decisions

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
| Boundary enforcement | ESLint `no-restricted-paths` + CI grep | Make modular-monolith discipline mechanical |

### 5.5 High-Level Data Flow

```
Binance fapi WS ──► recorder (Python worker) ──► MinIO Parquet
  (depth,trades,        │                          (depth, trades, liquidations)
   liquidations)        │
                        ├──► Postgres: session metadata (start, end, URIs)
                        │
                        └──► (optional future) Redis pub/sub ──► live WS clients

Browser (localhost:3001)
   │
   ├── HTTP ──► Next.js /api/strategy/* ──► strategy-api /book, /sessions, /liquidations
   │                (auth done in Next.js;               │
   │                 server-side fetch)                  ├──► BookAtTime use case
   │                                                     ├──► BookStore port (MinIO adapter)
   │                                                     └──► SessionRepo port (PG adapter)
   │
   └── WS direct ──► strategy-api /stream/book, /stream/liquidations
                (market data is public; WS has own cross-origin model; no CORS pain)
```

Mutations always go through Next.js (auth enforced). Market-data reads can go direct (public).

### 5.6 Architectural Style — Hexagonal (Ports & Adapters) on both sides

**Principle:** business logic (domain) lives inside a circle. All I/O (HTTP, WebSocket, DB, filesystem, message bus) lives outside. The inside communicates with the outside only through named interfaces ("ports"). Concrete implementations ("adapters") live outside and implement the ports.

**Dependency rule:** dependencies point inward only.
- Python (`strategy-api`): `adapters/` → `ports/`. `application/` → `domain/` + `ports/`. `domain/` → nothing outside itself.
- TypeScript (`apps/folio`): `infrastructure/<section>/` → `domains/<section>/ports/`. `app/<section>/` and `components/<section>/` → `domains/<section>/use-cases` + `shared/`. `domains/<section>/` → `shared/` only.

```
┌──────────────────────────────────────────────────────┐
│  API / WebSocket / CLI  (drivers / inbound adapters) │  ← FastAPI / Next.js route handlers
└──────────────────┬───────────────────────────────────┘
                   │ calls
┌──────────────────▼───────────────────────────────────┐
│  application/ or use-cases/ (orchestration)          │
└─────┬──────────────────────────────────────┬─────────┘
      │ uses                                 │ uses
┌─────▼────────┐                       ┌─────▼─────────┐
│  domain/     │                       │  ports/       │
│  pure logic  │                       │  (Protocols)  │
└──────────────┘                       └─────▲─────────┘
                                             │ implemented by
                                       ┌─────┴─────────┐
                                       │  adapters/    │  ← MinIO / PG / Binance WS
                                       │  (outbound)   │    Prisma / fetch / ws
                                       └───────────────┘
```

Same shape in Python and TypeScript. Learning the vocabulary once pays off three times.

## 6. Design Patterns Applied

Only the patterns that earn their keep. No singletons, no visitors, no decorator chains on domain, no CQRS.

### 6.1 Pattern catalogue (shared vocabulary across all three apps)

| Pattern | Python (`strategy-api`) | TypeScript (`apps/folio`) | Purpose |
|---|---|---|---|
| **Hexagonal** | `domain/` + `ports/` + `adapters/` + `application/` | `domains/<section>/` + `infrastructure/<section>/` | Separate pure logic from I/O |
| **Bounded Context** | one context (`strategy`) per app | `folio` and `strategy` as sibling domains in one app | Modular-monolith isolation |
| **Shared Kernel** | — (single context) | `src/shared/` — auth, identity, theme, config, UI primitives | Minimum shared concepts; everything else duplicated |
| **Repository** | `BookStore`, `SessionRepository` | `HoldingRepo`, `BookApiClient` | Hide I/O detail from domain |
| **Adapter** | `BinanceAdapter : ExchangeAdapter` | `PrismaHoldingRepo : HoldingRepo`, `FetchBookApiClient : BookApiClient` | Swap implementations without touching domain |
| **Strategy (GoF)** | `Strategy` ABC (stub in MVP) | `ScannerProvider` iface (already exists in folio) | Pluggable algorithm |
| **Observer / PubSub** | recorder → subscribers (UI WS + future feature workers) | — | Decouple producers from consumers |
| **Value Object** | `Price`, `Quantity`, `OrderBookSnapshot` — `@dataclass(frozen=True)` | `Money`, `Percentage` (folio), `Price`, `Quantity`, `Spread` (strategy) — branded types | Eliminate mutation-bug class; distinct types for distinct concepts |
| **Factory / Registry** | `ExchangeRegistry` | `ScannerRegistry` (exists), `SymbolRegistry` (future) | Build adapters by name |
| **Dependency Injection** | FastAPI `Depends()` | constructor args / factory functions | Inject adapters into use cases; swap for fakes in tests |
| **Use Case** | `BookAtTime.execute()`, `RecordSession.run()` | `AddHolding.execute()`, `LoadReplaySnapshot.execute()` | Orchestration — a request-shaped unit of work |

**Consistency rule:** a repository in TS is still called `*Repo`. A use case in Python is still called `*UseCase`/verb-object. A value object is still a frozen dataclass / branded type. When you switch languages you don't switch mental models.

### 6.2 Shared Kernel — what may go in, what may not

The rule: **if the concept is *literally identical* in both sections (not just "similar looking"), it goes in `src/shared/`. Anything else is duplicated, on purpose.** Duplication avoids the "component grows 15 mode-switching props" trap.

**Allowed in `src/shared/`:**
- Auth: `requireUser`, `getSession`, `requireRole`, NextAuth middleware
- Identity: canonical `User` type (re-exported from Prisma client)
- Theme: light/dark/muji provider + `useTheme` hook
- Config: typed env parsing
- Observability: logger
- Type utilities: `Branded<T, Name>`, `Result<T, E>`

**NOT allowed in `src/shared/`:**
- Money / Currency — folio uses Decimal(2dp, banker's rounding), strategy uses Decimal(10dp, truncate). Different semantics → separate types per section.
- Date formatting — folio shows "Jan 15, 2026", strategy shows "14:07:23.123456789". Different semantics → separate.
- `Transaction` — folio has bank-statement transactions, strategy (eventually) has trade-fills. Different.
- `Account` — folio has financial accounts, NextAuth has OAuth-link accounts, strategy has nothing. Name collision ≠ concept identity.
- Any section-specific component (chart, widget, form).

The `src/shared/README.md` file is the living allow-list. Additions require review ("is this *really* shared, or merely *similar*?"). CODEOWNERS covers `src/shared/` to make this review mandatory.

### 6.3 Cross-section data flow

Sections never import each other's domain/components/infrastructure. When one section needs data owned by the other:

1. The consumer calls the owner's HTTP endpoint: `fetch("/api/strategy/liquidations/recent")`.
2. The owner's API route handler calls its own use-case.
3. Response is JSON.

Trade-off: one extra hop vs direct import. Benefit: zero cross-section coupling. Future-proof for extraction.

Landing page is a micro-context that can read both sides via their HTTP APIs for summary widgets ("recent activity").

### 6.4 Stub-now-grow-later

Scaffolded seams that ship empty in MVP but establish extension points:
- `Strategy` ABC + registry (Python) — no concrete strategies, but Spec #4 drops in cleanly.
- `ScannerRegistry` pattern reused as `ExchangeRegistry` for multi-exchange (Spec #6).
- `UserPreference` table reserved for per-user settings (appears Spec #4+).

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

- MVP is localhost-only. Next.js app on `:3001`; strategy-api on `:8000`; MinIO on `:9000`; Postgres on `:5434`.
- Auth is NextAuth inside `apps/folio/`. Both `/folio/*` and `/strategy/*` routes require session (middleware in `src/shared/auth/middleware.ts`).
- **strategy-api has no auth in MVP.** It sits on localhost and is reachable only from the Next.js server (`/api/strategy/*` proxy) and the browser WS (market data is public). When mutations-per-user arrive (Spec #4+), Next.js signs a short-lived server-to-server token or strategy-api verifies the shared `NEXTAUTH_SECRET` via JWT.
- No API keys required for Binance public market data.
- MinIO credentials in `.env`, never committed. `.env.example` provided at repo root + per-app.
- No PII in strategy data — only public market data.
- Cookie-based session; single origin (`localhost:3001`) so no cross-origin complexity.

## 13. Rollout Plan

Greenfield subsystem, local-dev only. Folio's URL migration and the monorepo restructure are the two risky steps; both are guarded by phased commits and redirects.

**Phase 1 — Monorepo scaffold (non-breaking to folio)**
- Create `apps/`, `packages/` directory structure.
- Set up `pnpm-workspace.yaml`, `turbo.json`, root `package.json`, `.nvmrc`, `.npmrc`.
- `git mv folio-platform → apps/folio` (preserves history).
- Rename folio package `folio-platform → folio`; replace `package-lock.json` with root `pnpm-lock.yaml`.
- Verify folio still runs: `pnpm -F folio dev|test|build|lint`.
- Plan: `docs/superpowers/plans/2026-04-18-order-flow-phase-1-monorepo.md`.
- Commit on green: `chore: restructure to monorepo, move folio to apps/folio`.

**Phase 2 — Shared kernel + structure + folio URL migration**
- Extract `packages/db/` — Prisma schema moves there; folio imports via `@folio/db`.
- Inside `apps/folio/src/`: create skeleton `domains/{folio,strategy}/`, `infrastructure/{folio,strategy,shared}/`, `components/{ui,landing,folio,strategy}/`, `shared/{auth,identity,theme,config,observability,types}/`.
- Path aliases in `tsconfig.json` (`@/*` → `./src/*`).
- ESLint `no-restricted-paths` boundary rules (Invariants 1–5 from §5.2).
- Migrate folio URL structure: `/ → /folio/*`; add permanent redirects in `next.config.ts`.
- Move folio components: `src/components/{accounts,dashboard,upload,investments,charts}/` → `src/components/folio/...`.
- Move shared components: `src/components/{nav,theme-*}.tsx` → `src/components/ui/`.
- Create landing page at `src/app/page.tsx` (MUJI chooser with two app cards + recent activity).
- Add `components/ui/app-switcher.tsx` + `components/ui/user-menu.tsx`.
- Verify: folio works end-to-end at new URLs; redirects work for old bookmarks; boundary lint is green.
- Plan: `docs/superpowers/plans/2026-04-18-order-flow-phase-2-structure.md`.
- Commit on green: `refactor(folio): relocate to /folio/*, extract packages/db, add shared kernel + boundaries`.

**Phase 3 — `apps/strategy-api/` skeleton + domain (TDD)**
- Scaffold Python project with uv in `apps/strategy-api/`.
- Domain layer first: `types.py`, `events.py`, `book/{order_book,apply,replay}.py`, `strategies/base.py`.
- Ports: `exchange.py`, `book_store.py`, `session_repo.py`.
- Fakes for all ports: `in_memory_book_store`, `fake_exchange`, `fake_session_repo`.
- Use cases (TDD) with fakes: `BookAtTime`, `RecordSession` (skeleton), `ListSessions`.
- `uv run pytest` green; coverage 90% on domain/application.
- Plan: `docs/superpowers/plans/2026-04-18-order-flow-phase-3-strategy-api-domain.md`.
- Commit on green.

**Phase 4 — `apps/strategy-api/` adapters**
- `adapters/binance/{websocket,rest,adapter}.py` — with recorded WS fixtures for tests.
- `adapters/minio_book_store.py` — integration tests via Testcontainers MinIO.
- `adapters/pg_session_repo.py` — integration tests via Testcontainers Postgres.
- Wire FastAPI with DI: `api/main.py`, `api/routes/{health,sessions,book,stream}.py`.
- `uv run pytest` green including integration.
- Plan: `docs/superpowers/plans/2026-04-18-order-flow-phase-4-adapters.md`.

**Phase 5 — Recorder worker + root docker-compose**
- `workers/recorder.py` entrypoint; record one symbol per asyncio task; 15-min Parquet flush.
- Expand `docker-compose.yml` at repo root with `postgres`, `minio`, `redis` services (augments existing folio compose).
- End-to-end local test: record BTC for 5 minutes, verify Parquet files in MinIO + session row in PG.
- Plan: `docs/superpowers/plans/2026-04-18-order-flow-phase-5-recorder.md`.

**Phase 6 — Strategy section in folio (routes + domain + adapters + components)**
- Add `apps/folio/src/app/strategy/layout.tsx` + `page.tsx` + `book/[symbol]/page.tsx` + `replay/[symbol]/page.tsx` + `sessions/page.tsx`.
- `apps/folio/src/app/api/strategy/{book,sessions,liquidations}/route.ts` — proxy routes to strategy-api.
- `apps/folio/src/domains/strategy/` — entities, value objects, use-cases (TDD with fakes).
- `apps/folio/src/infrastructure/strategy/{http,websocket}/` — implements strategy ports against strategy-api.
- `apps/folio/src/components/strategy/{book-ladder,depth-chart,liquidation-feed,time-scrubber,symbol-picker}.tsx`.
- E2E test (Playwright): `/strategy/replay/BTCUSDT` loads historical book and the scrubber works.
- Plan: `docs/superpowers/plans/2026-04-18-order-flow-phase-6-strategy-section.md`.

**Phase 7 — CI + docs**
- GitHub Actions: lint + test + boundary-check + coverage gates for `apps/folio` and `apps/strategy-api`.
- Per-section coverage gates: 90% on `apps/folio/src/domains/**` (folio and strategy).
- `docs/architecture/adding-a-section.md` template (reusable when adding a 3rd, 4th bounded context).
- Root README with monorepo dev instructions.
- Per-app READMEs.
- `CODEOWNERS` with `src/shared/` flagged for extra review.
- Plan: `docs/superpowers/plans/2026-04-18-order-flow-phase-7-ci-docs.md`.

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

1. Running `docker compose up` + `pnpm dev` + `uv run python -m strategy_api.workers.recorder` from a fresh clone produces a working local stack.
2. The recorder writes valid Parquet files to MinIO and session rows to Postgres for both configured symbols (BTCUSDT, ETHUSDT).
3. `GET http://localhost:8000/book/snapshot?symbol=BTCUSDT&ts=<recent>` returns a reconstructed book within 1 second.
4. The landing page at `http://localhost:3001/` renders with two cards (folio, strategy) and reaches each section on click.
5. The replay UI at `/strategy/replay/BTCUSDT` loads, accepts a timestamp, and renders the correct L2 ladder.
6. `uv run pytest` and `pnpm test` both pass with coverage gates met: 90% on `apps/folio/src/domains/{folio,strategy}/**` and `apps/strategy-api/src/{domain,application}/**`; 70% overall.
7. ESLint boundary rules pass: no imports between `domains/folio` ↔ `domains/strategy`, `components/folio` ↔ `components/strategy`, and nothing in `shared/` imports from `domains/` or `components/{folio,strategy}/`.
8. The folio app continues to work at its new URLs (manual smoke: login, view `/folio` dashboard, upload a file, add a transaction). Old URLs (`/accounts`, `/investments`, etc.) return 308 redirects to their new `/folio/*` counterparts.
9. One `NEXTAUTH_SECRET` in root `.env`; one login session covers both `/folio/*` and `/strategy/*`.
10. `docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md` is merged and referenced from the root README; `docs/architecture/adding-a-section.md` exists as the reusable template for future bounded contexts.

## 16. Multi-Spec Roadmap

This MVP is spec #1 of a planned sequence. Each subsequent spec is a focused unit of work with its own design doc, implementation plan, and review cycle. This table is the canonical order; re-ordering requires updating this doc.

| # | Spec | Scope | Depends on |
|---|---|---|---|
| **1** (this) | **Order Flow MVP** | Monorepo, merged Next.js UI with folio/strategy bounded contexts + landing page, Binance perps recorder, book replay | — |
| 2 | **Order Flow Features** | OFI, CVD, volume delta, footprint calculators (pure domain + unit tests). Lives in `apps/strategy-api/src/domain/features/`. | 1 |
| 3 | **Backtest Engine** | Historical event-driven replay, signal evaluation harness, PnL computation. Python-side, backtest UI under `/strategy/backtest/*`. | 1, 2 |
| 4 | **Strategy Runner + Signals** | `Strategy` interface fully implemented; first strategy (order-flow v1) produces live signals. Per-user `StrategyPreference` table introduced. | 1, 2, 3 |
| 5 | **Paper Trading** | `PaperOrder`/`PaperFill`/`PaperPosition` models, simulated fill engine, equity curve, trade journal UI. Cross-section widget on folio dashboard ("Strategy PnL today"). | 1, 2, 4 |
| 6 | **Multi-Exchange** | Bybit adapter + OKX adapter (validates `ExchangeAdapter` port abstraction) | 1 |
| 7 | **Advanced Auth & Isolation** | Per-section RBAC, API-key issuance for external consumers, session revocation. (Basic unified auth is already in MVP via shared NextAuth.) | 1 |
| 8 | **Observability** | Prometheus metrics, tracing, alerting on recorder gaps | 1 |
| 9 | **Live/Real Trading** | Real broker integration (IBKR or exchange-native); risk controls; kill switch | 5 |
| 10+ | **More Strategies** | Momentum, mean reversion, liquidation-based, etc. — each one spec each | 4 |
| — | **UI Split (if ever needed)** | Extract `/strategy/*` + `domains/strategy/` into `apps/strategy-ui/` on its own port. **Not planned.** Listed here so future-you knows boundaries are already respected; the split is mechanical when the need arrives (different release cadence, mobile companion, external consumers). | 1 |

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

# Daily dev (ONE Next.js process; port 3001 serves folio + strategy + landing)
docker compose up -d
pnpm -F folio dev                                     # http://localhost:3001
(cd apps/strategy-api && uv run uvicorn strategy_api.api.main:app --reload)   # :8000
(cd apps/strategy-api && uv run python -m strategy_api.workers.recorder \
    --symbols BTCUSDT,ETHUSDT)

# Tests
pnpm -F folio test                  # vitest (folio + strategy TS domains)
pnpm -F folio test:e2e              # playwright (landing + folio + strategy)
pnpm -F folio lint                  # ESLint + boundary rules
(cd apps/strategy-api && uv run pytest)
(cd apps/strategy-api && uv run pytest --cov=src --cov-report=term-missing)

# DB migrations (Prisma is source of truth; Python reads the same schema)
pnpm -F db prisma migrate dev --name add_recording_session

# Boundary violation quick-check (CI runs this too)
pnpm -F folio lint:boundaries       # wraps ESLint no-restricted-paths
```

## 20. Appendix — Adding a New Bounded Context

This appendix is the *playbook* for adding a new section (e.g. `quant`, `research`, `paper-trading`) to the monorepo. The architectural discipline in this spec is designed so this is a **mechanical ~40-minute ceremony**, not a refactor.

### 20.1 Pre-flight check

Before adding a section, answer:
1. Is this concept *genuinely separate* from folio and strategy (different user goal, different data)? If it's a feature, it belongs inside an existing section, not a new one.
2. Is there Python compute behind it? If yes, plan a `apps/<name>-api/` service too.
3. Will it ever need a `User.id` scope? Assume yes — it uses `requireUser()` from `shared/auth/`.

### 20.2 Checklist

```
[ ] Create folders in apps/folio/src/:
      app/<name>/{layout.tsx,page.tsx}
      app/api/<name>/               (empty for now)
      domains/<name>/{entities,value-objects,use-cases,ports,index.ts}
      infrastructure/<name>/
      components/<name>/
      tests/<name>/{unit,use-cases,integration}/

[ ] Add ESLint boundary rules in apps/folio/eslint.config.mjs:
      • <name> ↔ folio: forbid both directions
      • <name> ↔ strategy: forbid both directions
      • shared/: unchanged (already a leaf; <name> may import from it)

[ ] Add landing card in src/components/landing/app-cards.tsx:
      <AppCard href="/<name>" title="<name>" subtitle="..." />

[ ] Add AppSwitcher entry in src/components/ui/app-switcher.tsx:
      APPS.push({ id: "<name>", label: "<name>", href: "/<name>" })

[ ] Add CODEOWNERS line:
      /apps/folio/src/domains/<name>/       @owner

[ ] Write docs/architecture/<name>.md (half a page: purpose, boundaries, cross-section contracts)

[ ] Write the first failing test in tests/<name>/unit/ — TDD starts immediately.

[ ] (If Python) Scaffold apps/<name>-api/ with uv, mirroring strategy-api's hex layout.

[ ] Update spec §16 Multi-Spec Roadmap with the new section's roadmap entry.
```

### 20.3 Golden rules

1. **Duplicate, don't share.** If the new section needs something that looks like an existing folio or strategy component, duplicate it first. Only promote to `shared/` after a *third* consumer appears and the concept is genuinely identical.
2. **HTTP for cross-section data.** The new section's UI reads from other sections only via `fetch("/api/folio/...")` or `fetch("/api/strategy/...")` — never direct import.
3. **Same pattern vocabulary.** Hexagonal (domain + ports + adapters + use-cases), Repository, Adapter, Value Object, Factory/Registry. Learn once, apply everywhere.
4. **TDD non-negotiable.** No implementation code before a failing test. Coverage gate enforced in CI.
5. **Boundaries are lint-enforced.** If ESLint says you can't import `domains/folio/` from `domains/<name>/`, don't `// eslint-disable` it. Use HTTP.

### 20.4 Estimated cost

| Step | Time |
|---|---|
| Folder creation + lint rules + landing card + switcher + CODEOWNERS | 20 min |
| First skeleton use-case (entity + port + fake + passing test) | 20 min |
| First route rendering an empty page | 10 min |
| **Total to "section skeleton ready for feature work"** | **~50 min** |

Anything beyond that is the feature work itself, which is the interesting part.
