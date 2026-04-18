# Order Flow Phase 4b-3 — Session Recording Design

**Date:** 2026-04-19
**Status:** design approved, awaiting implementation plan
**Builds on:** Phase 4b-2 (multi-symbol) + 4b-2.5/2.6 (dynamic per-symbol bucket sizes) — single service (`strategy-api`), Binance aggTrade stream per symbol, footprint candles broadcast via WS.

---

## 1. Goal

Persist every aggTrade the strategy-api consumes so a user can load any past time window back into the footprint chart. "Recording" is **always-on** per whitelisted symbol, starting from service boot. Replay is **static**: the user picks a start/end datetime, the chart swaps to that range.

No L2 order book, no time-scrubber, no admin UI, no auth. Scope is deliberately narrow so the data pipeline (WS → Parquet → MinIO → replay) gets built cleanly and the UI surface is one time-range input.

## 2. Scope

### 2.1 In scope

- `TradeRecorder` that tees every live trade from `CandleManager` into a per-symbol `ParquetSink`
- `MinioBackend` (S3-compatible) plus a `LocalFsBackend` that makes tests fast and offline
- Hourly-rotating Parquet chunks under `folio-trades/<SYMBOL>/<YYYY>/<MM>/<DD>/<HH>.parquet`
- Nightly `RetentionJob` (fires at 00:05 UTC): re-aggregates yesterday's trades into per-symbol daily candle Parquet under `folio-candles/<SYMBOL>/<date>_bucket-<bucket>.parquet`, then deletes raw trade chunks older than 7 days
- `GET /api/replay?symbol=X&start=<ISO>&end=<ISO>&interval=1m` — returns `FPCandleOut[]`; chooses the raw-trades path or the daily-candle path based on age
- `GET /api/recording/status` — JSON status per symbol + retention + storage reachability
- Frontend: a small "Load range" form on `/strategy/[symbol]` — swaps the chart to the selected window and back to live
- Unit tests (fast, in-memory backend) + one opt-in integration test against a real MinIO container

### 2.2 Out of scope (deferred)

- **L2 order book recording** — new adapter, state machine, snapshot+delta storage. Phase 4b-3.5+.
- **Time scrubber / animated replay** — chart already supports zoom/pan/interval; add animation only when we know it's used.
- **Admin UI** — status endpoint is machine-readable only; no dashboard, no action buttons.
- **Auth** — stays open, like the rest of strategy-api. Folded into Phase 4b-4.
- **Cross-symbol replay analytics** — no "compare BTC vs ETH over same window" in this phase.
- **Export / download** — no "save this window as CSV/Parquet" UX.
- **MinIO lifecycle policies** — retention runs in Python; we don't rely on S3 lifecycle rules (keeps the storage interface dumb).
- **Backfill from Binance REST for pre-deployment windows** — recording starts at service deploy.
- **Data-gap alerting** — gaps surface via the status endpoint; pager/Slack integration is separate.
- **Sessions list / bookmarks UI** — not in 4b-3.

## 3. Architecture

```
Live WS (Binance aggTrade)
        │
        ▼
CandleManager._consume_trades ──┬──► existing: update _current_trades, broadcast forming/closed
                                │
                                └──► TradeRecorder.record(symbol, trade)
                                         │
                                         ▼
                         ParquetSink[symbol] — in-memory buffer
                                         │
                                         ▼
                              flush every 60s / 5k rows / hour boundary
                                         │
                                         ▼
                              StorageBackend.put(path, bytes)
                                         │
                                         ▼
                              MinIO (bucket: folio-trades)


Nightly retention loop (00:05 UTC)
        │
        ▼
for sym in registry:
    trades = read(folio-trades/<sym>/yesterday/*.parquet)
    candles = aggregate(trades, bucket=manager._bucket_size)
    put(folio-candles/<sym>/<date>_bucket-<bucket>.parquet, candles)
sweep: delete folio-trades/* older than 7d


GET /api/replay?symbol=X&start=T1&end=T2&interval=1m
        │
        ├─ [T1,T2] within last 7d → read raw trade chunks, aggregate at `interval`
        └─ [T1,T2] older than 7d  → read daily candles, upsample to `interval`
        ▼
FPCandleOut[]
```

Single service (`strategy-api`), one WS connection per symbol (unchanged), storage accessed through a `StorageBackend` protocol so unit tests never need MinIO.

**Why embed recording in strategy-api instead of a separate service:** reuses the existing WS connection and `SymbolRegistry`, replay shares the same pure `aggregate()` function as live aggregation, one Docker container, one lifespan. Swapping to a separate recorder service later is a port-preservation exercise — `TradeRecorder` is already behind a port so the `CandleManager` doesn't know which process is writing.

## 4. Components

All new code lives under `apps/strategy-api/src/strategy_api/recording/`.

### 4.1 `storage.py`

```python
class StorageBackend(Protocol):
    async def put(self, path: str, data: bytes) -> None: ...
    async def get(self, path: str) -> bytes: ...
    async def list(self, prefix: str) -> list[str]: ...  # returns keys, ascending
    async def delete(self, path: str) -> None: ...
```

`LocalFsBackend(root: Path)` — for tests and dev. `MinioBackend(endpoint, access_key, secret_key, bucket_trades, bucket_candles)` — thin wrapper over `aioboto3`/`minio` client. Both implementations create buckets / directories on first `put` idempotently.

### 4.2 `parquet_sink.py`

```python
class ParquetSink:
    def __init__(
        self,
        symbol: str,
        backend: StorageBackend,
        bucket: str = "folio-trades",
        flush_interval_s: float = 60.0,
        max_buffer: int = 5000,
        buffer_cap: int = 50_000,
    ) -> None: ...

    async def record(self, trade: TradeEvent) -> None: ...
    async def flush(self) -> None: ...
    async def close(self) -> None: ...  # final flush
```

Appends to an in-memory list; flushes when `len(buffer) >= max_buffer`, `now - last_flush >= flush_interval_s`, or the hour rolls over. `buffer_cap` is a hard ceiling — once exceeded, oldest half is dropped with one ERROR log per minute.

### 4.3 `recorder.py`

```python
class TradeRecorder:
    def __init__(self, backend: StorageBackend) -> None: ...
    def sink_for(self, symbol: str) -> ParquetSink: ...  # lazy-creates per symbol
    async def record(self, symbol: str, trade: TradeEvent) -> None: ...
    async def close_all(self) -> None: ...
    def snapshot_status(self) -> list[SinkStatus]: ...  # for /api/recording/status
```

### 4.4 `retention.py`

```python
class RetentionJob:
    def __init__(
        self,
        registry: SymbolRegistry,
        backend: StorageBackend,
        retain_trade_days: int = 7,
    ) -> None: ...

    async def run_once(self, now_utc: datetime | None = None) -> RetentionReport: ...
    async def run_forever(self) -> None: ...  # started as lifespan task
```

Idempotent — re-running for the same date overwrites the same candle file. Each per-symbol aggregation is wrapped in try/except so one bad symbol doesn't block the rest.

### 4.5 `replay.py`

```python
async def load_trades(
    backend: StorageBackend, symbol: str, start: datetime, end: datetime,
) -> list[TradeEvent]: ...

async def load_daily_candles(
    backend: StorageBackend, symbol: str, start: datetime, end: datetime,
    bucket_size: Decimal,
) -> list[FPCandle]: ...
```

Pure read helpers. Route layer decides which to call based on the age of the requested window.

### 4.6 Routes

- `apps/strategy-api/src/strategy_api/api/routes/replay.py` — `GET /api/replay?symbol=X&start=<ISO>&end=<ISO>&interval=1m`
- `apps/strategy-api/src/strategy_api/api/routes/recording.py` — `GET /api/recording/status`

### 4.7 Wiring into existing code

- `CandleManager.__init__(recorder: TradeRecorder | None = None, ...)` — when present, `_consume_trades` calls `await recorder.record(self._generator.symbol, trade)` per trade.
- `main.py` lifespan: build one `TradeRecorder` shared across all `CandleManager`s; start `RetentionJob.run_forever()` as a background task; flush all sinks + cancel job on shutdown.

## 5. Storage layout

### 5.1 Trade Parquet (per-hour chunks)

Path: `folio-trades/<SYMBOL>/<YYYY>/<MM>/<DD>/<HH>.parquet`
Compression: ZSTD. Sort: `ts_ms` ascending.

| column | type | source |
|---|---|---|
| `agg_id` | int64 | Binance `a` |
| `ts_ms` | int64 | Binance `T` (event time) |
| `price` | string (Decimal repr) | Binance `p` |
| `qty` | string (Decimal repr) | Binance `q` |
| `is_buyer_maker` | bool | Binance `m` |
| `first_trade_id` | int64 | Binance `f` |
| `last_trade_id` | int64 | Binance `l` |

Decimals as strings preserves precision losslessly on round-trip; `aggregate()` already handles this shape.

### 5.2 Candle Parquet (per-day, per-bucket)

Path: `folio-candles/<SYMBOL>/<YYYY>-<MM>-<DD>_bucket-<bucket>.parquet`

One row per closed 1m candle (up to 1440 rows/day/symbol). The file name encodes the bucket size used by the retention job that day, so mixed-bucket replays stay sane (retention uses the current auto-calibrated bucket; a replay at that date uses whichever file exists).

Columns mirror `FPCandle`: `open_ms`, `close_ms`, `open`, `high`, `low`, `close`, `total_volume`, `delta`, `bucket_size`, `levels` (list of struct{price, buy_vol, sell_vol}).

### 5.3 MinIO bucket naming

Two buckets: `folio-trades` and `folio-candles`. Created idempotently by `MinioBackend.__init__` (catches `BucketAlreadyOwnedByYou`).

## 6. Data flow

### 6.1 Write path

1. Trade arrives at `CandleManager._consume_trades`.
2. Existing behavior runs: append to `_current_trades`, update `_last_price`, broadcast forming/closed via the WS clients.
3. New: `await recorder.record(self._generator.symbol, trade)` — non-blocking buffer append.
4. `ParquetSink[symbol]` evaluates flush triggers. If tripped, serialize to in-memory Parquet (pyarrow), `await backend.put(path, bytes)`, clear buffer.
5. Flush failures → log at WARN (rate-limited), leave buffer; retry on next tick.

### 6.2 Read path (replay)

```
GET /api/replay?symbol=BTCUSDT&start=2026-04-19T13:00Z&end=2026-04-19T14:30Z&interval=1m
  1. registry.get(symbol) → 400 if unknown
  2. if end > now - 7d:
       trades = load_trades(backend, symbol, start, end)
       candles_1m = aggregate_minute_by_minute(trades, manager._bucket_size)
     else:
       candles_1m = load_daily_candles(backend, symbol, start, end)
       # load_daily_candles picks the first matching candle file per date,
       # reading bucket_size from the filename. Each candle's bucket_size
       # field is preserved in the response so the UI renders correctly.
  3. if interval != 1m: candles = upsample(candles_1m, interval)
  4. return [FPCandleOut.from_domain(c) for c in candles]
```

`aggregate_minute_by_minute(trades, bucket_size) -> list[FPCandle]` is a new pure helper under `strategy_api/application/candle_aggregator.py`: groups trades into minute-aligned buckets by `ts_ms // 60000`, calls `aggregate(minute_trades, minute_start, minute_end, bucket_size, last_price)` for each minute in order, threading `last_price` across empty minutes. Used by both the replay route and the retention job — single source of truth for "batch of trades → list of 1m candles."

`upsample(candles_1m, "5m" | "15m" | "30m") -> list[FPCandle]` — combines N consecutive 1m candles by unioning their level maps (sum `buy_vol`/`sell_vol` per price), taking `open` from first, `close` from last, `high`/`low` as min/max, and summing `total_volume` / `delta`. Pure function under the same module.

### 6.3 Retention path (daily)

Fires at 00:05 UTC. For each symbol in the registry:

1. List `folio-trades/<sym>/<yesterday>/*.parquet` via `backend.list`.
2. `load_trades` on the whole day's chunks (concat).
3. `aggregate_minute_by_minute` using the symbol's current `bucket_size`.
4. `backend.put(f"folio-candles/<sym>/<yesterday>_bucket-<bucket>.parquet", candles_bytes)`.
5. Sweep: `for key in backend.list("folio-trades/<sym>/"): if key_date(key) < now - 7d: backend.delete(key)`.

Per-symbol failures are caught and logged; the job still processes the rest. Overall run wraps in `try: … except: log + await sleep(3600)` so a crash during one run only delays ~1 hour, not silently disables retention forever.

## 7. Error handling

- **MinIO unreachable at startup** — lifespan logs WARN, substitutes a null sink (buffers discarded on flush). `/api/replay` → 503, `/api/recording/status` → `"reachable": false`. Live chart still works.
- **MinIO unreachable mid-flight** — put() raises; buffer retained, flush retried next tick. `buffer_cap=50000` cap drops oldest half with rate-limited ERROR log.
- **Corrupt Parquet chunk** — read wrapper catches; chunk skipped. Replay response gains an optional `"gaps"` field listing unreadable key ranges for the UI to render a "data incomplete" hint.
- **Retention job crash** — `while True: try: run_once() except: log + sleep(3600)`. Idempotent writes mean the next run just overwrites.
- **Symbol dropped from whitelist mid-day** — its sink flushed on shutdown; retention lists by MinIO prefix, not registry, so those trades still get aggregated.
- **Replay range with no data** — 400 "no data in range" when both trade and candle paths come up empty.
- **Replay range spanning the 7-day boundary** — serve the within-7d segment from trades, the older segment from candles, stitch.

## 8. Status endpoint

`GET /api/recording/status` → JSON:

```json
{
  "symbols": [
    {
      "symbol": "BTCUSDT",
      "buffer_trades": 1247,
      "last_flush_utc": "2026-04-19T05:28:00Z",
      "chunks_today": 5,
      "bytes_today": 18234112,
      "last_error": null
    }
  ],
  "retention": {
    "last_run_utc": "2026-04-19T00:05:12Z",
    "last_run_symbols": 4,
    "next_run_utc": "2026-04-20T00:05:00Z",
    "last_error": null
  },
  "storage": {
    "backend": "minio",
    "endpoint": "http://localhost:9000",
    "bucket_trades": "folio-trades",
    "bucket_candles": "folio-candles",
    "reachable": true
  }
}
```

Machine-readable only. No UI in 4b-3.

## 9. Frontend

One change to `apps/folio/src/app/strategy/[symbol]/page.tsx`:

- Add a small "Load range" form in the header controls: `<input type="datetime-local" />` × 2 + a **Load** button + a **Live** button.
- **Load** sets page state `replayWindow = {start, end}` and calls `GET /api/strategy/api/replay?symbol=…&start=…&end=…&interval=…`. The WS connection is paused (disconnected); the chart renders the returned candles as if live-closed.
- **Live** clears `replayWindow`, reconnects the WS. Header shows "Replaying 2026-04-19 13:00 → 14:30" while in replay mode.

No new routes on folio. No new components other than the form markup. The existing `FootprintChart` and `VolumeProfileChart` consume the same `FPCandle[]` shape regardless of origin.

## 10. Environment

```
# Recording (Phase 4b-3)
RECORDING_ENABLED=true
STORAGE_BACKEND=minio           # minio | local_fs
STORAGE_LOCAL_ROOT=./data/recordings   # used when STORAGE_BACKEND=local_fs
MINIO_ENDPOINT=http://localhost:9000
MINIO_ACCESS_KEY=folio
MINIO_SECRET_KEY=folio123
MINIO_BUCKET_TRADES=folio-trades
MINIO_BUCKET_CANDLES=folio-candles
RETENTION_TRADE_DAYS=7
```

`docker-compose.yml` gains a `minio` service (official `minio/minio:latest` image) on ports 9000 (API) and 9001 (console).

## 11. Testing

### 11.1 Unit (fast, in-memory `LocalFsBackend`)

| File | Purpose | ~N |
|---|---|---|
| `tests/unit/recording/test_local_fs_backend.py` | put/get/list/delete round-trip | 4 |
| `tests/unit/recording/test_minio_backend.py` | Mocked boto3: bucket auto-create, put/get/list/delete, error wrapping | 5 |
| `tests/unit/recording/test_parquet_sink.py` | Flush triggers (size / interval / hour); schema round-trip; Decimal precision; buffer cap drop; idempotent close | 8 |
| `tests/unit/recording/test_trade_recorder.py` | One sink per symbol; close_all flushes all; snapshot_status fields | 3 |
| `tests/unit/recording/test_retention.py` | Re-aggregate yesterday → daily candles; sweep > 7d; idempotent re-run; skips corrupt chunks | 6 |
| `tests/unit/api/test_replay_route.py` | Unknown symbol → 400; in-7d trades path; > 7d candles path; `interval != 1m` upsample; empty range → 400; cross-boundary stitch | 6 |
| `tests/unit/api/test_recording_status_route.py` | Healthy case; MinIO unreachable → `reachable: false` + `last_error` populated | 2 |
| `tests/unit/api/test_candle_manager_records.py` | Recorder receives each trade exactly once; `recorder=None` is a silent no-op | 3 |

Expected total growth: ~37 unit tests on top of current 136 → ~173.

### 11.2 Integration (opt-in)

`@pytest.mark.integration` guarded by `MINIO_ENDPOINT` env var:

- `tests/integration/test_minio_round_trip.py` — spin up synthetic feed, record 90s, force retention run, call `/api/replay` for the recorded window, assert candle count and prices sane.

Not run in the default `uv run pytest -q` command; documented in README under "integration tests".

### 11.3 Frontend

- `apps/folio/tests/strategy/replay-form.test.tsx` — 3 tests: form renders, clicking Load fires the fetch, clicking Live clears state.

## 12. Definition of done

1. `uv run pytest -q` all green (~173 tests).
2. `pnpm test` all green (existing 66 + 3 replay-form = 69).
3. `ruff check` + `mypy` clean on all new files.
4. `docker compose up` brings up `minio`, `postgres`, `strategy-api`. strategy-api logs show "parquet flush BTCUSDT +1247 trades" at least once within 2 minutes.
5. `curl /api/recording/status` returns a populated payload; `"reachable": true`.
6. Manual replay: in the browser, set a range covering the past 15 minutes, click Load → chart renders the footprint for that window; numbers match a manual spot-check of `GET /api/candles` right after the events.
7. Manual retention: run `RetentionJob.run_once(now_utc=tomorrow_0005)` via a temp script → verify `folio-candles/<sym>/<yesterday>_bucket-<b>.parquet` exists and is readable.
8. Manual 7-day sweep check: advance the `now_utc` parameter by 8 days and rerun; confirm old trade chunks are deleted.

## 13. Risks and mitigations

- **MinIO operationally finicky** — our status endpoint + `reachable` flag surfaces outages. Local-fs backend means we can develop and test without running MinIO.
- **Parquet memory blow-up during retention** — reading a whole symbol-day (~24 hourly chunks, ~100 MB) at once is fine at our volumes. If symbols ever carry 10× today's flow, we switch to streaming reads via pyarrow's record-batch API — no schema change.
- **Clock drift between retention boundary and live trades** — retention operates on date-prefixed paths, not wall-clock. A trade with `ts_ms` at 23:59:59.999 lives in `…/23.parquet` regardless of when the flush happened.
- **Replay consistency after bucket changes** — auto-calibrated buckets shift over time. Candle files carry the bucket in the filename; replay reads whichever bucket that day was aggregated at. Users see the actual bucket used (exposed via an existing field on `FPCandleOut`).
- **Disk / object-store cost** — ~3–5 MB/hour/symbol × 24 × 7 × 4 symbols ≈ 2.5 GB rolling raw trades. Daily candles ~250 KB × 365 × 4 ≈ 360 MB/year forever. Acceptable.
- **Flush storms on shutdown** — `close_all` flushes every sink in parallel; bounded by ~4 PUTs to MinIO. No special handling needed.

## 14. Open questions

None — all scoped during brainstorming.
