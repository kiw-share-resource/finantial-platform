# Order Flow Phase 4a — Footprint Chart (Synthetic Data) Design

**Goal:** Add a live+historical footprint chart to the folio frontend, backed by a FastAPI service wired to a synthetic trade generator. `docker compose up` → visit `/strategy/BTCUSDT` → see a working order flow chart with candles updating in real time.

**Architecture:** FastAPI (`apps/strategy-api/`) serves historical candles over HTTP and live candle closes over WebSocket. The folio Next.js app proxies all traffic through a single `/api/strategy/[...path]` route and renders the chart with ECharts custom series. A synthetic `TradeEvent` generator stands in for real Binance data; Phase 4b swaps it for the real adapter without touching the frontend.

**Tech stack:** FastAPI + uvicorn (Python 3.12, existing `strategy-api` project), ECharts 6 (already in folio), Next.js 16 App Router, docker-compose (existing Postgres service extended with `strategy-api`).

---

## 1. Data Model

### FPLevel
One price bucket within a candle.

| Field | Type | Description |
|---|---|---|
| `price` | `Decimal` | Bottom of the price bucket (e.g. `65000`) |
| `buy_vol` | `Decimal` | Volume where `is_buyer_maker=False` (aggressor bought) |
| `sell_vol` | `Decimal` | Volume where `is_buyer_maker=True` (aggressor sold) |

### FPCandle
One completed (or forming) footprint candle.

| Field | Type | Description |
|---|---|---|
| `open_time` | `datetime` (UTC) | Candle open timestamp |
| `close_time` | `datetime` (UTC) | Candle close timestamp |
| `open` | `Decimal` | First trade price in interval |
| `high` | `Decimal` | Highest trade price |
| `low` | `Decimal` | Lowest trade price |
| `close` | `Decimal` | Last trade price |
| `total_volume` | `Decimal` | Sum of all trade quantities |
| `delta` | `Decimal` | `buy_vol − sell_vol` across all levels |
| `levels` | `list[FPLevel]` | Price buckets, ascending by price |
| `is_closed` | `bool` | `True` = candle closed, `False` = still forming |

**Price bucket size:** configurable, default `10.0` (USDT). Levels cover the range `[low, high]` in steps of `bucket_size`.

**Wire format (JSON):** `Decimal` fields serialized as strings to preserve precision. `open_time` / `close_time` as ISO 8601 with `Z` suffix.

---

## 2. Backend

### File layout

```
apps/strategy-api/src/strategy_api/
├── api/
│   ├── __init__.py
│   ├── main.py            # FastAPI app, lifespan, router registration
│   ├── deps.py            # dependency injection helpers
│   └── routes/
│       ├── __init__.py
│       ├── health.py      # GET /health
│       ├── candles.py     # GET /api/candles + WS /ws/candles/{symbol}
│       └── schemas.py     # Pydantic response models (FPLevelOut, FPCandleOut)
├── application/
│   └── candle_aggregator.py   # pure: list[TradeEvent] → FPCandle
└── adapters/
    └── synthetic_trade_generator.py  # ExchangeAdapter.trade_stream fake
```

### `candle_aggregator.py`

Pure function, no I/O, fully unit-testable:

```python
def aggregate(
    trades: list[TradeEvent],
    open_time: datetime,
    close_time: datetime,
    bucket_size: Decimal = Decimal("10"),
) -> FPCandle
```

- Iterates trades, computes OHLCV, assigns each trade to `floor(price / bucket_size) * bucket_size`
- Returns `FPCandle` with `is_closed=True`
- Returns a zero-volume candle with `open=high=low=close=last_known_price` if `trades` is empty

### `synthetic_trade_generator.py`

Satisfies the structural `ExchangeAdapter` protocol's `trade_stream` method:

```python
class SyntheticTradeGenerator:
    name = "synthetic"

    def __init__(self, symbol: str, seed: int = 42,
                 tick_interval_s: float = 0.1,
                 start_price: Decimal = Decimal("65000")) -> None: ...

    async def trade_stream(self, symbol: str) -> AsyncIterator[TradeEvent]: ...
```

- Generates a random-walk price: `price += random.gauss(0, 5)`, clamped to `[1, 1_000_000]`
- Volume per trade: `random.uniform(0.001, 2.0)` BTC
- `is_buyer_maker`: 50/50 random (can be biased in future)
- `tick_interval_s=0.1` → ~10 trades/second, realistic for Binance
- `seed=42` makes output deterministic for tests

### `api/main.py`

```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    # start background candle-building task per symbol
    app.state.generator = SyntheticTradeGenerator("BTCUSDT")
    app.state.candle_manager = CandleManager(app.state.generator)
    task = asyncio.create_task(app.state.candle_manager.run())
    yield
    task.cancel()

app = FastAPI(title="strategy-api", lifespan=lifespan)
app.include_router(health_router)
app.include_router(candles_router)
```

### `CandleManager` (in `api/deps.py`)

Owns the in-process candle state:
- Runs `trade_stream`, feeds trades to the current open `FPCandle` buffer
- At each interval boundary, calls `candle_aggregator.aggregate()`, stores the closed candle in a bounded `deque(maxlen=500)`, broadcasts to all active WebSocket connections
- Sends a "forming" update (partial candle) to WebSocket clients every 5 seconds
- Thread-safe via `asyncio.Lock` (single-threaded asyncio, lock used for WebSocket set mutation)

### `GET /api/candles`

```
GET /api/candles?symbol=BTCUSDT&interval=1m&limit=200
```

Returns `list[FPCandleOut]` (last N closed candles, oldest first).
- `interval` values: `1m`, `5m`, `15m` (only `1m` in Phase 4a; others return 400)
- `limit` max: 500

### `WebSocket /ws/candles/{symbol}`

Query param: `?interval=1m`

Message types (JSON, discriminated by `type` field):

| `type` | When sent | Payload |
|---|---|---|
| `"snapshot"` | On connect | `{ candles: FPCandleOut[] }` — last 200 closed candles |
| `"forming"` | Every 5 s | `{ candle: FPCandleOut }` — current open candle |
| `"closed"` | On candle close | `{ candle: FPCandleOut }` — just-closed candle |

The snapshot on connect eliminates the need for a separate HTTP call; the frontend can use WebSocket-only if preferred.

---

## 3. Frontend

### File layout

```
apps/folio/src/
├── app/
│   ├── api/strategy/[...path]/
│   │   └── route.ts           # proxy → strategy-api:8000
│   └── strategy/
│       └── [symbol]/
│           └── page.tsx        # chart page
└── components/strategy/
    ├── FootprintChart.tsx      # ECharts custom series chart
    ├── FootprintChart.test.tsx # Vitest snapshot test
    └── types.ts               # FPLevel, FPCandle TypeScript types
```

### `components/strategy/types.ts`

```typescript
export interface FPLevel {
  price: string   // Decimal as string
  buy_vol: string
  sell_vol: string
}

export interface FPCandle {
  open_time: string   // ISO 8601
  close_time: string
  open: string
  high: string
  low: string
  close: string
  total_volume: string
  delta: string
  levels: FPLevel[]
  is_closed: boolean
}
```

### `components/strategy/FootprintChart.tsx`

Pure presentational component — no data fetching, accepts `candles: FPCandle[]` as prop.

ECharts rendering strategy:
- **Base layer:** standard candlestick series (OHLC wicks + body) using ECharts `'candlestick'` type
- **Footprint layer:** custom series, one `FPLevel` = one rectangle split into left half (buy, green `#26a69a`) and right half (sell, red `#ef5350`); width proportional to volume relative to the max volume in the visible window
- **Delta row:** below each candle, a colored bar showing net delta (`buy_vol − sell_vol`); green if positive, red if negative
- X-axis: `open_time` as category axis
- Y-axis: price, auto-scaled to visible candles
- Tooltip: on hover, shows full level breakdown for that candle

**Props:**
```typescript
interface FootprintChartProps {
  candles: FPCandle[]
  height?: number          // default 600
  bucketSize?: number      // default 10, for display formatting
}
```

### `app/strategy/[symbol]/page.tsx`

Client component (`'use client'`):

1. On mount, opens WebSocket to `/api/strategy/ws/candles/{symbol}?interval={interval}`
2. On first `"snapshot"` message: sets candle state (200 candles)
3. On `"forming"` message: replaces the last entry if `is_closed=false`, else appends
4. On `"closed"` message: replaces forming candle with closed version, appends new forming placeholder
5. Keeps a rolling window of 200 candles (drops oldest when > 200)

UI elements:
- Interval selector: `1m | 5m | 15m` pill buttons (only `1m` active in Phase 4a; others disabled with tooltip "coming in Phase 4b")
- Symbol display: `BTCUSDT` header (no selector in Phase 4a)
- Loading skeleton: shown until first snapshot arrives
- Error banner: shown on WebSocket disconnect with reconnect countdown

### `app/api/strategy/[...path]/route.ts`

Next.js Route Handler that proxies to `strategy-api`:

```typescript
const STRATEGY_API = process.env.STRATEGY_API_URL ?? 'http://localhost:8000'

export async function GET(req: Request, { params }: { params: { path: string[] } }) {
  const url = `${STRATEGY_API}/${params.path.join('/')}`
  // handle WebSocket upgrade for ws paths
  // forward regular HTTP for non-ws paths
}
```

WebSocket upgrade: detected by `Upgrade: websocket` header; proxied using Node.js `http.request` with protocol switch.

---

## 4. Infrastructure

### `apps/folio/docker-compose.yml` additions

```yaml
strategy-api:
  build:
    context: ../../apps/strategy-api
    dockerfile: Dockerfile
  ports:
    - "8000:8000"
  environment:
    - PYTHONUNBUFFERED=1
  healthcheck:
    test: ["CMD", "curl", "-f", "http://localhost:8000/health"]
    interval: 10s
    timeout: 5s
    retries: 3
```

### `apps/strategy-api/Dockerfile`

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN pip install uv && uv sync --no-dev
COPY src/ ./src/
CMD ["uv", "run", "uvicorn", "strategy_api.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### New dependencies in `pyproject.toml`

```toml
[project]
dependencies = [
  "sortedcontainers>=2.4",
  "fastapi>=0.115",
  "uvicorn[standard]>=0.32",
  "pydantic>=2.9",
  "pydantic-settings>=2.6",
]
```

### `.env.example` additions

```
STRATEGY_API_URL=http://localhost:8000
```

---

## 5. Testing

### Backend unit tests

| File | Tests |
|---|---|
| `tests/unit/application/test_candle_aggregator.py` | empty trades → zero-vol candle; 10 trades → correct OHLCV; buy/sell bucketing; delta sign; bucket boundary edge cases |
| `tests/unit/adapters/test_synthetic_generator.py` | deterministic with seed; price stays in bounds; `is_buyer_maker` distribution roughly 50/50 |
| `tests/unit/api/test_candles_route.py` | `GET /api/candles` returns 200 + list; invalid interval → 400; WebSocket snapshot message on connect |

### Frontend tests

| File | Tests |
|---|---|
| `src/components/strategy/FootprintChart.test.tsx` | snapshot test with 5-candle fixture; renders without crash; candle count matches prop length |

### Definition of done

1. `docker compose up` in `apps/folio/` starts both Next.js and strategy-api
2. `http://localhost:3001/strategy/BTCUSDT` loads in browser
3. Chart shows 200 synthetic footprint candles (historical)
4. A new candle appears every 60 seconds (live close)
5. The forming candle updates every 5 seconds
6. All backend unit tests pass; `FootprintChart` snapshot test passes

---

## 6. Out of scope (Phase 4b)

- Real Binance WebSocket/REST adapter
- MinIO Parquet storage
- Postgres `RecordingSession` table
- `5m` / `15m` intervals (synthetic aggregation only delivers `1m` in 4a)
- Symbol switching
- Auth on strategy routes
- `SessionRepository.close()` status parameter fix (Phase 3 debt)
