# Order Flow Phase 4a — Footprint Chart Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire a FastAPI `strategy-api` service to a synthetic trade generator, expose REST + WebSocket endpoints, and render a live+historical footprint chart in the folio Next.js app at `/strategy/BTCUSDT`.

**Architecture:** Hex-architecture service (domain → application → adapters → api). FastAPI serves historical candles over HTTP and live forming/closed candles over WebSocket. The folio app proxies `/api/strategy/*` via Next.js rewrites to `http://localhost:8000`. ECharts 6 custom series renders the footprint layer atop a candlestick base.

**Tech Stack:** Python 3.12 (FastAPI 0.115, uvicorn, pydantic 2.9), Next.js 16 App Router, ECharts 6 + echarts-for-react 3, docker-compose (extends existing folio postgres stack), pytest-asyncio, Vitest + jsdom.

**Spec:** `apps/folio/docs/superpowers/specs/2026-04-18-order-flow-phase-4a-design.md`

---

## File Structure

**Backend (`apps/strategy-api/src/strategy_api/`):**
- `domain/candles.py` — `FPLevel`, `FPCandle` dataclasses
- `application/candle_aggregator.py` — pure `aggregate(trades, open_time, close_time) → FPCandle`
- `adapters/synthetic_trade_generator.py` — `SyntheticTradeGenerator` (satisfies `ExchangeAdapter.trade_stream`)
- `api/main.py` — FastAPI app + lifespan
- `api/deps.py` — `CandleManager` (owns state, broadcasts to WS)
- `api/routes/schemas.py` — `FPLevelOut`, `FPCandleOut` Pydantic models
- `api/routes/health.py` — `GET /health`
- `api/routes/candles.py` — `GET /api/candles`, `WS /ws/candles/{symbol}`

**Backend tests (`apps/strategy-api/tests/unit/`):**
- `application/test_candle_aggregator.py`
- `adapters/test_synthetic_generator.py`
- `api/test_health.py`
- `api/test_candles_route.py`

**Frontend (`apps/folio/src/`):**
- `components/strategy/types.ts` — TypeScript interfaces
- `components/strategy/FootprintChart.tsx` — ECharts custom series component (+ exported `buildChartOption`)
- `app/strategy/[symbol]/page.tsx` — client component (WebSocket + rolling 200-candle state)

**Frontend tests (`apps/folio/tests/`):**
- `strategy/FootprintChart.test.tsx`

**Infra:**
- `apps/strategy-api/Dockerfile` (new)
- `apps/folio/docker-compose.yml` (add `strategy-api` service)
- `apps/folio/.env.example` (add `STRATEGY_API_URL`)
- `apps/folio/next.config.ts` (add `rewrites()`)

---

## Group A — Dependencies + Domain Types

### Task 1: Add Phase 4a Python dependencies

**Files:**
- Modify: `apps/strategy-api/pyproject.toml`
- Modify: `apps/strategy-api/uv.lock` (regenerated)

- [ ] **Step 1: Add runtime deps via `uv add`**

```bash
cd apps/strategy-api
uv add "fastapi>=0.115" "uvicorn[standard]>=0.32" "pydantic>=2.9" "pydantic-settings>=2.6"
```

Expected: `pyproject.toml` gets `[project].dependencies` updated; `uv.lock` regenerated. Command prints `+ fastapi 0.1XX.X`, etc.

- [ ] **Step 2: Add dev deps via `uv add --dev`**

```bash
uv add --dev "httpx>=0.28"
```

Expected: `pyproject.toml` `[dependency-groups].dev` gets `httpx`; `uv.lock` updated.

- [ ] **Step 3: Verify install**

```bash
uv sync
uv run python -c "import fastapi, uvicorn, pydantic, pydantic_settings, httpx; print('ok')"
```

Expected output: `ok`

- [ ] **Step 4: Run existing tests to confirm nothing regressed**

```bash
uv run pytest -q
```

Expected: all Phase 3 tests still pass (number matches previous baseline).

- [ ] **Step 5: Commit**

```bash
git add apps/strategy-api/pyproject.toml apps/strategy-api/uv.lock
git commit -m "chore(strategy-api): add fastapi + httpx deps for Phase 4a"
```

---

### Task 2: Create `domain/candles.py` with `FPLevel` + `FPCandle` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/domain/candles.py`
- Create: `apps/strategy-api/tests/unit/domain/__init__.py` (if missing)
- Create: `apps/strategy-api/tests/unit/domain/test_candles.py`

- [ ] **Step 1: Write the failing test**

Create `apps/strategy-api/tests/unit/domain/test_candles.py`:

```python
"""Unit tests for FPLevel/FPCandle dataclasses."""

from datetime import UTC, datetime
from decimal import Decimal

import pytest

from strategy_api.domain.candles import FPCandle, FPLevel


class TestFPLevel:
    def test_constructs_with_price_buy_sell_vol(self) -> None:
        level = FPLevel(
            price=Decimal("65000"),
            buy_vol=Decimal("1.5"),
            sell_vol=Decimal("0.7"),
        )
        assert level.price == Decimal("65000")
        assert level.buy_vol == Decimal("1.5")
        assert level.sell_vol == Decimal("0.7")

    def test_is_frozen(self) -> None:
        level = FPLevel(price=Decimal("1"), buy_vol=Decimal("0"), sell_vol=Decimal("0"))
        with pytest.raises(Exception):  # FrozenInstanceError in 3.12
            level.price = Decimal("2")  # type: ignore[misc]


class TestFPCandle:
    def test_constructs_with_all_fields(self) -> None:
        open_time = datetime(2024, 1, 1, 0, 0, tzinfo=UTC)
        close_time = datetime(2024, 1, 1, 0, 1, tzinfo=UTC)
        level = FPLevel(price=Decimal("65000"), buy_vol=Decimal("1"), sell_vol=Decimal("0"))
        candle = FPCandle(
            open_time=open_time,
            close_time=close_time,
            open=Decimal("65000"),
            high=Decimal("65050"),
            low=Decimal("64950"),
            close=Decimal("65010"),
            total_volume=Decimal("1"),
            delta=Decimal("1"),
            levels=[level],
            is_closed=True,
        )
        assert candle.open == Decimal("65000")
        assert candle.high == Decimal("65050")
        assert candle.levels[0] is level
        assert candle.is_closed is True
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd apps/strategy-api
uv run pytest tests/unit/domain/test_candles.py -v
```

Expected: FAIL with `ModuleNotFoundError: No module named 'strategy_api.domain.candles'`.

- [ ] **Step 3: Create minimal `__init__.py` for test dir (if missing)**

```bash
touch tests/unit/domain/__init__.py
```

- [ ] **Step 4: Implement `domain/candles.py`**

Create `apps/strategy-api/src/strategy_api/domain/candles.py`:

```python
"""Footprint-chart domain types: volume-at-price buckets per OHLC candle."""

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal


@dataclass(frozen=True)
class FPLevel:
    """One price bucket within a footprint candle.

    `buy_vol` = trades where `is_buyer_maker=False` (aggressor bought).
    `sell_vol` = trades where `is_buyer_maker=True` (aggressor sold).
    """

    price: Decimal  # bucket floor price
    buy_vol: Decimal
    sell_vol: Decimal


@dataclass(frozen=True)
class FPCandle:
    """One footprint candle: OHLCV + per-price-bucket volume breakdown."""

    open_time: datetime
    close_time: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    total_volume: Decimal
    delta: Decimal  # buy_vol − sell_vol summed across levels
    levels: list[FPLevel]
    is_closed: bool
```

- [ ] **Step 5: Run test to verify it passes**

```bash
uv run pytest tests/unit/domain/test_candles.py -v
```

Expected: 3 passed.

- [ ] **Step 6: Run architecture test to ensure domain boundaries hold**

```bash
uv run pytest tests/test_architecture.py -v
```

Expected: 3 passed.

- [ ] **Step 7: Commit**

```bash
git add apps/strategy-api/src/strategy_api/domain/candles.py \
        apps/strategy-api/tests/unit/domain/__init__.py \
        apps/strategy-api/tests/unit/domain/test_candles.py
git commit -m "feat(strategy-api): add FPLevel + FPCandle domain types"
```

---

## Group B — Candle Aggregator (Pure Function, TDD)

### Task 3: `application/candle_aggregator.py` with TDD

**Files:**
- Create: `apps/strategy-api/src/strategy_api/application/candle_aggregator.py`
- Create: `apps/strategy-api/tests/unit/application/test_candle_aggregator.py`

- [ ] **Step 1: Write the failing test**

Create `apps/strategy-api/tests/unit/application/test_candle_aggregator.py`:

```python
"""Unit tests for candle_aggregator.aggregate (pure function)."""

from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.application.candle_aggregator import aggregate
from strategy_api.domain.events import TradeEvent


def _trade(
    price: str, quantity: str, is_buyer_maker: bool, ts_ns: int = 0, trade_id: int = 1
) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=ts_ns,
        symbol="BTCUSDT",
        trade_id=trade_id,
        price=Decimal(price),
        quantity=Decimal(quantity),
        is_buyer_maker=is_buyer_maker,
    )


class TestAggregate:
    def test_empty_trades_returns_zero_volume_candle_with_last_known_price(self) -> None:
        open_time = datetime(2024, 1, 1, tzinfo=UTC)
        close_time = datetime(2024, 1, 1, 0, 1, tzinfo=UTC)
        candle = aggregate(
            trades=[],
            open_time=open_time,
            close_time=close_time,
            last_known_price=Decimal("65000"),
        )
        assert candle.total_volume == Decimal("0")
        assert candle.open == candle.high == candle.low == candle.close == Decimal("65000")
        assert candle.delta == Decimal("0")
        assert candle.levels == []
        assert candle.is_closed is True

    def test_single_buy_trade_produces_one_level_with_buy_vol(self) -> None:
        open_time = datetime(2024, 1, 1, tzinfo=UTC)
        close_time = datetime(2024, 1, 1, 0, 1, tzinfo=UTC)
        trade = _trade("65005", "1.0", is_buyer_maker=False)  # aggressor bought
        candle = aggregate([trade], open_time, close_time)
        assert candle.open == candle.close == Decimal("65005")
        assert candle.high == candle.low == Decimal("65005")
        assert candle.total_volume == Decimal("1.0")
        assert candle.delta == Decimal("1.0")
        assert len(candle.levels) == 1
        level = candle.levels[0]
        assert level.price == Decimal("65000")  # floor(65005/10)*10
        assert level.buy_vol == Decimal("1.0")
        assert level.sell_vol == Decimal("0")

    def test_single_sell_trade_populates_sell_vol_only(self) -> None:
        trade = _trade("65005", "1.0", is_buyer_maker=True)  # aggressor sold
        candle = aggregate(
            [trade],
            datetime(2024, 1, 1, tzinfo=UTC),
            datetime(2024, 1, 1, 0, 1, tzinfo=UTC),
        )
        assert candle.levels[0].sell_vol == Decimal("1.0")
        assert candle.levels[0].buy_vol == Decimal("0")
        assert candle.delta == Decimal("-1.0")

    def test_ohlcv_order_follows_trade_sequence(self) -> None:
        trades = [
            _trade("65000", "0.1", is_buyer_maker=False, trade_id=1),
            _trade("65100", "0.2", is_buyer_maker=False, trade_id=2),  # high
            _trade("64900", "0.3", is_buyer_maker=True, trade_id=3),   # low
            _trade("65050", "0.4", is_buyer_maker=False, trade_id=4),  # close
        ]
        candle = aggregate(
            trades,
            datetime(2024, 1, 1, tzinfo=UTC),
            datetime(2024, 1, 1, 0, 1, tzinfo=UTC),
        )
        assert candle.open == Decimal("65000")
        assert candle.high == Decimal("65100")
        assert candle.low == Decimal("64900")
        assert candle.close == Decimal("65050")
        assert candle.total_volume == Decimal("1.0")  # 0.1 + 0.2 + 0.3 + 0.4
        # delta = (0.1 + 0.2 + 0.4) - 0.3 = 0.4
        assert candle.delta == Decimal("0.4")

    def test_levels_bucketed_by_bucket_size_and_sorted_ascending(self) -> None:
        trades = [
            _trade("65050", "1.0", is_buyer_maker=False, trade_id=1),  # bucket 65050
            _trade("64995", "2.0", is_buyer_maker=True, trade_id=2),   # bucket 64990
            _trade("65055", "0.5", is_buyer_maker=True, trade_id=3),   # bucket 65050
        ]
        candle = aggregate(
            trades,
            datetime(2024, 1, 1, tzinfo=UTC),
            datetime(2024, 1, 1, 0, 1, tzinfo=UTC),
            bucket_size=Decimal("10"),
        )
        prices = [lvl.price for lvl in candle.levels]
        assert prices == [Decimal("64990"), Decimal("65050")]  # ascending
        bucket_65050 = next(lv for lv in candle.levels if lv.price == Decimal("65050"))
        assert bucket_65050.buy_vol == Decimal("1.0")
        assert bucket_65050.sell_vol == Decimal("0.5")

    def test_bucket_boundary_trade_goes_into_lower_bucket(self) -> None:
        # price exactly at 65000 with bucket_size=10 → floor → 65000 (this bucket)
        trade = _trade("65000", "1.0", is_buyer_maker=False)
        candle = aggregate(
            [trade],
            datetime(2024, 1, 1, tzinfo=UTC),
            datetime(2024, 1, 1, 0, 1, tzinfo=UTC),
        )
        assert candle.levels[0].price == Decimal("65000")

    def test_is_closed_true_always(self) -> None:
        candle = aggregate(
            [_trade("65000", "1.0", is_buyer_maker=False)],
            datetime(2024, 1, 1, tzinfo=UTC),
            datetime(2024, 1, 1, 0, 1, tzinfo=UTC),
        )
        assert candle.is_closed is True
```

- [ ] **Step 2: Run test to verify it fails**

```bash
uv run pytest tests/unit/application/test_candle_aggregator.py -v
```

Expected: FAIL with `ModuleNotFoundError: No module named 'strategy_api.application.candle_aggregator'`.

- [ ] **Step 3: Implement `application/candle_aggregator.py`**

Create `apps/strategy-api/src/strategy_api/application/candle_aggregator.py`:

```python
"""Pure function: aggregate a list of TradeEvents into one FPCandle.

No I/O, no time source, no side effects — purely functional. Phase 4a uses it
from a single CandleManager; future phases can reuse it for back-testing.
"""

from collections import defaultdict
from datetime import datetime
from decimal import Decimal

from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.events import TradeEvent


def aggregate(
    trades: list[TradeEvent],
    open_time: datetime,
    close_time: datetime,
    bucket_size: Decimal = Decimal("10"),
    last_known_price: Decimal = Decimal("0"),
) -> FPCandle:
    """Aggregate trades into a closed footprint candle.

    Empty `trades` → zero-volume candle with OHLC = `last_known_price`.
    """
    if not trades:
        return FPCandle(
            open_time=open_time,
            close_time=close_time,
            open=last_known_price,
            high=last_known_price,
            low=last_known_price,
            close=last_known_price,
            total_volume=Decimal("0"),
            delta=Decimal("0"),
            levels=[],
            is_closed=True,
        )

    open_price = trades[0].price
    close_price = trades[-1].price
    high = max(t.price for t in trades)
    low = min(t.price for t in trades)
    total_volume = sum((t.quantity for t in trades), Decimal("0"))

    buy_by_bucket: dict[Decimal, Decimal] = defaultdict(lambda: Decimal("0"))
    sell_by_bucket: dict[Decimal, Decimal] = defaultdict(lambda: Decimal("0"))
    for trade in trades:
        bucket = (trade.price // bucket_size) * bucket_size
        if trade.is_buyer_maker:
            sell_by_bucket[bucket] += trade.quantity
        else:
            buy_by_bucket[bucket] += trade.quantity

    bucket_keys = sorted(set(buy_by_bucket) | set(sell_by_bucket))
    levels = [
        FPLevel(
            price=price,
            buy_vol=buy_by_bucket[price],
            sell_vol=sell_by_bucket[price],
        )
        for price in bucket_keys
    ]
    delta = sum((lv.buy_vol - lv.sell_vol for lv in levels), Decimal("0"))

    return FPCandle(
        open_time=open_time,
        close_time=close_time,
        open=open_price,
        high=high,
        low=low,
        close=close_price,
        total_volume=total_volume,
        delta=delta,
        levels=levels,
        is_closed=True,
    )
```

- [ ] **Step 4: Run test to verify it passes**

```bash
uv run pytest tests/unit/application/test_candle_aggregator.py -v
```

Expected: 7 passed.

- [ ] **Step 5: Run architecture test (ensure application only imports from domain)**

```bash
uv run pytest tests/test_architecture.py -v
```

Expected: 3 passed.

- [ ] **Step 6: Commit**

```bash
git add apps/strategy-api/src/strategy_api/application/candle_aggregator.py \
        apps/strategy-api/tests/unit/application/test_candle_aggregator.py
git commit -m "feat(strategy-api): add candle_aggregator pure function"
```

---

## Group C — Synthetic Trade Generator (TDD)

### Task 4: `adapters/synthetic_trade_generator.py` with TDD

**Files:**
- Create: `apps/strategy-api/src/strategy_api/adapters/__init__.py`
- Create: `apps/strategy-api/src/strategy_api/adapters/synthetic_trade_generator.py`
- Create: `apps/strategy-api/tests/unit/adapters/__init__.py`
- Create: `apps/strategy-api/tests/unit/adapters/test_synthetic_generator.py`

- [ ] **Step 1: Write the failing test**

Create `apps/strategy-api/tests/unit/adapters/test_synthetic_generator.py`:

```python
"""Unit tests for SyntheticTradeGenerator."""

from decimal import Decimal

import pytest

from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.domain.events import TradeEvent


@pytest.mark.asyncio
async def test_generator_yields_trade_events() -> None:
    gen = SyntheticTradeGenerator(
        "BTCUSDT", seed=42, tick_interval_s=0.0, start_price=Decimal("65000")
    )
    trades: list[TradeEvent] = []
    async for trade in gen.trade_stream("BTCUSDT"):
        trades.append(trade)
        if len(trades) >= 5:
            break

    assert len(trades) == 5
    for t in trades:
        assert isinstance(t, TradeEvent)
        assert t.symbol == "BTCUSDT"
        assert t.quantity > Decimal("0")
        assert Decimal("1") <= t.price <= Decimal("1000000")


@pytest.mark.asyncio
async def test_generator_is_deterministic_with_same_seed() -> None:
    gen_a = SyntheticTradeGenerator("BTCUSDT", seed=42, tick_interval_s=0.0)
    gen_b = SyntheticTradeGenerator("BTCUSDT", seed=42, tick_interval_s=0.0)

    async def first_n(g: SyntheticTradeGenerator, n: int) -> list[TradeEvent]:
        out: list[TradeEvent] = []
        async for t in g.trade_stream("BTCUSDT"):
            out.append(t)
            if len(out) >= n:
                break
        return out

    a = await first_n(gen_a, 10)
    b = await first_n(gen_b, 10)
    assert [t.price for t in a] == [t.price for t in b]
    assert [t.quantity for t in a] == [t.quantity for t in b]
    assert [t.is_buyer_maker for t in a] == [t.is_buyer_maker for t in b]


@pytest.mark.asyncio
async def test_generator_price_stays_in_bounds() -> None:
    # Run many iterations; price must stay in [1, 1_000_000]
    gen = SyntheticTradeGenerator(
        "BTCUSDT", seed=99, tick_interval_s=0.0, start_price=Decimal("65000")
    )
    count = 0
    async for trade in gen.trade_stream("BTCUSDT"):
        assert Decimal("1") <= trade.price <= Decimal("1000000")
        count += 1
        if count >= 500:
            break
    assert count == 500


@pytest.mark.asyncio
async def test_generator_trade_ids_strictly_increasing() -> None:
    gen = SyntheticTradeGenerator("BTCUSDT", seed=7, tick_interval_s=0.0)
    trade_ids: list[int] = []
    async for t in gen.trade_stream("BTCUSDT"):
        trade_ids.append(t.trade_id)
        if len(trade_ids) >= 20:
            break
    assert trade_ids == sorted(trade_ids)
    assert len(set(trade_ids)) == 20


@pytest.mark.asyncio
async def test_is_buyer_maker_distribution_roughly_balanced() -> None:
    gen = SyntheticTradeGenerator("BTCUSDT", seed=42, tick_interval_s=0.0)
    makers: list[bool] = []
    async for t in gen.trade_stream("BTCUSDT"):
        makers.append(t.is_buyer_maker)
        if len(makers) >= 1000:
            break
    true_fraction = sum(makers) / len(makers)
    assert 0.4 < true_fraction < 0.6


def test_generator_has_exchange_adapter_name() -> None:
    gen = SyntheticTradeGenerator("BTCUSDT")
    assert gen.name == "synthetic"
```

- [ ] **Step 2: Run test to verify it fails**

```bash
uv run pytest tests/unit/adapters/test_synthetic_generator.py -v
```

Expected: FAIL with `ModuleNotFoundError: No module named 'strategy_api.adapters'`.

- [ ] **Step 3: Create `adapters/__init__.py`**

```bash
touch src/strategy_api/adapters/__init__.py
touch tests/unit/adapters/__init__.py
```

- [ ] **Step 4: Implement `adapters/synthetic_trade_generator.py`**

Create `apps/strategy-api/src/strategy_api/adapters/synthetic_trade_generator.py`:

```python
"""Random-walk TradeEvent generator satisfying ExchangeAdapter.trade_stream structurally.

Phase 4a stand-in for a real Binance feed. Deterministic with a fixed seed for tests.
"""

from __future__ import annotations

import asyncio
import random
import time
from collections.abc import AsyncIterator
from decimal import Decimal

from strategy_api.domain.events import TradeEvent
from strategy_api.domain.types import Symbol


class SyntheticTradeGenerator:
    name = "synthetic"

    def __init__(
        self,
        symbol: Symbol,
        seed: int = 42,
        tick_interval_s: float = 0.1,
        start_price: Decimal = Decimal("65000"),
    ) -> None:
        self.symbol = symbol
        self._seed = seed
        self._tick_interval_s = tick_interval_s
        self.start_price = start_price

    async def trade_stream(self, symbol: Symbol) -> AsyncIterator[TradeEvent]:
        rng = random.Random(self._seed)
        price = float(self.start_price)
        trade_id = 0
        while True:
            price += rng.gauss(0, 5)
            price = max(1.0, min(1_000_000.0, price))
            quantity = rng.uniform(0.001, 2.0)
            is_buyer_maker = rng.random() < 0.5
            yield TradeEvent(
                timestamp_ns=time.time_ns(),
                symbol=symbol,
                trade_id=trade_id,
                price=Decimal(str(round(price, 2))),
                quantity=Decimal(str(round(quantity, 8))),
                is_buyer_maker=is_buyer_maker,
            )
            trade_id += 1
            if self._tick_interval_s > 0:
                await asyncio.sleep(self._tick_interval_s)
            else:
                await asyncio.sleep(0)
```

- [ ] **Step 5: Run test to verify it passes**

```bash
uv run pytest tests/unit/adapters/test_synthetic_generator.py -v
```

Expected: 6 passed.

- [ ] **Step 6: Run full test suite + architecture test**

```bash
uv run pytest -q
```

Expected: all previous tests + 6 new tests pass.

- [ ] **Step 7: Commit**

```bash
git add apps/strategy-api/src/strategy_api/adapters/ \
        apps/strategy-api/tests/unit/adapters/
git commit -m "feat(strategy-api): add SyntheticTradeGenerator adapter"
```

---

## Group D — API Layer (Schemas, CandleManager, App Wiring)

### Task 5: Pydantic output schemas (`api/routes/schemas.py`) with TDD

**Files:**
- Create: `apps/strategy-api/src/strategy_api/api/__init__.py`
- Create: `apps/strategy-api/src/strategy_api/api/routes/__init__.py`
- Create: `apps/strategy-api/src/strategy_api/api/routes/schemas.py`
- Create: `apps/strategy-api/tests/unit/api/__init__.py`
- Create: `apps/strategy-api/tests/unit/api/test_schemas.py`

- [ ] **Step 1: Write the failing test**

Create `apps/strategy-api/tests/unit/api/test_schemas.py`:

```python
"""Unit tests for FPCandleOut / FPLevelOut Pydantic serialization."""

import json
from datetime import UTC, datetime
from decimal import Decimal

from strategy_api.api.routes.schemas import FPCandleOut, FPLevelOut
from strategy_api.domain.candles import FPCandle, FPLevel


class TestFPLevelOut:
    def test_from_domain_copies_fields(self) -> None:
        lvl = FPLevel(price=Decimal("65000"), buy_vol=Decimal("1.5"), sell_vol=Decimal("0.7"))
        out = FPLevelOut.from_domain(lvl)
        assert out.price == Decimal("65000")
        assert out.buy_vol == Decimal("1.5")
        assert out.sell_vol == Decimal("0.7")

    def test_serializes_decimals_as_strings(self) -> None:
        lvl = FPLevel(price=Decimal("65000"), buy_vol=Decimal("1.5"), sell_vol=Decimal("0.7"))
        out = FPLevelOut.from_domain(lvl)
        data = json.loads(out.model_dump_json())
        assert data == {"price": "65000", "buy_vol": "1.5", "sell_vol": "0.7"}


class TestFPCandleOut:
    def test_from_domain_copies_all_fields(self) -> None:
        open_time = datetime(2024, 1, 1, 0, 0, tzinfo=UTC)
        close_time = datetime(2024, 1, 1, 0, 1, tzinfo=UTC)
        lvl = FPLevel(price=Decimal("65000"), buy_vol=Decimal("1"), sell_vol=Decimal("0"))
        candle = FPCandle(
            open_time=open_time,
            close_time=close_time,
            open=Decimal("65000"),
            high=Decimal("65050"),
            low=Decimal("64950"),
            close=Decimal("65010"),
            total_volume=Decimal("1"),
            delta=Decimal("1"),
            levels=[lvl],
            is_closed=True,
        )
        out = FPCandleOut.from_domain(candle)
        data = json.loads(out.model_dump_json())
        assert data["open_time"] == "2024-01-01T00:00:00Z"
        assert data["close_time"] == "2024-01-01T00:01:00Z"
        assert data["open"] == "65000"
        assert data["high"] == "65050"
        assert data["total_volume"] == "1"
        assert data["delta"] == "1"
        assert data["is_closed"] is True
        assert data["levels"] == [{"price": "65000", "buy_vol": "1", "sell_vol": "0"}]
```

- [ ] **Step 2: Run test to verify it fails**

```bash
uv run pytest tests/unit/api/test_schemas.py -v
```

Expected: FAIL with `ModuleNotFoundError: No module named 'strategy_api.api'`.

- [ ] **Step 3: Create module skeletons**

```bash
mkdir -p src/strategy_api/api/routes tests/unit/api
touch src/strategy_api/api/__init__.py
touch src/strategy_api/api/routes/__init__.py
touch tests/unit/api/__init__.py
```

- [ ] **Step 4: Implement `api/routes/schemas.py`**

Create `apps/strategy-api/src/strategy_api/api/routes/schemas.py`:

```python
"""Pydantic wire-format schemas for candle endpoints.

Decimals serialize as strings (preserve precision). Datetimes serialize as ISO 8601
with explicit 'Z' suffix.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, PlainSerializer

from strategy_api.domain.candles import FPCandle, FPLevel

DecimalStr = Annotated[Decimal, PlainSerializer(str, return_type=str)]
ZDatetime = Annotated[
    datetime,
    PlainSerializer(
        lambda dt: dt.astimezone().strftime("%Y-%m-%dT%H:%M:%SZ"),
        return_type=str,
    ),
]


class FPLevelOut(BaseModel):
    model_config = ConfigDict(frozen=True)

    price: DecimalStr
    buy_vol: DecimalStr
    sell_vol: DecimalStr

    @classmethod
    def from_domain(cls, lvl: FPLevel) -> FPLevelOut:
        return cls(price=lvl.price, buy_vol=lvl.buy_vol, sell_vol=lvl.sell_vol)


class FPCandleOut(BaseModel):
    model_config = ConfigDict(frozen=True)

    open_time: ZDatetime
    close_time: ZDatetime
    open: DecimalStr
    high: DecimalStr
    low: DecimalStr
    close: DecimalStr
    total_volume: DecimalStr
    delta: DecimalStr
    levels: list[FPLevelOut]
    is_closed: bool

    @classmethod
    def from_domain(cls, candle: FPCandle) -> FPCandleOut:
        return cls(
            open_time=candle.open_time,
            close_time=candle.close_time,
            open=candle.open,
            high=candle.high,
            low=candle.low,
            close=candle.close,
            total_volume=candle.total_volume,
            delta=candle.delta,
            levels=[FPLevelOut.from_domain(lv) for lv in candle.levels],
            is_closed=candle.is_closed,
        )
```

- [ ] **Step 5: Run test to verify it passes**

```bash
uv run pytest tests/unit/api/test_schemas.py -v
```

Expected: 3 passed.

- [ ] **Step 6: Commit**

```bash
git add apps/strategy-api/src/strategy_api/api/ apps/strategy-api/tests/unit/api/
git commit -m "feat(strategy-api): add FPCandleOut/FPLevelOut Pydantic schemas"
```

---

### Task 6: `api/deps.py` — CandleManager (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/api/deps.py`
- Create: `apps/strategy-api/tests/unit/api/test_candle_manager.py`

- [ ] **Step 1: Write the failing test**

Create `apps/strategy-api/tests/unit/api/test_candle_manager.py`:

```python
"""Unit tests for CandleManager — in-process buffering + broadcasting."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from decimal import Decimal

import pytest

from strategy_api.api.deps import CandleManager
from strategy_api.domain.events import TradeEvent


class _FiniteGenerator:
    """Yield a fixed list of trades, then raise asyncio.CancelledError-like end."""

    name = "fake"

    def __init__(self, symbol: str, trades: list[TradeEvent]) -> None:
        self.symbol = symbol
        self.start_price = Decimal("65000")
        self._trades = trades

    async def trade_stream(self, symbol: str) -> AsyncIterator[TradeEvent]:
        for t in self._trades:
            yield t
            await asyncio.sleep(0)
        # Block forever so CandleManager.run() doesn't return prematurely.
        while True:
            await asyncio.sleep(3600)


def _trade(price: str, quantity: str, is_buyer_maker: bool, trade_id: int = 1) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=0,
        symbol="BTCUSDT",
        trade_id=trade_id,
        price=Decimal(price),
        quantity=Decimal(quantity),
        is_buyer_maker=is_buyer_maker,
    )


@pytest.mark.asyncio
async def test_closes_candle_after_interval_boundary() -> None:
    trades = [
        _trade("65000", "1.0", is_buyer_maker=False, trade_id=1),
        _trade("65010", "0.5", is_buyer_maker=True, trade_id=2),
    ]
    gen = _FiniteGenerator("BTCUSDT", trades)
    manager = CandleManager(gen, interval_s=0.05, forming_push_interval_s=1.0)
    task = asyncio.create_task(manager.run())
    try:
        # Wait long enough for interval(s) to close.
        await asyncio.sleep(0.25)
        closed = manager.get_closed_candles()
        assert len(closed) >= 1
        first = closed[0]
        assert first.total_volume > Decimal("0")
        assert first.is_closed is True
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


@pytest.mark.asyncio
async def test_get_closed_candles_respects_limit() -> None:
    trades = [_trade("65000", "0.1", is_buyer_maker=False, trade_id=i) for i in range(5)]
    gen = _FiniteGenerator("BTCUSDT", trades)
    manager = CandleManager(gen, interval_s=0.02, forming_push_interval_s=1.0)
    task = asyncio.create_task(manager.run())
    try:
        await asyncio.sleep(0.3)  # let a few intervals close
        assert len(manager.get_closed_candles(limit=2)) <= 2
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
```

- [ ] **Step 2: Run test to verify it fails**

```bash
uv run pytest tests/unit/api/test_candle_manager.py -v
```

Expected: FAIL with `ModuleNotFoundError: No module named 'strategy_api.api.deps'`.

- [ ] **Step 3: Implement `api/deps.py`**

Create `apps/strategy-api/src/strategy_api/api/deps.py`:

```python
"""CandleManager: owns in-process candle state + WebSocket fan-out.

One CandleManager per process. Background `run()` task consumes the generator's
trade_stream, closes candles at `interval_s` boundaries, and broadcasts
`forming` / `closed` messages to connected WebSocket clients.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections import deque
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any, Protocol

from fastapi import WebSocket

from strategy_api.application.candle_aggregator import aggregate
from strategy_api.domain.candles import FPCandle
from strategy_api.domain.events import TradeEvent

logger = logging.getLogger(__name__)


class _TradeSource(Protocol):
    symbol: str
    start_price: Decimal

    def trade_stream(self, symbol: str) -> Any: ...  # AsyncIterator[TradeEvent]


class CandleManager:
    def __init__(
        self,
        generator: _TradeSource,
        interval_s: float = 60.0,
        forming_push_interval_s: float = 5.0,
    ) -> None:
        self._generator = generator
        self._interval_s = interval_s
        self._forming_push_interval_s = forming_push_interval_s
        self._closed: deque[FPCandle] = deque(maxlen=500)
        self._current_trades: list[TradeEvent] = []
        self._interval_start: datetime = datetime.now(UTC)
        self._last_price: Decimal = generator.start_price
        self._ws_clients: set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def run(self) -> None:
        forming_task = asyncio.create_task(self._push_forming_loop())
        try:
            await self._consume_trades()
        finally:
            forming_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await forming_task

    async def _consume_trades(self) -> None:
        self._interval_start = datetime.now(UTC)
        interval_end = self._interval_start + timedelta(seconds=self._interval_s)
        async for trade in self._generator.trade_stream(self._generator.symbol):
            async with self._lock:
                self._current_trades.append(trade)
                self._last_price = trade.price
            now = datetime.now(UTC)
            if now >= interval_end:
                await self._close_candle(interval_end)
                self._interval_start = interval_end
                interval_end = self._interval_start + timedelta(seconds=self._interval_s)

    async def _close_candle(self, interval_end: datetime) -> None:
        async with self._lock:
            trades = list(self._current_trades)
            self._current_trades.clear()
            last_price = self._last_price
            start = self._interval_start
        candle = aggregate(trades, start, interval_end, last_known_price=last_price)
        async with self._lock:
            self._closed.append(candle)
        await self._broadcast({"type": "closed", "candle": _candle_to_dict(candle)})

    async def _push_forming_loop(self) -> None:
        while True:
            await asyncio.sleep(self._forming_push_interval_s)
            async with self._lock:
                trades = list(self._current_trades)
                start = self._interval_start
                last_price = self._last_price
            now = datetime.now(UTC)
            forming = aggregate(trades, start, now, last_known_price=last_price)
            forming = replace(forming, is_closed=False)
            await self._broadcast({"type": "forming", "candle": _candle_to_dict(forming)})

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        async with self._lock:
            self._ws_clients.add(ws)
            snapshot = [_candle_to_dict(c) for c in list(self._closed)[-200:]]
        await ws.send_json({"type": "snapshot", "candles": snapshot})

    async def disconnect(self, ws: WebSocket) -> None:
        async with self._lock:
            self._ws_clients.discard(ws)

    async def _broadcast(self, msg: dict[str, Any]) -> None:
        async with self._lock:
            clients = list(self._ws_clients)
        dead: list[WebSocket] = []
        for ws in clients:
            try:
                await ws.send_json(msg)
            except Exception as exc:  # noqa: BLE001
                logger.debug("ws send failed, dropping client: %r", exc)
                dead.append(ws)
        if dead:
            async with self._lock:
                for ws in dead:
                    self._ws_clients.discard(ws)

    def get_closed_candles(self, limit: int = 200) -> list[FPCandle]:
        return list(self._closed)[-limit:]


def _candle_to_dict(candle: FPCandle) -> dict[str, Any]:
    return {
        "open_time": candle.open_time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "close_time": candle.close_time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "open": str(candle.open),
        "high": str(candle.high),
        "low": str(candle.low),
        "close": str(candle.close),
        "total_volume": str(candle.total_volume),
        "delta": str(candle.delta),
        "is_closed": candle.is_closed,
        "levels": [
            {"price": str(lv.price), "buy_vol": str(lv.buy_vol), "sell_vol": str(lv.sell_vol)}
            for lv in candle.levels
        ],
    }
```

- [ ] **Step 4: Run test to verify it passes**

```bash
uv run pytest tests/unit/api/test_candle_manager.py -v
```

Expected: 2 passed. (Runtime should be under 1s per test — if it hangs, the generator's trailing `while True: sleep` or the forming loop is mis-wired.)

- [ ] **Step 5: Commit**

```bash
git add apps/strategy-api/src/strategy_api/api/deps.py \
        apps/strategy-api/tests/unit/api/test_candle_manager.py
git commit -m "feat(strategy-api): add CandleManager with WS broadcast + forming loop"
```

---

### Task 7: FastAPI app wiring (`api/main.py` + `api/routes/health.py`)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/api/routes/health.py`
- Create: `apps/strategy-api/src/strategy_api/api/main.py`
- Create: `apps/strategy-api/tests/unit/api/test_health.py`

- [ ] **Step 1: Write the failing test for `/health`**

Create `apps/strategy-api/tests/unit/api/test_health.py`:

```python
"""Unit test: GET /health returns {'status': 'ok'}."""

import pytest
from httpx import ASGITransport, AsyncClient

from strategy_api.api.main import app


@pytest.mark.asyncio
async def test_health_returns_ok() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}
```

- [ ] **Step 2: Run test to verify it fails**

```bash
uv run pytest tests/unit/api/test_health.py -v
```

Expected: FAIL — `ModuleNotFoundError: No module named 'strategy_api.api.main'`.

- [ ] **Step 3: Implement `api/routes/health.py`**

Create `apps/strategy-api/src/strategy_api/api/routes/health.py`:

```python
"""Simple liveness probe endpoint."""

from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
```

- [ ] **Step 4: Create an empty `api/routes/candles.py` stub**

We create an empty router now so `main.py` can import it cleanly. Task 8 fills it in.

Create `apps/strategy-api/src/strategy_api/api/routes/candles.py`:

```python
"""REST + WebSocket routes for footprint candles. Filled in by Task 8/9."""

from fastapi import APIRouter

router = APIRouter()
```

- [ ] **Step 5: Implement `api/main.py`**

Create `apps/strategy-api/src/strategy_api/api/main.py`:

```python
"""FastAPI app entrypoint with CandleManager lifespan."""

from __future__ import annotations

import asyncio
import contextlib
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.api.deps import CandleManager
from strategy_api.api.routes.candles import router as candles_router
from strategy_api.api.routes.health import router as health_router


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    generator = SyntheticTradeGenerator("BTCUSDT")
    manager = CandleManager(generator, interval_s=60.0, forming_push_interval_s=5.0)
    app.state.candle_manager = manager
    task = asyncio.create_task(manager.run())
    try:
        yield
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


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

- [ ] **Step 6: Run test to verify it passes**

```bash
uv run pytest tests/unit/api/test_health.py -v
```

Expected: 1 passed.

- [ ] **Step 7: Verify app imports cleanly**

```bash
uv run python -c "from strategy_api.api.main import app; print(app.title)"
```

Expected output: `strategy-api`

- [ ] **Step 8: Commit**

```bash
git add apps/strategy-api/src/strategy_api/api/main.py \
        apps/strategy-api/src/strategy_api/api/routes/health.py \
        apps/strategy-api/src/strategy_api/api/routes/candles.py \
        apps/strategy-api/tests/unit/api/test_health.py
git commit -m "feat(strategy-api): add FastAPI app + /health endpoint"
```

---

## Group E — REST + WebSocket Routes (TDD with httpx)

### Task 8: `GET /api/candles` endpoint (TDD)

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/routes/candles.py` (replace stub)
- Create: `apps/strategy-api/tests/unit/api/test_candles_route.py`

- [ ] **Step 1: Write failing test for GET endpoint**

Create `apps/strategy-api/tests/unit/api/test_candles_route.py`:

```python
"""HTTP-level tests for /api/candles.

We manually set `app.state.candle_manager` (rather than going through lifespan)
so tests are fast and deterministic — no background trade-consuming task runs.
"""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

import pytest
from httpx import ASGITransport, AsyncClient

from strategy_api.adapters.synthetic_trade_generator import SyntheticTradeGenerator
from strategy_api.api.deps import CandleManager
from strategy_api.api.main import app
from strategy_api.domain.candles import FPCandle, FPLevel


def _seed_candles(n: int) -> list[FPCandle]:
    out: list[FPCandle] = []
    for i in range(n):
        out.append(
            FPCandle(
                open_time=datetime(2024, 1, 1, 0, i, tzinfo=UTC),
                close_time=datetime(2024, 1, 1, 0, i + 1, tzinfo=UTC),
                open=Decimal(f"{65000 + i}"),
                high=Decimal(f"{65050 + i}"),
                low=Decimal(f"{64950 + i}"),
                close=Decimal(f"{65010 + i}"),
                total_volume=Decimal("1"),
                delta=Decimal("0"),
                levels=[FPLevel(price=Decimal("65000"), buy_vol=Decimal("1"), sell_vol=Decimal("0"))],
                is_closed=True,
            )
        )
    return out


def _install_manager_with(candles: list[FPCandle]) -> CandleManager:
    """Create a fresh CandleManager (no background task) and attach to app.state."""
    gen = SyntheticTradeGenerator("BTCUSDT", tick_interval_s=0.0)
    manager = CandleManager(gen, interval_s=60.0, forming_push_interval_s=5.0)
    for c in candles:
        manager._closed.append(c)
    app.state.candle_manager = manager
    return manager


@pytest.mark.asyncio
async def test_get_candles_returns_seeded_candles() -> None:
    _install_manager_with(_seed_candles(3))
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=1m&limit=10")
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)
    assert len(data) == 3
    assert data[0]["open"] == "65000"
    assert data[0]["is_closed"] is True
    assert data[0]["levels"][0]["price"] == "65000"


@pytest.mark.asyncio
async def test_get_candles_respects_limit() -> None:
    _install_manager_with(_seed_candles(10))
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=1m&limit=3")
    assert r.status_code == 200
    assert len(r.json()) == 3


@pytest.mark.asyncio
async def test_get_candles_rejects_unsupported_interval() -> None:
    _install_manager_with([])
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=5m")
    assert r.status_code == 400


@pytest.mark.asyncio
async def test_get_candles_rejects_limit_above_500() -> None:
    _install_manager_with([])
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/candles?symbol=BTCUSDT&interval=1m&limit=501")
    assert r.status_code == 400
```

- [ ] **Step 2: Run test to verify it fails**

```bash
uv run pytest tests/unit/api/test_candles_route.py::test_get_candles_returns_seeded_candles -v
```

Expected: FAIL with 404 (route missing).

- [ ] **Step 3: Replace the `api/routes/candles.py` stub with the GET handler**

Overwrite `apps/strategy-api/src/strategy_api/api/routes/candles.py`:

```python
"""REST + WebSocket routes for footprint candles."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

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
    manager = request.app.state.candle_manager
    candles = manager.get_closed_candles(limit)
    return [FPCandleOut.from_domain(c) for c in candles]
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
uv run pytest tests/unit/api/test_candles_route.py -v
```

Expected: 4 passed.

- [ ] **Step 5: Commit**

```bash
git add apps/strategy-api/src/strategy_api/api/routes/candles.py \
        apps/strategy-api/tests/unit/api/test_candles_route.py
git commit -m "feat(strategy-api): add GET /api/candles endpoint"
```

---

### Task 9: WebSocket `/ws/candles/{symbol}` endpoint (TDD)

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/routes/candles.py` (add WS handler)
- Modify: `apps/strategy-api/tests/unit/api/test_candles_route.py` (add WS tests)

- [ ] **Step 1: Add failing WS tests**

Append to `apps/strategy-api/tests/unit/api/test_candles_route.py`:

```python
from fastapi.testclient import TestClient


def test_ws_sends_snapshot_on_connect() -> None:
    # TestClient triggers lifespan → real CandleManager is created.
    # We seed _closed inside the context; background task won't fire within
    # our millisecond test window (interval_s=60, forming_push=5).
    with TestClient(app) as client:
        app.state.candle_manager._closed.clear()
        for c in _seed_candles(2):
            app.state.candle_manager._closed.append(c)
        with client.websocket_connect("/ws/candles/BTCUSDT?interval=1m") as ws:
            msg = ws.receive_json()
    assert msg["type"] == "snapshot"
    assert isinstance(msg["candles"], list)
    assert len(msg["candles"]) == 2
    assert msg["candles"][0]["open"] == "65000"


def test_ws_rejects_unsupported_interval() -> None:
    with TestClient(app) as client:
        with pytest.raises(Exception):
            with client.websocket_connect("/ws/candles/BTCUSDT?interval=5m"):
                pass
```

- [ ] **Step 2: Run the WS tests to verify they fail**

```bash
uv run pytest tests/unit/api/test_candles_route.py::test_ws_sends_snapshot_on_connect -v
```

Expected: FAIL — route not found / 404.

- [ ] **Step 3: Add WebSocket handler to `api/routes/candles.py`**

Append to `apps/strategy-api/src/strategy_api/api/routes/candles.py`:

```python
from fastapi import WebSocket, WebSocketDisconnect, status


@router.websocket("/ws/candles/{symbol}")
async def ws_candles(websocket: WebSocket, symbol: str, interval: str = "1m") -> None:
    if interval != "1m":
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="unsupported interval")
        return
    manager = websocket.app.state.candle_manager
    await manager.connect(websocket)
    try:
        while True:
            # Keep connection alive — ignore any client messages for now.
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        await manager.disconnect(websocket)
```

- [ ] **Step 4: Run WS tests to verify they pass**

```bash
uv run pytest tests/unit/api/test_candles_route.py -v
```

Expected: 6 passed (4 HTTP + 2 WS).

- [ ] **Step 5: Run full strategy-api suite**

```bash
uv run pytest -q
```

Expected: all tests pass (Phase 3 + Phase 4a).

- [ ] **Step 6: Smoke-test the running server**

```bash
uv run uvicorn strategy_api.api.main:app --host 0.0.0.0 --port 8000 &
UVICORN_PID=$!
sleep 3
curl -s http://localhost:8000/health
echo
# After ~65s a closed candle should be available:
sleep 65
curl -s "http://localhost:8000/api/candles?symbol=BTCUSDT&interval=1m&limit=5" | head -c 500
echo
kill $UVICORN_PID
```

Expected:
- First curl: `{"status":"ok"}`
- Second curl: JSON list containing at least one candle object with `open_time`, `levels`, etc.

- [ ] **Step 7: Commit**

```bash
git add apps/strategy-api/src/strategy_api/api/routes/candles.py \
        apps/strategy-api/tests/unit/api/test_candles_route.py
git commit -m "feat(strategy-api): add WS /ws/candles/{symbol} with snapshot on connect"
```

---

## Group F — Docker Infrastructure

### Task 10: Dockerfile + docker-compose service + `.env.example`

**Files:**
- Create: `apps/strategy-api/Dockerfile`
- Create: `apps/strategy-api/.dockerignore`
- Modify: `apps/folio/docker-compose.yml`
- Modify: `apps/folio/.env.example`

- [ ] **Step 1: Create `apps/strategy-api/Dockerfile`**

```dockerfile
FROM python:3.12-slim

# uv — fast package install
RUN pip install --no-cache-dir uv==0.5.8

WORKDIR /app

# Copy dependency manifests first for better layer caching
COPY pyproject.toml uv.lock README.md ./

# Install deps (no dev) into a project-local .venv
RUN uv sync --frozen --no-dev

# Copy source
COPY src/ ./src/

# Healthcheck helper
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

EXPOSE 8000

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

CMD ["uv", "run", "uvicorn", "strategy_api.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

- [ ] **Step 2: Create `apps/strategy-api/.dockerignore`**

```
.venv/
__pycache__/
*.pyc
.pytest_cache/
.ruff_cache/
.mypy_cache/
tests/
.git/
```

- [ ] **Step 3: Modify `apps/folio/docker-compose.yml`**

Replace the entire file contents with:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: folio-postgres
    environment:
      POSTGRES_USER: folio
      POSTGRES_PASSWORD: folio123
      POSTGRES_DB: folio
    ports:
      - "5434:5432"
    volumes:
      - folio_pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U folio -d folio"]
      interval: 5s
      timeout: 3s
      retries: 5

  strategy-api:
    build:
      context: ../strategy-api
      dockerfile: Dockerfile
    container_name: folio-strategy-api
    ports:
      - "8000:8000"
    environment:
      PYTHONUNBUFFERED: "1"
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/health"]
      interval: 10s
      timeout: 5s
      retries: 3

volumes:
  folio_pgdata:
```

- [ ] **Step 4: Modify `apps/folio/.env.example`**

Append to `apps/folio/.env.example`:

```
# strategy-api (Phase 4a) — used by next.config.ts rewrites
STRATEGY_API_URL="http://localhost:8000"
```

- [ ] **Step 5: Build the image**

```bash
cd apps/folio
docker compose build strategy-api
```

Expected: image builds to completion; last line `Successfully tagged folio-strategy-api:...` or similar.

- [ ] **Step 6: Start the service, wait for healthy, probe `/health`**

```bash
docker compose up -d strategy-api
# Wait up to ~30s for healthcheck
until [ "$(docker inspect --format '{{.State.Health.Status}}' folio-strategy-api 2>/dev/null)" = "healthy" ]; do
  sleep 2
done
curl -s http://localhost:8000/health
echo
docker compose down
```

Expected final curl output: `{"status":"ok"}`

- [ ] **Step 7: Commit**

```bash
git add apps/strategy-api/Dockerfile apps/strategy-api/.dockerignore \
        apps/folio/docker-compose.yml apps/folio/.env.example
git commit -m "infra(strategy-api): add Dockerfile + docker-compose service + env"
```

---

## Group G — Next.js Proxy (Rewrites)

### Task 11: Add `rewrites()` to `next.config.ts`

**Files:**
- Modify: `apps/folio/next.config.ts`

We use Next.js **rewrites** (not a `route.ts` handler) because rewrites natively handle WebSocket upgrades via the Next.js dev server and standalone-mode runtime — a route handler would require manually proxying the WS upgrade and is fragile. A single `/api/strategy/:path*` rewrite covers both the HTTP (`/api/candles`) and WebSocket (`/ws/candles/...`) paths on the upstream service.

- [ ] **Step 1: Edit `apps/folio/next.config.ts`**

Replace the current `nextConfig` declaration with:

```typescript
import type { NextConfig } from "next";

const STRATEGY_API_URL = process.env.STRATEGY_API_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/strategy/:path*",
        destination: `${STRATEGY_API_URL}/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      // Folio UI routes — moved under /folio/*
      { source: "/accounts", destination: "/folio/accounts", permanent: true },
      { source: "/accounts/:path*", destination: "/folio/accounts/:path*", permanent: true },
      { source: "/investments", destination: "/folio/investments", permanent: true },
      { source: "/investments/:path*", destination: "/folio/investments/:path*", permanent: true },
      { source: "/upload", destination: "/folio/upload", permanent: true },
      { source: "/upload/:path*", destination: "/folio/upload/:path*", permanent: true },
      { source: "/settings", destination: "/folio/settings", permanent: true },
      { source: "/settings/:path*", destination: "/folio/settings/:path*", permanent: true },
      // Folio API routes — moved under /api/folio/*
      { source: "/api/accounts", destination: "/api/folio/accounts", permanent: true },
      { source: "/api/accounts/:path*", destination: "/api/folio/accounts/:path*", permanent: true },
      { source: "/api/activity", destination: "/api/folio/activity", permanent: true },
      { source: "/api/activity/:path*", destination: "/api/folio/activity/:path*", permanent: true },
      { source: "/api/holdings", destination: "/api/folio/holdings", permanent: true },
      { source: "/api/holdings/:path*", destination: "/api/folio/holdings/:path*", permanent: true },
      { source: "/api/platforms", destination: "/api/folio/platforms", permanent: true },
      { source: "/api/platforms/:path*", destination: "/api/folio/platforms/:path*", permanent: true },
      { source: "/api/prices", destination: "/api/folio/prices", permanent: true },
      { source: "/api/prices/:path*", destination: "/api/folio/prices/:path*", permanent: true },
      { source: "/api/scan", destination: "/api/folio/scan", permanent: true },
      { source: "/api/scan/:path*", destination: "/api/folio/scan/:path*", permanent: true },
      { source: "/api/settings", destination: "/api/folio/settings", permanent: true },
      { source: "/api/settings/:path*", destination: "/api/folio/settings/:path*", permanent: true },
      { source: "/api/transactions", destination: "/api/folio/transactions", permanent: true },
      { source: "/api/transactions/:path*", destination: "/api/folio/transactions/:path*", permanent: true },
      { source: "/api/widgets", destination: "/api/folio/widgets", permanent: true },
      { source: "/api/widgets/:path*", destination: "/api/folio/widgets/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
```

- [ ] **Step 2: Verify the config is valid TypeScript**

```bash
cd apps/folio
pnpm tsc --noEmit
```

Expected: no errors output.

- [ ] **Step 3: Manually smoke-test the rewrite (with strategy-api running)**

```bash
# In one terminal:
cd apps/strategy-api && uv run uvicorn strategy_api.api.main:app --port 8000 &
# In another terminal:
cd apps/folio && pnpm dev -p 3010 &
sleep 8
curl -s http://localhost:3010/api/strategy/health
echo
# Cleanup:
kill %1 %2 2>/dev/null || true
```

Expected: `{"status":"ok"}`

- [ ] **Step 4: Commit**

```bash
git add apps/folio/next.config.ts
git commit -m "feat(folio): add /api/strategy/* rewrites to strategy-api"
```

---

## Group H — Frontend Types + FootprintChart

### Task 12: TypeScript types (`components/strategy/types.ts`)

**Files:**
- Create: `apps/folio/src/components/strategy/types.ts`

- [ ] **Step 1: Create the types file**

Create `apps/folio/src/components/strategy/types.ts`:

```typescript
// Wire-format types for footprint candles. Decimals are strings to preserve precision.

export interface FPLevel {
  price: string;
  buy_vol: string;
  sell_vol: string;
}

export interface FPCandle {
  open_time: string;  // ISO 8601, e.g. "2024-01-01T00:00:00Z"
  close_time: string;
  open: string;
  high: string;
  low: string;
  close: string;
  total_volume: string;
  delta: string;
  levels: FPLevel[];
  is_closed: boolean;
}

export type WSMessage =
  | { type: "snapshot"; candles: FPCandle[] }
  | { type: "forming"; candle: FPCandle }
  | { type: "closed"; candle: FPCandle };
```

- [ ] **Step 2: Verify types compile**

```bash
cd apps/folio
pnpm tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add apps/folio/src/components/strategy/types.ts
git commit -m "feat(folio): add FPCandle/FPLevel TypeScript types"
```

---

### Task 13: FootprintChart component + Vitest test (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/FootprintChart.tsx`
- Create: `apps/folio/tests/strategy/FootprintChart.test.tsx`

- [ ] **Step 1: Write failing tests**

Create `apps/folio/tests/strategy/FootprintChart.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { buildChartOption, FootprintChart } from '@/components/strategy/FootprintChart'
import type { FPCandle } from '@/components/strategy/types'

// Mock echarts-for-react — we don't render a canvas in jsdom.
vi.mock('echarts-for-react', () => ({
  default: ({ option }: { option: unknown }) => (
    <div data-testid="chart" data-option-json={JSON.stringify({
      xAxisLen: Array.isArray((option as any)?.xAxis?.data) ? (option as any).xAxis.data.length : 0,
      seriesLen: Array.isArray((option as any)?.series) ? (option as any).series.length : 0,
    })} />
  ),
}))

function makeCandle(openTime: string, overrides: Partial<FPCandle> = {}): FPCandle {
  return {
    open_time: openTime,
    close_time: openTime,
    open: '65000',
    high: '65050',
    low: '64950',
    close: '65010',
    total_volume: '1.5',
    delta: '0.3',
    is_closed: true,
    levels: [{ price: '65000', buy_vol: '0.9', sell_vol: '0.6' }],
    ...overrides,
  }
}

describe('buildChartOption', () => {
  it('xAxis.data length matches candle count', () => {
    const candles = [0, 1, 2, 3, 4].map(i => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const option = buildChartOption(candles)
    expect((option.xAxis as any).data).toHaveLength(5)
  })

  it('candlestick series data uses [open, close, low, high] order', () => {
    const option = buildChartOption([makeCandle('2024-01-01T00:00:00Z')])
    const series = (option.series as any[])[0]
    expect(series.type).toBe('candlestick')
    expect(series.data[0]).toEqual([65000, 65010, 64950, 65050])
  })

  it('custom series has one data item per candle', () => {
    const candles = [0, 1, 2].map(i => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const option = buildChartOption(candles)
    const footprint = (option.series as any[])[1]
    expect(footprint.type).toBe('custom')
    expect(footprint.data).toHaveLength(3)
  })

  it('handles empty candle list without crashing', () => {
    const option = buildChartOption([])
    expect((option.xAxis as any).data).toEqual([])
    expect((option.series as any[])[0].data).toEqual([])
  })
})

describe('FootprintChart', () => {
  it('renders without crashing given a 5-candle fixture', () => {
    const candles = [0, 1, 2, 3, 4].map(i => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const { getByTestId } = render(<FootprintChart candles={candles} />)
    const chart = getByTestId('chart')
    expect(chart).toBeInTheDocument()
    const parsed = JSON.parse(chart.getAttribute('data-option-json') ?? '{}')
    expect(parsed.xAxisLen).toBe(5)
    expect(parsed.seriesLen).toBe(2)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd apps/folio
pnpm vitest run tests/strategy/FootprintChart.test.tsx
```

Expected: FAIL — module `@/components/strategy/FootprintChart` not found.

- [ ] **Step 3: Implement `FootprintChart.tsx`**

Create `apps/folio/src/components/strategy/FootprintChart.tsx`:

```tsx
'use client'

import ReactECharts from 'echarts-for-react'
import type { FPCandle } from './types'

export interface FootprintChartProps {
  candles: FPCandle[]
  height?: number
  bucketSize?: number
}

export function buildChartOption(candles: FPCandle[], bucketSize: number = 10): Record<string, unknown> {
  let maxVol = 0.001
  for (const c of candles) {
    for (const lv of c.levels) {
      const b = parseFloat(lv.buy_vol)
      const s = parseFloat(lv.sell_vol)
      if (b > maxVol) maxVol = b
      if (s > maxVol) maxVol = s
    }
  }

  return {
    animation: false,
    grid: { left: 60, right: 20, top: 20, bottom: 60 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
    },
    xAxis: {
      type: 'category',
      data: candles.map(c => c.open_time),
      axisLabel: {
        formatter: (val: string) => {
          const d = new Date(val)
          return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
        },
        rotate: 45,
      },
    },
    yAxis: {
      type: 'value',
      scale: true,
      splitLine: { show: true, lineStyle: { color: '#2a2a2a' } },
    },
    series: [
      {
        name: 'OHLC',
        type: 'candlestick',
        data: candles.map(c => [
          parseFloat(c.open),
          parseFloat(c.close),
          parseFloat(c.low),
          parseFloat(c.high),
        ]),
        itemStyle: {
          color: '#26a69a',
          color0: '#ef5350',
          borderColor: '#26a69a',
          borderColor0: '#ef5350',
        },
        z: 1,
      },
      {
        name: 'Footprint',
        type: 'custom',
        data: candles.map((_, i) => i),
        renderItem: (params: any, api: any) => {
          const idx = params.dataIndex as number
          const candle = candles[idx]
          if (!candle || candle.levels.length === 0) {
            return { type: 'group', children: [] }
          }
          const candleWidth = api.size([1, 0])[0] * 0.8
          const children: unknown[] = []
          for (const level of candle.levels) {
            const price = parseFloat(level.price)
            const [cx, y1] = api.coord([idx, price])
            const [, y2] = api.coord([idx, price + bucketSize])
            const top = Math.min(y1, y2)
            const h = Math.max(Math.abs(y2 - y1), 1)
            const buy = parseFloat(level.buy_vol)
            const sell = parseFloat(level.sell_vol)
            if (buy > 0) {
              const w = (buy / maxVol) * (candleWidth / 2)
              children.push({
                type: 'rect',
                shape: { x: cx - w, y: top, width: w, height: h },
                style: { fill: '#26a69a', opacity: 0.65 },
              })
            }
            if (sell > 0) {
              const w = (sell / maxVol) * (candleWidth / 2)
              children.push({
                type: 'rect',
                shape: { x: cx, y: top, width: w, height: h },
                style: { fill: '#ef5350', opacity: 0.65 },
              })
            }
          }
          return { type: 'group', children }
        },
        z: 5,
      },
    ],
  }
}

export function FootprintChart({ candles, height = 600, bucketSize = 10 }: FootprintChartProps) {
  const option = buildChartOption(candles, bucketSize)
  return (
    <ReactECharts
      option={option}
      style={{ height: `${height}px`, width: '100%' }}
      notMerge
      lazyUpdate
    />
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
pnpm vitest run tests/strategy/FootprintChart.test.tsx
```

Expected: 5 passed.

- [ ] **Step 5: Run full folio test suite to confirm no regressions**

```bash
pnpm vitest run
```

Expected: all prior tests pass + 5 new tests.

- [ ] **Step 6: Typecheck**

```bash
pnpm tsc --noEmit
```

Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add apps/folio/src/components/strategy/FootprintChart.tsx \
        apps/folio/tests/strategy/FootprintChart.test.tsx
git commit -m "feat(folio): add FootprintChart component with ECharts custom series"
```

---

## Group I — Strategy Page (WebSocket Wiring)

### Task 14: `/strategy/[symbol]` page with WebSocket client

**Files:**
- Create: `apps/folio/src/app/strategy/[symbol]/page.tsx`

- [ ] **Step 1: Create the dynamic-route client page**

Create `apps/folio/src/app/strategy/[symbol]/page.tsx`:

```tsx
'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { FootprintChart } from '@/components/strategy/FootprintChart'
import type { FPCandle, WSMessage } from '@/components/strategy/types'

type Interval = '1m' | '5m' | '15m'
type ConnState = 'connecting' | 'open' | 'closed'

const WINDOW_SIZE = 200

export default function StrategySymbolPage() {
  const { symbol: rawSymbol } = useParams<{ symbol: string }>()
  const symbol = (rawSymbol ?? 'BTCUSDT').toUpperCase()

  const [interval, setInterval_] = useState<Interval>('1m')
  const [candles, setCandles] = useState<FPCandle[]>([])
  const [conn, setConn] = useState<ConnState>('connecting')
  const [error, setError] = useState<string | null>(null)
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const url = `${proto}://${window.location.host}/api/strategy/ws/candles/${symbol}?interval=${interval}`
    let cancelled = false
    setCandles([])
    setConn('connecting')
    setError(null)

    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => {
      if (cancelled) return
      setConn('open')
    }

    ws.onmessage = (ev) => {
      if (cancelled) return
      let msg: WSMessage
      try {
        msg = JSON.parse(ev.data)
      } catch {
        return
      }
      setCandles((prev) => applyMessage(prev, msg))
    }

    ws.onerror = () => {
      if (cancelled) return
      setError('websocket error')
    }

    ws.onclose = () => {
      if (cancelled) return
      setConn('closed')
    }

    return () => {
      cancelled = true
      ws.close()
      wsRef.current = null
    }
  }, [symbol, interval])

  const headerStatus = useMemo(() => {
    if (conn === 'connecting') return 'connecting…'
    if (conn === 'open') return 'live'
    return 'disconnected'
  }, [conn])

  return (
    <section style={{ maxWidth: 1200, margin: '0 auto', padding: '16px 0' }}>
      <Link
        href="/strategy"
        style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none' }}
      >
        ← strategy
      </Link>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          margin: '12px 0 16px',
        }}
      >
        <div>
          <h1 style={{ fontSize: 24, margin: 0 }}>{symbol}</h1>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 0' }}>
            footprint · {candles.length} candles · {headerStatus}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['1m', '5m', '15m'] as Interval[]).map((v) => (
            <button
              key={v}
              disabled={v !== '1m'}
              onClick={() => v === '1m' && setInterval_(v)}
              title={v === '1m' ? '' : 'coming in Phase 4b'}
              className={`pill ${interval === v ? 'pill-active' : 'pill-inactive'}`}
              style={{
                border: 'none',
                cursor: v === '1m' ? 'pointer' : 'not-allowed',
                opacity: v === '1m' ? 1 : 0.4,
              }}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          style={{
            padding: '10px 14px',
            marginBottom: 12,
            borderRadius: 8,
            background: 'var(--warning-bg)',
            color: 'var(--negative)',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {candles.length === 0 ? (
        <div
          style={{
            height: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid var(--border)',
            borderRadius: 8,
          }}
        >
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            {conn === 'connecting' ? 'Connecting to strategy-api…' : 'No candles yet'}
          </p>
        </div>
      ) : (
        <FootprintChart candles={candles} height={600} />
      )}
    </section>
  )
}

function applyMessage(prev: FPCandle[], msg: WSMessage): FPCandle[] {
  if (msg.type === 'snapshot') {
    return msg.candles.slice(-WINDOW_SIZE)
  }
  if (msg.type === 'forming') {
    const next = [...prev]
    const last = next[next.length - 1]
    if (last && !last.is_closed) {
      next[next.length - 1] = msg.candle
    } else {
      next.push(msg.candle)
      if (next.length > WINDOW_SIZE) next.shift()
    }
    return next
  }
  // closed
  const next = [...prev]
  const last = next[next.length - 1]
  if (last && !last.is_closed) {
    next[next.length - 1] = msg.candle
  } else {
    next.push(msg.candle)
  }
  if (next.length > WINDOW_SIZE) next.shift()
  return next
}
```

- [ ] **Step 2: Verify typecheck + lint**

```bash
cd apps/folio
pnpm tsc --noEmit
pnpm lint
```

Expected: both commands exit 0 with no errors.

- [ ] **Step 3: Full end-to-end smoke test**

Start both services:

```bash
cd apps/folio
docker compose up -d strategy-api
until [ "$(docker inspect --format '{{.State.Health.Status}}' folio-strategy-api 2>/dev/null)" = "healthy" ]; do sleep 2; done
pnpm dev -p 3010 &
DEV_PID=$!
sleep 8
```

Then open `http://localhost:3010/strategy/BTCUSDT` in a browser and verify:

1. The page loads with the header `BTCUSDT · footprint · 0 candles · connecting…`
2. Within a few seconds, the header updates to `… live` and the chart area either shows the "No candles yet" placeholder (if no candles have closed yet) or a chart with candles.
3. Wait ~70 seconds — a closed candle should appear (visible via header candle count incrementing + chart rendering).
4. Every ~5s, the forming candle should update (last candle's levels change subtly — observable because the page re-renders).

Clean up:

```bash
kill $DEV_PID 2>/dev/null || true
docker compose down
```

- [ ] **Step 4: Commit**

```bash
git add apps/folio/src/app/strategy/[symbol]/page.tsx
git commit -m "feat(folio): add /strategy/[symbol] page with live footprint chart"
```

---

## Final: Definition of Done

After all 14 tasks are committed, verify the spec's Definition of Done:

- [ ] **Final step 1: Run full backend test suite**

```bash
cd apps/strategy-api
uv run pytest -q
```

Expected: all tests pass (Phase 3 + Phase 4a).

- [ ] **Final step 2: Run full frontend test suite + typecheck + lint**

```bash
cd apps/folio
pnpm vitest run
pnpm tsc --noEmit
pnpm lint
```

Expected: all pass.

- [ ] **Final step 3: End-to-end docker smoke**

```bash
cd apps/folio
docker compose up -d
until [ "$(docker inspect --format '{{.State.Health.Status}}' folio-strategy-api)" = "healthy" ]; do sleep 2; done
pnpm dev -p 3010 &
```

Then load `http://localhost:3010/strategy/BTCUSDT` in a browser and confirm:

1. Chart area appears
2. Header shows "live"
3. A closed candle appears within 70 seconds
4. The forming candle visibly updates every ~5s
5. No console errors in the browser or `docker compose logs strategy-api`

Clean up: `kill %1 && docker compose down`.

---

## Out of Scope (Phase 4b)

- Real Binance WebSocket/REST adapter
- MinIO Parquet storage
- Postgres `RecordingSession` table (still deferred from Phase 3)
- `5m` / `15m` intervals
- Symbol switcher UI
- Auth on strategy routes
- `SessionRepository.close()` status parameter fix (Phase 3 debt)
