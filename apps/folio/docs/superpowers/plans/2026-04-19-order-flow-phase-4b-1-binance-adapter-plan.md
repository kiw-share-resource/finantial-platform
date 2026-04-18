# Order Flow Phase 4b-1 — Binance Adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Swap `SyntheticTradeGenerator` for a real Binance USD-M futures `@aggTrade` adapter with REST backfill, switchable via `EXCHANGE` env var. No changes to the `ExchangeAdapter` port, `candle_aggregator`, or frontend.

**Architecture:** Two new adapter modules (`binance_rest.py`, `binance_trade_adapter.py`) implementing the same `_TradeSource` protocol the existing synthetic generator satisfies. A new `CandleManager.backfill(rest, symbol, hours)` method hydrates the closed-candle buffer from REST history at startup. FastAPI lifespan reads `EXCHANGE` env var to pick the adapter and optionally run backfill before starting the live consume loop.

**Tech Stack:** Python 3.12, `httpx>=0.28` (REST), `websockets>=12` (WS), `respx>=0.21` (dev, REST mocking), FastAPI lifespan, existing `CandleManager` / `aggregate()` from Phase 4a.

**Spec:** `apps/folio/docs/superpowers/specs/2026-04-19-order-flow-phase-4b-1-binance-adapter-design.md`

---

## File Structure

**Created:**
- `apps/strategy-api/src/strategy_api/adapters/binance_rest.py` — `BinanceRestClient` for `/fapi/v1/aggTrades`
- `apps/strategy-api/src/strategy_api/adapters/binance_trade_adapter.py` — `BinanceTradeAdapter` implementing `ExchangeAdapter.trade_stream`
- `apps/strategy-api/tests/unit/adapters/test_binance_rest.py`
- `apps/strategy-api/tests/unit/adapters/test_binance_trade_adapter.py`
- `apps/strategy-api/tests/unit/adapters/test_binance_trade_adapter_reconnect.py`
- `apps/strategy-api/tests/unit/api/test_candle_manager_backfill.py`
- `apps/strategy-api/tests/unit/api/test_lifespan_adapter_selection.py`
- `apps/strategy-api/tests/fixtures/binance_agg_trades.json` — 20 recorded aggTrade messages
- `apps/strategy-api/tests/fixtures/__init__.py`
- `apps/strategy-api/.env.example`

**Modified:**
- `apps/strategy-api/pyproject.toml` — promote `httpx` to runtime, add `websockets`, add `respx` dev
- `apps/strategy-api/src/strategy_api/api/deps.py` — add `CandleManager.backfill(rest, symbol, hours)`
- `apps/strategy-api/src/strategy_api/api/main.py` — env-var adapter selection, call backfill before `run()`

**Unchanged:**
- `ports/exchange.py`
- `adapters/synthetic_trade_generator.py`
- `application/candle_aggregator.py`
- All domain types and existing tests
- Frontend entirely

---

## Task 1: Dependencies

**Files:**
- Modify: `apps/strategy-api/pyproject.toml`

- [ ] **Step 1: Promote `httpx` from dev to runtime and add `websockets` + `respx`**

Replace the `dependencies` and `[dependency-groups].dev` blocks in `apps/strategy-api/pyproject.toml`:

```toml
dependencies = [
    "fastapi>=0.115",
    "httpx>=0.28",
    "pydantic>=2.9",
    "pydantic-settings>=2.6",
    "sortedcontainers>=2.4.0",
    "uvicorn[standard]>=0.32",
    "websockets>=12",
]

[dependency-groups]
dev = [
    "pytest>=8.3.0",
    "pytest-asyncio>=0.24.0",
    "pytest-cov>=6.0.0",
    "hypothesis>=6.115.0",
    "ruff>=0.7.0",
    "mypy>=1.13.0",
    "respx>=0.21",
]
```

- [ ] **Step 2: Lock the new dependencies**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b/apps/strategy-api
uv lock
uv sync
```

Expected: `uv.lock` updates; `websockets` and `respx` appear in the resolution output.

- [ ] **Step 3: Verify existing tests still pass**

```bash
uv run pytest -q
```

Expected: 82 passed.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b
git add apps/strategy-api/pyproject.toml apps/strategy-api/uv.lock
git -c commit.gpgsign=false commit -m "chore(strategy-api): add websockets + respx, promote httpx to runtime"
```

---

## Task 2: Test fixtures — recorded aggTrade messages

**Files:**
- Create: `apps/strategy-api/tests/fixtures/__init__.py`
- Create: `apps/strategy-api/tests/fixtures/binance_agg_trades.json`

- [ ] **Step 1: Create fixtures package init**

Create empty `apps/strategy-api/tests/fixtures/__init__.py`:

```python
"""Test fixtures for strategy-api unit tests."""
```

- [ ] **Step 2: Record 20 sample aggTrade messages**

Create `apps/strategy-api/tests/fixtures/binance_agg_trades.json` with this exact content:

```json
[
  {"e":"aggTrade","E":1713456000000,"T":1713456000100,"s":"BTCUSDT","a":1000001,"p":"65000.00","q":"0.010","f":10001,"l":10001,"m":false},
  {"e":"aggTrade","E":1713456000200,"T":1713456000250,"s":"BTCUSDT","a":1000002,"p":"65001.50","q":"0.025","f":10002,"l":10002,"m":true},
  {"e":"aggTrade","E":1713456000400,"T":1713456000400,"s":"BTCUSDT","a":1000003,"p":"65002.00","q":"0.150","f":10003,"l":10005,"m":false},
  {"e":"aggTrade","E":1713456000550,"T":1713456000550,"s":"BTCUSDT","a":1000004,"p":"65001.00","q":"0.030","f":10006,"l":10006,"m":true},
  {"e":"aggTrade","E":1713456000700,"T":1713456000700,"s":"BTCUSDT","a":1000005,"p":"65003.50","q":"0.080","f":10007,"l":10008,"m":false},
  {"e":"aggTrade","E":1713456000900,"T":1713456000900,"s":"BTCUSDT","a":1000006,"p":"65002.50","q":"0.040","f":10009,"l":10009,"m":true},
  {"e":"aggTrade","E":1713456001100,"T":1713456001100,"s":"BTCUSDT","a":1000007,"p":"65004.00","q":"0.120","f":10010,"l":10012,"m":false},
  {"e":"aggTrade","E":1713456001300,"T":1713456001300,"s":"BTCUSDT","a":1000008,"p":"65003.00","q":"0.060","f":10013,"l":10013,"m":true},
  {"e":"aggTrade","E":1713456001500,"T":1713456001500,"s":"BTCUSDT","a":1000009,"p":"65005.50","q":"0.200","f":10014,"l":10018,"m":false},
  {"e":"aggTrade","E":1713456001700,"T":1713456001700,"s":"BTCUSDT","a":1000010,"p":"65004.50","q":"0.090","f":10019,"l":10019,"m":true},
  {"e":"aggTrade","E":1713456059900,"T":1713456059900,"s":"BTCUSDT","a":1000011,"p":"65010.00","q":"0.050","f":10020,"l":10020,"m":false},
  {"e":"aggTrade","E":1713456060100,"T":1713456060100,"s":"BTCUSDT","a":1000012,"p":"65011.00","q":"0.070","f":10021,"l":10021,"m":true},
  {"e":"aggTrade","E":1713456060300,"T":1713456060300,"s":"BTCUSDT","a":1000013,"p":"65012.00","q":"0.100","f":10022,"l":10024,"m":false},
  {"e":"aggTrade","E":1713456060500,"T":1713456060500,"s":"BTCUSDT","a":1000014,"p":"65011.50","q":"0.035","f":10025,"l":10025,"m":true},
  {"e":"aggTrade","E":1713456060700,"T":1713456060700,"s":"BTCUSDT","a":1000015,"p":"65013.00","q":"0.180","f":10026,"l":10029,"m":false},
  {"e":"aggTrade","E":1713456060900,"T":1713456060900,"s":"BTCUSDT","a":1000016,"p":"65012.50","q":"0.045","f":10030,"l":10030,"m":true},
  {"e":"aggTrade","E":1713456061100,"T":1713456061100,"s":"BTCUSDT","a":1000017,"p":"65014.00","q":"0.140","f":10031,"l":10033,"m":false},
  {"e":"aggTrade","E":1713456061300,"T":1713456061300,"s":"BTCUSDT","a":1000018,"p":"65013.50","q":"0.055","f":10034,"l":10034,"m":true},
  {"e":"aggTrade","E":1713456061500,"T":1713456061500,"s":"BTCUSDT","a":1000019,"p":"65015.00","q":"0.225","f":10035,"l":10038,"m":false},
  {"e":"aggTrade","E":1713456061700,"T":1713456061700,"s":"BTCUSDT","a":1000020,"p":"65014.50","q":"0.085","f":10039,"l":10039,"m":true}
]
```

Notes: 20 aggTrades spanning two 1-minute UTC windows (`1713456000xxx` is the first minute, `1713456060xxx` is the second). Used by tests in Tasks 4, 5, 7, and 8.

- [ ] **Step 3: Commit**

```bash
git add apps/strategy-api/tests/fixtures/
git -c commit.gpgsign=false commit -m "test(strategy-api): add Binance aggTrade fixture (20 messages, 2 minutes)"
```

---

## Task 3: `BinanceRestClient` — single-page GET

**Files:**
- Create: `apps/strategy-api/src/strategy_api/adapters/binance_rest.py`
- Create: `apps/strategy-api/tests/unit/adapters/test_binance_rest.py`

- [ ] **Step 1: Write the failing test**

Create `apps/strategy-api/tests/unit/adapters/test_binance_rest.py`:

```python
"""Unit tests for BinanceRestClient — single-page path."""

from __future__ import annotations

import httpx
import pytest
import respx

from strategy_api.adapters.binance_rest import BinanceRestClient


@pytest.mark.asyncio
async def test_single_page_returns_all_trades() -> None:
    """One response with fewer than 1000 trades should return verbatim."""
    base = "https://fapi.binance.com"
    payload = [
        {"a": 1, "p": "65000.00", "q": "0.1", "T": 1713456000100, "m": False},
        {"a": 2, "p": "65001.00", "q": "0.2", "T": 1713456000200, "m": True},
    ]
    async with respx.mock(base_url=base) as mock:
        mock.get("/fapi/v1/aggTrades").mock(return_value=httpx.Response(200, json=payload))
        client = BinanceRestClient(base_url=base)
        result = await client.get_agg_trades("BTCUSDT", start_ms=0, end_ms=99999999999999)
        assert result == payload
    await client.aclose()
```

- [ ] **Step 2: Run the test — expect failure**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b/apps/strategy-api
uv run pytest tests/unit/adapters/test_binance_rest.py -q
```

Expected: ImportError / ModuleNotFoundError for `strategy_api.adapters.binance_rest`.

- [ ] **Step 3: Implement the minimal client**

Create `apps/strategy-api/src/strategy_api/adapters/binance_rest.py`:

```python
"""REST client for Binance USD-M futures `/fapi/v1/aggTrades` endpoint.

Used by `CandleManager.backfill` at service startup to hydrate the in-memory
closed-candle buffer with the most recent N hours of aggregated trades.
Pagination and retry logic is added in later tasks.
"""

from __future__ import annotations

import logging
from typing import Any

import httpx

logger = logging.getLogger(__name__)

PAGE_LIMIT = 1000  # Binance max


class BinanceRestClient:
    def __init__(
        self,
        base_url: str = "https://fapi.binance.com",
        timeout_s: float = 10.0,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._client = httpx.AsyncClient(base_url=self._base_url, timeout=timeout_s)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def get_agg_trades(
        self,
        symbol: str,
        start_ms: int,
        end_ms: int,
    ) -> list[dict[str, Any]]:
        """Fetch aggregated trades from Binance in the window [start_ms, end_ms].

        Returns the raw dicts from Binance, ordered oldest → newest.
        Single-page only in this version; pagination added in Task 4.
        """
        params = {
            "symbol": symbol,
            "startTime": start_ms,
            "endTime": end_ms,
            "limit": PAGE_LIMIT,
        }
        resp = await self._client.get("/fapi/v1/aggTrades", params=params)
        resp.raise_for_status()
        data: list[dict[str, Any]] = resp.json()
        return data
```

- [ ] **Step 4: Run test — expect pass**

```bash
uv run pytest tests/unit/adapters/test_binance_rest.py -q
```

Expected: 1 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b
git add apps/strategy-api/src/strategy_api/adapters/binance_rest.py apps/strategy-api/tests/unit/adapters/test_binance_rest.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): add BinanceRestClient single-page aggTrades fetch"
```

---

## Task 4: `BinanceRestClient` — pagination

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/adapters/binance_rest.py`
- Modify: `apps/strategy-api/tests/unit/adapters/test_binance_rest.py`

- [ ] **Step 1: Write the pagination tests**

Append to `apps/strategy-api/tests/unit/adapters/test_binance_rest.py`:

```python
@pytest.mark.asyncio
async def test_paginates_across_multiple_pages() -> None:
    """Full page (1000 entries) should trigger another request with advanced startTime."""
    base = "https://fapi.binance.com"
    page_one = [
        {"a": i, "p": "65000.00", "q": "0.1", "T": 1713456000000 + i, "m": False}
        for i in range(1000)
    ]
    page_two = [
        {"a": 1001, "p": "65001.00", "q": "0.1", "T": 1713456000000 + 1000, "m": False},
    ]
    async with respx.mock(base_url=base) as mock:
        route = mock.get("/fapi/v1/aggTrades").mock(
            side_effect=[
                httpx.Response(200, json=page_one),
                httpx.Response(200, json=page_two),
            ]
        )
        client = BinanceRestClient(base_url=base)
        result = await client.get_agg_trades(
            "BTCUSDT", start_ms=1713456000000, end_ms=1713456060000,
        )
        assert route.call_count == 2
        assert len(result) == 1001
        # Second call uses last trade's T + 1 as startTime.
        second_req = route.calls[1].request
        assert "startTime=" + str(1713456000000 + 999 + 1) in str(second_req.url)
    await client.aclose()


@pytest.mark.asyncio
async def test_stops_when_page_is_short() -> None:
    """A page with fewer than PAGE_LIMIT trades is the last page."""
    base = "https://fapi.binance.com"
    only_page = [
        {"a": 1, "p": "65000", "q": "0.1", "T": 1713456000100, "m": False},
        {"a": 2, "p": "65001", "q": "0.1", "T": 1713456000200, "m": False},
    ]
    async with respx.mock(base_url=base) as mock:
        route = mock.get("/fapi/v1/aggTrades").mock(
            return_value=httpx.Response(200, json=only_page)
        )
        client = BinanceRestClient(base_url=base)
        result = await client.get_agg_trades(
            "BTCUSDT", start_ms=1713456000000, end_ms=1713456060000,
        )
        assert route.call_count == 1
        assert len(result) == 2
    await client.aclose()


@pytest.mark.asyncio
async def test_stops_at_end_ms_boundary() -> None:
    """Paginator stops when last trade's T exceeds end_ms."""
    base = "https://fapi.binance.com"
    page_one = [
        {"a": i, "p": "65000", "q": "0.1", "T": 1713456000000 + i, "m": False}
        for i in range(1000)
    ]
    # last T in page_one is 1713456000999 — already past end_ms below
    async with respx.mock(base_url=base) as mock:
        route = mock.get("/fapi/v1/aggTrades").mock(
            return_value=httpx.Response(200, json=page_one),
        )
        client = BinanceRestClient(base_url=base)
        result = await client.get_agg_trades(
            "BTCUSDT", start_ms=1713456000000, end_ms=1713456000500,
        )
        assert route.call_count == 1
        assert len(result) == 1000
    await client.aclose()
```

- [ ] **Step 2: Run — expect failures**

```bash
uv run pytest tests/unit/adapters/test_binance_rest.py -q
```

Expected: 2 new tests fail (pagination not implemented), 1 existing test passes.

- [ ] **Step 3: Replace `get_agg_trades` with paginating version**

Replace the body of `get_agg_trades` in `apps/strategy-api/src/strategy_api/adapters/binance_rest.py`:

```python
    async def get_agg_trades(
        self,
        symbol: str,
        start_ms: int,
        end_ms: int,
    ) -> list[dict[str, Any]]:
        """Fetch all aggregated trades in [start_ms, end_ms], paginating as needed.

        Binance returns up to PAGE_LIMIT (1000) trades per request, ordered
        oldest→newest. We advance startTime to `last_trade.T + 1` on each
        page and stop when:
          - the response has fewer than PAGE_LIMIT trades (no more data), OR
          - the last trade's T >= end_ms (we've covered the window).
        """
        trades: list[dict[str, Any]] = []
        cursor = start_ms
        while cursor < end_ms:
            params = {
                "symbol": symbol,
                "startTime": cursor,
                "endTime": end_ms,
                "limit": PAGE_LIMIT,
            }
            resp = await self._client.get("/fapi/v1/aggTrades", params=params)
            resp.raise_for_status()
            page: list[dict[str, Any]] = resp.json()
            if not page:
                break
            trades.extend(page)
            if len(page) < PAGE_LIMIT:
                break
            last_t = int(page[-1]["T"])
            if last_t >= end_ms:
                break
            cursor = last_t + 1
        return trades
```

- [ ] **Step 4: Run — expect all pass**

```bash
uv run pytest tests/unit/adapters/test_binance_rest.py -q
```

Expected: 4 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b
git add apps/strategy-api/src/strategy_api/adapters/binance_rest.py apps/strategy-api/tests/unit/adapters/test_binance_rest.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): BinanceRestClient paginates until end_ms or short page"
```

---

## Task 5: `BinanceRestClient` — retry on 429/5xx

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/adapters/binance_rest.py`
- Modify: `apps/strategy-api/tests/unit/adapters/test_binance_rest.py`

- [ ] **Step 1: Write retry tests**

Append to `apps/strategy-api/tests/unit/adapters/test_binance_rest.py`:

```python
@pytest.mark.asyncio
async def test_retries_once_on_429() -> None:
    base = "https://fapi.binance.com"
    async with respx.mock(base_url=base) as mock:
        route = mock.get("/fapi/v1/aggTrades").mock(
            side_effect=[
                httpx.Response(429, json={"code": -1003, "msg": "rate limit"}),
                httpx.Response(200, json=[{"a": 1, "p": "65000", "q": "0.1", "T": 1713456000100, "m": False}]),
            ]
        )
        client = BinanceRestClient(base_url=base, retry_delay_s=0.0)
        result = await client.get_agg_trades("BTCUSDT", start_ms=0, end_ms=99999999999999)
        assert route.call_count == 2
        assert len(result) == 1
    await client.aclose()


@pytest.mark.asyncio
async def test_raises_after_retry_exhausted() -> None:
    base = "https://fapi.binance.com"
    async with respx.mock(base_url=base) as mock:
        mock.get("/fapi/v1/aggTrades").mock(
            return_value=httpx.Response(503, json={"msg": "service unavailable"})
        )
        client = BinanceRestClient(base_url=base, retry_delay_s=0.0)
        with pytest.raises(httpx.HTTPStatusError):
            await client.get_agg_trades("BTCUSDT", start_ms=0, end_ms=99999999999999)
    await client.aclose()
```

- [ ] **Step 2: Run — expect failures**

```bash
uv run pytest tests/unit/adapters/test_binance_rest.py -q
```

Expected: `test_retries_once_on_429` and `test_raises_after_retry_exhausted` fail.

- [ ] **Step 3: Add retry logic**

Update `apps/strategy-api/src/strategy_api/adapters/binance_rest.py`:

```python
"""REST client for Binance USD-M futures `/fapi/v1/aggTrades` endpoint."""

from __future__ import annotations

import asyncio
import logging
from typing import Any

import httpx

logger = logging.getLogger(__name__)

PAGE_LIMIT = 1000
RETRY_STATUSES = {429, 500, 502, 503, 504}


class BinanceRestClient:
    def __init__(
        self,
        base_url: str = "https://fapi.binance.com",
        timeout_s: float = 10.0,
        retry_delay_s: float = 1.0,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._client = httpx.AsyncClient(base_url=self._base_url, timeout=timeout_s)
        self._retry_delay_s = retry_delay_s

    async def aclose(self) -> None:
        await self._client.aclose()

    async def _get_page(
        self,
        symbol: str,
        start_ms: int,
        end_ms: int,
    ) -> list[dict[str, Any]]:
        """GET one page with a single retry on 429/5xx."""
        params = {
            "symbol": symbol,
            "startTime": start_ms,
            "endTime": end_ms,
            "limit": PAGE_LIMIT,
        }
        for attempt in (1, 2):
            resp = await self._client.get("/fapi/v1/aggTrades", params=params)
            if resp.status_code in RETRY_STATUSES and attempt == 1:
                logger.warning(
                    "binance aggTrades %d — retrying once after %.1fs",
                    resp.status_code,
                    self._retry_delay_s,
                )
                await asyncio.sleep(self._retry_delay_s)
                continue
            resp.raise_for_status()
            data: list[dict[str, Any]] = resp.json()
            return data
        # Unreachable: loop either returns or raises.
        raise RuntimeError("unreachable")

    async def get_agg_trades(
        self,
        symbol: str,
        start_ms: int,
        end_ms: int,
    ) -> list[dict[str, Any]]:
        """Fetch all aggregated trades in [start_ms, end_ms], paginating as needed."""
        trades: list[dict[str, Any]] = []
        cursor = start_ms
        while cursor < end_ms:
            page = await self._get_page(symbol, cursor, end_ms)
            if not page:
                break
            trades.extend(page)
            if len(page) < PAGE_LIMIT:
                break
            last_t = int(page[-1]["T"])
            if last_t >= end_ms:
                break
            cursor = last_t + 1
        return trades
```

- [ ] **Step 4: Run — expect all pass**

```bash
uv run pytest tests/unit/adapters/test_binance_rest.py -q
```

Expected: 6 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b
git add apps/strategy-api/src/strategy_api/adapters/binance_rest.py apps/strategy-api/tests/unit/adapters/test_binance_rest.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): BinanceRestClient retries once on 429/5xx"
```

---

## Task 6: `BinanceTradeAdapter` — message parsing

**Files:**
- Create: `apps/strategy-api/src/strategy_api/adapters/binance_trade_adapter.py`
- Create: `apps/strategy-api/tests/unit/adapters/test_binance_trade_adapter.py`

- [ ] **Step 1: Write the parsing tests**

Create `apps/strategy-api/tests/unit/adapters/test_binance_trade_adapter.py`:

```python
"""Unit tests for BinanceTradeAdapter message parsing."""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path

import pytest

from strategy_api.adapters.binance_trade_adapter import parse_agg_trade
from strategy_api.domain.events import TradeEvent

FIXTURES = Path(__file__).parent.parent.parent / "fixtures"


def _load_fixture() -> list[dict]:
    return json.loads((FIXTURES / "binance_agg_trades.json").read_text())


def test_parse_agg_trade_returns_trade_event() -> None:
    msg = _load_fixture()[0]
    event = parse_agg_trade(msg)
    assert isinstance(event, TradeEvent)
    assert event.symbol == "BTCUSDT"
    assert event.trade_id == 1000001
    assert event.price == Decimal("65000.00")
    assert event.quantity == Decimal("0.010")
    assert event.is_buyer_maker is False
    # T (1713456000100 ms) -> ns
    assert event.timestamp_ns == 1713456000100 * 1_000_000


def test_parse_agg_trade_preserves_decimal_precision() -> None:
    """Parsing must use Decimal from strings — no float contamination."""
    msg = {
        "e": "aggTrade", "E": 0, "T": 0, "s": "BTCUSDT", "a": 1,
        "p": "65000.123456789", "q": "0.0000001", "f": 1, "l": 1, "m": True,
    }
    event = parse_agg_trade(msg)
    assert event.price == Decimal("65000.123456789")
    assert event.quantity == Decimal("0.0000001")


def test_parse_agg_trade_is_buyer_maker_flag() -> None:
    msg = {
        "e": "aggTrade", "E": 0, "T": 0, "s": "BTCUSDT", "a": 1,
        "p": "65000", "q": "0.1", "f": 1, "l": 1, "m": True,
    }
    event = parse_agg_trade(msg)
    assert event.is_buyer_maker is True


def test_parse_agg_trade_rejects_wrong_event_type() -> None:
    msg = {"e": "depth", "E": 0, "T": 0, "s": "BTCUSDT"}
    with pytest.raises(ValueError, match="not an aggTrade"):
        parse_agg_trade(msg)


def test_parse_agg_trade_rejects_missing_field() -> None:
    msg = {"e": "aggTrade", "E": 0, "T": 0, "s": "BTCUSDT"}  # missing 'a', 'p', etc.
    with pytest.raises((KeyError, ValueError)):
        parse_agg_trade(msg)
```

- [ ] **Step 2: Run — expect ImportError**

```bash
uv run pytest tests/unit/adapters/test_binance_trade_adapter.py -q
```

- [ ] **Step 3: Create the adapter module with parse-only**

Create `apps/strategy-api/src/strategy_api/adapters/binance_trade_adapter.py`:

```python
"""Binance USD-M futures `@aggTrade` WebSocket adapter.

Implements `ExchangeAdapter.trade_stream`. Message parsing is split into a
free function `parse_agg_trade` so it's unit-testable without any WS plumbing.
Reconnection and the streaming iterator are added in later tasks.
"""

from __future__ import annotations

import logging
from decimal import Decimal
from typing import Any

from strategy_api.domain.events import TradeEvent

logger = logging.getLogger(__name__)


def parse_agg_trade(msg: dict[str, Any]) -> TradeEvent:
    """Convert a Binance aggTrade JSON dict into a domain TradeEvent.

    Raises ValueError if the message is not an aggTrade event.
    Raises KeyError if a required field is missing.
    """
    if msg.get("e") != "aggTrade":
        raise ValueError(f"not an aggTrade event: e={msg.get('e')!r}")
    return TradeEvent(
        timestamp_ns=int(msg["T"]) * 1_000_000,
        symbol=str(msg["s"]),
        trade_id=int(msg["a"]),
        price=Decimal(str(msg["p"])),
        quantity=Decimal(str(msg["q"])),
        is_buyer_maker=bool(msg["m"]),
    )
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/adapters/test_binance_trade_adapter.py -q
```

Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b
git add apps/strategy-api/src/strategy_api/adapters/binance_trade_adapter.py apps/strategy-api/tests/unit/adapters/test_binance_trade_adapter.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): add parse_agg_trade — Binance JSON → TradeEvent"
```

---

## Task 7: `BinanceTradeAdapter` — full WS adapter with reconnect

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/adapters/binance_trade_adapter.py`
- Create: `apps/strategy-api/tests/unit/adapters/test_binance_trade_adapter_reconnect.py`

- [ ] **Step 1: Write the streaming + reconnect tests**

Create `apps/strategy-api/tests/unit/adapters/test_binance_trade_adapter_reconnect.py`:

```python
"""Unit tests for BinanceTradeAdapter streaming + reconnection behavior.

The real adapter opens a websockets connection. For tests we inject a
fake async connect function that yields pre-scripted messages or raises.
"""

from __future__ import annotations

import json
from collections.abc import AsyncIterator
from decimal import Decimal
from pathlib import Path

import pytest
from websockets.exceptions import ConnectionClosed

from strategy_api.adapters.binance_trade_adapter import BinanceTradeAdapter

FIXTURES = Path(__file__).parent.parent.parent / "fixtures"


class _FakeWebSocket:
    def __init__(self, messages: list[str], raise_at_end: Exception | None = None) -> None:
        self._messages = list(messages)
        self._raise_at_end = raise_at_end
        self.closed = False

    async def __aenter__(self) -> "_FakeWebSocket":
        return self

    async def __aexit__(self, *_exc: object) -> None:
        self.closed = True

    def __aiter__(self) -> AsyncIterator[str]:
        return self

    async def __anext__(self) -> str:
        if not self._messages:
            if self._raise_at_end is not None:
                raise self._raise_at_end
            raise StopAsyncIteration
        return self._messages.pop(0)


def _load_fixture_messages() -> list[str]:
    raw = json.loads((FIXTURES / "binance_agg_trades.json").read_text())
    return [json.dumps(m) for m in raw]


@pytest.mark.asyncio
async def test_stream_yields_trade_events_from_ws_messages() -> None:
    messages = _load_fixture_messages()[:3]
    ws = _FakeWebSocket(messages)

    def fake_connect(url: str) -> _FakeWebSocket:  # noqa: ARG001
        return ws

    adapter = BinanceTradeAdapter(
        ws_url="wss://test", symbol="BTCUSDT",
        connect_fn=fake_connect,
        backoff_start_s=0.0, backoff_max_s=0.0,
    )
    events = []
    async for event in adapter.trade_stream("BTCUSDT"):
        events.append(event)
        if len(events) == 3:
            break
    assert len(events) == 3
    assert events[0].trade_id == 1000001
    assert events[0].price == Decimal("65000.00")


@pytest.mark.asyncio
async def test_stream_skips_malformed_message_and_continues() -> None:
    messages = [
        "{not-json",                                     # parse error
        json.dumps({"e": "depth", "a": 1}),              # wrong event
        json.dumps(json.loads(_load_fixture_messages()[0])),  # valid
    ]
    ws = _FakeWebSocket(messages)

    def fake_connect(url: str) -> _FakeWebSocket:  # noqa: ARG001
        return ws

    adapter = BinanceTradeAdapter(
        ws_url="wss://test", symbol="BTCUSDT",
        connect_fn=fake_connect,
        backoff_start_s=0.0, backoff_max_s=0.0,
    )
    events = []
    async for event in adapter.trade_stream("BTCUSDT"):
        events.append(event)
        if len(events) == 1:
            break
    assert len(events) == 1
    assert events[0].trade_id == 1000001


@pytest.mark.asyncio
async def test_stream_reconnects_on_closed_connection() -> None:
    first = _FakeWebSocket(
        [_load_fixture_messages()[0]],
        raise_at_end=ConnectionClosed(None, None),
    )
    second = _FakeWebSocket([_load_fixture_messages()[1]])
    sockets = [first, second]

    def fake_connect(url: str) -> _FakeWebSocket:  # noqa: ARG001
        return sockets.pop(0)

    adapter = BinanceTradeAdapter(
        ws_url="wss://test", symbol="BTCUSDT",
        connect_fn=fake_connect,
        backoff_start_s=0.0, backoff_max_s=0.0,
    )
    events = []
    async for event in adapter.trade_stream("BTCUSDT"):
        events.append(event)
        if len(events) == 2:
            break
    assert events[0].trade_id == 1000001  # from first socket
    assert events[1].trade_id == 1000002  # from reconnected socket


def test_backoff_sequence_doubles_and_caps() -> None:
    adapter = BinanceTradeAdapter(
        ws_url="wss://test", symbol="BTCUSDT",
        connect_fn=lambda _u: _FakeWebSocket([]),
        backoff_start_s=1.0, backoff_max_s=30.0,
    )
    seq = [adapter._next_backoff() for _ in range(8)]
    assert seq[:6] == [1.0, 2.0, 4.0, 8.0, 16.0, 30.0]
    # Capped at 30 thereafter
    assert all(b == 30.0 for b in seq[5:])


def test_backoff_resets_after_success() -> None:
    adapter = BinanceTradeAdapter(
        ws_url="wss://test", symbol="BTCUSDT",
        connect_fn=lambda _u: _FakeWebSocket([]),
        backoff_start_s=1.0, backoff_max_s=30.0,
    )
    adapter._next_backoff()  # 1
    adapter._next_backoff()  # 2
    adapter._next_backoff()  # 4
    adapter._reset_backoff()
    assert adapter._next_backoff() == 1.0
```

- [ ] **Step 2: Run — expect failures**

```bash
uv run pytest tests/unit/adapters/test_binance_trade_adapter_reconnect.py -q
```

Expected: all 5 fail (class / streaming logic not implemented).

- [ ] **Step 3: Expand the adapter to full WS stream + reconnect**

Replace `apps/strategy-api/src/strategy_api/adapters/binance_trade_adapter.py` entirely:

```python
"""Binance USD-M futures `@aggTrade` WebSocket adapter.

Yields TradeEvents forever. Reconnects with exponential backoff on any
error. Message parsing is a free function (`parse_agg_trade`) so it's
testable without WS plumbing.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import AsyncIterator, Callable
from decimal import Decimal
from typing import Any

import websockets
from websockets.exceptions import ConnectionClosed

from strategy_api.domain.events import TradeEvent

logger = logging.getLogger(__name__)


def parse_agg_trade(msg: dict[str, Any]) -> TradeEvent:
    """Convert a Binance aggTrade JSON dict into a domain TradeEvent."""
    if msg.get("e") != "aggTrade":
        raise ValueError(f"not an aggTrade event: e={msg.get('e')!r}")
    return TradeEvent(
        timestamp_ns=int(msg["T"]) * 1_000_000,
        symbol=str(msg["s"]),
        trade_id=int(msg["a"]),
        price=Decimal(str(msg["p"])),
        quantity=Decimal(str(msg["q"])),
        is_buyer_maker=bool(msg["m"]),
    )


# Default connector: the real websockets library. Tests inject a fake.
ConnectFn = Callable[[str], Any]


def _default_connect(url: str) -> Any:
    return websockets.connect(url, ping_interval=20, ping_timeout=20)


class BinanceTradeAdapter:
    """Implements ExchangeAdapter.trade_stream against Binance USD-M futures.

    Other ExchangeAdapter methods raise NotImplementedError — depth and
    liquidation streams are out of scope for Phase 4b-1.
    """

    name = "binance-usdm"
    # Required by _TradeSource protocol in CandleManager. Binance provides
    # no meaningful "start price"; the first real trade overrides it.
    start_price: Decimal = Decimal("0")

    def __init__(
        self,
        ws_url: str = "wss://fstream.binance.com/ws",
        symbol: str = "BTCUSDT",
        connect_fn: ConnectFn | None = None,
        backoff_start_s: float = 1.0,
        backoff_max_s: float = 30.0,
    ) -> None:
        self._ws_url = ws_url.rstrip("/")
        self.symbol = symbol
        self._connect_fn = connect_fn or _default_connect
        self._backoff_start_s = backoff_start_s
        self._backoff_max_s = backoff_max_s
        self._current_backoff_s = backoff_start_s

    def _next_backoff(self) -> float:
        current = self._current_backoff_s
        self._current_backoff_s = min(current * 2, self._backoff_max_s)
        return current

    def _reset_backoff(self) -> None:
        self._current_backoff_s = self._backoff_start_s

    def _stream_url(self, symbol: str) -> str:
        return f"{self._ws_url}/{symbol.lower()}@aggTrade"

    async def trade_stream(self, symbol: str) -> AsyncIterator[TradeEvent]:
        url = self._stream_url(symbol)
        while True:
            try:
                async with self._connect_fn(url) as ws:
                    self._reset_backoff()
                    async for raw in ws:
                        event = self._safe_parse(raw)
                        if event is not None:
                            yield event
            except (ConnectionClosed, OSError) as exc:
                delay = self._next_backoff()
                logger.warning(
                    "binance ws disconnected (%r) — reconnecting in %.1fs",
                    exc, delay,
                )
                await asyncio.sleep(delay)
            except Exception:  # noqa: BLE001
                delay = self._next_backoff()
                logger.exception(
                    "binance ws unexpected error — reconnecting in %.1fs",
                    delay,
                )
                await asyncio.sleep(delay)

    def _safe_parse(self, raw: str | bytes) -> TradeEvent | None:
        try:
            msg = json.loads(raw)
        except (ValueError, TypeError) as exc:
            logger.warning("binance ws bad JSON: %r", exc)
            return None
        try:
            return parse_agg_trade(msg)
        except (ValueError, KeyError) as exc:
            logger.warning("binance ws bad message: %r", exc)
            return None

    async def snapshot(self, symbol: str) -> Any:
        raise NotImplementedError("snapshot not implemented in Phase 4b-1")

    def depth_stream(self, symbol: str) -> AsyncIterator[Any]:
        raise NotImplementedError("depth_stream not implemented in Phase 4b-1")

    def liquidation_stream(self, symbol: str) -> AsyncIterator[Any]:
        raise NotImplementedError("liquidation_stream not implemented in Phase 4b-1")
```

- [ ] **Step 4: Run all adapter tests**

```bash
uv run pytest tests/unit/adapters/ -q
```

Expected: all adapter tests pass (existing synthetic + REST + parse + reconnect).

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b
git add apps/strategy-api/src/strategy_api/adapters/binance_trade_adapter.py apps/strategy-api/tests/unit/adapters/test_binance_trade_adapter_reconnect.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): BinanceTradeAdapter with reconnect + exponential backoff"
```

---

## Task 8: `CandleManager.backfill` — hydrate closed-candle buffer from REST

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/deps.py`
- Create: `apps/strategy-api/tests/unit/api/test_candle_manager_backfill.py`

- [ ] **Step 1: Write the backfill tests**

Create `apps/strategy-api/tests/unit/api/test_candle_manager_backfill.py`:

```python
"""Unit tests for CandleManager.backfill — hydrates closed-candle buffer."""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

from strategy_api.api.deps import CandleManager

FIXTURES = Path(__file__).parent.parent.parent / "fixtures"


class _FakeRestClient:
    def __init__(self, trades: list[dict[str, Any]]) -> None:
        self._trades = trades
        self.calls: list[tuple[str, int, int]] = []

    async def get_agg_trades(
        self, symbol: str, start_ms: int, end_ms: int,
    ) -> list[dict[str, Any]]:
        self.calls.append((symbol, start_ms, end_ms))
        return [t for t in self._trades if start_ms <= int(t["T"]) <= end_ms]


class _NoopGenerator:
    """Satisfies _TradeSource without producing trades."""

    symbol = "BTCUSDT"
    start_price = Decimal("65000")

    async def trade_stream(self, symbol: str):  # type: ignore[no-untyped-def]
        if False:
            yield  # pragma: no cover


def _load_fixture() -> list[dict[str, Any]]:
    return json.loads((FIXTURES / "binance_agg_trades.json").read_text())


@pytest.mark.asyncio
async def test_backfill_hydrates_closed_candles() -> None:
    trades = _load_fixture()
    rest = _FakeRestClient(trades)
    mgr = CandleManager(_NoopGenerator(), interval_s=60.0, forming_push_interval_s=5.0)

    # The fixture spans two UTC minutes starting at 1713456000000 ms.
    await mgr.backfill(rest=rest, symbol="BTCUSDT", hours=1, now_ms=1713456120000)

    # Two minute windows in the fixture → two closed candles.
    assert len(mgr._closed) == 2
    assert all(c.is_closed for c in mgr._closed)
    first = mgr._closed[0]
    second = mgr._closed[1]
    assert first.open_time < second.open_time
    # First window: trades 1000001..1000010 (10 levels in [65000..65005.5])
    assert len(first.levels) > 0
    # Second window: trades 1000011..1000020
    assert len(second.levels) > 0


@pytest.mark.asyncio
async def test_backfill_empty_response_leaves_buffer_empty() -> None:
    rest = _FakeRestClient([])
    mgr = CandleManager(_NoopGenerator(), interval_s=60.0, forming_push_interval_s=5.0)
    await mgr.backfill(rest=rest, symbol="BTCUSDT", hours=1, now_ms=1713456120000)
    assert len(mgr._closed) == 0


@pytest.mark.asyncio
async def test_backfill_groups_by_utc_minute_boundary() -> None:
    """Two trades in the same minute → one candle; one in the next minute → second candle."""
    trades = [
        {"e": "aggTrade", "E": 0, "T": 1713456000100, "s": "BTCUSDT",
         "a": 1, "p": "65000", "q": "0.1", "f": 1, "l": 1, "m": False},
        {"e": "aggTrade", "E": 0, "T": 1713456030100, "s": "BTCUSDT",
         "a": 2, "p": "65001", "q": "0.1", "f": 2, "l": 2, "m": True},
        {"e": "aggTrade", "E": 0, "T": 1713456060100, "s": "BTCUSDT",
         "a": 3, "p": "65002", "q": "0.1", "f": 3, "l": 3, "m": False},
    ]
    rest = _FakeRestClient(trades)
    mgr = CandleManager(_NoopGenerator(), interval_s=60.0, forming_push_interval_s=5.0)
    await mgr.backfill(rest=rest, symbol="BTCUSDT", hours=1, now_ms=1713456120000)
    assert len(mgr._closed) == 2


@pytest.mark.asyncio
async def test_backfill_survives_rest_failure() -> None:
    class _BrokenRest:
        async def get_agg_trades(self, *_a: Any, **_kw: Any) -> list[dict[str, Any]]:
            raise RuntimeError("boom")

    mgr = CandleManager(_NoopGenerator(), interval_s=60.0, forming_push_interval_s=5.0)
    # Should log + return, not raise.
    await mgr.backfill(rest=_BrokenRest(), symbol="BTCUSDT", hours=1, now_ms=1713456120000)
    assert len(mgr._closed) == 0
```

- [ ] **Step 2: Run — expect failures**

```bash
uv run pytest tests/unit/api/test_candle_manager_backfill.py -q
```

Expected: 4 tests fail (method doesn't exist).

- [ ] **Step 3: Add `backfill` method to `CandleManager`**

`deps.py` already imports `Protocol` from `typing` and `aggregate`, `TradeEvent`, `datetime`, `UTC`, `Decimal` — we reuse those. Add only one new import at the top of the file, grouped with the other `from strategy_api` imports:

```python
from strategy_api.adapters.binance_trade_adapter import parse_agg_trade as _parse_agg_trade
```

Then add the following method to the `CandleManager` class (place it just before `connect`):

```python
    async def backfill(
        self,
        rest: "_RestLike",
        symbol: str,
        hours: int = 1,
        now_ms: int | None = None,
    ) -> None:
        """Hydrate the closed-candle buffer from a REST aggTrades fetch.

        Called once at startup before `run()`. Silently logs and returns
        on any error — the live stream must still start.

        now_ms is for testing; defaults to wall-clock UTC.
        """
        if hours <= 0:
            return
        if now_ms is None:
            now_ms = int(datetime.now(UTC).timestamp() * 1000)
        # Floor-align start to the minute so each window is a full interval.
        interval_ms = int(self._interval_s * 1000)
        start_ms = (now_ms - hours * 3600 * 1000) // interval_ms * interval_ms

        try:
            raw = await rest.get_agg_trades(symbol, start_ms, now_ms)
        except Exception:  # noqa: BLE001
            logger.warning("backfill REST call failed; starting with empty buffer", exc_info=True)
            return

        # Group trades into interval-aligned buckets. Keys are the bucket
        # start (ms), ordered ascending.
        buckets: dict[int, list[TradeEvent]] = {}
        for msg in raw:
            try:
                event = _parse_agg_trade(msg)
            except (ValueError, KeyError):
                continue
            t_ms = int(msg["T"])
            bucket_start = t_ms // interval_ms * interval_ms
            buckets.setdefault(bucket_start, []).append(event)

        last_price = self._last_price
        for bucket_start in sorted(buckets):
            bucket_end = bucket_start + interval_ms
            start_dt = datetime.fromtimestamp(bucket_start / 1000, tz=UTC)
            end_dt = datetime.fromtimestamp(bucket_end / 1000, tz=UTC)
            trades = buckets[bucket_start]
            candle = aggregate(trades, start_dt, end_dt, last_known_price=last_price)
            self._closed.append(candle)
            if trades:
                last_price = trades[-1].price
        # Advance the live interval-start so the forming candle begins at "now".
        self._last_price = last_price
        self._interval_start = datetime.fromtimestamp(now_ms / 1000, tz=UTC).replace(microsecond=0)
```

Below the existing `_TradeSource` protocol (just after its class block ends), add a `_RestLike` protocol matching what `backfill` needs:

```python
class _RestLike(Protocol):
    async def get_agg_trades(
        self, symbol: str, start_ms: int, end_ms: int,
    ) -> list[dict[str, Any]]: ...
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/api/test_candle_manager_backfill.py -q
```

Expected: 4 passed.

- [ ] **Step 5: Run the full suite — nothing else regresses**

```bash
uv run pytest -q
```

Expected: all tests pass (~92 total at this point).

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b
git add apps/strategy-api/src/strategy_api/api/deps.py apps/strategy-api/tests/unit/api/test_candle_manager_backfill.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): CandleManager.backfill — hydrate closed candles from REST"
```

---

## Task 9: Lifespan wiring — `EXCHANGE` env-var adapter selection

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/main.py`
- Create: `apps/strategy-api/tests/unit/api/test_lifespan_adapter_selection.py`
- Create: `apps/strategy-api/.env.example`

- [ ] **Step 1: Write the env-var tests**

Create `apps/strategy-api/tests/unit/api/test_lifespan_adapter_selection.py`:

```python
"""Unit tests for lifespan adapter selection via EXCHANGE env var.

Tests the pure factory function (build_adapter) so we don't need to spin
up the full FastAPI lifespan for each case.
"""

from __future__ import annotations

import pytest

from strategy_api.adapters.binance_trade_adapter import BinanceTradeAdapter
from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.api.main import build_adapter


def test_exchange_binance_returns_binance_adapter() -> None:
    env = {"EXCHANGE": "binance"}
    adapter, rest = build_adapter(env, symbol="BTCUSDT")
    assert isinstance(adapter, BinanceTradeAdapter)
    assert rest is not None


def test_exchange_synthetic_returns_synthetic_generator() -> None:
    env = {"EXCHANGE": "synthetic"}
    adapter, rest = build_adapter(env, symbol="BTCUSDT")
    assert isinstance(adapter, SyntheticTradeGenerator)
    assert rest is None


def test_exchange_unset_defaults_to_binance() -> None:
    env: dict[str, str] = {}
    adapter, rest = build_adapter(env, symbol="BTCUSDT")
    assert isinstance(adapter, BinanceTradeAdapter)
    assert rest is not None


def test_exchange_invalid_raises() -> None:
    env = {"EXCHANGE": "coinbase"}
    with pytest.raises(ValueError, match="Unknown EXCHANGE"):
        build_adapter(env, symbol="BTCUSDT")
```

- [ ] **Step 2: Run — expect ImportError**

```bash
uv run pytest tests/unit/api/test_lifespan_adapter_selection.py -q
```

- [ ] **Step 3: Refactor `main.py` to expose `build_adapter` and call `backfill`**

Replace `apps/strategy-api/src/strategy_api/api/main.py` with:

```python
"""FastAPI app entrypoint with CandleManager lifespan.

Reads the EXCHANGE env var to choose a trade adapter:
  - "binance" (default): BinanceTradeAdapter + BinanceRestClient (backfill)
  - "synthetic": SyntheticTradeGenerator, no backfill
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


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    symbol = os.environ.get("STRATEGY_SYMBOL", "BTCUSDT")
    adapter, rest = build_adapter(os.environ, symbol=symbol)
    manager = CandleManager(adapter, interval_s=60.0, forming_push_interval_s=5.0)

    backfill_hours = int(os.environ.get("BINANCE_BACKFILL_HOURS", "1"))
    if rest is not None and backfill_hours > 0:
        try:
            await manager.backfill(rest=rest, symbol=symbol, hours=backfill_hours)
            logger.info("backfilled %d candles", len(manager._closed))
        except Exception:  # noqa: BLE001
            logger.warning("backfill failed; starting with empty buffer", exc_info=True)

    app.state.candle_manager = manager
    task = asyncio.create_task(manager.run())
    try:
        yield
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        if rest is not None:
            await rest.aclose()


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
```

- [ ] **Step 4: Run — expect tests pass**

```bash
uv run pytest tests/unit/api/test_lifespan_adapter_selection.py -q
```

Expected: 4 passed.

- [ ] **Step 5: Full suite — no regressions**

```bash
uv run pytest -q
```

Expected: ~96 passed (82 baseline + 14 new).

- [ ] **Step 6: Create `.env.example`**

Create `apps/strategy-api/.env.example`:

```
# Trade adapter selection
# - binance (default): connect to Binance USD-M futures aggTrade stream
# - synthetic:         use SyntheticTradeGenerator (offline dev / tests)
EXCHANGE=binance

# Binance endpoints — override for testnet
BINANCE_WS_URL=wss://fstream.binance.com/ws
BINANCE_REST_URL=https://fapi.binance.com

# How many hours of history to backfill at startup. Set 0 to disable.
BINANCE_BACKFILL_HOURS=1

# Hardcoded symbol for Phase 4b-1. Multi-symbol routing arrives in 4b-2.
STRATEGY_SYMBOL=BTCUSDT
```

- [ ] **Step 7: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b
git add apps/strategy-api/src/strategy_api/api/main.py apps/strategy-api/tests/unit/api/test_lifespan_adapter_selection.py apps/strategy-api/.env.example
git -c commit.gpgsign=false commit -m "feat(strategy-api): EXCHANGE env var selects binance vs synthetic + .env.example"
```

---

## Task 10: Manual Definition-of-Done verification

**Files:**
- None modified.

- [ ] **Step 1: Verify all unit tests pass**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b/apps/strategy-api
uv run pytest -q
```

Expected: ~96 passed (all green).

- [ ] **Step 2: Start strategy-api in synthetic mode**

```bash
EXCHANGE=synthetic uv run uvicorn strategy_api.api.main:app --host 127.0.0.1 --port 8001 --reload &
sleep 3
curl -s http://127.0.0.1:8001/health
```

Expected: health JSON response; log shows no backfill step; synthetic trades flow.

Stop the server (`jobs`, then `kill %1`) before proceeding.

- [ ] **Step 3: Start strategy-api in binance mode (requires internet)**

```bash
EXCHANGE=binance uv run uvicorn strategy_api.api.main:app --host 127.0.0.1 --port 8001 --reload 2>&1 | tee /tmp/strategy-api.log &
# Wait for startup + backfill
sleep 10
grep -E "backfilled|Uvicorn running" /tmp/strategy-api.log | tail -5
```

Expected log lines:
- `INFO: Uvicorn running on http://127.0.0.1:8001`
- `backfilled N candles` (N ≈ 60 if the service started at the top of an hour boundary)

- [ ] **Step 4: Fetch candles via REST and confirm real-price range**

```bash
curl -s "http://127.0.0.1:8001/api/candles?symbol=BTCUSDT&limit=60" | python3 -c "
import json, sys
data = json.load(sys.stdin)
prices = [float(c['close']) for c in data]
print(f'candles: {len(data)}')
print(f'close range: {min(prices):.2f} - {max(prices):.2f}')
"
```

Expected: ~60 candles; close prices should be in a plausible live-BTC range (e.g. 40,000–120,000 depending on current market — NOT the 65,000 anchor ±100 range the synthetic generator produces).

- [ ] **Step 5: Open the folio chart and confirm populated state**

In a separate terminal:

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b/apps/folio
pnpm dev &
sleep 5
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3000/strategy/BTCUSDT
```

Then navigate a browser to http://localhost:3000/strategy/BTCUSDT and confirm:
- Chart populates within ~2s of page load (backfilled candles show immediately)
- New candles continue to arrive (WS forming updates visible every 5s)
- Prices match current BTC markets

- [ ] **Step 6: Reconnection smoke test (optional, destructive)**

While the service is running, temporarily block the Binance host. In a separate terminal:

```bash
# Block Binance fstream DNS lookup for 10s (requires sudo)
sudo sh -c 'echo "127.0.0.1 fstream.binance.com" >> /etc/hosts' ; sleep 10 ; sudo sed -i '/fstream.binance.com/d' /etc/hosts
```

While blocked, tail the strategy-api log — expect `binance ws disconnected ... reconnecting in X.Xs` messages with growing backoff. After unblocking, expect a successful reconnect and `forming` candles resume within a few seconds.

Stop the servers:

```bash
jobs
kill %1 %2
```

- [ ] **Step 7: Lint + type-check sweep**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b/apps/strategy-api
uv run ruff check src/ tests/
uv run mypy src/strategy_api/domain src/strategy_api/application src/strategy_api/ports
```

Expected: no errors. Fix anything the tools flag before closing the branch.

- [ ] **Step 8: Close-out commit (only if lint fixes applied)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-4b
git status
# If any lint fixes landed:
git add -u apps/strategy-api
git -c commit.gpgsign=false commit -m "chore(strategy-api): lint cleanup after Phase 4b-1"
```

---

## Done Criteria

- [ ] All unit tests pass: `uv run pytest -q` (~96 tests)
- [ ] `ruff check` clean, `mypy` clean on strict-checked packages
- [ ] `EXCHANGE=binance` starts, backfills ~1h of real candles, streams live
- [ ] `EXCHANGE=synthetic` starts, behaves as Phase 4a
- [ ] Chart at `/strategy/BTCUSDT` shows real BTC prices immediately on page load
- [ ] WS disconnect test: backoff logged, reconnect succeeds without restart
