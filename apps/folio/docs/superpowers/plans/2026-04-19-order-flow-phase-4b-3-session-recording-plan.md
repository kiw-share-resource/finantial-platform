# Order Flow Phase 4b-3 — Session Recording Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record every Binance aggTrade strategy-api consumes into hourly Parquet chunks on MinIO, aggregate yesterday's trades into daily candle Parquet at 00:05 UTC with 7-day raw retention, and serve a static time-range replay via `GET /api/replay` that the existing footprint chart loads into its view.

**Architecture:** New `strategy_api/recording/` module with a `StorageBackend` protocol (`LocalFsBackend` for tests, `MinioBackend` for prod), a `ParquetSink` that rotates per-symbol hourly, a `TradeRecorder` that tees from the existing `CandleManager._consume_trades`, and a `RetentionJob` asyncio task in the lifespan. Replay reuses the pure `aggregate()` function via a new `aggregate_minute_by_minute` helper.

**Tech Stack:** Python 3.12 + FastAPI, `pyarrow` (Parquet), `aioboto3` (S3/MinIO), `respx` + in-memory `LocalFsBackend` for unit tests, MinIO container in `docker-compose.yml`. Frontend is React 19 + Next.js 16, native `<input type="datetime-local">`, plain `fetch`.

**Spec:** `apps/folio/docs/superpowers/specs/2026-04-19-order-flow-phase-4b-3-session-recording-design.md`

---

## File Structure

**Created:**
- `apps/strategy-api/src/strategy_api/recording/__init__.py` — re-exports
- `apps/strategy-api/src/strategy_api/recording/storage.py` — `StorageBackend` protocol, `LocalFsBackend`, `MinioBackend`
- `apps/strategy-api/src/strategy_api/recording/parquet_sink.py` — `ParquetSink`
- `apps/strategy-api/src/strategy_api/recording/recorder.py` — `TradeRecorder`, `SinkStatus`
- `apps/strategy-api/src/strategy_api/recording/retention.py` — `RetentionJob`, `RetentionReport`
- `apps/strategy-api/src/strategy_api/recording/replay.py` — `load_trades`, `load_daily_candles`
- `apps/strategy-api/src/strategy_api/api/routes/replay.py` — `GET /api/replay`
- `apps/strategy-api/src/strategy_api/api/routes/recording.py` — `GET /api/recording/status`
- `apps/strategy-api/tests/unit/recording/__init__.py`
- `apps/strategy-api/tests/unit/recording/test_local_fs_backend.py`
- `apps/strategy-api/tests/unit/recording/test_minio_backend.py`
- `apps/strategy-api/tests/unit/recording/test_parquet_sink.py`
- `apps/strategy-api/tests/unit/recording/test_trade_recorder.py`
- `apps/strategy-api/tests/unit/recording/test_retention.py`
- `apps/strategy-api/tests/unit/api/test_replay_route.py`
- `apps/strategy-api/tests/unit/api/test_recording_status_route.py`
- `apps/strategy-api/tests/unit/api/test_candle_manager_records.py`
- `apps/strategy-api/tests/integration/__init__.py`
- `apps/strategy-api/tests/integration/test_minio_round_trip.py`
- `apps/folio/tests/strategy/replay-form.test.tsx`

**Modified:**
- `apps/strategy-api/pyproject.toml` — add `pyarrow`, `aioboto3`, `types-aioboto3` deps; register `integration` pytest marker
- `apps/strategy-api/src/strategy_api/application/candle_aggregator.py` — add `aggregate_minute_by_minute` + `upsample` pure helpers
- `apps/strategy-api/src/strategy_api/api/deps.py` — `CandleManager.__init__` accepts `recorder`; `_consume_trades` calls it
- `apps/strategy-api/src/strategy_api/api/main.py` — build `TradeRecorder`, pass to each manager, start `RetentionJob.run_forever()`, flush on shutdown, register two new routers
- `apps/strategy-api/.env.example` — recording env block
- `apps/folio/docker-compose.yml` — add `minio` service
- `apps/folio/src/app/strategy/[symbol]/page.tsx` — time-range form + replay mode state + Load / Live buttons

**Unchanged:**
- `CandleManager` aggregator logic, trade adapters, WS broadcasting, footprint/volume-profile chart components.

---

## Task 1: Dependencies + infra + env

**Files:**
- Modify: `apps/strategy-api/pyproject.toml`
- Modify: `apps/folio/docker-compose.yml`
- Modify: `apps/strategy-api/.env.example`

- [ ] **Step 1: Add Python deps**

Edit `apps/strategy-api/pyproject.toml` — extend `[project].dependencies`:

```toml
dependencies = [
    "fastapi>=0.115",
    "httpx>=0.28",
    "pydantic>=2.9",
    "pydantic-settings>=2.6",
    "sortedcontainers>=2.4.0",
    "uvicorn[standard]>=0.32",
    "websockets>=12",
    "pyarrow>=18.0.0",
    "aioboto3>=13.3.0",
]
```

And in `[tool.pytest.ini_options].markers` add:

```toml
markers = [
    "slow: marks tests as slow",
    "integration: marks tests requiring external services (skipped by default)",
]
```

And in `[tool.pytest.ini_options].addopts`:

```toml
addopts = "-ra --strict-markers --strict-config -m 'not integration'"
```

- [ ] **Step 2: Sync deps**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv sync
```

Expected: both packages install cleanly.

- [ ] **Step 3: Add minio to docker-compose**

In `apps/folio/docker-compose.yml`, append a `minio` service under `services:` and a volume under `volumes:`:

```yaml
  minio:
    image: minio/minio:latest
    container_name: folio-minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: folio
      MINIO_ROOT_PASSWORD: folio123
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - folio_miniodata:/data
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:9000/minio/health/live"]
      interval: 10s
      timeout: 5s
      retries: 5
```

And add `folio_miniodata:` under the top-level `volumes:` block.

- [ ] **Step 4: Add env vars**

In `apps/strategy-api/.env.example`, append:

```
# Recording (Phase 4b-3)
RECORDING_ENABLED=true
STORAGE_BACKEND=minio
STORAGE_LOCAL_ROOT=./data/recordings
MINIO_ENDPOINT=http://localhost:9000
MINIO_ACCESS_KEY=folio
MINIO_SECRET_KEY=folio123
MINIO_BUCKET_TRADES=folio-trades
MINIO_BUCKET_CANDLES=folio-candles
RETENTION_TRADE_DAYS=7
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/pyproject.toml apps/strategy-api/uv.lock apps/folio/docker-compose.yml apps/strategy-api/.env.example
git -c commit.gpgsign=false commit -m "chore(strategy-api): add pyarrow + aioboto3; minio service; recording env"
```

---

## Task 2: `StorageBackend` + `LocalFsBackend` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/recording/__init__.py`
- Create: `apps/strategy-api/src/strategy_api/recording/storage.py`
- Create: `apps/strategy-api/tests/unit/recording/__init__.py`
- Create: `apps/strategy-api/tests/unit/recording/test_local_fs_backend.py`

- [ ] **Step 1: Write the failing tests**

Create `apps/strategy-api/tests/unit/recording/test_local_fs_backend.py`:

```python
"""Unit tests for LocalFsBackend."""

from __future__ import annotations

from pathlib import Path

import pytest

from strategy_api.recording.storage import LocalFsBackend


@pytest.mark.asyncio
async def test_put_then_get_round_trip(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await be.put("folio-trades/BTCUSDT/2026/04/19/00.parquet", b"hello")
    assert await be.get("folio-trades/BTCUSDT/2026/04/19/00.parquet") == b"hello"


@pytest.mark.asyncio
async def test_list_returns_keys_sorted_ascending(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await be.put("folio-trades/A/02.parquet", b"")
    await be.put("folio-trades/A/00.parquet", b"")
    await be.put("folio-trades/A/01.parquet", b"")
    keys = await be.list("folio-trades/A/")
    assert keys == [
        "folio-trades/A/00.parquet",
        "folio-trades/A/01.parquet",
        "folio-trades/A/02.parquet",
    ]


@pytest.mark.asyncio
async def test_delete_removes_key(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await be.put("folio-trades/A/00.parquet", b"x")
    await be.delete("folio-trades/A/00.parquet")
    with pytest.raises(FileNotFoundError):
        await be.get("folio-trades/A/00.parquet")


@pytest.mark.asyncio
async def test_list_empty_prefix_returns_empty(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    assert await be.list("folio-trades/NONE/") == []
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run pytest tests/unit/recording/test_local_fs_backend.py -q
```

Expected: `ModuleNotFoundError: No module named 'strategy_api.recording'`.

- [ ] **Step 3: Create the module + LocalFsBackend**

Create `apps/strategy-api/src/strategy_api/recording/__init__.py` (empty).

Create `apps/strategy-api/src/strategy_api/recording/storage.py`:

```python
"""Storage backends for recorded trade / candle Parquet files.

LocalFsBackend is used by unit tests and local dev. MinioBackend wraps an
aioboto3 S3 client pointed at a MinIO endpoint. Both expose the same
async put/get/list/delete interface so the rest of the recording module
never depends on MinIO directly.
"""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Protocol


class StorageBackend(Protocol):
    async def put(self, path: str, data: bytes) -> None: ...
    async def get(self, path: str) -> bytes: ...
    async def list(self, prefix: str) -> list[str]: ...
    async def delete(self, path: str) -> None: ...


class LocalFsBackend:
    """Flat-file backend rooted at `root`. Keys are relative paths; `/` creates subdirs."""

    def __init__(self, root: Path) -> None:
        self._root = Path(root)
        self._root.mkdir(parents=True, exist_ok=True)

    def _resolve(self, key: str) -> Path:
        p = (self._root / key).resolve()
        if not str(p).startswith(str(self._root.resolve())):
            raise ValueError(f"key {key!r} escapes root")
        return p

    async def put(self, path: str, data: bytes) -> None:
        def _write() -> None:
            p = self._resolve(path)
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
        await asyncio.to_thread(_write)

    async def get(self, path: str) -> bytes:
        def _read() -> bytes:
            return self._resolve(path).read_bytes()
        return await asyncio.to_thread(_read)

    async def list(self, prefix: str) -> list[str]:
        def _ls() -> list[str]:
            base = self._resolve(prefix) if prefix else self._root
            if not base.exists():
                return []
            out: list[str] = []
            for p in base.rglob("*"):
                if p.is_file():
                    out.append(str(p.relative_to(self._root)).replace("\\", "/"))
            return sorted(out)
        return await asyncio.to_thread(_ls)

    async def delete(self, path: str) -> None:
        def _rm() -> None:
            p = self._resolve(path)
            if p.exists():
                p.unlink()
        await asyncio.to_thread(_rm)
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/recording/test_local_fs_backend.py -q
```

Expected: 4 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/recording/__init__.py \
        apps/strategy-api/src/strategy_api/recording/storage.py \
        apps/strategy-api/tests/unit/recording/__init__.py \
        apps/strategy-api/tests/unit/recording/test_local_fs_backend.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): StorageBackend protocol + LocalFsBackend"
```

---

## Task 3: `ParquetSink` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/recording/parquet_sink.py`
- Create: `apps/strategy-api/tests/unit/recording/test_parquet_sink.py`

- [ ] **Step 1: Write the failing tests**

Create `apps/strategy-api/tests/unit/recording/test_parquet_sink.py`:

```python
"""Unit tests for ParquetSink."""

from __future__ import annotations

import io
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import pyarrow.parquet as pq
import pytest

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.parquet_sink import ParquetSink
from strategy_api.recording.storage import LocalFsBackend


def _mk_trade(
    agg_id: int, ts_ms: int, price: str = "75000", qty: str = "0.1",
    is_buyer_maker: bool = False, symbol: str = "BTCUSDT",
) -> TradeEvent:
    return TradeEvent(
        symbol=symbol,
        timestamp=datetime.fromtimestamp(ts_ms / 1000, tz=UTC),
        price=Decimal(price),
        quantity=Decimal(qty),
        is_buyer_maker=is_buyer_maker,
        trade_id=agg_id,
    )


@pytest.mark.asyncio
async def test_flushes_on_max_buffer(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=3, flush_interval_s=9999)
    t0 = 1_700_000_000_000
    for i in range(3):
        await sink.record(_mk_trade(i, t0 + i * 100))
    keys = await be.list("folio-trades/BTCUSDT/")
    assert len(keys) == 1, f"expected one file after hitting max_buffer, got {keys}"


@pytest.mark.asyncio
async def test_does_not_flush_before_trigger(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=10, flush_interval_s=9999)
    await sink.record(_mk_trade(1, 1_700_000_000_000))
    assert await be.list("folio-trades/BTCUSDT/") == []


@pytest.mark.asyncio
async def test_flush_uses_hourly_path(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=1, flush_interval_s=9999)
    # 2026-04-19 14:23 UTC
    dt = datetime(2026, 4, 19, 14, 23, 45, tzinfo=UTC)
    ts_ms = int(dt.timestamp() * 1000)
    await sink.record(_mk_trade(1, ts_ms))
    keys = await be.list("folio-trades/BTCUSDT/")
    assert keys == ["folio-trades/BTCUSDT/2026/04/19/14.parquet"]


@pytest.mark.asyncio
async def test_schema_round_trip_preserves_decimals(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=1, flush_interval_s=9999)
    await sink.record(_mk_trade(42, 1_700_000_000_000, price="75123.45", qty="0.00012345"))
    keys = await be.list("folio-trades/BTCUSDT/")
    raw = await be.get(keys[0])
    table = pq.read_table(io.BytesIO(raw))
    rows = table.to_pylist()
    assert len(rows) == 1
    r = rows[0]
    assert r["agg_id"] == 42
    assert r["ts_ms"] == 1_700_000_000_000
    assert r["price"] == "75123.45"
    assert r["qty"] == "0.00012345"
    assert r["is_buyer_maker"] is False


@pytest.mark.asyncio
async def test_hour_rollover_triggers_flush(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=100, flush_interval_s=9999)
    t_h14 = int(datetime(2026, 4, 19, 14, 59, 30, tzinfo=UTC).timestamp() * 1000)
    t_h15 = int(datetime(2026, 4, 19, 15, 0, 1, tzinfo=UTC).timestamp() * 1000)
    await sink.record(_mk_trade(1, t_h14))
    await sink.record(_mk_trade(2, t_h15))
    keys = await be.list("folio-trades/BTCUSDT/")
    # 14:59 should have flushed when 15:00 arrived; 15:00 still buffered.
    assert keys == ["folio-trades/BTCUSDT/2026/04/19/14.parquet"]


@pytest.mark.asyncio
async def test_flush_interval_elapsed_triggers_flush(tmp_path: Path, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=100, flush_interval_s=1.0)
    now = [1000.0]
    monkeypatch.setattr("strategy_api.recording.parquet_sink.time.monotonic", lambda: now[0])
    await sink.record(_mk_trade(1, 1_700_000_000_000))
    assert await be.list("folio-trades/BTCUSDT/") == []
    now[0] += 2.0  # past flush_interval_s
    await sink.record(_mk_trade(2, 1_700_000_000_100))
    assert len(await be.list("folio-trades/BTCUSDT/")) == 1


@pytest.mark.asyncio
async def test_close_flushes_remaining(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    sink = ParquetSink("BTCUSDT", be, max_buffer=100, flush_interval_s=9999)
    await sink.record(_mk_trade(1, 1_700_000_000_000))
    await sink.close()
    assert len(await be.list("folio-trades/BTCUSDT/")) == 1


@pytest.mark.asyncio
async def test_buffer_cap_drops_oldest_half(tmp_path: Path) -> None:
    """Backend failure → buffer retains trades; cap drops oldest half when exceeded."""
    class FailingBackend:
        async def put(self, path: str, data: bytes) -> None:
            raise RuntimeError("boom")
        async def get(self, path: str) -> bytes: raise NotImplementedError
        async def list(self, prefix: str) -> list[str]: return []
        async def delete(self, path: str) -> None: pass
    sink = ParquetSink("BTCUSDT", FailingBackend(), max_buffer=3, flush_interval_s=9999, buffer_cap=4)
    t0 = 1_700_000_000_000
    for i in range(10):
        await sink.record(_mk_trade(i, t0 + i * 10))
    # Buffer should have been trimmed; no crash.
    assert sink._buffer  # some survivors
    assert len(sink._buffer) <= 4
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/recording/test_parquet_sink.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/recording/parquet_sink.py`:

```python
"""ParquetSink: per-symbol buffered Parquet writer.

Flushes when:
  - buffer size reaches max_buffer
  - elapsed wall time since last flush exceeds flush_interval_s
  - a trade with a different UTC hour arrives (hour rollover)

Serializes to an in-memory Parquet buffer (ZSTD) and hands bytes to the
StorageBackend. Flush failures keep trades in the buffer for next-tick
retry; buffer_cap caps growth and drops oldest half with a WARN log.
"""

from __future__ import annotations

import asyncio
import io
import logging
import time
from datetime import UTC, datetime

import pyarrow as pa
import pyarrow.parquet as pq

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.storage import StorageBackend

logger = logging.getLogger(__name__)

_TRADE_SCHEMA = pa.schema([
    ("agg_id", pa.int64()),
    ("ts_ms", pa.int64()),
    ("price", pa.string()),
    ("qty", pa.string()),
    ("is_buyer_maker", pa.bool_()),
    ("first_trade_id", pa.int64()),
    ("last_trade_id", pa.int64()),
])


class ParquetSink:
    def __init__(
        self,
        symbol: str,
        backend: StorageBackend,
        bucket: str = "folio-trades",
        flush_interval_s: float = 60.0,
        max_buffer: int = 5000,
        buffer_cap: int = 50_000,
    ) -> None:
        self._symbol = symbol.upper()
        self._backend = backend
        self._bucket = bucket
        self._flush_interval_s = flush_interval_s
        self._max_buffer = max_buffer
        self._buffer_cap = buffer_cap
        self._buffer: list[TradeEvent] = []
        self._last_flush_mono: float = time.monotonic()
        self._last_flush_utc: datetime | None = None
        self._current_hour_key: str | None = None
        self._chunks_today: int = 0
        self._bytes_today: int = 0
        self._last_error: str | None = None
        self._lock = asyncio.Lock()

    @property
    def symbol(self) -> str:
        return self._symbol

    @property
    def buffer_trades(self) -> int:
        return len(self._buffer)

    @property
    def last_flush_utc(self) -> datetime | None:
        return self._last_flush_utc

    @property
    def chunks_today(self) -> int:
        return self._chunks_today

    @property
    def bytes_today(self) -> int:
        return self._bytes_today

    @property
    def last_error(self) -> str | None:
        return self._last_error

    def _hour_key(self, ts_ms: int) -> str:
        dt = datetime.fromtimestamp(ts_ms / 1000, tz=UTC)
        return f"{self._bucket}/{self._symbol}/{dt:%Y/%m/%d/%H}.parquet"

    async def record(self, trade: TradeEvent) -> None:
        ts_ms = int(trade.timestamp.timestamp() * 1000)
        new_hour = self._hour_key(ts_ms)
        async with self._lock:
            if self._current_hour_key is None:
                self._current_hour_key = new_hour
            rolled = new_hour != self._current_hour_key
            if rolled:
                await self._flush_locked()
                self._current_hour_key = new_hour
            self._buffer.append(trade)
            size_trigger = len(self._buffer) >= self._max_buffer
            interval_trigger = (
                time.monotonic() - self._last_flush_mono >= self._flush_interval_s
            )
            if size_trigger or interval_trigger:
                await self._flush_locked()

    async def flush(self) -> None:
        async with self._lock:
            await self._flush_locked()

    async def close(self) -> None:
        await self.flush()

    async def _flush_locked(self) -> None:
        if not self._buffer:
            self._last_flush_mono = time.monotonic()
            return
        try:
            data = _serialize(self._buffer)
            assert self._current_hour_key is not None
            await self._backend.put(self._current_hour_key, data)
        except Exception as exc:  # noqa: BLE001
            self._last_error = repr(exc)
            logger.warning("flush failed for %s: %r", self._symbol, exc)
            if len(self._buffer) > self._buffer_cap:
                drop = len(self._buffer) // 2
                logger.error(
                    "buffer cap %d exceeded for %s, dropping oldest %d trades",
                    self._buffer_cap, self._symbol, drop,
                )
                self._buffer = self._buffer[drop:]
            return
        self._chunks_today += 1
        self._bytes_today += len(data)
        self._last_error = None
        self._buffer.clear()
        self._last_flush_utc = datetime.now(UTC)
        self._last_flush_mono = time.monotonic()


def _serialize(trades: list[TradeEvent]) -> bytes:
    rows = [
        {
            "agg_id": t.trade_id,
            "ts_ms": int(t.timestamp.timestamp() * 1000),
            "price": str(t.price),
            "qty": str(t.quantity),
            "is_buyer_maker": t.is_buyer_maker,
            "first_trade_id": t.trade_id,
            "last_trade_id": t.trade_id,
        }
        for t in trades
    ]
    table = pa.Table.from_pylist(rows, schema=_TRADE_SCHEMA)
    buf = io.BytesIO()
    pq.write_table(table, buf, compression="zstd")
    return buf.getvalue()
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/recording/test_parquet_sink.py -q
```

Expected: 8 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/recording/parquet_sink.py \
        apps/strategy-api/tests/unit/recording/test_parquet_sink.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): ParquetSink with rotation + buffer cap"
```

---

## Task 4: `TradeRecorder` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/recording/recorder.py`
- Create: `apps/strategy-api/tests/unit/recording/test_trade_recorder.py`

- [ ] **Step 1: Write the failing tests**

Create `apps/strategy-api/tests/unit/recording/test_trade_recorder.py`:

```python
"""Unit tests for TradeRecorder."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

import pytest

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.recorder import TradeRecorder
from strategy_api.recording.storage import LocalFsBackend


def _trade(symbol: str, ts_ms: int, agg_id: int = 0) -> TradeEvent:
    return TradeEvent(
        symbol=symbol,
        timestamp=datetime.fromtimestamp(ts_ms / 1000, tz=UTC),
        price=Decimal("100"),
        quantity=Decimal("1"),
        is_buyer_maker=False,
        trade_id=agg_id,
    )


@pytest.mark.asyncio
async def test_record_tees_to_per_symbol_sinks(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    rec = TradeRecorder(backend=be, max_buffer=1, flush_interval_s=9999)
    await rec.record("BTCUSDT", _trade("BTCUSDT", 1_700_000_000_000))
    await rec.record("ETHUSDT", _trade("ETHUSDT", 1_700_000_000_000))
    assert len(await be.list("folio-trades/BTCUSDT/")) == 1
    assert len(await be.list("folio-trades/ETHUSDT/")) == 1


@pytest.mark.asyncio
async def test_close_all_flushes_every_sink(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    rec = TradeRecorder(backend=be, max_buffer=999, flush_interval_s=9999)
    await rec.record("BTCUSDT", _trade("BTCUSDT", 1_700_000_000_000))
    await rec.record("ETHUSDT", _trade("ETHUSDT", 1_700_000_000_000))
    assert await be.list("folio-trades/") == []
    await rec.close_all()
    assert len(await be.list("folio-trades/")) == 2


@pytest.mark.asyncio
async def test_snapshot_status_reports_per_symbol(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    rec = TradeRecorder(backend=be, max_buffer=999, flush_interval_s=9999)
    await rec.record("BTCUSDT", _trade("BTCUSDT", 1_700_000_000_000))
    status = rec.snapshot_status()
    syms = {s.symbol: s for s in status}
    assert syms["BTCUSDT"].buffer_trades == 1
    assert syms["BTCUSDT"].last_flush_utc is None
    assert syms["BTCUSDT"].last_error is None
```

- [ ] **Step 2: Run — expect failure**

```bash
uv run pytest tests/unit/recording/test_trade_recorder.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/recording/recorder.py`:

```python
"""TradeRecorder: owns one ParquetSink per symbol.

Called from CandleManager._consume_trades; hands each trade to the sink
for that symbol. snapshot_status() returns point-in-time per-sink state
for the /api/recording/status endpoint.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import datetime

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.parquet_sink import ParquetSink
from strategy_api.recording.storage import StorageBackend


@dataclass(frozen=True)
class SinkStatus:
    symbol: str
    buffer_trades: int
    last_flush_utc: datetime | None
    chunks_today: int
    bytes_today: int
    last_error: str | None


class TradeRecorder:
    def __init__(
        self,
        backend: StorageBackend,
        flush_interval_s: float = 60.0,
        max_buffer: int = 5000,
        buffer_cap: int = 50_000,
        bucket: str = "folio-trades",
    ) -> None:
        self._backend = backend
        self._flush_interval_s = flush_interval_s
        self._max_buffer = max_buffer
        self._buffer_cap = buffer_cap
        self._bucket = bucket
        self._sinks: dict[str, ParquetSink] = {}
        self._lock = asyncio.Lock()

    async def _sink_for(self, symbol: str) -> ParquetSink:
        sym = symbol.upper()
        async with self._lock:
            sink = self._sinks.get(sym)
            if sink is None:
                sink = ParquetSink(
                    symbol=sym,
                    backend=self._backend,
                    bucket=self._bucket,
                    flush_interval_s=self._flush_interval_s,
                    max_buffer=self._max_buffer,
                    buffer_cap=self._buffer_cap,
                )
                self._sinks[sym] = sink
        return sink

    async def record(self, symbol: str, trade: TradeEvent) -> None:
        sink = await self._sink_for(symbol)
        await sink.record(trade)

    async def close_all(self) -> None:
        async with self._lock:
            sinks = list(self._sinks.values())
        await asyncio.gather(*(s.close() for s in sinks), return_exceptions=True)

    def snapshot_status(self) -> list[SinkStatus]:
        return [
            SinkStatus(
                symbol=s.symbol,
                buffer_trades=s.buffer_trades,
                last_flush_utc=s.last_flush_utc,
                chunks_today=s.chunks_today,
                bytes_today=s.bytes_today,
                last_error=s.last_error,
            )
            for s in self._sinks.values()
        ]
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/recording/test_trade_recorder.py -q
```

Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/recording/recorder.py \
        apps/strategy-api/tests/unit/recording/test_trade_recorder.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): TradeRecorder owning per-symbol ParquetSinks"
```

---

## Task 5: `aggregate_minute_by_minute` + `upsample` helpers (TDD)

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/application/candle_aggregator.py`
- Create: `apps/strategy-api/tests/unit/application/test_aggregate_minute_by_minute.py` (or add to existing candle_aggregator tests)

- [ ] **Step 1: Write the failing tests**

Create `apps/strategy-api/tests/unit/application/test_aggregate_minute_by_minute.py`:

```python
"""Unit tests for aggregate_minute_by_minute and upsample helpers."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.application.candle_aggregator import (
    aggregate_minute_by_minute,
    upsample,
)
from strategy_api.domain.events import TradeEvent


def _t(ts_ms: int, price: str = "100", qty: str = "1", buyer_maker: bool = False) -> TradeEvent:
    return TradeEvent(
        symbol="BTCUSDT",
        timestamp=datetime.fromtimestamp(ts_ms / 1000, tz=UTC),
        price=Decimal(price),
        quantity=Decimal(qty),
        is_buyer_maker=buyer_maker,
        trade_id=ts_ms,
    )


def test_empty_trades_returns_empty() -> None:
    assert aggregate_minute_by_minute([], Decimal("10")) == []


def test_groups_trades_into_minute_aligned_buckets() -> None:
    # 00:00:30 and 00:00:45 → minute 1; 00:01:10 → minute 2
    trades = [_t(30_000), _t(45_000), _t(70_000)]
    candles = aggregate_minute_by_minute(trades, Decimal("10"))
    assert len(candles) == 2
    assert candles[0].open_time == datetime(1970, 1, 1, 0, 0, tzinfo=UTC)
    assert candles[0].close_time == datetime(1970, 1, 1, 0, 1, tzinfo=UTC)
    assert candles[1].open_time == datetime(1970, 1, 1, 0, 1, tzinfo=UTC)


def test_empty_minute_between_active_ones_is_skipped() -> None:
    """Only minutes with trades produce candles — no empty fills between."""
    trades = [_t(30_000), _t(190_000)]  # minute 0 and minute 3
    candles = aggregate_minute_by_minute(trades, Decimal("10"))
    assert len(candles) == 2
    assert candles[0].open_time.minute == 0
    assert candles[1].open_time.minute == 3


def test_upsample_combines_5_one_minute_candles_into_one_5m() -> None:
    # Build five 1m candles then upsample to 5m
    trades = [_t(i * 1000 + 30_000, price=str(100 + i)) for i in range(5)]
    candles_1m = aggregate_minute_by_minute(trades, Decimal("10"))
    # That's 5 trades all in minute 0 → one candle. We need 5 different minutes.
    trades = [_t((i * 60 + 30) * 1000, price=str(100 + i)) for i in range(5)]
    candles_1m = aggregate_minute_by_minute(trades, Decimal("10"))
    assert len(candles_1m) == 5
    out = upsample(candles_1m, target_minutes=5)
    assert len(out) == 1
    c = out[0]
    assert c.open == Decimal("100")
    assert c.close == Decimal("104")
    assert c.high == Decimal("104")
    assert c.low == Decimal("100")


def test_upsample_partial_final_bucket_is_preserved() -> None:
    """6 one-minute candles at target=5 → one full 5m + one partial 1m."""
    trades = [_t((i * 60 + 30) * 1000, price=str(100 + i)) for i in range(6)]
    candles_1m = aggregate_minute_by_minute(trades, Decimal("10"))
    out = upsample(candles_1m, target_minutes=5)
    assert len(out) == 2
    assert out[0].close == Decimal("104")
    assert out[1].close == Decimal("105")


def test_upsample_target_1_is_identity() -> None:
    trades = [_t((i * 60 + 30) * 1000) for i in range(3)]
    candles_1m = aggregate_minute_by_minute(trades, Decimal("10"))
    out = upsample(candles_1m, target_minutes=1)
    assert out == candles_1m
```

- [ ] **Step 2: Run — expect failure**

```bash
uv run pytest tests/unit/application/test_aggregate_minute_by_minute.py -q
```

- [ ] **Step 3: Implement**

Append to `apps/strategy-api/src/strategy_api/application/candle_aggregator.py`:

```python
from collections import defaultdict
from datetime import timedelta


def aggregate_minute_by_minute(
    trades: list[TradeEvent],
    bucket_size: Decimal,
) -> list[FPCandle]:
    """Group trades by minute and run `aggregate` on each non-empty minute.

    Empty minutes between active ones are skipped — consumers that need a
    dense timeline can fill gaps themselves.
    """
    if not trades:
        return []
    by_minute: dict[int, list[TradeEvent]] = defaultdict(list)
    for t in trades:
        minute_ms = int(t.timestamp.timestamp() * 1000) // 60_000
        by_minute[minute_ms].append(t)
    out: list[FPCandle] = []
    last_price = trades[0].price
    for minute_ms in sorted(by_minute):
        start = datetime.fromtimestamp(minute_ms * 60, tz=UTC)
        end = start + timedelta(minutes=1)
        candle = aggregate(by_minute[minute_ms], start, end, bucket_size, last_price)
        out.append(candle)
        if by_minute[minute_ms]:
            last_price = by_minute[minute_ms][-1].price
    return out


def upsample(candles_1m: list[FPCandle], target_minutes: int) -> list[FPCandle]:
    """Combine N consecutive 1m candles into `target_minutes` candles.

    Levels are unioned (buy_vol/sell_vol summed per price). OHLC taken from
    open of first / close of last / min(low) / max(high). total_volume and
    delta summed. Partial trailing buckets are preserved.
    """
    if target_minutes <= 1 or not candles_1m:
        return list(candles_1m)
    out: list[FPCandle] = []
    for i in range(0, len(candles_1m), target_minutes):
        chunk = candles_1m[i : i + target_minutes]
        levels: dict[Decimal, dict[str, Decimal]] = {}
        for c in chunk:
            for lv in c.levels:
                slot = levels.setdefault(
                    lv.price, {"buy_vol": Decimal("0"), "sell_vol": Decimal("0")},
                )
                slot["buy_vol"] += lv.buy_vol
                slot["sell_vol"] += lv.sell_vol
        from strategy_api.domain.candles import FPLevel  # local import to avoid cycles
        merged = [
            FPLevel(price=p, buy_vol=v["buy_vol"], sell_vol=v["sell_vol"])
            for p, v in sorted(levels.items())
        ]
        out.append(
            FPCandle(
                open_time=chunk[0].open_time,
                close_time=chunk[-1].close_time,
                open=chunk[0].open,
                high=max(c.high for c in chunk),
                low=min(c.low for c in chunk),
                close=chunk[-1].close,
                total_volume=sum((c.total_volume for c in chunk), Decimal("0")),
                delta=sum((c.delta for c in chunk), Decimal("0")),
                levels=merged,
                is_closed=all(c.is_closed for c in chunk),
            )
        )
    return out
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/application/test_aggregate_minute_by_minute.py -q
```

Expected: 6 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/application/candle_aggregator.py \
        apps/strategy-api/tests/unit/application/test_aggregate_minute_by_minute.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): aggregate_minute_by_minute + upsample helpers"
```

---

## Task 6: Wire recorder into `CandleManager` + lifespan (TDD)

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/deps.py`
- Modify: `apps/strategy-api/src/strategy_api/api/main.py`
- Create: `apps/strategy-api/tests/unit/api/test_candle_manager_records.py`

- [ ] **Step 1: Write the failing test**

Create `apps/strategy-api/tests/unit/api/test_candle_manager_records.py`:

```python
"""Unit tests for CandleManager -> TradeRecorder integration."""

from __future__ import annotations

from pathlib import Path

import pytest

from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.api.deps import CandleManager
from strategy_api.recording.recorder import TradeRecorder
from strategy_api.recording.storage import LocalFsBackend


@pytest.mark.asyncio
async def test_manager_with_recorder_persists_consumed_trades(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    rec = TradeRecorder(backend=be, max_buffer=3, flush_interval_s=9999)
    gen = SyntheticTradeGenerator("BTCUSDT", tick_interval_s=0.0)
    mgr = CandleManager(gen, interval_s=60.0, forming_push_interval_s=5.0, recorder=rec)
    # Feed 3 trades manually via the consume path
    async def _fake_stream(symbol: str):  # type: ignore[no-untyped-def]
        from datetime import UTC, datetime
        from decimal import Decimal
        from strategy_api.domain.events import TradeEvent
        for i in range(3):
            yield TradeEvent(
                symbol=symbol,
                timestamp=datetime.now(UTC),
                price=Decimal("75000"),
                quantity=Decimal("0.1"),
                is_buyer_maker=False,
                trade_id=i,
            )
    gen.trade_stream = _fake_stream  # type: ignore[assignment]
    await mgr._consume_trades()
    keys = await be.list("folio-trades/BTCUSDT/")
    assert len(keys) == 1


@pytest.mark.asyncio
async def test_manager_without_recorder_is_unchanged(tmp_path: Path) -> None:
    gen = SyntheticTradeGenerator("BTCUSDT", tick_interval_s=0.0)
    mgr = CandleManager(gen, interval_s=60.0, forming_push_interval_s=5.0, recorder=None)
    # No assertion beyond "doesn't raise"; absence of recorder == no side effect.
    from datetime import UTC, datetime
    from decimal import Decimal
    from strategy_api.domain.events import TradeEvent
    async def _one(symbol: str):  # type: ignore[no-untyped-def]
        yield TradeEvent(
            symbol=symbol, timestamp=datetime.now(UTC),
            price=Decimal("1"), quantity=Decimal("1"),
            is_buyer_maker=False, trade_id=0,
        )
    gen.trade_stream = _one  # type: ignore[assignment]
    await mgr._consume_trades()
    # buffer accumulated — nothing else blew up
    assert len(mgr._current_trades) == 1
```

- [ ] **Step 2: Run — expect failure**

```bash
uv run pytest tests/unit/api/test_candle_manager_records.py -q
```

Expected: `CandleManager.__init__() got an unexpected keyword argument 'recorder'`.

- [ ] **Step 3: Edit `CandleManager`**

In `apps/strategy-api/src/strategy_api/api/deps.py` — extend `__init__` and `_consume_trades`:

Change the constructor:

```python
    def __init__(
        self,
        generator: _TradeSource,
        interval_s: float = 60.0,
        forming_push_interval_s: float = 5.0,
        bucket_size: Decimal = Decimal("10"),
        recorder: "TradeRecorder | None" = None,
    ) -> None:
        self._generator = generator
        self._interval_s = interval_s
        self._forming_push_interval_s = forming_push_interval_s
        self._bucket_size = bucket_size
        self._recorder = recorder
        self._closed: deque[FPCandle] = deque(maxlen=500)
        self._current_trades: list[TradeEvent] = []
        self._interval_start: datetime = datetime.now(UTC)
        self._last_price: Decimal = generator.start_price
        self._ws_clients: set[WebSocket] = set()
        self._lock = asyncio.Lock()
```

Add the TYPE_CHECKING import at the top:

```python
from typing import TYPE_CHECKING
...
if TYPE_CHECKING:
    from strategy_api.recording.recorder import TradeRecorder
```

Update `_consume_trades` to tee into the recorder **before** taking the lock (so recording never blocks on the hot path more than necessary):

```python
    async def _consume_trades(self) -> None:
        async for trade in self._generator.trade_stream(self._generator.symbol):
            if self._recorder is not None:
                try:
                    await self._recorder.record(self._generator.symbol, trade)
                except Exception as exc:  # noqa: BLE001
                    logger.warning("recorder failed, continuing: %r", exc)
            async with self._lock:
                self._current_trades.append(trade)
                self._last_price = trade.price
```

- [ ] **Step 4: Run the new test — expect pass**

```bash
uv run pytest tests/unit/api/test_candle_manager_records.py -q
```

Expected: 2 passed.

- [ ] **Step 5: Wire recorder into lifespan**

Edit `apps/strategy-api/src/strategy_api/api/main.py`:

Add imports near the top:

```python
from pathlib import Path

from strategy_api.recording.recorder import TradeRecorder
from strategy_api.recording.storage import LocalFsBackend
```

Change `_init_symbol` to accept a recorder and pass it:

```python
async def _init_symbol(
    env: Mapping[str, str], symbol: str, backfill_hours: int, bucket_size: Decimal,
    recorder: TradeRecorder | None,
) -> SymbolEntry:
    adapter, rest = build_adapter(env, symbol=symbol)
    manager = CandleManager(
        adapter, interval_s=60.0, forming_push_interval_s=5.0,
        bucket_size=bucket_size, recorder=recorder,
    )
    if rest is not None and backfill_hours > 0:
        try:
            await manager.backfill(rest=rest, symbol=symbol, hours=backfill_hours)
            logger.info("backfilled %d candles for %s", len(manager._closed), symbol)
        except Exception:  # noqa: BLE001
            logger.warning("backfill failed for %s; starting with empty buffer", symbol, exc_info=True)
    task = asyncio.create_task(manager.run(), name=f"candle-manager-{symbol}")
    return SymbolEntry(manager=manager, task=task, rest=rest)
```

In `lifespan`, build the recorder before building symbols:

```python
    recorder: TradeRecorder | None = None
    if os.environ.get("RECORDING_ENABLED", "false").lower() == "true":
        backend_kind = os.environ.get("STORAGE_BACKEND", "local_fs").lower()
        if backend_kind == "local_fs":
            root = Path(os.environ.get("STORAGE_LOCAL_ROOT", "./data/recordings"))
            recorder = TradeRecorder(backend=LocalFsBackend(root=root))
            logger.info("recording: local_fs backend at %s", root)
        else:
            logger.warning(
                "RECORDING_ENABLED=true but STORAGE_BACKEND=%r not yet wired; disabling",
                backend_kind,
            )
    app.state.recorder = recorder
```

Replace the `entries = await asyncio.gather(...)` call to pass `recorder`:

```python
    entries = await asyncio.gather(
        *(_init_symbol(os.environ, sym, backfill_hours, buckets[sym], recorder) for sym in symbols)
    )
```

Extend the shutdown block to flush the recorder:

```python
        if recorder is not None:
            await recorder.close_all()
```

(immediately after the `entry.task` cleanup loop, before `return`).

- [ ] **Step 6: Run full api + recording suite — expect pass**

```bash
uv run pytest tests/unit/api/ tests/unit/recording/ tests/unit/application/ -q
```

Expected: everything green.

- [ ] **Step 7: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/api/deps.py \
        apps/strategy-api/src/strategy_api/api/main.py \
        apps/strategy-api/tests/unit/api/test_candle_manager_records.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): lifespan builds TradeRecorder; CandleManager tees trades"
```

---

## Task 7: `MinioBackend` (TDD via mocked boto3)

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/recording/storage.py`
- Create: `apps/strategy-api/tests/unit/recording/test_minio_backend.py`

- [ ] **Step 1: Write the failing test**

Create `apps/strategy-api/tests/unit/recording/test_minio_backend.py`:

```python
"""Unit tests for MinioBackend — boto3 client mocked."""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest

from strategy_api.recording.storage import MinioBackend


class _FakeSession:
    def __init__(self, client_mock: MagicMock) -> None:
        self._client_mock = client_mock
    def client(self, *args, **kwargs):  # type: ignore[no-untyped-def]
        ctx = MagicMock()
        ctx.__aenter__ = AsyncMock(return_value=self._client_mock)
        ctx.__aexit__ = AsyncMock(return_value=None)
        return ctx


@pytest.mark.asyncio
async def test_put_calls_put_object_on_client() -> None:
    client = MagicMock()
    client.put_object = AsyncMock()
    be = MinioBackend(
        endpoint="http://localhost:9000", access_key="a", secret_key="b",
        bucket_trades="folio-trades", bucket_candles="folio-candles",
        session_factory=lambda: _FakeSession(client),
    )
    await be.put("folio-trades/X/2026/04/19/00.parquet", b"data")
    client.put_object.assert_awaited_once()
    kwargs = client.put_object.await_args.kwargs
    assert kwargs["Bucket"] == "folio-trades"
    assert kwargs["Key"] == "X/2026/04/19/00.parquet"
    assert kwargs["Body"] == b"data"


@pytest.mark.asyncio
async def test_get_returns_body_bytes() -> None:
    client = MagicMock()
    body = MagicMock()
    body.read = AsyncMock(return_value=b"hello")
    client.get_object = AsyncMock(return_value={"Body": body})
    be = MinioBackend(
        endpoint="http://e", access_key="a", secret_key="b",
        bucket_trades="folio-trades", bucket_candles="folio-candles",
        session_factory=lambda: _FakeSession(client),
    )
    assert await be.get("folio-trades/a.parquet") == b"hello"


@pytest.mark.asyncio
async def test_list_strips_bucket_prefix_and_returns_full_keys() -> None:
    client = MagicMock()
    paginator = MagicMock()
    async def _paginate(**kwargs):  # type: ignore[no-untyped-def]
        yield {"Contents": [{"Key": "X/a.parquet"}, {"Key": "X/b.parquet"}]}
    paginator.paginate = _paginate
    client.get_paginator = MagicMock(return_value=paginator)
    be = MinioBackend(
        endpoint="http://e", access_key="a", secret_key="b",
        bucket_trades="folio-trades", bucket_candles="folio-candles",
        session_factory=lambda: _FakeSession(client),
    )
    keys = await be.list("folio-trades/X/")
    assert keys == ["folio-trades/X/a.parquet", "folio-trades/X/b.parquet"]


@pytest.mark.asyncio
async def test_delete_calls_delete_object() -> None:
    client = MagicMock()
    client.delete_object = AsyncMock()
    be = MinioBackend(
        endpoint="http://e", access_key="a", secret_key="b",
        bucket_trades="folio-trades", bucket_candles="folio-candles",
        session_factory=lambda: _FakeSession(client),
    )
    await be.delete("folio-trades/X/a.parquet")
    kwargs = client.delete_object.await_args.kwargs
    assert kwargs["Bucket"] == "folio-trades"
    assert kwargs["Key"] == "X/a.parquet"


@pytest.mark.asyncio
async def test_unknown_bucket_prefix_raises() -> None:
    be = MinioBackend(
        endpoint="http://e", access_key="a", secret_key="b",
        bucket_trades="folio-trades", bucket_candles="folio-candles",
        session_factory=lambda: _FakeSession(MagicMock()),
    )
    with pytest.raises(ValueError, match="unknown bucket prefix"):
        await be.put("totally-unknown/x.parquet", b"")
```

- [ ] **Step 2: Run — expect ImportError**

```bash
uv run pytest tests/unit/recording/test_minio_backend.py -q
```

- [ ] **Step 3: Implement**

Append to `apps/strategy-api/src/strategy_api/recording/storage.py`:

```python
from collections.abc import Callable
from typing import Any

try:
    import aioboto3  # type: ignore[import-untyped]
except ImportError:  # pragma: no cover - aioboto3 installed in prod
    aioboto3 = None  # type: ignore[assignment]


class MinioBackend:
    """S3-compatible backend. Keys are prefixed with either bucket_trades
    or bucket_candles; the backend routes by prefix."""

    def __init__(
        self,
        endpoint: str,
        access_key: str,
        secret_key: str,
        bucket_trades: str,
        bucket_candles: str,
        session_factory: Callable[[], Any] | None = None,
    ) -> None:
        self._endpoint = endpoint
        self._access_key = access_key
        self._secret_key = secret_key
        self._bucket_trades = bucket_trades
        self._bucket_candles = bucket_candles
        if session_factory is None:
            if aioboto3 is None:
                raise RuntimeError("aioboto3 not installed")
            self._session_factory = lambda: aioboto3.Session()
        else:
            self._session_factory = session_factory

    def _split(self, path: str) -> tuple[str, str]:
        if path.startswith(self._bucket_trades + "/"):
            return self._bucket_trades, path[len(self._bucket_trades) + 1 :]
        if path.startswith(self._bucket_candles + "/"):
            return self._bucket_candles, path[len(self._bucket_candles) + 1 :]
        raise ValueError(f"unknown bucket prefix in {path!r}")

    def _client_ctx(self) -> Any:
        session = self._session_factory()
        return session.client(
            "s3",
            endpoint_url=self._endpoint,
            aws_access_key_id=self._access_key,
            aws_secret_access_key=self._secret_key,
        )

    async def put(self, path: str, data: bytes) -> None:
        bucket, key = self._split(path)
        async with self._client_ctx() as client:
            await client.put_object(Bucket=bucket, Key=key, Body=data)

    async def get(self, path: str) -> bytes:
        bucket, key = self._split(path)
        async with self._client_ctx() as client:
            resp = await client.get_object(Bucket=bucket, Key=key)
            return await resp["Body"].read()

    async def list(self, prefix: str) -> list[str]:
        bucket, key_prefix = self._split(prefix)
        out: list[str] = []
        async with self._client_ctx() as client:
            paginator = client.get_paginator("list_objects_v2")
            async for page in paginator.paginate(Bucket=bucket, Prefix=key_prefix):
                for obj in page.get("Contents", []):
                    out.append(f"{bucket}/{obj['Key']}")
        return sorted(out)

    async def delete(self, path: str) -> None:
        bucket, key = self._split(path)
        async with self._client_ctx() as client:
            await client.delete_object(Bucket=bucket, Key=key)
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/recording/test_minio_backend.py -q
```

Expected: 5 passed.

- [ ] **Step 5: Wire MinioBackend into lifespan**

Edit `apps/strategy-api/src/strategy_api/api/main.py` — in the recorder-building block, add the minio branch:

```python
    recorder: TradeRecorder | None = None
    if os.environ.get("RECORDING_ENABLED", "false").lower() == "true":
        backend_kind = os.environ.get("STORAGE_BACKEND", "local_fs").lower()
        if backend_kind == "local_fs":
            root = Path(os.environ.get("STORAGE_LOCAL_ROOT", "./data/recordings"))
            recorder = TradeRecorder(backend=LocalFsBackend(root=root))
            logger.info("recording: local_fs backend at %s", root)
        elif backend_kind == "minio":
            from strategy_api.recording.storage import MinioBackend
            recorder = TradeRecorder(backend=MinioBackend(
                endpoint=os.environ.get("MINIO_ENDPOINT", "http://localhost:9000"),
                access_key=os.environ["MINIO_ACCESS_KEY"],
                secret_key=os.environ["MINIO_SECRET_KEY"],
                bucket_trades=os.environ.get("MINIO_BUCKET_TRADES", "folio-trades"),
                bucket_candles=os.environ.get("MINIO_BUCKET_CANDLES", "folio-candles"),
            ))
            logger.info("recording: minio backend at %s", os.environ.get("MINIO_ENDPOINT"))
        else:
            logger.warning("unknown STORAGE_BACKEND=%r; recording disabled", backend_kind)
    app.state.recorder = recorder
```

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/recording/storage.py \
        apps/strategy-api/src/strategy_api/api/main.py \
        apps/strategy-api/tests/unit/recording/test_minio_backend.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): MinioBackend + lifespan wiring"
```

---

## Task 8: `RetentionJob` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/recording/retention.py`
- Create: `apps/strategy-api/tests/unit/recording/test_retention.py`

- [ ] **Step 1: Write the failing tests**

Create `apps/strategy-api/tests/unit/recording/test_retention.py`:

```python
"""Unit tests for RetentionJob."""

from __future__ import annotations

import io
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

import pyarrow.parquet as pq
import pytest

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.parquet_sink import ParquetSink
from strategy_api.recording.recorder import TradeRecorder
from strategy_api.recording.retention import RetentionJob
from strategy_api.recording.storage import LocalFsBackend


async def _seed_yesterday_trades(
    be: LocalFsBackend, symbol: str, base_price: int = 100,
) -> datetime:
    """Write 3 hourly Parquet chunks for yesterday."""
    yesterday = datetime(2026, 4, 18, tzinfo=UTC)
    sink = ParquetSink(symbol, be, max_buffer=1, flush_interval_s=9999)
    for hour in (9, 10, 11):
        for minute in (0, 30):
            ts_ms = int(datetime(2026, 4, 18, hour, minute, tzinfo=UTC).timestamp() * 1000)
            await sink.record(TradeEvent(
                symbol=symbol,
                timestamp=datetime.fromtimestamp(ts_ms / 1000, tz=UTC),
                price=Decimal(str(base_price + hour)),
                quantity=Decimal("1"),
                is_buyer_maker=False,
                trade_id=ts_ms,
            ))
    await sink.close()
    return yesterday


@pytest.mark.asyncio
async def test_run_once_writes_daily_candle_file(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_yesterday_trades(be, "BTCUSDT")
    job = RetentionJob(
        symbols_and_buckets={"BTCUSDT": Decimal("10")},
        backend=be,
        retain_trade_days=7,
    )
    now = datetime(2026, 4, 19, 0, 5, tzinfo=UTC)
    report = await job.run_once(now_utc=now)
    assert report.symbols_processed == ["BTCUSDT"]
    keys = await be.list("folio-candles/BTCUSDT/")
    assert len(keys) == 1
    assert "2026-04-18" in keys[0]
    assert "bucket-10" in keys[0]


@pytest.mark.asyncio
async def test_run_once_is_idempotent(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_yesterday_trades(be, "BTCUSDT")
    job = RetentionJob(symbols_and_buckets={"BTCUSDT": Decimal("10")}, backend=be)
    now = datetime(2026, 4, 19, 0, 5, tzinfo=UTC)
    r1 = await job.run_once(now_utc=now)
    r2 = await job.run_once(now_utc=now)
    assert r1.symbols_processed == r2.symbols_processed == ["BTCUSDT"]


@pytest.mark.asyncio
async def test_sweep_deletes_old_raw_chunks(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    # 10 days ago trade chunk
    old = "folio-trades/BTCUSDT/2026/04/09/10.parquet"
    await be.put(old, b"bytes")
    # yesterday's chunk
    recent = "folio-trades/BTCUSDT/2026/04/18/10.parquet"
    await be.put(recent, b"bytes")
    job = RetentionJob(
        symbols_and_buckets={"BTCUSDT": Decimal("10")},
        backend=be, retain_trade_days=7,
    )
    now = datetime(2026, 4, 19, 0, 5, tzinfo=UTC)
    await job.run_once(now_utc=now)
    keys = await be.list("folio-trades/BTCUSDT/")
    assert old not in keys
    assert recent in keys


@pytest.mark.asyncio
async def test_per_symbol_failure_does_not_stop_others(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_yesterday_trades(be, "BTCUSDT")
    # ETHUSDT has nothing seeded → aggregation yields empty
    job = RetentionJob(
        symbols_and_buckets={"ETHUSDT": Decimal("1"), "BTCUSDT": Decimal("10")},
        backend=be,
    )
    now = datetime(2026, 4, 19, 0, 5, tzinfo=UTC)
    report = await job.run_once(now_utc=now)
    # BTC must succeed regardless of ETH
    assert "BTCUSDT" in report.symbols_processed


@pytest.mark.asyncio
async def test_skip_corrupt_chunk(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_yesterday_trades(be, "BTCUSDT")
    # Inject a bogus file in yesterday's prefix
    await be.put("folio-trades/BTCUSDT/2026/04/18/99.parquet", b"not a parquet")
    job = RetentionJob(symbols_and_buckets={"BTCUSDT": Decimal("10")}, backend=be)
    now = datetime(2026, 4, 19, 0, 5, tzinfo=UTC)
    report = await job.run_once(now_utc=now)
    assert "BTCUSDT" in report.symbols_processed
    assert "99.parquet" in " ".join(report.warnings)


@pytest.mark.asyncio
async def test_daily_candle_file_is_readable(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_yesterday_trades(be, "BTCUSDT")
    job = RetentionJob(symbols_and_buckets={"BTCUSDT": Decimal("10")}, backend=be)
    await job.run_once(now_utc=datetime(2026, 4, 19, 0, 5, tzinfo=UTC))
    [key] = await be.list("folio-candles/BTCUSDT/")
    raw = await be.get(key)
    table = pq.read_table(io.BytesIO(raw))
    rows = table.to_pylist()
    assert len(rows) >= 1
    assert rows[0]["bucket_size"] == "10"
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/recording/test_retention.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/recording/retention.py`:

```python
"""RetentionJob: nightly aggregator + raw-trade sweep.

Runs at 00:05 UTC. For each configured symbol, re-aggregates yesterday's
hourly trade chunks into a single daily candle Parquet file, then deletes
trade chunks older than `retain_trade_days`.
"""

from __future__ import annotations

import asyncio
import io
import logging
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

import pyarrow as pa
import pyarrow.parquet as pq

from strategy_api.application.candle_aggregator import aggregate_minute_by_minute
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.events import TradeEvent
from strategy_api.recording.storage import StorageBackend

logger = logging.getLogger(__name__)

_CANDLE_SCHEMA = pa.schema([
    ("open_ms", pa.int64()),
    ("close_ms", pa.int64()),
    ("open", pa.string()),
    ("high", pa.string()),
    ("low", pa.string()),
    ("close", pa.string()),
    ("total_volume", pa.string()),
    ("delta", pa.string()),
    ("bucket_size", pa.string()),
    ("levels", pa.list_(pa.struct([
        ("price", pa.string()),
        ("buy_vol", pa.string()),
        ("sell_vol", pa.string()),
    ]))),
])


@dataclass(frozen=True)
class RetentionReport:
    symbols_processed: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    run_at_utc: datetime = field(default_factory=lambda: datetime.now(UTC))


class RetentionJob:
    def __init__(
        self,
        symbols_and_buckets: dict[str, Decimal],
        backend: StorageBackend,
        retain_trade_days: int = 7,
        run_at_hour_utc: int = 0,
        run_at_minute_utc: int = 5,
    ) -> None:
        self._symbols = symbols_and_buckets
        self._backend = backend
        self._retain_days = retain_trade_days
        self._run_hour = run_at_hour_utc
        self._run_minute = run_at_minute_utc
        self.last_report: RetentionReport | None = None

    async def run_once(self, now_utc: datetime | None = None) -> RetentionReport:
        now = now_utc or datetime.now(UTC)
        yesterday = (now - timedelta(days=1)).date()
        processed: list[str] = []
        warnings: list[str] = []
        for sym, bucket in self._symbols.items():
            try:
                w = await self._aggregate_and_write(sym, yesterday, bucket)
                warnings.extend(w)
                processed.append(sym)
            except Exception as exc:  # noqa: BLE001
                warnings.append(f"{sym}: {exc!r}")
                logger.warning("retention aggregation failed for %s: %r", sym, exc)
        try:
            await self._sweep_old_trades(now)
        except Exception as exc:  # noqa: BLE001
            warnings.append(f"sweep: {exc!r}")
        report = RetentionReport(
            symbols_processed=processed, warnings=warnings, run_at_utc=now,
        )
        self.last_report = report
        return report

    async def run_forever(self) -> None:
        while True:
            try:
                now = datetime.now(UTC)
                next_run = datetime(
                    now.year, now.month, now.day,
                    self._run_hour, self._run_minute, tzinfo=UTC,
                )
                if next_run <= now:
                    next_run = next_run + timedelta(days=1)
                await asyncio.sleep((next_run - now).total_seconds())
                await self.run_once()
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # noqa: BLE001
                logger.warning("retention loop error: %r", exc)
                await asyncio.sleep(3600)

    async def _aggregate_and_write(
        self, symbol: str, day: date, bucket: Decimal,
    ) -> list[str]:
        warnings: list[str] = []
        prefix = f"folio-trades/{symbol}/{day:%Y/%m/%d}/"
        keys = await self._backend.list(prefix)
        if not keys:
            warnings.append(f"{symbol}: no raw chunks for {day}")
            return warnings
        trades: list[TradeEvent] = []
        for key in keys:
            try:
                raw = await self._backend.get(key)
                table = pq.read_table(io.BytesIO(raw))
                for row in table.to_pylist():
                    trades.append(TradeEvent(
                        symbol=symbol,
                        timestamp=datetime.fromtimestamp(row["ts_ms"] / 1000, tz=UTC),
                        price=Decimal(row["price"]),
                        quantity=Decimal(row["qty"]),
                        is_buyer_maker=row["is_buyer_maker"],
                        trade_id=int(row["agg_id"]),
                    ))
            except Exception as exc:  # noqa: BLE001
                warnings.append(f"{symbol}: skip corrupt {key} ({exc!r})")
        if not trades:
            return warnings
        trades.sort(key=lambda t: t.timestamp)
        candles = aggregate_minute_by_minute(trades, bucket)
        data = _serialize_candles(candles, bucket)
        out_key = f"folio-candles/{symbol}/{day}_bucket-{bucket}.parquet"
        await self._backend.put(out_key, data)
        return warnings

    async def _sweep_old_trades(self, now: datetime) -> None:
        cutoff = (now - timedelta(days=self._retain_days)).date()
        for sym in self._symbols:
            keys = await self._backend.list(f"folio-trades/{sym}/")
            for key in keys:
                key_date = _key_date(key)
                if key_date is not None and key_date < cutoff:
                    try:
                        await self._backend.delete(key)
                    except Exception as exc:  # noqa: BLE001
                        logger.warning("sweep failed for %s: %r", key, exc)


def _key_date(key: str) -> date | None:
    """Parse folio-trades/<SYM>/YYYY/MM/DD/HH.parquet → date."""
    parts = key.split("/")
    try:
        return date(int(parts[-4]), int(parts[-3]), int(parts[-2]))
    except (IndexError, ValueError):
        return None


def _serialize_candles(candles: list[FPCandle], bucket: Decimal) -> bytes:
    rows = []
    for c in candles:
        rows.append({
            "open_ms": int(c.open_time.timestamp() * 1000),
            "close_ms": int(c.close_time.timestamp() * 1000),
            "open": str(c.open),
            "high": str(c.high),
            "low": str(c.low),
            "close": str(c.close),
            "total_volume": str(c.total_volume),
            "delta": str(c.delta),
            "bucket_size": str(bucket),
            "levels": [
                {"price": str(lv.price), "buy_vol": str(lv.buy_vol), "sell_vol": str(lv.sell_vol)}
                for lv in c.levels
            ],
        })
    table = pa.Table.from_pylist(rows, schema=_CANDLE_SCHEMA)
    buf = io.BytesIO()
    pq.write_table(table, buf, compression="zstd")
    return buf.getvalue()
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/recording/test_retention.py -q
```

Expected: 6 passed.

- [ ] **Step 5: Wire into lifespan**

Edit `apps/strategy-api/src/strategy_api/api/main.py`:

Add imports:

```python
from strategy_api.recording.retention import RetentionJob
```

After the recorder is built and entries are in the registry, build and start the retention job:

```python
    retention_task: asyncio.Task[None] | None = None
    if recorder is not None:
        retention_job = RetentionJob(
            symbols_and_buckets={sym: buckets[sym] for sym in symbols},
            backend=recorder._backend,  # expose via a public property if preferred
            retain_trade_days=int(os.environ.get("RETENTION_TRADE_DAYS", "7")),
        )
        app.state.retention_job = retention_job
        retention_task = asyncio.create_task(retention_job.run_forever(), name="retention")
    else:
        app.state.retention_job = None
```

In the `finally:` block, before closing rest clients, cancel + await the retention task:

```python
        if retention_task is not None:
            retention_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await retention_task
```

Add a public property on `TradeRecorder` so `retention_job` doesn't use the private attribute:

```python
    @property
    def backend(self) -> StorageBackend:
        return self._backend
```

Then use `recorder.backend` instead of `recorder._backend`.

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/recording/retention.py \
        apps/strategy-api/src/strategy_api/recording/recorder.py \
        apps/strategy-api/src/strategy_api/api/main.py \
        apps/strategy-api/tests/unit/recording/test_retention.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): RetentionJob + lifespan integration"
```

---

## Task 9: Replay helpers (`load_trades`, `load_daily_candles`) (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/recording/replay.py`
- Create: `apps/strategy-api/tests/unit/recording/test_replay_helpers.py`

- [ ] **Step 1: Write the failing tests**

Create `apps/strategy-api/tests/unit/recording/test_replay_helpers.py`:

```python
"""Unit tests for the replay read helpers."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

import pytest

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.parquet_sink import ParquetSink
from strategy_api.recording.replay import load_daily_candles, load_trades
from strategy_api.recording.retention import RetentionJob
from strategy_api.recording.storage import LocalFsBackend


async def _seed_trades(be: LocalFsBackend, symbol: str, hours: list[int]) -> None:
    sink = ParquetSink(symbol, be, max_buffer=1, flush_interval_s=9999)
    for h in hours:
        ts_ms = int(datetime(2026, 4, 18, h, 0, tzinfo=UTC).timestamp() * 1000)
        await sink.record(TradeEvent(
            symbol=symbol,
            timestamp=datetime.fromtimestamp(ts_ms / 1000, tz=UTC),
            price=Decimal("100"), quantity=Decimal("1"),
            is_buyer_maker=False, trade_id=ts_ms,
        ))
    await sink.close()


@pytest.mark.asyncio
async def test_load_trades_filters_to_window(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_trades(be, "BTCUSDT", [9, 10, 11, 12])
    start = datetime(2026, 4, 18, 10, 0, tzinfo=UTC)
    end = datetime(2026, 4, 18, 11, 30, tzinfo=UTC)
    trades = await load_trades(be, "BTCUSDT", start, end)
    assert len(trades) == 2
    assert all(start <= t.timestamp < end for t in trades)


@pytest.mark.asyncio
async def test_load_trades_spans_multiple_days(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    # Seed two days
    sink = ParquetSink("BTCUSDT", be, max_buffer=1, flush_interval_s=9999)
    for day in (17, 18):
        ts = int(datetime(2026, 4, day, 23, 0, tzinfo=UTC).timestamp() * 1000)
        await sink.record(TradeEvent(
            symbol="BTCUSDT",
            timestamp=datetime.fromtimestamp(ts / 1000, tz=UTC),
            price=Decimal("100"), quantity=Decimal("1"),
            is_buyer_maker=False, trade_id=ts,
        ))
    await sink.close()
    start = datetime(2026, 4, 17, 22, 0, tzinfo=UTC)
    end = datetime(2026, 4, 18, 23, 30, tzinfo=UTC)
    trades = await load_trades(be, "BTCUSDT", start, end)
    assert len(trades) == 2


@pytest.mark.asyncio
async def test_load_daily_candles_reads_retention_output(tmp_path: Path) -> None:
    be = LocalFsBackend(root=tmp_path)
    await _seed_trades(be, "BTCUSDT", [9, 10, 11])
    job = RetentionJob(symbols_and_buckets={"BTCUSDT": Decimal("10")}, backend=be)
    await job.run_once(now_utc=datetime(2026, 4, 19, 0, 5, tzinfo=UTC))
    start = datetime(2026, 4, 18, 9, 0, tzinfo=UTC)
    end = datetime(2026, 4, 18, 12, 0, tzinfo=UTC)
    candles = await load_daily_candles(be, "BTCUSDT", start, end)
    assert len(candles) >= 1
```

- [ ] **Step 2: Run — expect import error**

```bash
uv run pytest tests/unit/recording/test_replay_helpers.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/recording/replay.py`:

```python
"""Read-side helpers for /api/replay.

Pure reads: list keys in the [start,end] prefix, fetch, decode Parquet,
filter to the window. Route layer decides which helper to call.
"""

from __future__ import annotations

import io
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pyarrow.parquet as pq

from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.events import TradeEvent
from strategy_api.recording.storage import StorageBackend


async def load_trades(
    backend: StorageBackend, symbol: str, start: datetime, end: datetime,
) -> list[TradeEvent]:
    """Read every trade in the [start, end) window from hourly chunks."""
    sym = symbol.upper()
    keys: list[str] = []
    cursor = start.replace(minute=0, second=0, microsecond=0)
    while cursor < end:
        prefix = f"folio-trades/{sym}/{cursor:%Y/%m/%d}/"
        try:
            keys.extend(await backend.list(prefix))
        except Exception:  # noqa: BLE001
            pass
        cursor += timedelta(hours=1)
    keys = sorted(set(keys))
    trades: list[TradeEvent] = []
    start_ms = int(start.timestamp() * 1000)
    end_ms = int(end.timestamp() * 1000)
    for key in keys:
        try:
            raw = await backend.get(key)
            table = pq.read_table(io.BytesIO(raw))
        except Exception:  # noqa: BLE001
            continue
        for row in table.to_pylist():
            ts_ms = int(row["ts_ms"])
            if start_ms <= ts_ms < end_ms:
                trades.append(TradeEvent(
                    symbol=sym,
                    timestamp=datetime.fromtimestamp(ts_ms / 1000, tz=UTC),
                    price=Decimal(row["price"]),
                    quantity=Decimal(row["qty"]),
                    is_buyer_maker=row["is_buyer_maker"],
                    trade_id=int(row["agg_id"]),
                ))
    trades.sort(key=lambda t: t.timestamp)
    return trades


async def load_daily_candles(
    backend: StorageBackend, symbol: str, start: datetime, end: datetime,
) -> list[FPCandle]:
    """Read daily candle files overlapping [start, end]."""
    sym = symbol.upper()
    keys = await backend.list(f"folio-candles/{sym}/")
    candles: list[FPCandle] = []
    start_ms = int(start.timestamp() * 1000)
    end_ms = int(end.timestamp() * 1000)
    for key in keys:
        try:
            raw = await backend.get(key)
            table = pq.read_table(io.BytesIO(raw))
        except Exception:  # noqa: BLE001
            continue
        for row in table.to_pylist():
            if row["open_ms"] >= end_ms or row["close_ms"] <= start_ms:
                continue
            candles.append(FPCandle(
                open_time=datetime.fromtimestamp(row["open_ms"] / 1000, tz=UTC),
                close_time=datetime.fromtimestamp(row["close_ms"] / 1000, tz=UTC),
                open=Decimal(row["open"]),
                high=Decimal(row["high"]),
                low=Decimal(row["low"]),
                close=Decimal(row["close"]),
                total_volume=Decimal(row["total_volume"]),
                delta=Decimal(row["delta"]),
                levels=[
                    FPLevel(price=Decimal(lv["price"]),
                            buy_vol=Decimal(lv["buy_vol"]),
                            sell_vol=Decimal(lv["sell_vol"]))
                    for lv in row["levels"]
                ],
                is_closed=True,
            ))
    candles.sort(key=lambda c: c.open_time)
    return candles
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/recording/test_replay_helpers.py -q
```

Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/recording/replay.py \
        apps/strategy-api/tests/unit/recording/test_replay_helpers.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): load_trades + load_daily_candles replay helpers"
```

---

## Task 10: `GET /api/replay` route (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/api/routes/replay.py`
- Create: `apps/strategy-api/tests/unit/api/test_replay_route.py`

- [ ] **Step 1: Write the failing tests**

Create `apps/strategy-api/tests/unit/api/test_replay_route.py`:

```python
"""Integration tests for GET /api/replay."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from strategy_api.api.main import app
from strategy_api.domain.events import TradeEvent
from strategy_api.recording.parquet_sink import ParquetSink
from strategy_api.recording.storage import LocalFsBackend


def _setup_env(monkeypatch, tmp_path: Path) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    monkeypatch.setenv("RECORDING_ENABLED", "true")
    monkeypatch.setenv("STORAGE_BACKEND", "local_fs")
    monkeypatch.setenv("STORAGE_LOCAL_ROOT", str(tmp_path))


async def _seed_hourly(be: LocalFsBackend, day: datetime, hour: int) -> None:
    sink = ParquetSink("BTCUSDT", be, max_buffer=1, flush_interval_s=9999)
    ts_ms = int(day.replace(hour=hour, minute=30).timestamp() * 1000)
    await sink.record(TradeEvent(
        symbol="BTCUSDT",
        timestamp=datetime.fromtimestamp(ts_ms / 1000, tz=UTC),
        price=Decimal("100"), quantity=Decimal("2"),
        is_buyer_maker=False, trade_id=ts_ms,
    ))
    await sink.close()


def test_unknown_symbol_returns_400(monkeypatch, tmp_path: Path) -> None:  # type: ignore[no-untyped-def]
    _setup_env(monkeypatch, tmp_path)
    with TestClient(app) as client:
        r = client.get("/api/replay", params={
            "symbol": "DOGEUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "interval": "1m",
        })
        assert r.status_code == 400


def test_in_7d_range_reads_trade_chunks(monkeypatch, tmp_path: Path) -> None:  # type: ignore[no-untyped-def]
    _setup_env(monkeypatch, tmp_path)
    be = LocalFsBackend(root=tmp_path)
    import asyncio
    now = datetime.now(UTC)
    one_hour_ago = now - timedelta(hours=1)
    asyncio.run(_seed_hourly(be, one_hour_ago, one_hour_ago.hour))
    with TestClient(app) as client:
        r = client.get("/api/replay", params={
            "symbol": "BTCUSDT",
            "start": one_hour_ago.isoformat().replace("+00:00", "Z"),
            "end": (one_hour_ago + timedelta(hours=1)).isoformat().replace("+00:00", "Z"),
            "interval": "1m",
        })
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert len(data) >= 1


def test_empty_range_returns_400(monkeypatch, tmp_path: Path) -> None:  # type: ignore[no-untyped-def]
    _setup_env(monkeypatch, tmp_path)
    with TestClient(app) as client:
        r = client.get("/api/replay", params={
            "symbol": "BTCUSDT",
            "start": "2026-04-01T00:00:00Z",
            "end": "2026-04-01T01:00:00Z",
            "interval": "1m",
        })
        assert r.status_code == 400


def test_unsupported_interval_returns_400(monkeypatch, tmp_path: Path) -> None:  # type: ignore[no-untyped-def]
    _setup_env(monkeypatch, tmp_path)
    with TestClient(app) as client:
        r = client.get("/api/replay", params={
            "symbol": "BTCUSDT",
            "start": "2026-04-18T00:00:00Z",
            "end": "2026-04-18T01:00:00Z",
            "interval": "2m",
        })
        assert r.status_code == 400
```

- [ ] **Step 2: Run — expect failure**

```bash
uv run pytest tests/unit/api/test_replay_route.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/api/routes/replay.py`:

```python
"""GET /api/replay — static range load for the footprint chart."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Query, Request

from strategy_api.api.routes.schemas import FPCandleOut
from strategy_api.application.candle_aggregator import (
    aggregate_minute_by_minute,
    upsample,
)
from strategy_api.recording.replay import load_daily_candles, load_trades

router = APIRouter()

_VALID_INTERVALS = {"1m": 1, "5m": 5, "15m": 15, "30m": 30}


@router.get("/api/replay", response_model=list[FPCandleOut])
async def get_replay(
    request: Request,
    symbol: str = Query(...),
    start: datetime = Query(..., description="ISO 8601 UTC"),
    end: datetime = Query(..., description="ISO 8601 UTC"),
    interval: str = Query("1m"),
) -> list[FPCandleOut]:
    if interval not in _VALID_INTERVALS:
        raise HTTPException(400, detail=f"interval {interval!r} not supported")
    if end <= start:
        raise HTTPException(400, detail="end must be after start")
    registry = request.app.state.symbol_registry
    entry = registry.get(symbol)
    if entry is None:
        raise HTTPException(400, detail=f"symbol {symbol!r} not configured")
    recorder = request.app.state.recorder
    if recorder is None:
        raise HTTPException(503, detail="recording is disabled")
    backend = recorder.backend
    sym = symbol.upper()
    now_utc = datetime.now(UTC)
    bucket = entry.manager._bucket_size
    if end > now_utc - timedelta(days=7):
        trades = await load_trades(backend, sym, start, end)
        candles_1m = aggregate_minute_by_minute(trades, bucket)
    else:
        candles_1m = await load_daily_candles(backend, sym, start, end)
        candles_1m = [c for c in candles_1m if start <= c.open_time < end]
    if interval != "1m":
        candles_1m = upsample(candles_1m, target_minutes=_VALID_INTERVALS[interval])
    if not candles_1m:
        raise HTTPException(400, detail="no data in range")
    return [FPCandleOut.from_domain(c) for c in candles_1m]
```

- [ ] **Step 4: Register the router**

In `apps/strategy-api/src/strategy_api/api/main.py`, add:

```python
from strategy_api.api.routes.replay import router as replay_router
...
app.include_router(replay_router)
```

- [ ] **Step 5: Run — expect pass**

```bash
uv run pytest tests/unit/api/test_replay_route.py -q
```

Expected: 4 passed.

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/api/routes/replay.py \
        apps/strategy-api/src/strategy_api/api/main.py \
        apps/strategy-api/tests/unit/api/test_replay_route.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): GET /api/replay with trades-or-candles dispatch"
```

---

## Task 11: `GET /api/recording/status` route (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/api/routes/recording.py`
- Create: `apps/strategy-api/tests/unit/api/test_recording_status_route.py`

- [ ] **Step 1: Write the failing tests**

Create `apps/strategy-api/tests/unit/api/test_recording_status_route.py`:

```python
"""Integration tests for GET /api/recording/status."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from strategy_api.api.main import app


def test_status_returns_populated_payload(monkeypatch, tmp_path: Path) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    monkeypatch.setenv("RECORDING_ENABLED", "true")
    monkeypatch.setenv("STORAGE_BACKEND", "local_fs")
    monkeypatch.setenv("STORAGE_LOCAL_ROOT", str(tmp_path))
    with TestClient(app) as client:
        r = client.get("/api/recording/status")
        assert r.status_code == 200
        body = r.json()
        assert "symbols" in body
        assert "retention" in body
        assert "storage" in body
        assert body["storage"]["backend"] == "local_fs"
        assert body["storage"]["reachable"] is True


def test_status_when_recording_disabled(monkeypatch, tmp_path: Path) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    monkeypatch.setenv("RECORDING_ENABLED", "false")
    with TestClient(app) as client:
        r = client.get("/api/recording/status")
        assert r.status_code == 200
        assert r.json()["storage"]["backend"] == "disabled"
```

- [ ] **Step 2: Run — expect failure**

```bash
uv run pytest tests/unit/api/test_recording_status_route.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/api/routes/recording.py`:

```python
"""GET /api/recording/status — machine-readable recorder + retention state."""

from __future__ import annotations

import os
from typing import Any

from fastapi import APIRouter, Request

router = APIRouter()


@router.get("/api/recording/status")
async def recording_status(request: Request) -> dict[str, Any]:
    recorder = request.app.state.recorder
    retention = request.app.state.retention_job
    backend_kind = os.environ.get("STORAGE_BACKEND", "local_fs") if recorder else "disabled"

    symbols_status: list[dict[str, Any]] = []
    if recorder is not None:
        for s in recorder.snapshot_status():
            symbols_status.append({
                "symbol": s.symbol,
                "buffer_trades": s.buffer_trades,
                "last_flush_utc": s.last_flush_utc.isoformat() if s.last_flush_utc else None,
                "chunks_today": s.chunks_today,
                "bytes_today": s.bytes_today,
                "last_error": s.last_error,
            })

    retention_body: dict[str, Any] = {
        "last_run_utc": None,
        "last_run_symbols": 0,
        "last_error": None,
    }
    if retention is not None and retention.last_report is not None:
        r = retention.last_report
        retention_body = {
            "last_run_utc": r.run_at_utc.isoformat(),
            "last_run_symbols": len(r.symbols_processed),
            "last_error": r.warnings[0] if r.warnings else None,
        }

    return {
        "symbols": symbols_status,
        "retention": retention_body,
        "storage": {
            "backend": backend_kind,
            "endpoint": os.environ.get("MINIO_ENDPOINT", ""),
            "bucket_trades": os.environ.get("MINIO_BUCKET_TRADES", "folio-trades"),
            "bucket_candles": os.environ.get("MINIO_BUCKET_CANDLES", "folio-candles"),
            "reachable": recorder is not None,
        },
    }
```

- [ ] **Step 4: Register the router**

In `apps/strategy-api/src/strategy_api/api/main.py`:

```python
from strategy_api.api.routes.recording import router as recording_router
...
app.include_router(recording_router)
```

- [ ] **Step 5: Run — expect pass**

```bash
uv run pytest tests/unit/api/test_recording_status_route.py -q
```

Expected: 2 passed.

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/api/routes/recording.py \
        apps/strategy-api/src/strategy_api/api/main.py \
        apps/strategy-api/tests/unit/api/test_recording_status_route.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): GET /api/recording/status"
```

---

## Task 12: Frontend replay form (TDD)

**Files:**
- Modify: `apps/folio/src/app/strategy/[symbol]/page.tsx`
- Create: `apps/folio/tests/strategy/replay-form.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `apps/folio/tests/strategy/replay-form.test.tsx`:

```tsx
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent } from '@testing-library/react'

import { ReplayForm } from '@/components/strategy/ReplayForm'

describe('ReplayForm', () => {
  it('renders start, end inputs and Load/Live buttons', () => {
    const { container } = render(
      <ReplayForm onLoad={() => {}} onLive={() => {}} live={true} />,
    )
    const inputs = container.querySelectorAll('input[type="datetime-local"]')
    expect(inputs.length).toBe(2)
    expect(container.querySelector('button[data-testid="replay-load"]')).toBeTruthy()
    expect(container.querySelector('button[data-testid="replay-live"]')).toBeTruthy()
  })

  it('calls onLoad with the picked range', () => {
    const onLoad = vi.fn()
    const { container } = render(
      <ReplayForm onLoad={onLoad} onLive={() => {}} live={true} />,
    )
    const [start, end] = Array.from(container.querySelectorAll<HTMLInputElement>(
      'input[type="datetime-local"]',
    ))
    fireEvent.change(start, { target: { value: '2026-04-18T13:00' } })
    fireEvent.change(end, { target: { value: '2026-04-18T14:30' } })
    fireEvent.click(container.querySelector('button[data-testid="replay-load"]')!)
    expect(onLoad).toHaveBeenCalledWith('2026-04-18T13:00', '2026-04-18T14:30')
  })

  it('calls onLive when Live clicked', () => {
    const onLive = vi.fn()
    const { container } = render(
      <ReplayForm onLoad={() => {}} onLive={onLive} live={false} />,
    )
    fireEvent.click(container.querySelector('button[data-testid="replay-live"]')!)
    expect(onLive).toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run — expect failure**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
pnpm test -- tests/strategy/replay-form.test.tsx
```

- [ ] **Step 3: Implement the component**

Create `apps/folio/src/components/strategy/ReplayForm.tsx`:

```tsx
'use client'

import { useState } from 'react'

export interface ReplayFormProps {
  onLoad: (startIso: string, endIso: string) => void
  onLive: () => void
  live: boolean
}

export function ReplayForm({ onLoad, onLive, live }: ReplayFormProps) {
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-muted)' }}>
      <input
        type="datetime-local"
        value={start}
        onChange={(e) => setStart(e.target.value)}
        style={{
          padding: '3px 6px', borderRadius: 4,
          border: '1px solid var(--border)', background: 'var(--surface-2, #2a2a2a)',
          color: 'var(--text)', fontSize: 11,
        }}
      />
      <span>→</span>
      <input
        type="datetime-local"
        value={end}
        onChange={(e) => setEnd(e.target.value)}
        style={{
          padding: '3px 6px', borderRadius: 4,
          border: '1px solid var(--border)', background: 'var(--surface-2, #2a2a2a)',
          color: 'var(--text)', fontSize: 11,
        }}
      />
      <button
        data-testid="replay-load"
        onClick={() => { if (start && end) onLoad(start, end) }}
        style={{
          padding: '4px 10px', borderRadius: 4, fontSize: 11, fontWeight: 500,
          border: 'none', cursor: 'pointer',
          background: 'var(--accent, #26a69a)', color: '#fff',
        }}
      >
        Load
      </button>
      <button
        data-testid="replay-live"
        onClick={onLive}
        disabled={live}
        style={{
          padding: '4px 10px', borderRadius: 4, fontSize: 11, fontWeight: 500,
          border: 'none', cursor: live ? 'default' : 'pointer',
          background: live ? 'var(--surface-2, #2a2a2a)' : 'var(--positive)',
          color: live ? 'var(--text-muted)' : 'var(--bg)',
        }}
      >
        Live
      </button>
    </div>
  )
}
```

- [ ] **Step 4: Run the component test — expect pass**

```bash
pnpm test -- tests/strategy/replay-form.test.tsx
```

Expected: 3 passed.

- [ ] **Step 5: Wire into the chart page**

Edit `apps/folio/src/app/strategy/[symbol]/page.tsx`:

Add the import:

```tsx
import { ReplayForm } from '@/components/strategy/ReplayForm'
```

Add replay state next to `availableSymbols`:

```tsx
const [replayRange, setReplayRange] = useState<{ start: string; end: string } | null>(null)
const [replayCandles, setReplayCandles] = useState<FPCandle[] | null>(null)
const inReplay = replayRange !== null
```

Add a handler:

```tsx
const loadReplay = useCallback(async (startIso: string, endIso: string) => {
  setReplayRange({ start: startIso, end: endIso })
  const url = `/api/strategy/api/replay?symbol=${symbol}&start=${encodeURIComponent(startIso)}:00Z&end=${encodeURIComponent(endIso)}:00Z&interval=${interval}`
  const r = await fetch(url)
  if (!r.ok) { setReplayCandles([]); return }
  const data = (await r.json()) as FPCandle[]
  setReplayCandles(data)
}, [symbol, interval])

const goLive = useCallback(() => {
  setReplayRange(null)
  setReplayCandles(null)
}, [])
```

Guard the WS effect so it doesn't connect while in replay:

```tsx
useEffect(() => {
  if (inReplay) return  // don't open WS while replaying
  ...existing WS code
}, [symbol, interval, inReplay])
```

Substitute the candles source:

```tsx
const displayCandles: FPCandle[] = useMemo(
  () => (inReplay ? (replayCandles ?? []) : aggregateByInterval(candles, INTERVAL_MINUTES[interval])),
  [candles, interval, inReplay, replayCandles],
)
```

Insert the form in the header controls, next to the symbol picker:

```tsx
<ReplayForm onLoad={loadReplay} onLive={goLive} live={!inReplay} />
```

- [ ] **Step 6: Run all folio tests — expect pass**

```bash
pnpm test
```

Expected: all green (66 baseline + 3 new = 69).

- [ ] **Step 7: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/ReplayForm.tsx \
        apps/folio/src/app/strategy/\[symbol\]/page.tsx \
        apps/folio/tests/strategy/replay-form.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): ReplayForm + wire into chart page"
```

---

## Task 13: Opt-in MinIO integration test

**Files:**
- Create: `apps/strategy-api/tests/integration/__init__.py`
- Create: `apps/strategy-api/tests/integration/test_minio_round_trip.py`

- [ ] **Step 1: Implement**

Create `apps/strategy-api/tests/integration/__init__.py` (empty).

Create `apps/strategy-api/tests/integration/test_minio_round_trip.py`:

```python
"""Integration test against a real MinIO container.

Run with:
    MINIO_ENDPOINT=http://localhost:9000 \
    MINIO_ACCESS_KEY=folio MINIO_SECRET_KEY=folio123 \
    uv run pytest -m integration tests/integration/

Skipped by default (pytest -m 'not integration' in pyproject).
"""

from __future__ import annotations

import os
from datetime import UTC, datetime
from decimal import Decimal

import pytest

from strategy_api.domain.events import TradeEvent
from strategy_api.recording.recorder import TradeRecorder
from strategy_api.recording.storage import MinioBackend

pytestmark = pytest.mark.integration


@pytest.mark.asyncio
async def test_minio_put_get_list_delete() -> None:
    endpoint = os.environ.get("MINIO_ENDPOINT")
    if not endpoint:
        pytest.skip("MINIO_ENDPOINT not set")
    be = MinioBackend(
        endpoint=endpoint,
        access_key=os.environ["MINIO_ACCESS_KEY"],
        secret_key=os.environ["MINIO_SECRET_KEY"],
        bucket_trades="folio-trades",
        bucket_candles="folio-candles",
    )
    key = "folio-trades/IT/2026/04/19/00.parquet"
    await be.put(key, b"hello")
    assert await be.get(key) == b"hello"
    assert key in await be.list("folio-trades/IT/")
    await be.delete(key)


@pytest.mark.asyncio
async def test_recorder_round_trip_via_minio() -> None:
    endpoint = os.environ.get("MINIO_ENDPOINT")
    if not endpoint:
        pytest.skip("MINIO_ENDPOINT not set")
    be = MinioBackend(
        endpoint=endpoint,
        access_key=os.environ["MINIO_ACCESS_KEY"],
        secret_key=os.environ["MINIO_SECRET_KEY"],
        bucket_trades="folio-trades",
        bucket_candles="folio-candles",
    )
    rec = TradeRecorder(backend=be, max_buffer=1, flush_interval_s=9999)
    ts = int(datetime.now(UTC).timestamp() * 1000)
    await rec.record("ITUSDT", TradeEvent(
        symbol="ITUSDT",
        timestamp=datetime.fromtimestamp(ts / 1000, tz=UTC),
        price=Decimal("1"), quantity=Decimal("1"),
        is_buyer_maker=False, trade_id=ts,
    ))
    keys = await be.list("folio-trades/ITUSDT/")
    assert len(keys) >= 1
    for k in keys:
        await be.delete(k)
```

- [ ] **Step 2: Verify it's skipped by default**

```bash
cd apps/strategy-api
uv run pytest -q tests/integration/
```

Expected: all skipped / collected 2 items; 0 selected. The default `-m 'not integration'` filter excludes them.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/tests/integration/
git -c commit.gpgsign=false commit -m "test(strategy-api): opt-in MinIO integration tests"
```

---

## Task 14: DoD verification

**Files:** None modified.

- [ ] **Step 1: Full test suites**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run pytest -q
```

Expected: ~173 passed.

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
pnpm test
```

Expected: 69 passed.

- [ ] **Step 2: Lint + mypy**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run ruff check src/strategy_api/recording/ src/strategy_api/api/routes/replay.py src/strategy_api/api/routes/recording.py tests/unit/recording/ tests/unit/api/test_replay_route.py tests/unit/api/test_recording_status_route.py
uv run mypy src/strategy_api/domain src/strategy_api/application src/strategy_api/ports
```

Expected: no errors.

- [ ] **Step 3: Docker compose + live recording smoke test**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
docker compose up -d minio postgres
cd ../strategy-api
EXCHANGE=binance \
STRATEGY_SYMBOLS=BTCUSDT,ETHUSDT \
BINANCE_BACKFILL_HOURS=1 \
RECORDING_ENABLED=true \
STORAGE_BACKEND=minio \
MINIO_ENDPOINT=http://localhost:9000 \
MINIO_ACCESS_KEY=folio MINIO_SECRET_KEY=folio123 \
MINIO_BUCKET_TRADES=folio-trades MINIO_BUCKET_CANDLES=folio-candles \
uv run uvicorn strategy_api.api.main:app --host 127.0.0.1 --port 8001 --log-level info &
SERVER_PID=$!
sleep 120
curl -s http://127.0.0.1:8001/api/recording/status | python3 -m json.tool
kill $SERVER_PID; wait
```

Expected: `symbols[].chunks_today >= 1` for both BTC and ETH within 2 minutes, `storage.reachable == true`.

- [ ] **Step 4: Manual replay check via browser**

Start folio + strategy-api + minio, log in, navigate to `/strategy/BTCUSDT`. Enter a range covering the last 15 minutes in the Replay form, click Load. Chart renders candles for that range. Click Live — WS reconnects, live candles resume.

- [ ] **Step 5: Manual retention check**

```bash
uv run python -c "
import asyncio
from datetime import datetime, timedelta, UTC
from decimal import Decimal
from strategy_api.recording.retention import RetentionJob
from strategy_api.recording.storage import MinioBackend
import os
be = MinioBackend(
    endpoint=os.environ['MINIO_ENDPOINT'],
    access_key=os.environ['MINIO_ACCESS_KEY'],
    secret_key=os.environ['MINIO_SECRET_KEY'],
    bucket_trades='folio-trades', bucket_candles='folio-candles',
)
job = RetentionJob({'BTCUSDT': Decimal('5')}, be)
asyncio.run(job.run_once(now_utc=datetime.now(UTC)))
print('done')
"
mc ls local/folio-candles/BTCUSDT/   # or equivalent s3 ls
```

Expected: a daily-candle file exists for yesterday.

- [ ] **Step 6: Final close-out commit (only if lint cleanups arose)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git status
git add -u apps/
git -c commit.gpgsign=false commit -m "chore(strategy-api): lint cleanup after Phase 4b-3" || true
```

---

## Done Criteria

- [ ] `uv run pytest -q` all green on strategy-api (~173 tests)
- [ ] `pnpm test` all green on folio (69 tests)
- [ ] `ruff check` + `mypy` clean on new files
- [ ] With `RECORDING_ENABLED=true` + `STORAGE_BACKEND=minio`, `/api/recording/status` shows `chunks_today ≥ 1` per symbol within 2 minutes of startup
- [ ] `/api/replay?symbol=BTCUSDT&start=<t-15m>&end=<t-1m>&interval=1m` returns a non-empty candle array
- [ ] Manual browser: Load → chart swaps to replay range → Live → WS resumes
- [ ] `RetentionJob.run_once()` produces `folio-candles/<sym>/<yesterday>_bucket-<b>.parquet`
- [ ] Old trade chunks (> `RETENTION_TRADE_DAYS`) get deleted on the next sweep
