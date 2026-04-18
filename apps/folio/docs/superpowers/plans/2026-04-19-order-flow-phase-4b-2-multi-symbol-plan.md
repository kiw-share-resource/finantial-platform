# Order Flow Phase 4b-2 — Multi-Symbol Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let strategy-api serve a whitelisted set of symbols (`STRATEGY_SYMBOLS` env var, default `BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT`) simultaneously. Each symbol gets its own `CandleManager` started eagerly at lifespan boot. Routes look up by symbol via a `SymbolRegistry`; the folio chart page gains a picker dropdown driven by a new `GET /api/symbols` endpoint.

**Architecture:** A new `SymbolRegistry` module owns `{symbol: SymbolEntry(manager, task, rest)}`. Lifespan parses the env var, builds one adapter + manager per symbol, backfills them in parallel with `asyncio.gather`, starts `run()` tasks, and stores the registry at `app.state.symbol_registry`. Existing `build_adapter(env, symbol)` is reused unchanged. Routes migrate from `app.state.candle_manager` (single) to `app.state.symbol_registry.get(symbol)` (lookup-or-404).

**Tech Stack:** Python 3.12 + FastAPI (backend), React 19 + Next.js 16 (frontend), existing Phase 4b-1 pipeline (`BinanceTradeAdapter`, `BinanceRestClient`, `CandleManager`).

**Spec:** `apps/folio/docs/superpowers/specs/2026-04-19-order-flow-phase-4b-2-multi-symbol-design.md`

---

## File Structure

**Created:**
- `apps/strategy-api/src/strategy_api/api/symbol_registry.py` — `SymbolEntry`, `SymbolRegistry`, `parse_symbols`, `DEFAULT_SYMBOLS`
- `apps/strategy-api/src/strategy_api/api/routes/symbols.py` — `GET /api/symbols`
- `apps/strategy-api/tests/unit/api/test_symbol_registry.py`
- `apps/strategy-api/tests/unit/api/test_candles_route_multi_symbol.py`
- `apps/strategy-api/tests/unit/api/test_symbols_route.py`
- `apps/folio/src/components/strategy/SymbolPicker.tsx`
- `apps/folio/tests/strategy/SymbolPicker.test.tsx`

**Modified:**
- `apps/strategy-api/src/strategy_api/api/main.py` — lifespan builds per-symbol entries, registers new router, stores registry in `app.state`
- `apps/strategy-api/src/strategy_api/api/routes/candles.py` — look up manager via `request.app.state.symbol_registry.get(symbol)`
- `apps/strategy-api/.env.example` — replace `STRATEGY_SYMBOL` with `STRATEGY_SYMBOLS`
- `apps/folio/src/app/strategy/[symbol]/page.tsx` — import `SymbolPicker`, fetch `/api/symbols`, render the picker, show "unsupported" fallback
- `apps/folio/src/app/strategy/page.tsx` — fetch `/api/symbols` and render a chip row on the Order Flow card
- `apps/folio/docker-compose.yml` — add `STRATEGY_SYMBOLS` to the `strategy-api` service env

**Unchanged:**
- Every domain type, the aggregator, both adapters, `CandleManager` itself, the chart components (`FootprintChart` etc.), the guide page, tests for everything above.

---

## Task 1: `SymbolRegistry` + `parse_symbols` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/api/symbol_registry.py`
- Create: `apps/strategy-api/tests/unit/api/test_symbol_registry.py`

- [ ] **Step 1: Write the failing tests**

Create `apps/strategy-api/tests/unit/api/test_symbol_registry.py`:

```python
"""Unit tests for SymbolRegistry + parse_symbols."""

from __future__ import annotations

import asyncio

import pytest

from strategy_api.api.symbol_registry import (
    DEFAULT_SYMBOLS,
    SymbolEntry,
    SymbolRegistry,
    parse_symbols,
)


# ---------- parse_symbols ----------


def test_parse_symbols_none_returns_default() -> None:
    assert parse_symbols(None) == list(DEFAULT_SYMBOLS)


def test_parse_symbols_empty_string_returns_default() -> None:
    assert parse_symbols("") == list(DEFAULT_SYMBOLS)
    assert parse_symbols("   ") == list(DEFAULT_SYMBOLS)


def test_parse_symbols_splits_csv_and_uppercases() -> None:
    assert parse_symbols("btcusdt,ethusdt") == ["BTCUSDT", "ETHUSDT"]


def test_parse_symbols_strips_whitespace() -> None:
    assert parse_symbols(" BTCUSDT , ETHUSDT ") == ["BTCUSDT", "ETHUSDT"]


def test_parse_symbols_dedupes_preserving_order() -> None:
    assert parse_symbols("BTCUSDT,ETHUSDT,btcusdt") == ["BTCUSDT", "ETHUSDT"]


def test_parse_symbols_all_empty_tokens_raises() -> None:
    with pytest.raises(ValueError, match="no symbols"):
        parse_symbols(",,  ,,")


# ---------- SymbolRegistry ----------


class _FakeManager:
    pass


def test_registry_add_and_get() -> None:
    r = SymbolRegistry()
    mgr = _FakeManager()
    # A bare object stands in for the asyncio.Task — we only test storage here.
    entry = SymbolEntry(manager=mgr, task=None, rest=None)  # type: ignore[arg-type]
    r.add("BTCUSDT", entry=entry)
    got = r.get("BTCUSDT")
    assert got is entry


def test_registry_get_unknown_returns_none() -> None:
    r = SymbolRegistry()
    assert r.get("DOGEUSDT") is None


def test_registry_add_normalises_to_uppercase() -> None:
    r = SymbolRegistry()
    entry = SymbolEntry(manager=_FakeManager(), task=None, rest=None)  # type: ignore[arg-type]
    r.add("btcusdt", entry=entry)
    assert r.get("BTCUSDT") is entry
    assert r.get("btcusdt") is entry  # convenience: lookup is case-insensitive


def test_registry_symbols_returns_insertion_order() -> None:
    r = SymbolRegistry()
    for sym in ("BTCUSDT", "ETHUSDT", "SOLUSDT"):
        r.add(sym, entry=SymbolEntry(manager=_FakeManager(), task=None, rest=None))  # type: ignore[arg-type]
    assert r.symbols() == ["BTCUSDT", "ETHUSDT", "SOLUSDT"]


def test_registry_iter_yields_entries() -> None:
    r = SymbolRegistry()
    entries = [SymbolEntry(manager=_FakeManager(), task=None, rest=None) for _ in range(3)]  # type: ignore[arg-type]
    for sym, e in zip(("A", "B", "C"), entries, strict=True):
        r.add(sym, entry=e)
    assert list(r) == entries
```

- [ ] **Step 2: Run tests — expect ModuleNotFoundError**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2/apps/strategy-api
uv run pytest tests/unit/api/test_symbol_registry.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/api/symbol_registry.py`:

```python
"""Per-symbol CandleManager registry used by the multi-symbol lifespan.

`SymbolRegistry` owns one `SymbolEntry(manager, task, rest)` per whitelisted
symbol. Lookups are case-insensitive (symbols stored uppercase). Routes read
the registry out of `app.state.symbol_registry` and return 400 / WS-1008
when a requested symbol is absent.
"""

from __future__ import annotations

import asyncio
from collections.abc import Iterator
from dataclasses import dataclass
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from strategy_api.adapters.binance_rest import BinanceRestClient
    from strategy_api.api.deps import CandleManager


DEFAULT_SYMBOLS: tuple[str, ...] = ("BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT")


def parse_symbols(raw: str | None) -> list[str]:
    """Parse a comma-separated symbols string.

    - `None` or empty/whitespace → returns `list(DEFAULT_SYMBOLS)`.
    - Tokens are stripped, uppercased, deduplicated preserving order.
    - A non-empty input that parses to zero symbols (e.g. ",,,") raises
      ValueError rather than falling back to defaults (the operator clearly
      meant *something* and got it wrong; silent default would be surprising).
    """
    if raw is None or not raw.strip():
        return list(DEFAULT_SYMBOLS)
    seen: dict[str, None] = {}
    for token in raw.split(","):
        sym = token.strip().upper()
        if sym and sym not in seen:
            seen[sym] = None
    if not seen:
        raise ValueError("no symbols parsed from input")
    return list(seen)


@dataclass(frozen=True)
class SymbolEntry:
    """One symbol's runtime state: manager + background task + REST client."""

    manager: "CandleManager"
    task: "asyncio.Task[None] | None"
    rest: "BinanceRestClient | None"


class SymbolRegistry:
    """Map of symbol → SymbolEntry, insertion-ordered."""

    def __init__(self) -> None:
        self._by_symbol: dict[str, SymbolEntry] = {}

    def add(self, symbol: str, *, entry: SymbolEntry) -> None:
        self._by_symbol[symbol.upper()] = entry

    def get(self, symbol: str) -> SymbolEntry | None:
        return self._by_symbol.get(symbol.upper())

    def symbols(self) -> list[str]:
        return list(self._by_symbol)

    def __iter__(self) -> Iterator[SymbolEntry]:
        return iter(self._by_symbol.values())
```

- [ ] **Step 4: Run tests — expect pass**

```bash
uv run pytest tests/unit/api/test_symbol_registry.py -q
```

Expected: 11 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2
git add apps/strategy-api/src/strategy_api/api/symbol_registry.py apps/strategy-api/tests/unit/api/test_symbol_registry.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): add SymbolRegistry + parse_symbols helper"
```

---

## Task 2: Wire registry into lifespan

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/main.py`

- [ ] **Step 1: Replace `main.py` with the multi-symbol lifespan**

Overwrite `apps/strategy-api/src/strategy_api/api/main.py` with:

```python
"""FastAPI app entrypoint with per-symbol CandleManager lifespan.

Reads the EXCHANGE env var to choose a trade adapter (see build_adapter):
  - "binance" (default): BinanceTradeAdapter + BinanceRestClient (backfill)
  - "synthetic": SyntheticTradeGenerator, no backfill

Reads STRATEGY_SYMBOLS (CSV, default BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT) and
spins up one CandleManager per symbol eagerly at startup. Backfills run
concurrently via asyncio.gather.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import os
from collections.abc import AsyncIterator, Mapping
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from strategy_api.adapters.binance_rest import BinanceRestClient
from strategy_api.adapters.binance_trade_adapter import BinanceTradeAdapter
from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.api.deps import CandleManager
from strategy_api.api.routes.candles import router as candles_router
from strategy_api.api.routes.health import router as health_router
from strategy_api.api.routes.symbols import router as symbols_router
from strategy_api.api.symbol_registry import (
    SymbolEntry,
    SymbolRegistry,
    parse_symbols,
)

logger = logging.getLogger(__name__)


def build_adapter(
    env: Mapping[str, str],
    symbol: str = "BTCUSDT",
) -> tuple[object, BinanceRestClient | None]:
    """Factory used by lifespan and tests.

    Returns (trade_adapter, rest_client_or_None).
    """
    exchange = env.get("EXCHANGE", "binance").lower()
    if exchange == "binance":
        ws_url = env.get("BINANCE_WS_URL", "wss://fstream.binance.com/ws")
        rest_url = env.get("BINANCE_REST_URL", "https://fapi.binance.com")
        adapter = BinanceTradeAdapter(ws_url=ws_url, symbol=symbol)
        rest = BinanceRestClient(base_url=rest_url)
        return adapter, rest
    if exchange == "synthetic":
        return SyntheticTradeGenerator(symbol), None
    raise ValueError(f"Unknown EXCHANGE={exchange!r}; expected 'binance' or 'synthetic'")


async def _init_symbol(
    env: Mapping[str, str], symbol: str, backfill_hours: int,
) -> SymbolEntry:
    """Build adapter + manager for one symbol, run backfill, start run() task.

    Backfill failures are logged and swallowed — the live stream still starts.
    """
    adapter, rest = build_adapter(env, symbol=symbol)
    manager = CandleManager(adapter, interval_s=60.0, forming_push_interval_s=5.0)
    if rest is not None and backfill_hours > 0:
        try:
            await manager.backfill(rest=rest, symbol=symbol, hours=backfill_hours)
            logger.info("backfilled %d candles for %s", len(manager._closed), symbol)
        except Exception:  # noqa: BLE001
            logger.warning(
                "backfill failed for %s; starting with empty buffer",
                symbol, exc_info=True,
            )
    task = asyncio.create_task(manager.run(), name=f"candle-manager-{symbol}")
    return SymbolEntry(manager=manager, task=task, rest=rest)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    if "STRATEGY_SYMBOL" in os.environ and "STRATEGY_SYMBOLS" not in os.environ:
        logger.warning(
            "STRATEGY_SYMBOL is deprecated; use STRATEGY_SYMBOLS (plural) "
            "with a comma-separated whitelist. Ignoring STRATEGY_SYMBOL."
        )

    symbols = parse_symbols(os.environ.get("STRATEGY_SYMBOLS"))
    backfill_hours = int(os.environ.get("BINANCE_BACKFILL_HOURS", "1"))

    # Build every entry concurrently — parallel backfills finish ~4× faster.
    entries = await asyncio.gather(
        *(_init_symbol(os.environ, sym, backfill_hours) for sym in symbols)
    )
    registry = SymbolRegistry()
    for sym, entry in zip(symbols, entries, strict=True):
        registry.add(sym, entry=entry)

    app.state.symbol_registry = registry
    # Legacy attribute for any caller that still reads candle_manager — points
    # at the first symbol's manager. Removed once all call sites migrate.
    app.state.candle_manager = entries[0].manager

    try:
        yield
    finally:
        for entry in registry:
            if entry.task is not None:
                entry.task.cancel()
        for entry in registry:
            if entry.task is not None:
                with contextlib.suppress(asyncio.CancelledError):
                    await entry.task
            if entry.rest is not None:
                await entry.rest.aclose()


app = FastAPI(title="strategy-api", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3010"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(health_router)
app.include_router(candles_router)
app.include_router(symbols_router)
```

- [ ] **Step 2: Verify the app still imports (don't run yet — routes symbols_router doesn't exist)**

This task intentionally breaks the build until Task 3 adds the symbols router. That's fine because tests in this task don't exercise the app — they only test the pure helper module from Task 1.

```bash
uv run pytest tests/unit/api/test_symbol_registry.py -q
```

Expected: 11 passed. (Other tests may fail due to the missing symbols_router import — ignore them until Task 3.)

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2
git add apps/strategy-api/src/strategy_api/api/main.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): lifespan builds one CandleManager per STRATEGY_SYMBOLS entry"
```

---

## Task 3: `GET /api/symbols` route (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/api/routes/symbols.py`
- Create: `apps/strategy-api/tests/unit/api/test_symbols_route.py`

- [ ] **Step 1: Write the failing test**

Create `apps/strategy-api/tests/unit/api/test_symbols_route.py`:

```python
"""Integration test for GET /api/symbols."""

from __future__ import annotations

import os

from fastapi.testclient import TestClient

from strategy_api.api.main import app


def test_get_symbols_returns_whitelist(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    # Avoid any backfill paths even if someone flips the env.
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/symbols")
        assert resp.status_code == 200
        assert resp.json() == ["BTCUSDT", "ETHUSDT"]


def test_get_symbols_default_whitelist(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.delenv("STRATEGY_SYMBOLS", raising=False)
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/symbols")
        assert resp.status_code == 200
        assert resp.json() == ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"]
```

- [ ] **Step 2: Run — expect failure**

```bash
uv run pytest tests/unit/api/test_symbols_route.py -q
```

Expected: ImportError for `strategy_api.api.routes.symbols` (referenced from `main.py` in Task 2).

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/api/routes/symbols.py`:

```python
"""GET /api/symbols — expose the configured whitelist to the frontend."""

from __future__ import annotations

from fastapi import APIRouter, Request

router = APIRouter()


@router.get("/api/symbols")
async def list_symbols(request: Request) -> list[str]:
    registry = request.app.state.symbol_registry
    return registry.symbols()
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/api/test_symbols_route.py -q
```

Expected: 2 passed.

- [ ] **Step 5: Full suite — no regressions from lifespan changes**

```bash
uv run pytest -q
```

Expected: tests that exercise `/api/candles` via a TestClient may fail because they still use `app.state.candle_manager` with an expectation of the old single-manager behavior. The lifespan sets `candle_manager` to `entries[0].manager` for backward compat — existing tests should still pass. If any fail, note them; Task 4 fixes the routes and re-runs everything.

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2
git add apps/strategy-api/src/strategy_api/api/routes/symbols.py apps/strategy-api/tests/unit/api/test_symbols_route.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): add GET /api/symbols route"
```

---

## Task 4: Candles route does registry lookup (TDD)

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/routes/candles.py`
- Create: `apps/strategy-api/tests/unit/api/test_candles_route_multi_symbol.py`

- [ ] **Step 1: Write the failing tests**

Create `apps/strategy-api/tests/unit/api/test_candles_route_multi_symbol.py`:

```python
"""Multi-symbol lookup tests for the candles route."""

from __future__ import annotations

from fastapi.testclient import TestClient

from strategy_api.api.main import app


def test_get_candles_unknown_symbol_returns_400(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/candles?symbol=DOGEUSDT&limit=5")
        assert resp.status_code == 400
        assert "DOGEUSDT" in resp.text or "not configured" in resp.text


def test_get_candles_known_symbol_returns_200(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/candles?symbol=ETHUSDT&limit=5")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)


def test_ws_unknown_symbol_closes(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    from starlette.websockets import WebSocketDisconnect

    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        with pytest.raises(WebSocketDisconnect):  # type: ignore[name-defined]
            with client.websocket_connect("/ws/candles/DOGEUSDT"):
                pass
```

The file also needs `import pytest` at the top:

```python
import pytest  # add this to the imports at the top of the file
```

So the final imports block is:

```python
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from strategy_api.api.main import app
```

And adjust the WS test to use the top-level import:

```python
def test_ws_unknown_symbol_closes(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/ws/candles/DOGEUSDT"):
                pass
```

Final test file in full:

```python
"""Multi-symbol lookup tests for the candles route."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from strategy_api.api.main import app


def test_get_candles_unknown_symbol_returns_400(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/candles?symbol=DOGEUSDT&limit=5")
        assert resp.status_code == 400
        assert "DOGEUSDT" in resp.text or "not configured" in resp.text


def test_get_candles_known_symbol_returns_200(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT,ETHUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        resp = client.get("/api/candles?symbol=ETHUSDT&limit=5")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)


def test_ws_unknown_symbol_closes(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setenv("EXCHANGE", "synthetic")
    monkeypatch.setenv("STRATEGY_SYMBOLS", "BTCUSDT")
    monkeypatch.setenv("BINANCE_BACKFILL_HOURS", "0")
    with TestClient(app) as client:
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/ws/candles/DOGEUSDT"):
                pass
```

- [ ] **Step 2: Run — expect failures**

```bash
uv run pytest tests/unit/api/test_candles_route_multi_symbol.py -q
```

Expected: 400-unknown test passes (legacy route uses `candle_manager` regardless of symbol and still returns 200 incorrectly, OR returns 200 always). WS-unknown test fails (legacy accepts any symbol). At least one fails.

- [ ] **Step 3: Rewrite candles.py to use the registry**

Replace `apps/strategy-api/src/strategy_api/api/routes/candles.py` with:

```python
"""REST + WebSocket routes for footprint candles.

Each request specifies a symbol; we look up the corresponding CandleManager
from app.state.symbol_registry. Unknown symbols return 400 (REST) or
1008 (WS).
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect, status

from strategy_api.api.routes.schemas import FPCandleOut

router = APIRouter()


@router.get("/api/candles", response_model=list[FPCandleOut])
async def get_candles(
    request: Request,
    symbol: str = "BTCUSDT",
    interval: str = "1m",
    limit: int = 200,
) -> list[FPCandleOut]:
    if interval != "1m":
        raise HTTPException(
            status_code=400,
            detail=f"Interval {interval!r} not supported in Phase 4a (only '1m').",
        )
    if limit > 500:
        raise HTTPException(status_code=400, detail="limit max is 500")
    if limit < 1:
        raise HTTPException(status_code=400, detail="limit must be >= 1")
    registry = request.app.state.symbol_registry
    entry = registry.get(symbol)
    if entry is None:
        raise HTTPException(
            status_code=400,
            detail=f"symbol {symbol!r} not configured; see GET /api/symbols",
        )
    candles = entry.manager.get_closed_candles(limit)
    return [FPCandleOut.from_domain(c) for c in candles]


@router.websocket("/ws/candles/{symbol}")
async def ws_candles(websocket: WebSocket, symbol: str, interval: str = "1m") -> None:
    if interval != "1m":
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="unsupported interval")
        return
    registry = websocket.app.state.symbol_registry
    entry = registry.get(symbol)
    if entry is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="unsupported symbol")
        return
    await entry.manager.connect(websocket)
    try:
        while True:
            # Keep connection alive — ignore any client messages for now.
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        await entry.manager.disconnect(websocket)
```

- [ ] **Step 4: Run — expect all pass**

```bash
uv run pytest tests/unit/api/test_candles_route_multi_symbol.py -q
```

Expected: 3 passed.

- [ ] **Step 5: Full suite — no regressions**

```bash
uv run pytest -q
```

Expected: ~119 passed (109 baseline + 10 new: 11 registry + 2 symbols route + 3 multi-symbol candles, minus overlap).

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2
git add apps/strategy-api/src/strategy_api/api/routes/candles.py apps/strategy-api/tests/unit/api/test_candles_route_multi_symbol.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): candles routes look up manager via SymbolRegistry"
```

---

## Task 5: Remove `candle_manager` legacy state attribute

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/main.py`

- [ ] **Step 1: Remove the legacy line from lifespan**

Edit `apps/strategy-api/src/strategy_api/api/main.py` — delete these two lines from the `lifespan` function:

```python
    # Legacy attribute for any caller that still reads candle_manager — points
    # at the first symbol's manager. Removed once all call sites migrate.
    app.state.candle_manager = entries[0].manager
```

- [ ] **Step 2: Run the suite**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2/apps/strategy-api
uv run pytest -q
```

Expected: all tests pass. If any test accesses `request.app.state.candle_manager` directly, fix it to use `symbol_registry.get(symbol).manager` and add the symbol fixture it needs.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2
git add apps/strategy-api/src/strategy_api/api/main.py
git -c commit.gpgsign=false commit -m "chore(strategy-api): remove legacy app.state.candle_manager"
```

---

## Task 6: Update `.env.example` + docker-compose

**Files:**
- Modify: `apps/strategy-api/.env.example`
- Modify: `apps/folio/docker-compose.yml`

- [ ] **Step 1: Update `.env.example`**

Replace the contents of `apps/strategy-api/.env.example` with:

```
# Trade adapter selection
# - binance (default): connect to Binance USD-M futures aggTrade stream
# - synthetic:         use SyntheticTradeGenerator (offline dev / tests)
EXCHANGE=binance

# Binance endpoints — override for testnet
BINANCE_WS_URL=wss://fstream.binance.com/ws
BINANCE_REST_URL=https://fapi.binance.com

# How many hours of history to backfill per symbol at startup. Set 0 to disable.
BINANCE_BACKFILL_HOURS=1

# Comma-separated whitelist of symbols (case-insensitive).
# Each gets its own CandleManager + Binance WS/REST at startup.
STRATEGY_SYMBOLS=BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT
```

Note: `STRATEGY_SYMBOL` (singular) from Phase 4b-1 is removed. The deprecation warning in `main.py` will log once if the old variable is still set.

- [ ] **Step 2: Update `docker-compose.yml`**

In `apps/folio/docker-compose.yml`, under the `strategy-api` service's `environment:` block, add:

```yaml
      EXCHANGE: "binance"
      STRATEGY_SYMBOLS: "BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT"
      BINANCE_BACKFILL_HOURS: "1"
```

The full `environment` block becomes:

```yaml
    environment:
      PYTHONUNBUFFERED: "1"
      EXCHANGE: "binance"
      STRATEGY_SYMBOLS: "BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT"
      BINANCE_BACKFILL_HOURS: "1"
```

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2
git add apps/strategy-api/.env.example apps/folio/docker-compose.yml
git -c commit.gpgsign=false commit -m "chore(strategy-api): env + docker-compose document STRATEGY_SYMBOLS whitelist"
```

---

## Task 7: `SymbolPicker` React component (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/SymbolPicker.tsx`
- Create: `apps/folio/tests/strategy/SymbolPicker.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `apps/folio/tests/strategy/SymbolPicker.test.tsx`:

```tsx
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent } from '@testing-library/react'

import { SymbolPicker } from '@/components/strategy/SymbolPicker'

describe('SymbolPicker', () => {
  it('renders an option for each symbol', () => {
    const { container } = render(
      <SymbolPicker symbols={['BTCUSDT', 'ETHUSDT', 'SOLUSDT']} current="BTCUSDT" onChange={() => {}} />,
    )
    const opts = Array.from(container.querySelectorAll('option')).map((o) => o.value)
    expect(opts).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT'])
  })

  it('marks the current symbol as selected', () => {
    const { container } = render(
      <SymbolPicker symbols={['BTCUSDT', 'ETHUSDT']} current="ETHUSDT" onChange={() => {}} />,
    )
    const select = container.querySelector('select')!
    expect((select as HTMLSelectElement).value).toBe('ETHUSDT')
  })

  it('calls onChange with the new symbol when selection changes', () => {
    const onChange = vi.fn()
    const { container } = render(
      <SymbolPicker symbols={['BTCUSDT', 'ETHUSDT']} current="BTCUSDT" onChange={onChange} />,
    )
    const select = container.querySelector('select')!
    fireEvent.change(select, { target: { value: 'ETHUSDT' } })
    expect(onChange).toHaveBeenCalledWith('ETHUSDT')
  })
})
```

- [ ] **Step 2: Run — expect failure**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2/apps/folio
pnpm test -- tests/strategy/SymbolPicker.test.tsx
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/SymbolPicker.tsx`:

```tsx
'use client'

export interface SymbolPickerProps {
  symbols: string[]
  current: string
  onChange: (symbol: string) => void
}

export function SymbolPicker({ symbols, current, onChange }: SymbolPickerProps) {
  return (
    <select
      value={current}
      onChange={(e) => onChange(e.target.value)}
      style={{
        border: 'none',
        borderRadius: 4,
        padding: '4px 10px',
        cursor: 'pointer',
        fontSize: 12,
        fontWeight: 600,
        background: 'var(--accent, #26a69a)',
        color: '#fff',
        appearance: 'none',
        WebkitAppearance: 'none',
        MozAppearance: 'none',
      }}
    >
      {symbols.map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
    </select>
  )
}
```

- [ ] **Step 4: Run — expect pass**

```bash
pnpm test -- tests/strategy/SymbolPicker.test.tsx
```

Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2
git add apps/folio/src/components/strategy/SymbolPicker.tsx apps/folio/tests/strategy/SymbolPicker.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): add SymbolPicker React component"
```

---

## Task 8: Wire picker into chart page

**Files:**
- Modify: `apps/folio/src/app/strategy/[symbol]/page.tsx`

- [ ] **Step 1: Add picker state + fetch + render**

In `apps/folio/src/app/strategy/[symbol]/page.tsx`, first add the import near the other strategy component imports:

```typescript
import { SymbolPicker } from '@/components/strategy/SymbolPicker'
```

Add the `useRouter` import from Next.js:

```typescript
import { useParams, useRouter } from 'next/navigation'
```

Inside the `StrategySymbolPage` component, just after `const groupId = ...`, add:

```typescript
  const router = useRouter()
  const [availableSymbols, setAvailableSymbols] = useState<string[] | null>(null)

  // Fetch the whitelisted symbols once on mount.
  useEffect(() => {
    let cancelled = false
    fetch('/api/strategy/api/symbols')
      .then((r) => (r.ok ? r.json() : []))
      .then((list: string[]) => {
        if (!cancelled) setAvailableSymbols(list)
      })
      .catch(() => {
        if (!cancelled) setAvailableSymbols([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const symbolNotSupported =
    availableSymbols !== null &&
    availableSymbols.length > 0 &&
    !availableSymbols.includes(symbol)
```

Before the existing chart rendering block (around the `return` statement), add a guard:

```tsx
  if (symbolNotSupported) {
    return (
      <section style={{ maxWidth: 720, margin: '60px auto', padding: '0 24px', textAlign: 'center' }}>
        <div
          style={{
            fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.12em',
            color: 'var(--text-muted)', marginBottom: 10,
          }}
        >
          Strategy · Order Flow
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 300, margin: 0 }}>
          Symbol <code>{symbol}</code> is not supported
        </h1>
        <p style={{ marginTop: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          This server runs with a fixed whitelist. Available symbols:{' '}
          {availableSymbols!.join(', ')}.
        </p>
        <Link
          href="/strategy"
          style={{
            display: 'inline-block', marginTop: 18, padding: '8px 16px',
            border: '1px solid var(--positive)', borderRadius: 4, fontSize: 13,
            color: 'var(--positive)', textDecoration: 'none',
          }}
        >
          ← Back to strategy
        </Link>
      </section>
    )
  }
```

Find the header's controls `<div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>` (it contains the Bid×Ask/Volume toggle and interval pills). Insert the picker as the **first** child of that flex row (before the mode-toggle group):

```tsx
          {availableSymbols && availableSymbols.length > 0 && (
            <SymbolPicker
              symbols={availableSymbols}
              current={symbol}
              onChange={(s) => router.push(`/strategy/${s}`)}
            />
          )}
```

- [ ] **Step 2: Verify dev build still compiles**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2/apps/folio
pnpm build 2>&1 | tail -20
```

Expected: no TypeScript errors in the strategy page or its imports. (Pre-existing errors in unrelated files like `scan/route.ts` may still surface — those are not regressions.)

- [ ] **Step 3: Run the full vitest suite**

```bash
pnpm test
```

Expected: all tests green (prior 61 + 3 new from Task 7 = 64).

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2
git add apps/folio/src/app/strategy/[symbol]/page.tsx
git -c commit.gpgsign=false commit -m "feat(folio): symbol picker on the strategy chart page"
```

---

## Task 9: Symbol chips on the strategy index

**Files:**
- Modify: `apps/folio/src/app/strategy/page.tsx`

- [ ] **Step 1: Convert the page to fetch symbols server-side**

Replace `apps/folio/src/app/strategy/page.tsx` with:

```tsx
import Link from 'next/link'

interface Strategy {
  id: string
  title: string
  tagline: string
  description: string
  guideHref: string
  status: 'live' | 'soon'
  bullets: string[]
}

const STRATEGIES: Strategy[] = [
  {
    id: 'order-flow',
    title: 'Order Flow',
    tagline: 'Footprint, volume profile, delta divergence.',
    description:
      'See every trade at every price: who pressed the bid, who lifted the ask, where volume clustered, and when cumulative delta diverged from price.',
    guideHref: '/strategy/order-flow',
    status: 'live',
    bullets: [
      'Bid×Ask cells with HVN outlines and stacked-imbalance highlights',
      'Volume profile aggregated across the visible window',
      'Per-candle delta + total volume under every candle',
      'Cumulative-delta line + price/delta divergence overlay',
    ],
  },
]

const FALLBACK_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']

async function fetchSymbols(): Promise<string[]> {
  const base = process.env.STRATEGY_API_URL ?? 'http://localhost:8001'
  try {
    const r = await fetch(`${base}/api/symbols`, { cache: 'no-store' })
    if (!r.ok) return FALLBACK_SYMBOLS
    return (await r.json()) as string[]
  } catch {
    return FALLBACK_SYMBOLS
  }
}

export default async function StrategyHomePage() {
  const symbols = await fetchSymbols()

  return (
    <section style={{ maxWidth: 960, margin: '0 auto', padding: '16px 24px 48px', color: 'var(--text)' }}>
      <header style={{ padding: '24px 0 28px' }}>
        <div
          style={{
            fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em',
            color: 'var(--text-muted)', fontWeight: 500, marginBottom: 8,
          }}
        >
          Strategy
        </div>
        <h1 style={{ fontSize: 30, fontWeight: 300, letterSpacing: '-0.02em', margin: 0 }}>
          Order-flow analytics
        </h1>
        <p style={{ fontSize: 14, color: 'var(--text-subtle)', marginTop: 10, maxWidth: 620, lineHeight: 1.6 }}>
          Each strategy has a live chart you trade from and a guide that tells you what to look
          for, how it makes money, and how it loses.
        </p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 14 }}>
        {STRATEGIES.map((s) => (
          <article
            key={s.id}
            className="ofx-card"
            style={{
              background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 6,
              padding: '22px 24px',
            }}
          >
            <header
              style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                gap: 16, marginBottom: 4,
              }}
            >
              <div>
                <h2 style={{ fontSize: 19, fontWeight: 500, margin: 0, letterSpacing: '-0.01em' }}>
                  {s.title}
                </h2>
                <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2, fontStyle: 'italic' }}>
                  {s.tagline}
                </p>
              </div>
              <span
                aria-label={`Status: ${s.status}`}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em',
                  fontWeight: 600,
                  color: s.status === 'live' ? 'var(--positive)' : 'var(--text-muted)',
                  padding: '4px 8px', borderRadius: 3,
                  background:
                    s.status === 'live'
                      ? 'color-mix(in srgb, var(--positive) 14%, var(--card))'
                      : 'color-mix(in srgb, var(--text-muted) 10%, var(--card))',
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 6, height: 6, borderRadius: '50%',
                    background: s.status === 'live' ? 'var(--positive)' : 'var(--text-muted)',
                  }}
                />
                {s.status}
              </span>
            </header>
            <p style={{ fontSize: 14, color: 'var(--text)', marginTop: 12, lineHeight: 1.65 }}>
              {s.description}
            </p>
            <ul
              style={{
                fontSize: 13, color: 'var(--text-subtle)', marginTop: 14,
                paddingLeft: 20, lineHeight: 1.8,
              }}
            >
              {s.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>

            {s.id === 'order-flow' && (
              <div
                style={{
                  display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16,
                }}
              >
                {symbols.map((sym) => (
                  <Link
                    key={sym}
                    href={`/strategy/${sym}`}
                    style={{
                      padding: '6px 12px', borderRadius: 4, fontSize: 12, fontWeight: 500,
                      background: 'var(--positive)', color: 'var(--bg)', textDecoration: 'none',
                    }}
                  >
                    {sym}
                  </Link>
                ))}
                <Link
                  href={s.guideHref}
                  className="ofx-btn ofx-btn--muted"
                  style={{
                    padding: '6px 12px', borderRadius: 4, fontSize: 12, fontWeight: 500,
                    textDecoration: 'none',
                  }}
                >
                  Read guide
                </Link>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
```

- [ ] **Step 2: Run full vitest suite again**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2/apps/folio
pnpm test
```

Expected: all tests green (64).

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2
git add apps/folio/src/app/strategy/page.tsx
git -c commit.gpgsign=false commit -m "feat(folio): render one chip per whitelisted symbol on strategy index"
```

---

## Task 10: Manual Definition-of-Done verification

**Files:**
- None modified.

- [ ] **Step 1: Verify all tests pass**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2/apps/strategy-api
uv run pytest -q
```

Expected: ~119 passed (109 baseline + 11 registry + 2 symbols route + 3 multi-symbol candles − overlap).

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2/apps/folio
pnpm test
```

Expected: 64 passed (61 baseline + 3 SymbolPicker).

- [ ] **Step 2: Lint sweep**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2/apps/strategy-api
uv run ruff check src/strategy_api/api/symbol_registry.py src/strategy_api/api/routes/symbols.py tests/unit/api/test_symbol_registry.py tests/unit/api/test_symbols_route.py tests/unit/api/test_candles_route_multi_symbol.py
uv run mypy src/strategy_api/domain src/strategy_api/application src/strategy_api/ports
```

Expected: no errors. If any surface, fix inline.

- [ ] **Step 3: Start service and verify multi-symbol flow**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2/apps/strategy-api
EXCHANGE=binance STRATEGY_SYMBOLS=BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT uv run uvicorn strategy_api.api.main:app --host 127.0.0.1 --port 8002 --log-level info &
SERVER_PID=$!
# Wait for all backfills
until curl -s http://127.0.0.1:8002/api/symbols | grep -q "BNBUSDT"; do sleep 2; done
curl -s http://127.0.0.1:8002/api/symbols
echo ""
curl -s "http://127.0.0.1:8002/api/candles?symbol=ETHUSDT&limit=3" | python3 -c "
import json, sys
data = json.load(sys.stdin)
print(f'ETH candles: {len(data)}')
if data:
    print(f'  close={data[-1][\"close\"]}')
"
curl -s "http://127.0.0.1:8002/api/candles?symbol=DOGEUSDT&limit=3" -w "\nstatus: %{http_code}\n"
kill $SERVER_PID
wait
```

Expected:
- `/api/symbols` returns `["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT"]`
- ETHUSDT candles return with real ETH close prices (~$3,000 range today)
- DOGEUSDT returns 400

- [ ] **Step 4: Start folio + navigate**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2/apps/folio
pnpm dev &
DEV_PID=$!
sleep 5
curl -s -o /dev/null -w "/strategy: %{http_code}\n" http://127.0.0.1:3001/strategy
curl -s -o /dev/null -w "/strategy/ETHUSDT: %{http_code}\n" http://127.0.0.1:3001/strategy/ETHUSDT
kill $DEV_PID
wait
```

Expected: both return 307 (auth redirect to `/login`).

- [ ] **Step 5: Interactive browser checks (manual)**

Log in, navigate:
1. `/strategy` — see 4 symbol chips on the Order Flow card
2. Click ETHUSDT → chart populates with ETH prices
3. In the chart page, picker shows 4 symbols; select SOLUSDT → URL updates, chart reflects SOL prices
4. Visit `/strategy/DOGEUSDT` → "symbol not supported" page with list of supported symbols

- [ ] **Step 6: Final close-out commit (only if any lint or manual-check fixes landed)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b-2
git status
# If anything was fixed:
git add -u apps/
git -c commit.gpgsign=false commit -m "chore(strategy): lint / manual-check cleanup after Phase 4b-2"
```

---

## Done Criteria

- [ ] `uv run pytest -q` all green (~119 tests)
- [ ] `pnpm test` all green (64 tests)
- [ ] `ruff check` + `mypy` clean on new files
- [ ] 4 symbols backfill in parallel within ~30s of service start
- [ ] `GET /api/symbols` returns the whitelist
- [ ] Chart page picker switches symbols cleanly; URL updates; WS reconnects per-symbol
- [ ] Unknown symbol → 400 (REST) / 1008 (WS) / "not supported" page
- [ ] Legacy `STRATEGY_SYMBOL` env produces a one-line deprecation warning
