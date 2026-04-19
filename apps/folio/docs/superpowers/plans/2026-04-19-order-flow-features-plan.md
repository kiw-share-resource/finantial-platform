# Order Flow Features (Spec #2, trade-only v1) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compute 8 trade-only order-flow features per symbol in real time, deliver them alongside candles on the existing `/ws/candles/{symbol}` stream, and surface them on `/strategy/[symbol]` via a Feature Inspector drawer with formulas, explanations, and sparklines.

**Architecture:** Pure functions in `strategy_api/domain/features/` (no I/O), orchestrated by `FeatureAggregator` in `strategy_api/application/`. `CandleManager` constructs one aggregator per symbol and calls `.on_trade()` / `.on_close()` from its existing hot path. Features ride on the existing snapshot / forming / closed WS messages under a new `features` key carrying current values + 30-deep history per feature. Frontend drawer and sparklines live under `apps/folio/src/components/strategy/` (strategy bounded context only).

**Tech Stack:** Python 3.12 + FastAPI + pytest + hypothesis. React 19 + Next.js 16 + TypeScript + Vitest + Testing Library.

**Spec:** `apps/folio/docs/superpowers/specs/2026-04-19-order-flow-features-design.md`

---

## File Structure

**Created:**
- `apps/strategy-api/src/strategy_api/domain/features/__init__.py` — re-exports + `FeatureName` enum + `FeatureSnapshot` dataclass.
- `apps/strategy-api/src/strategy_api/domain/features/delta.py` — `delta_trade`, `delta_bar`, `cvd`.
- `apps/strategy-api/src/strategy_api/domain/features/profile.py` — `poc`, `value_area`, `stacked_imbalance_len`.
- `apps/strategy-api/src/strategy_api/domain/features/slope.py` — `cvd_slope`.
- `apps/strategy-api/src/strategy_api/domain/features/divergence.py` — `price_cvd_divergence`.
- `apps/strategy-api/src/strategy_api/application/feature_aggregator.py` — `FeatureAggregator`.
- `apps/strategy-api/tests/unit/domain/features/__init__.py`
- `apps/strategy-api/tests/unit/domain/features/test_delta.py`
- `apps/strategy-api/tests/unit/domain/features/test_profile.py`
- `apps/strategy-api/tests/unit/domain/features/test_slope.py`
- `apps/strategy-api/tests/unit/domain/features/test_divergence.py`
- `apps/strategy-api/tests/unit/application/test_feature_aggregator.py`
- `apps/strategy-api/tests/unit/api/test_ws_features_field.py`
- `apps/folio/src/components/strategy/sparkline.tsx`
- `apps/folio/src/components/strategy/featureExplanations.ts`
- `apps/folio/src/components/strategy/FeatureCard.tsx`
- `apps/folio/src/components/strategy/FeatureInspectorDrawer.tsx`
- `apps/folio/tests/strategy/sparkline.test.tsx`
- `apps/folio/tests/strategy/FeatureCard.test.tsx`
- `apps/folio/tests/strategy/FeatureInspectorDrawer.test.tsx`

**Modified:**
- `apps/strategy-api/src/strategy_api/api/routes/schemas.py` — add `FeatureSnapshotOut` + `FeatureHistoryOut`.
- `apps/strategy-api/src/strategy_api/api/deps.py` — `CandleManager.__init__` builds a `FeatureAggregator`; `_consume_trades` calls `aggregator.on_trade`; `_interval_close_loop` calls `aggregator.on_close`; broadcast methods attach the snapshot.
- `apps/folio/src/components/strategy/types.ts` — `WSMessage` variants gain optional `features`.
- `apps/folio/src/app/strategy/[symbol]/page.tsx` — extract features from incoming messages, keep last snapshot in state, mount the drawer.
- `apps/folio/src/app/strategy/order-flow/page.tsx` — add Value Area `IndicatorCard`; bump `GUIDE_VERSION` to `"v0.4.0"`; new CHANGELOG entry.
- `apps/strategy-api/pyproject.toml` — add `hypothesis` to the test group (already used by property tests elsewhere — confirm before adding; skip if already present).

**Unchanged:**
- `TradeRecorder`, `ParquetSink`, `RetentionJob`, replay route — features are live-only for v1.
- `FPCandle` / `FPLevel` / `TradeEvent` domain types — features read them; they do not change.

---

## Task 1: Dependencies + `hypothesis` in test group

**Files:**
- Modify: `apps/strategy-api/pyproject.toml`

- [ ] **Step 1: Check if hypothesis is already a dep**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
grep -E "^\s*\"?hypothesis" pyproject.toml || echo "MISSING"
```

- [ ] **Step 2: Add hypothesis if missing**

If `MISSING`, edit `apps/strategy-api/pyproject.toml` — add `"hypothesis>=6.100"` to `[dependency-groups].dev` (or `[project.optional-dependencies].dev`, whichever the file already uses).

- [ ] **Step 3: Sync**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv sync --dev
```

Expected: clean sync, no errors.

- [ ] **Step 4: Commit (skip if no changes)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/pyproject.toml apps/strategy-api/uv.lock
git -c commit.gpgsign=false commit -m "chore(strategy-api): add hypothesis for property-based feature tests" || true
```

---

## Task 2: `delta_trade` / `delta_bar` / `cvd` pure functions (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/domain/features/__init__.py`
- Create: `apps/strategy-api/src/strategy_api/domain/features/delta.py`
- Create: `apps/strategy-api/tests/unit/domain/features/__init__.py`
- Create: `apps/strategy-api/tests/unit/domain/features/test_delta.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/domain/features/__init__.py` (empty).

Create `apps/strategy-api/tests/unit/domain/features/test_delta.py`:

```python
"""Unit tests for delta / CVD pure functions."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

import pytest
from hypothesis import given
from hypothesis import strategies as st

from strategy_api.domain.candles import FPLevel
from strategy_api.domain.events import TradeEvent
from strategy_api.domain.features.delta import cvd, delta_bar, delta_trade


def _mk_trade(ts_ns: int, price: str, qty: str, *, is_buyer_maker: bool) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=ts_ns,
        symbol="BTCUSDT",
        trade_id=ts_ns,
        price=Decimal(price),
        quantity=Decimal(qty),
        is_buyer_maker=is_buyer_maker,
    )


def _mk_level(price: str, buy_vol: str, sell_vol: str) -> FPLevel:
    return FPLevel(price=Decimal(price), buy_vol=Decimal(buy_vol), sell_vol=Decimal(sell_vol))


# ----- delta_trade -----

def test_delta_trade_buyer_aggressor_positive() -> None:
    # is_buyer_maker=False means the BUYER took liquidity = buyer-initiated = +qty
    t = _mk_trade(1, "65000", "1.5", is_buyer_maker=False)
    assert delta_trade(t) == Decimal("1.5")


def test_delta_trade_seller_aggressor_negative() -> None:
    t = _mk_trade(1, "65000", "1.5", is_buyer_maker=True)
    assert delta_trade(t) == Decimal("-1.5")


# ----- cvd -----

def test_cvd_empty_returns_zero() -> None:
    assert cvd([]) == Decimal("0")


def test_cvd_sums_signed_sizes() -> None:
    trades = [
        _mk_trade(1, "65000", "1", is_buyer_maker=False),  # +1
        _mk_trade(2, "65010", "2", is_buyer_maker=False),  # +2
        _mk_trade(3, "65020", "1", is_buyer_maker=True),   # -1
    ]
    assert cvd(trades) == Decimal("2")


def test_cvd_since_ns_filters_older_trades() -> None:
    trades = [
        _mk_trade(100, "65000", "5", is_buyer_maker=False),  # excluded
        _mk_trade(200, "65010", "1", is_buyer_maker=False),  # +1
        _mk_trade(300, "65020", "2", is_buyer_maker=True),   # -2
    ]
    assert cvd(trades, since_ns=150) == Decimal("-1")


@given(st.lists(st.tuples(st.decimals(min_value=1, max_value=100, places=2), st.booleans()), min_size=0, max_size=50))
def test_cvd_antisymmetric_under_sign_flip(pairs: list) -> None:
    trades = [_mk_trade(i, "100", str(q), is_buyer_maker=m) for i, (q, m) in enumerate(pairs)]
    flipped = [_mk_trade(i, "100", str(q), is_buyer_maker=not m) for i, (q, m) in enumerate(pairs)]
    assert cvd(trades) == -cvd(flipped)


# ----- delta_bar -----

def test_delta_bar_sums_buy_minus_sell_across_levels() -> None:
    levels = [
        _mk_level("100", "3", "1"),   # +2
        _mk_level("101", "1", "4"),   # -3
        _mk_level("102", "5", "0"),   # +5
    ]
    assert delta_bar(levels) == Decimal("4")


def test_delta_bar_empty_levels_zero() -> None:
    assert delta_bar([]) == Decimal("0")
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run pytest tests/unit/domain/features/test_delta.py -q
```

Expected: `ModuleNotFoundError: No module named 'strategy_api.domain.features'`.

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/domain/features/__init__.py` (empty for now — filled in Task 6).

Create `apps/strategy-api/src/strategy_api/domain/features/delta.py`:

```python
"""Delta and cumulative volume delta pure functions.

Binance convention:
    is_buyer_maker == True  →  aggressor was the SELLER (seller-initiated)
    is_buyer_maker == False →  aggressor was the BUYER  (buyer-initiated)

Signed size `Δ` is +qty when buyer-initiated, −qty otherwise.
CVD is the running sum of Δ over a window of trades.
"""

from __future__ import annotations

from collections.abc import Sequence
from decimal import Decimal

from strategy_api.domain.candles import FPLevel
from strategy_api.domain.events import TradeEvent


def delta_trade(trade: TradeEvent) -> Decimal:
    """Signed size of a single trade. +qty if buyer-initiated, −qty otherwise."""
    return -trade.quantity if trade.is_buyer_maker else trade.quantity


def cvd(trades: Sequence[TradeEvent], since_ns: int | None = None) -> Decimal:
    """Cumulative volume delta over a trade window, optionally filtered by since_ns (exclusive)."""
    total = Decimal("0")
    for t in trades:
        if since_ns is not None and t.timestamp_ns <= since_ns:
            continue
        total += delta_trade(t)
    return total


def delta_bar(levels: Sequence[FPLevel]) -> Decimal:
    """Per-candle delta: sum of (buy_vol − sell_vol) across all price levels."""
    total = Decimal("0")
    for lv in levels:
        total += lv.buy_vol - lv.sell_vol
    return total
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/domain/features/test_delta.py -q
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/features/__init__.py \
        apps/strategy-api/src/strategy_api/domain/features/delta.py \
        apps/strategy-api/tests/unit/domain/features/__init__.py \
        apps/strategy-api/tests/unit/domain/features/test_delta.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): delta_trade / delta_bar / cvd pure functions"
```

---

## Task 3: `poc` / `value_area` / `stacked_imbalance_len` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/domain/features/profile.py`
- Create: `apps/strategy-api/tests/unit/domain/features/test_profile.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/domain/features/test_profile.py`:

```python
"""Unit tests for volume-profile features: PoC, Value Area, Stacked Imbalance."""

from __future__ import annotations

from decimal import Decimal

import pytest

from strategy_api.domain.candles import FPLevel
from strategy_api.domain.features.profile import poc, stacked_imbalance_len, value_area


def _lv(price: str, buy: str, sell: str) -> FPLevel:
    return FPLevel(price=Decimal(price), buy_vol=Decimal(buy), sell_vol=Decimal(sell))


# ----- poc -----

def test_poc_returns_price_with_max_total_volume() -> None:
    levels = [_lv("100", "1", "2"), _lv("101", "3", "5"), _lv("102", "1", "0")]
    # totals: 3, 8, 1 → PoC = 101
    assert poc(levels) == Decimal("101")


def test_poc_empty_returns_none() -> None:
    assert poc([]) is None


def test_poc_ties_return_lowest_price() -> None:
    # stable tie-break: first-seen wins (scan low→high here)
    levels = [_lv("100", "2", "2"), _lv("101", "2", "2")]
    assert poc(levels) == Decimal("100")


# ----- value_area -----

def test_value_area_single_level() -> None:
    levels = [_lv("100", "5", "5")]  # 10 total, PoC=100
    assert value_area(levels, Decimal("0.7")) == (Decimal("100"), Decimal("100"))


def test_value_area_70_percent_contiguous() -> None:
    # Levels 100..104, volumes 1, 8, 1, 1, 1 → total 12, 70% = 8.4
    # PoC=101. Expand outward taking the larger neighbor each step.
    # 101 (8)  →  cumulative 8 (< 8.4)  →  neighbors: 100 (1), 102 (1) → tie, go down
    # 100..101 (9) ≥ 8.4 → VAL=100, VAH=101
    levels = [_lv("100", "1", "0"), _lv("101", "4", "4"), _lv("102", "1", "0"),
              _lv("103", "1", "0"), _lv("104", "1", "0")]
    assert value_area(levels, Decimal("0.7")) == (Decimal("100"), Decimal("101"))


def test_value_area_empty_returns_none() -> None:
    assert value_area([], Decimal("0.7")) is None


def test_value_area_coverage_100_returns_full_range() -> None:
    levels = [_lv("100", "1", "0"), _lv("101", "2", "0"), _lv("102", "1", "0")]
    assert value_area(levels, Decimal("1.0")) == (Decimal("100"), Decimal("102"))


def test_value_area_val_le_poc_le_vah() -> None:
    levels = [_lv("100", "1", "1"), _lv("101", "5", "5"), _lv("102", "1", "1"),
              _lv("103", "3", "3")]
    va = value_area(levels, Decimal("0.7"))
    assert va is not None
    val, vah = va
    assert val <= poc(levels) <= vah  # type: ignore[operator]


# ----- stacked_imbalance_len -----

def test_stacked_imbalance_len_detects_run_of_three() -> None:
    # ask_vol = buy_vol (aggressors lifted ask).
    # Stacked ask-dominant imbalance: 3+ consecutive levels with buy_vol >= 3× sell_vol.
    levels = [
        _lv("100", "5", "1"),   # 5× — ask dominant
        _lv("101", "6", "1"),   # 6×
        _lv("102", "7", "1"),   # 7×
        _lv("103", "1", "5"),   # not ask-dominant; run ends
    ]
    assert stacked_imbalance_len(levels, min_ratio=Decimal("3")) == 3


def test_stacked_imbalance_len_bid_side_run() -> None:
    # Mirror: bid-dominant stacked imbalance also counts (take max of the two sides).
    levels = [
        _lv("100", "1", "5"),
        _lv("101", "1", "6"),
        _lv("102", "1", "7"),
        _lv("103", "1", "8"),
    ]
    assert stacked_imbalance_len(levels, min_ratio=Decimal("3")) == 4


def test_stacked_imbalance_len_returns_longest_run() -> None:
    levels = [
        _lv("100", "5", "1"),  # ask 5×
        _lv("101", "6", "1"),  # ask 6×
        _lv("102", "1", "1"),  # neutral — break
        _lv("103", "5", "1"),  # ask 5×
        _lv("104", "6", "1"),  # ask 6×
        _lv("105", "7", "1"),  # ask 7× → run of 3
    ]
    assert stacked_imbalance_len(levels, min_ratio=Decimal("3")) == 3


def test_stacked_imbalance_len_no_stack_returns_zero() -> None:
    levels = [_lv("100", "2", "1"), _lv("101", "1", "2")]
    assert stacked_imbalance_len(levels, min_ratio=Decimal("3")) == 0


def test_stacked_imbalance_len_empty_returns_zero() -> None:
    assert stacked_imbalance_len([], min_ratio=Decimal("3")) == 0
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/domain/features/test_profile.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/domain/features/profile.py`:

```python
"""Volume-profile features: Point of Control, Value Area, Stacked Imbalance.

All operate on a sorted-by-price list of FPLevel from one footprint candle.
"""

from __future__ import annotations

from collections.abc import Sequence
from decimal import Decimal

from strategy_api.domain.candles import FPLevel


def _total(lv: FPLevel) -> Decimal:
    return lv.buy_vol + lv.sell_vol


def poc(levels: Sequence[FPLevel]) -> Decimal | None:
    """Price of the level with maximum total volume. None if empty. Ties → lowest price."""
    if not levels:
        return None
    best: FPLevel | None = None
    best_total = Decimal("-1")
    # iterate in price-ascending order so ties resolve to the lowest price
    for lv in sorted(levels, key=lambda x: x.price):
        t = _total(lv)
        if t > best_total:
            best = lv
            best_total = t
    return best.price if best is not None else None


def value_area(
    levels: Sequence[FPLevel], coverage: Decimal = Decimal("0.7")
) -> tuple[Decimal, Decimal] | None:
    """VAL (low) and VAH (high) — the contiguous price range containing
    `coverage` fraction (default 70%) of the total volume, grown outward
    from the PoC.

    Tie-break when both neighbors have equal volume: expand downward.
    """
    if not levels:
        return None
    sorted_levels = sorted(levels, key=lambda x: x.price)
    n = len(sorted_levels)
    totals = [_total(lv) for lv in sorted_levels]
    grand = sum(totals, Decimal("0"))
    if grand <= 0:
        # degenerate: no volume — return PoC..PoC bounds
        return sorted_levels[0].price, sorted_levels[-1].price
    target = grand * coverage

    # find PoC index (lowest price among ties)
    poc_idx = 0
    best = totals[0]
    for i in range(1, n):
        if totals[i] > best:
            best = totals[i]
            poc_idx = i

    lo, hi = poc_idx, poc_idx
    cum = totals[poc_idx]
    while cum < target and (lo > 0 or hi < n - 1):
        down = totals[lo - 1] if lo > 0 else Decimal("-1")
        up = totals[hi + 1] if hi < n - 1 else Decimal("-1")
        if down < 0 and up < 0:
            break
        if down >= up:  # ties expand downward
            lo -= 1
            cum += down
        else:
            hi += 1
            cum += up
    return sorted_levels[lo].price, sorted_levels[hi].price


def stacked_imbalance_len(
    levels: Sequence[FPLevel], min_ratio: Decimal = Decimal("3")
) -> int:
    """Longest contiguous run of price levels where one side ≥ min_ratio × the other.

    Returns the max over ask-dominant runs and bid-dominant runs. A single level
    with zero on one side counts as dominant (treated as infinite ratio).
    """
    if not levels:
        return 0

    def dominant(lv: FPLevel) -> str:
        """Return 'ask' if buy_vol dominates, 'bid' if sell_vol dominates, '' otherwise."""
        b, s = lv.buy_vol, lv.sell_vol
        if s == 0 and b > 0:
            return "ask"
        if b == 0 and s > 0:
            return "bid"
        if s > 0 and b / s >= min_ratio:
            return "ask"
        if b > 0 and s / b >= min_ratio:
            return "bid"
        return ""

    sorted_levels = sorted(levels, key=lambda x: x.price)
    best = 0
    run = 0
    current: str = ""
    for lv in sorted_levels:
        d = dominant(lv)
        if d and d == current:
            run += 1
        elif d:
            current = d
            run = 1
        else:
            current = ""
            run = 0
        if run > best:
            best = run
    return best
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/domain/features/test_profile.py -q
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/features/profile.py \
        apps/strategy-api/tests/unit/domain/features/test_profile.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): poc / value_area / stacked_imbalance_len pure functions"
```

---

## Task 4: `cvd_slope` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/domain/features/slope.py`
- Create: `apps/strategy-api/tests/unit/domain/features/test_slope.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/domain/features/test_slope.py`:

```python
"""Unit tests for CVD slope."""

from __future__ import annotations

from decimal import Decimal

import pytest

from strategy_api.domain.features.slope import cvd_slope


def test_cvd_slope_empty_returns_zero() -> None:
    assert cvd_slope([], n=20) == Decimal("0")


def test_cvd_slope_single_value_returns_zero() -> None:
    assert cvd_slope([Decimal("5")], n=20) == Decimal("0")


def test_cvd_slope_uses_last_n_plus_one_points() -> None:
    # n=4 means slope = (last − value 4 bars ago) / 4
    # series: 0, 10, 20, 30, 40 → (40 - 0) / 4 = 10
    series = [Decimal(str(v)) for v in (0, 10, 20, 30, 40)]
    assert cvd_slope(series, n=4) == Decimal("10")


def test_cvd_slope_when_series_shorter_than_n_uses_available_span() -> None:
    # n=20 but only 3 points: slope = (20 - 0) / (3-1) = 10
    series = [Decimal("0"), Decimal("10"), Decimal("20")]
    assert cvd_slope(series, n=20) == Decimal("10")


def test_cvd_slope_negative_when_falling() -> None:
    series = [Decimal(str(v)) for v in (100, 80, 60, 40, 20)]
    # (20 - 100) / 4 = -20
    assert cvd_slope(series, n=4) == Decimal("-20")
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/domain/features/test_slope.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/domain/features/slope.py`:

```python
"""CVD slope — average change per bar over the last N closed bars."""

from __future__ import annotations

from collections.abc import Sequence
from decimal import Decimal


def cvd_slope(cvd_series: Sequence[Decimal], n: int = 20) -> Decimal:
    """End-to-end slope: (series[-1] − series[-(k+1)]) / k, where
    k = min(n, len(series) − 1). Returns 0 for series with fewer than
    2 points.
    """
    if len(cvd_series) < 2:
        return Decimal("0")
    k = min(n, len(cvd_series) - 1)
    return (cvd_series[-1] - cvd_series[-(k + 1)]) / Decimal(k)
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/domain/features/test_slope.py -q
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/features/slope.py \
        apps/strategy-api/tests/unit/domain/features/test_slope.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): cvd_slope pure function"
```

---

## Task 5: `price_cvd_divergence` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/domain/features/divergence.py`
- Create: `apps/strategy-api/tests/unit/domain/features/test_divergence.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/domain/features/test_divergence.py`:

```python
"""Unit tests for price × CVD divergence."""

from __future__ import annotations

from decimal import Decimal

import pytest

from strategy_api.domain.features.divergence import price_cvd_divergence


def _s(values: list[float]) -> list[Decimal]:
    return [Decimal(str(v)) for v in values]


def test_divergence_returns_none_for_short_series() -> None:
    assert price_cvd_divergence([], [], lookback=8) == "none"
    assert price_cvd_divergence(_s([1, 2]), _s([1, 2]), lookback=8) == "none"


def test_divergence_bullish_when_price_lower_low_cvd_higher_low() -> None:
    # price: pivot 1 at 100, pivot 2 at 95 (lower low)
    # cvd:  pivot 1 at -50, pivot 2 at -20 (higher low)
    closes = _s([100, 95, 100, 95, 100])
    cvds = _s([-50, -30, -40, -20, -30])
    assert price_cvd_divergence(closes, cvds, lookback=4) == "bullish"


def test_divergence_bearish_when_price_higher_high_cvd_lower_high() -> None:
    closes = _s([100, 110, 105, 115, 110])
    cvds = _s([50, 100, 80, 90, 85])
    assert price_cvd_divergence(closes, cvds, lookback=4) == "bearish"


def test_divergence_none_when_aligned() -> None:
    closes = _s([100, 110, 105, 115, 110])
    cvds = _s([50, 100, 80, 120, 115])  # both making higher highs
    assert price_cvd_divergence(closes, cvds, lookback=4) == "none"


def test_divergence_lookback_respected() -> None:
    # ancient divergence shouldn't count
    closes = _s([100, 90, 110, 115, 112])  # recent pivot is a high, earlier is a low
    cvds = _s([-50, -40, 100, 120, 115])
    # restricted to last 3 points: price hh+, cvd hh+ → none
    assert price_cvd_divergence(closes, cvds, lookback=3) == "none"
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/domain/features/test_divergence.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/domain/features/divergence.py`:

```python
"""Price × CVD divergence detector.

Bullish divergence: price makes a lower low while CVD makes a higher low.
Bearish divergence: price makes a higher high while CVD makes a lower high.

Pivots are identified as the min / max of the last `lookback` points and
the min / max of the preceding `lookback` points; divergence requires two
matching pivots (one in each half).
"""

from __future__ import annotations

from collections.abc import Sequence
from decimal import Decimal
from typing import Literal


def _split_pivots(
    series: Sequence[Decimal], lookback: int
) -> tuple[tuple[Decimal, Decimal], tuple[Decimal, Decimal]] | None:
    """Return ((low_earlier, high_earlier), (low_recent, high_recent)) or None."""
    recent = list(series[-lookback:])
    earlier = list(series[-2 * lookback : -lookback])
    if len(recent) < 2 or len(earlier) < 2:
        return None
    return (min(earlier), max(earlier)), (min(recent), max(recent))


def price_cvd_divergence(
    closes: Sequence[Decimal],
    cvds: Sequence[Decimal],
    lookback: int = 8,
) -> Literal["bullish", "bearish", "none"]:
    """Detect divergence between price (close) and cumulative delta."""
    if len(closes) < 2 * lookback or len(cvds) != len(closes):
        # allow partial windows: just need enough for two halves
        if len(closes) < 4 or len(cvds) != len(closes):
            return "none"
    # if len(closes) < 2 * lookback, shrink lookback to floor(len/2)
    lb = min(lookback, len(closes) // 2)
    p = _split_pivots(closes, lb)
    c = _split_pivots(cvds, lb)
    if p is None or c is None:
        return "none"
    (p_lo_earlier, p_hi_earlier), (p_lo_recent, p_hi_recent) = p
    (c_lo_earlier, c_hi_earlier), (c_lo_recent, c_hi_recent) = c

    # bullish: price lower-low, cvd higher-low
    if p_lo_recent < p_lo_earlier and c_lo_recent > c_lo_earlier:
        return "bullish"
    # bearish: price higher-high, cvd lower-high
    if p_hi_recent > p_hi_earlier and c_hi_recent < c_hi_earlier:
        return "bearish"
    return "none"
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/domain/features/test_divergence.py -q
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/features/divergence.py \
        apps/strategy-api/tests/unit/domain/features/test_divergence.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): price_cvd_divergence pure function"
```

---

## Task 6: `FeatureSnapshot` dataclass + package re-exports

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/domain/features/__init__.py`

- [ ] **Step 1: Write the module**

Replace `apps/strategy-api/src/strategy_api/domain/features/__init__.py` with:

```python
"""Pure-function order-flow features.

Each submodule holds one family of pure calculators (delta, profile,
slope, divergence). The :class:`FeatureSnapshot` dataclass is the wire-
independent record emitted by :class:`FeatureAggregator` on every WS
event.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal
from typing import Literal

from strategy_api.domain.features.delta import cvd, delta_bar, delta_trade
from strategy_api.domain.features.divergence import price_cvd_divergence
from strategy_api.domain.features.profile import poc, stacked_imbalance_len, value_area
from strategy_api.domain.features.slope import cvd_slope

DivergenceState = Literal["bullish", "bearish", "none"]

HISTORY_LENGTH = 30


@dataclass(frozen=True)
class FeatureSnapshot:
    """Snapshot of all 8 v1 features at a single point in time.

    `history` is a mapping from feature name to the last up-to-HISTORY_LENGTH
    values (oldest → newest). `value_area_bar` and `divergence` are not included
    in history (range and enum respectively — not meaningful as a sparkline).
    """

    delta_trade: Decimal
    cvd: Decimal
    delta_bar: Decimal
    poc_bar: Decimal | None
    value_area_bar: tuple[Decimal, Decimal] | None
    stacked_imb_len_bar: int
    cvd_slope_n: Decimal
    divergence: DivergenceState
    history: dict[str, list[Decimal]] = field(default_factory=dict)


__all__ = [
    "FeatureSnapshot",
    "HISTORY_LENGTH",
    "DivergenceState",
    "cvd",
    "delta_bar",
    "delta_trade",
    "poc",
    "price_cvd_divergence",
    "stacked_imbalance_len",
    "value_area",
    "cvd_slope",
]
```

- [ ] **Step 2: Run full domain-features test suite**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run pytest tests/unit/domain/features/ -q
```

Expected: all tests still pass.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/domain/features/__init__.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): FeatureSnapshot dataclass + features package re-exports"
```

---

## Task 7: `FeatureAggregator` (TDD)

**Files:**
- Create: `apps/strategy-api/src/strategy_api/application/feature_aggregator.py`
- Create: `apps/strategy-api/tests/unit/application/test_feature_aggregator.py`

- [ ] **Step 1: Write failing tests**

Create `apps/strategy-api/tests/unit/application/test_feature_aggregator.py`:

```python
"""Unit tests for FeatureAggregator orchestration."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from strategy_api.application.feature_aggregator import FeatureAggregator
from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.events import TradeEvent
from strategy_api.domain.features import HISTORY_LENGTH


def _trade(ts_ns: int, qty: str, *, is_buyer_maker: bool) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=ts_ns,
        symbol="BTCUSDT",
        trade_id=ts_ns,
        price=Decimal("65000"),
        quantity=Decimal(qty),
        is_buyer_maker=is_buyer_maker,
    )


def _candle(close_px: str, levels: list[tuple[str, str, str]]) -> FPCandle:
    fpls = [FPLevel(price=Decimal(p), buy_vol=Decimal(b), sell_vol=Decimal(s)) for p, b, s in levels]
    return FPCandle(
        open_time=datetime(2026, 4, 19, 10, 0, tzinfo=UTC),
        close_time=datetime(2026, 4, 19, 10, 1, tzinfo=UTC),
        open=Decimal(close_px),
        high=Decimal(close_px),
        low=Decimal(close_px),
        close=Decimal(close_px),
        total_volume=sum((Decimal(b) + Decimal(s) for _, b, s in levels), Decimal("0")),
        delta=sum((Decimal(b) - Decimal(s) for _, b, s in levels), Decimal("0")),
        levels=fpls,
        is_closed=True,
    )


def test_initial_snapshot_is_zeroed() -> None:
    agg = FeatureAggregator()
    snap = agg.snapshot()
    assert snap.delta_trade == Decimal("0")
    assert snap.cvd == Decimal("0")
    assert snap.delta_bar == Decimal("0")
    assert snap.poc_bar is None
    assert snap.value_area_bar is None
    assert snap.stacked_imb_len_bar == 0
    assert snap.cvd_slope_n == Decimal("0")
    assert snap.divergence == "none"


def test_on_trade_updates_delta_trade_and_cvd() -> None:
    agg = FeatureAggregator()
    agg.on_trade(_trade(1, "1.5", is_buyer_maker=False))   # +1.5
    agg.on_trade(_trade(2, "0.5", is_buyer_maker=True))    # -0.5
    snap = agg.snapshot()
    assert snap.delta_trade == Decimal("-0.5")
    assert snap.cvd == Decimal("1.0")


def test_on_close_updates_bar_features_and_history() -> None:
    agg = FeatureAggregator()
    candle = _candle("65000", [("64990", "5", "1"), ("65000", "6", "1"), ("65010", "1", "5")])
    agg.on_close(candle)
    snap = agg.snapshot()
    assert snap.delta_bar == Decimal("5")  # (5-1)+(6-1)+(1-5) = 5
    assert snap.poc_bar in (Decimal("64990"), Decimal("65000"))
    assert snap.stacked_imb_len_bar >= 2
    # history gets one sample appended for delta_bar, cvd, cvd_slope
    assert len(snap.history["delta_bar"]) == 1
    assert len(snap.history["cvd"]) == 1


def test_history_caps_at_history_length() -> None:
    agg = FeatureAggregator()
    for i in range(HISTORY_LENGTH + 10):
        agg.on_close(_candle("65000", [("65000", "1", "0")]))
    snap = agg.snapshot()
    assert len(snap.history["delta_bar"]) == HISTORY_LENGTH
    assert len(snap.history["cvd"]) == HISTORY_LENGTH


def test_cvd_slope_derived_from_history() -> None:
    agg = FeatureAggregator()
    # Every bar delta = +1, so CVD history = 1, 2, 3, ... slope tends to 1.
    for _ in range(25):
        agg.on_close(_candle("65000", [("65000", "1", "0")]))
    snap = agg.snapshot()
    assert snap.cvd_slope_n == Decimal("1")


def test_feature_aggregator_is_symbol_agnostic() -> None:
    # The aggregator doesn't care about symbols — CandleManager owns one per symbol.
    agg = FeatureAggregator()
    agg.on_trade(_trade(1, "1", is_buyer_maker=False))
    assert agg.snapshot().cvd == Decimal("1")
```

- [ ] **Step 2: Run — expect ModuleNotFoundError**

```bash
uv run pytest tests/unit/application/test_feature_aggregator.py -q
```

- [ ] **Step 3: Implement**

Create `apps/strategy-api/src/strategy_api/application/feature_aggregator.py`:

```python
"""FeatureAggregator — per-symbol live feature state.

Owned by CandleManager (one aggregator per whitelisted symbol). Updated
from the hot path: `.on_trade(trade)` on every aggTrade, `.on_close(candle)`
on every closed 1m bar. `.snapshot()` returns a frozen FeatureSnapshot
safe to serialize to the WS client.

Design note: this is the orchestrator; all math lives in
strategy_api.domain.features. This class owns only:
  - rolling windows (closed-candle history)
  - a 30-deep sparkline history per scalar feature
  - the `latest bar` levels for bar-scoped features
"""

from __future__ import annotations

from collections import deque
from collections.abc import Iterable
from decimal import Decimal
from typing import Deque

from strategy_api.domain.candles import FPCandle, FPLevel
from strategy_api.domain.events import TradeEvent
from strategy_api.domain.features import (
    HISTORY_LENGTH,
    FeatureSnapshot,
    cvd,
    cvd_slope,
    delta_bar,
    delta_trade,
    poc,
    price_cvd_divergence,
    stacked_imbalance_len,
    value_area,
)

# Features that contribute to sparkline history.
_HISTORIED_NAMES: tuple[str, ...] = (
    "delta_bar",
    "cvd",
    "cvd_slope_n",
    "stacked_imb_len_bar",
)


class FeatureAggregator:
    """Per-symbol feature state."""

    def __init__(self, slope_n: int = 20, divergence_lookback: int = 8) -> None:
        self._slope_n = slope_n
        self._divergence_lookback = divergence_lookback
        self._last_delta_trade: Decimal = Decimal("0")
        self._running_cvd: Decimal = Decimal("0")
        self._last_closed_levels: list[FPLevel] = []
        self._cvd_history: Deque[Decimal] = deque(maxlen=HISTORY_LENGTH)
        self._close_history: Deque[Decimal] = deque(maxlen=HISTORY_LENGTH)
        self._delta_bar_history: Deque[Decimal] = deque(maxlen=HISTORY_LENGTH)
        self._slope_history: Deque[Decimal] = deque(maxlen=HISTORY_LENGTH)
        self._stacked_history: Deque[Decimal] = deque(maxlen=HISTORY_LENGTH)

    # ---- hot-path updaters ----

    def on_trade(self, trade: TradeEvent) -> None:
        d = delta_trade(trade)
        self._last_delta_trade = d
        self._running_cvd += d

    def on_close(self, candle: FPCandle) -> None:
        self._last_closed_levels = list(candle.levels)
        dbar = delta_bar(candle.levels)
        simb = stacked_imbalance_len(candle.levels)
        self._delta_bar_history.append(dbar)
        self._stacked_history.append(Decimal(simb))
        self._cvd_history.append(self._running_cvd)
        self._close_history.append(candle.close)
        slope = cvd_slope(list(self._cvd_history), n=self._slope_n)
        self._slope_history.append(slope)

    # ---- read-only snapshot ----

    def snapshot(self) -> FeatureSnapshot:
        poc_now = poc(self._last_closed_levels)
        va = value_area(self._last_closed_levels)
        simb = (
            int(self._stacked_history[-1]) if self._stacked_history else 0
        )
        dbar = self._delta_bar_history[-1] if self._delta_bar_history else Decimal("0")
        slope = self._slope_history[-1] if self._slope_history else Decimal("0")
        div = price_cvd_divergence(
            list(self._close_history),
            list(self._cvd_history),
            lookback=self._divergence_lookback,
        )
        history = {
            "delta_bar": list(self._delta_bar_history),
            "cvd": list(self._cvd_history),
            "cvd_slope_n": list(self._slope_history),
            "stacked_imb_len_bar": list(self._stacked_history),
        }
        return FeatureSnapshot(
            delta_trade=self._last_delta_trade,
            cvd=self._running_cvd,
            delta_bar=dbar,
            poc_bar=poc_now,
            value_area_bar=va,
            stacked_imb_len_bar=simb,
            cvd_slope_n=slope,
            divergence=div,
            history=history,
        )
```

- [ ] **Step 4: Run — expect pass**

```bash
uv run pytest tests/unit/application/test_feature_aggregator.py -q
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
mkdir -p apps/strategy-api/tests/unit/application
git add apps/strategy-api/src/strategy_api/application/feature_aggregator.py \
        apps/strategy-api/tests/unit/application/test_feature_aggregator.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): FeatureAggregator orchestrates per-symbol feature state"
```

---

## Task 8: WS schema `FeatureSnapshotOut`

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/routes/schemas.py`

- [ ] **Step 1: Read current schemas.py**

```bash
cat apps/strategy-api/src/strategy_api/api/routes/schemas.py
```

Note the `DecimalStr` and `ZDatetime` aliases and the `FPCandleOut.from_domain` pattern.

- [ ] **Step 2: Append new schema class**

Edit `apps/strategy-api/src/strategy_api/api/routes/schemas.py` — append below `FPCandleOut`:

```python
from strategy_api.domain.features import FeatureSnapshot


class FeatureSnapshotOut(BaseModel):
    """Wire-format feature snapshot with current values + per-feature history."""

    model_config = ConfigDict(frozen=True)

    current: "FeatureCurrentOut"
    history: dict[str, list[DecimalStr]]

    @classmethod
    def from_domain(cls, snap: FeatureSnapshot) -> FeatureSnapshotOut:
        return cls(
            current=FeatureCurrentOut.from_domain(snap),
            history={k: list(v) for k, v in snap.history.items()},
        )


class FeatureCurrentOut(BaseModel):
    """Current values of all 8 features."""

    model_config = ConfigDict(frozen=True)

    delta_trade: DecimalStr
    cvd: DecimalStr
    delta_bar: DecimalStr
    poc_bar: DecimalStr | None
    value_area_bar: tuple[DecimalStr, DecimalStr] | None
    stacked_imb_len_bar: int
    cvd_slope_n: DecimalStr
    divergence: str  # "bullish" | "bearish" | "none"

    @classmethod
    def from_domain(cls, snap: FeatureSnapshot) -> FeatureCurrentOut:
        return cls(
            delta_trade=snap.delta_trade,
            cvd=snap.cvd,
            delta_bar=snap.delta_bar,
            poc_bar=snap.poc_bar,
            value_area_bar=(
                (snap.value_area_bar[0], snap.value_area_bar[1])
                if snap.value_area_bar is not None
                else None
            ),
            stacked_imb_len_bar=snap.stacked_imb_len_bar,
            cvd_slope_n=snap.cvd_slope_n,
            divergence=snap.divergence,
        )


FeatureSnapshotOut.model_rebuild()
```

- [ ] **Step 3: Run existing schema tests**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run pytest tests/unit/api/test_schemas.py -q
```

Expected: existing tests still green.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/api/routes/schemas.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): FeatureSnapshotOut + FeatureCurrentOut wire schemas"
```

---

## Task 9: Wire `FeatureAggregator` into `CandleManager`

**Files:**
- Modify: `apps/strategy-api/src/strategy_api/api/deps.py`
- Create: `apps/strategy-api/tests/unit/api/test_ws_features_field.py`

- [ ] **Step 1: Write failing integration test**

Create `apps/strategy-api/tests/unit/api/test_ws_features_field.py`:

```python
"""WS contract test: closed / forming / snapshot messages carry a `features` field."""

from __future__ import annotations

import asyncio
from decimal import Decimal

import pytest

from strategy_api.api.deps import CandleManager
from strategy_api.domain.events import TradeEvent


def _trade(ts_ns: int, qty: str, *, is_buyer_maker: bool) -> TradeEvent:
    return TradeEvent(
        timestamp_ns=ts_ns,
        symbol="BTCUSDT",
        trade_id=ts_ns,
        price=Decimal("65000"),
        quantity=Decimal(qty),
        is_buyer_maker=is_buyer_maker,
    )


@pytest.mark.asyncio
async def test_closed_message_contains_features(monkeypatch: pytest.MonkeyPatch) -> None:
    mgr = CandleManager(symbol="BTCUSDT", interval_s=60, bucket_size=Decimal("10"))
    captured: list[dict] = []

    async def fake_broadcast(msg: dict) -> None:
        captured.append(msg)

    monkeypatch.setattr(mgr, "_broadcast", fake_broadcast)

    # feed two trades spanning the close
    await mgr._consume_trade(_trade(1_000_000_000, "1", is_buyer_maker=False))
    await mgr._consume_trade(_trade(2_000_000_000, "2", is_buyer_maker=True))
    # force a close by calling the private method that finalizes the current bar
    await mgr._close_current()

    closed = [m for m in captured if m.get("type") == "closed"]
    assert closed, "expected a closed message in the broadcast stream"
    msg = closed[-1]
    assert "features" in msg, "closed message must include a features field"
    assert "current" in msg["features"]
    assert "delta_bar" in msg["features"]["current"]
    assert "cvd" in msg["features"]["current"]
    assert "history" in msg["features"]
```

(Adjust method names `_consume_trade` / `_close_current` to the actual CandleManager API if different — inspect before writing.)

- [ ] **Step 2: Modify `CandleManager`**

Edit `apps/strategy-api/src/strategy_api/api/deps.py`:

1. Add import at top:

```python
from strategy_api.application.feature_aggregator import FeatureAggregator
from strategy_api.api.routes.schemas import FeatureSnapshotOut
```

2. In `CandleManager.__init__`, construct an aggregator after the existing fields:

```python
self._features = FeatureAggregator()
```

3. In the trade-consume method (where `self._recorder.record(...)` is called), call `self._features.on_trade(trade)` **before** the broadcast / record step.

4. In the interval-close path (where `_broadcast({"type": "closed", "candle": ...})` is called), call `self._features.on_close(candle)` **before** the broadcast.

5. Extend each broadcast:

```python
features_payload = FeatureSnapshotOut.from_domain(self._features.snapshot()).model_dump(mode="json")
await self._broadcast({"type": "closed", "candle": _candle_to_dict(candle), "features": features_payload})
```

Do the same for the `forming` broadcast and the `snapshot` reply on `connect(ws)`.

6. If `FEATURES_ENABLED` env flag is present and set to `"false"`, skip the `features` key (additive behaviour). Default is on:

```python
import os
_features_enabled = os.environ.get("FEATURES_ENABLED", "true").lower() != "false"
```

- [ ] **Step 3: Run — expect pass**

```bash
uv run pytest tests/unit/api/test_ws_features_field.py tests/unit/api/ -q
```

Fix test to match the real CandleManager method names if needed.

- [ ] **Step 4: Full backend suite must be green**

```bash
uv run pytest -q
```

Expected: all unit tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/strategy-api/src/strategy_api/api/deps.py \
        apps/strategy-api/tests/unit/api/test_ws_features_field.py
git -c commit.gpgsign=false commit -m "feat(strategy-api): CandleManager emits features on snapshot/forming/closed"
```

---

## Task 10: Frontend `WSMessage` variants gain `features`

**Files:**
- Modify: `apps/folio/src/components/strategy/types.ts`

- [ ] **Step 1: Append feature types**

Edit `apps/folio/src/components/strategy/types.ts` — append below the existing exports:

```typescript
// ---------------------------------------------------------------------------
// Spec #2 — Order-flow features
// ---------------------------------------------------------------------------

export type DivergenceState = 'bullish' | 'bearish' | 'none'

export interface FeatureCurrent {
  delta_trade: string
  cvd: string
  delta_bar: string
  poc_bar: string | null
  value_area_bar: [string, string] | null
  stacked_imb_len_bar: number
  cvd_slope_n: string
  divergence: DivergenceState
}

export interface FeatureSnapshot {
  current: FeatureCurrent
  history: Record<string, string[]>  // up to 30 values per feature
}
```

Replace the existing `WSMessage` union with:

```typescript
export type WSMessage =
  | { type: 'snapshot'; candles: FPCandle[]; features?: FeatureSnapshot }
  | { type: 'forming';  candle: FPCandle;   features?: FeatureSnapshot }
  | { type: 'closed';   candle: FPCandle;   features?: FeatureSnapshot }
```

- [ ] **Step 2: Compile folio**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep -E "components/strategy|app/strategy" | head -10
```

Expected: no errors in strategy files (optional `features` field is additive, existing consumers compile unchanged).

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/types.ts
git -c commit.gpgsign=false commit -m "feat(folio): WSMessage variants gain optional features field"
```

---

## Task 11: `sparkline.tsx` component (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/sparkline.tsx`
- Create: `apps/folio/tests/strategy/sparkline.test.tsx`

- [ ] **Step 1: Write failing test**

Create `apps/folio/tests/strategy/sparkline.test.tsx`:

```tsx
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'

import { Sparkline } from '@/components/strategy/sparkline'

describe('Sparkline', () => {
  it('renders a dash for empty input', () => {
    const { container } = render(<Sparkline values={[]} width={100} height={40} />)
    expect(container.textContent).toContain('—')
  })

  it('renders a dash for single-point input', () => {
    const { container } = render(<Sparkline values={['1.5']} width={100} height={40} />)
    expect(container.textContent).toContain('—')
  })

  it('renders an svg polyline for ≥2 points', () => {
    const { container } = render(<Sparkline values={['1', '2', '3']} width={100} height={40} />)
    expect(container.querySelector('svg')).toBeTruthy()
    expect(container.querySelector('polyline')).toBeTruthy()
  })

  it('uses sage when rising (last > first)', () => {
    const { container } = render(<Sparkline values={['1', '2', '3']} width={100} height={40} />)
    const stroke = container.querySelector('polyline')!.getAttribute('stroke')
    expect(stroke).toBe('var(--positive)')
  })

  it('uses terracotta when falling (last < first)', () => {
    const { container } = render(<Sparkline values={['3', '2', '1']} width={100} height={40} />)
    const stroke = container.querySelector('polyline')!.getAttribute('stroke')
    expect(stroke).toBe('var(--negative)')
  })
})
```

- [ ] **Step 2: Run — expect fail (module not found)**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run tests/strategy/sparkline.test.tsx 2>&1 | tail -15
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/sparkline.tsx`:

```tsx
'use client'

export interface SparklineProps {
  values: string[]       // feature history as stringified Decimals
  width?: number         // px
  height?: number        // px
  ariaLabel?: string
}

export function Sparkline({
  values, width = 200, height = 40, ariaLabel,
}: SparklineProps) {
  if (values.length < 2) {
    return (
      <span
        style={{ display: 'inline-block', width, height, lineHeight: `${height}px`, color: 'var(--text-muted)', textAlign: 'center', fontSize: 12 }}
        aria-label={ariaLabel ?? 'insufficient history'}
      >
        —
      </span>
    )
  }
  const nums = values.map((v) => parseFloat(v))
  const first = nums[0]
  const last = nums[nums.length - 1]
  const min = Math.min(...nums)
  const max = Math.max(...nums)
  const span = max - min || 1
  const dx = width / (nums.length - 1)
  const points = nums
    .map((v, i) => {
      const x = i * dx
      const y = height - ((v - min) / span) * height
      return `${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')
  const stroke = last >= first ? 'var(--positive)' : 'var(--negative)'
  return (
    <svg width={width} height={height} role="img" aria-label={ariaLabel ?? 'sparkline'} style={{ display: 'block' }}>
      <polyline fill="none" stroke={stroke} strokeWidth={1.25} points={points} />
    </svg>
  )
}
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/sparkline.test.tsx 2>&1 | tail -10
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/sparkline.tsx \
        apps/folio/tests/strategy/sparkline.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): theme-aware Sparkline component + tests"
```

---

## Task 12: `featureExplanations.ts` — 8 content blocks

**Files:**
- Create: `apps/folio/src/components/strategy/featureExplanations.ts`

- [ ] **Step 1: Write module**

Create `apps/folio/src/components/strategy/featureExplanations.ts`:

```typescript
export type FeatureKey =
  | 'delta_trade'
  | 'cvd'
  | 'delta_bar'
  | 'poc_bar'
  | 'value_area_bar'
  | 'stacked_imb_len_bar'
  | 'cvd_slope_n'
  | 'divergence'

export interface FeatureExplanation {
  name: string
  formula: string
  meaning: string
  howToRead: string
  profit: string
  loss: string
  guideAnchor: string  // hash id on /strategy/order-flow
}

export const FEATURE_EXPLANATIONS: Record<FeatureKey, FeatureExplanation> = {
  delta_trade: {
    name: 'Δ per trade',
    formula: 'Δ_t = +qty if buyer-initiated else −qty',
    meaning: 'Signed size of the most recent aggTrade.',
    howToRead: 'Sign tells you who was the aggressor on the latest print. Magnitude tells you how urgent that aggressor was.',
    profit: 'Useful only in combination — flashes "someone just took X lots at the ask" in real time.',
    loss: 'Alone it\'s noise. One print proves nothing.',
    guideAnchor: 'delta',
  },
  cvd: {
    name: 'CVD',
    formula: 'CVD_t = Σ sign(trade) · qty  over the live session',
    meaning: 'Running cumulative volume delta since the strategy-api booted.',
    howToRead: 'Slope is the signal, not the level. Sustained rise = cumulative buying pressure; fall = selling.',
    profit: 'Rising CVD during a pullback = buyers absorbing → continuation likely.',
    loss: 'Divergences can persist for hours before price follows; tight stops get hit first.',
    guideAnchor: 'cumulative-delta',
  },
  delta_bar: {
    name: 'Δ per bar',
    formula: 'Δ_bar = Σ (buy_vol − sell_vol) over all price levels in the bar',
    meaning: 'Net aggression inside the last 1-minute candle.',
    howToRead: 'Sign vs candle direction: matching = healthy; mismatched = absorption / weakness.',
    profit: 'Strong matching-sign delta confirms the move is real.',
    loss: 'High delta + no price movement = absorption; the opposite side is eating flow and a reversal is often near.',
    guideAnchor: 'delta',
  },
  poc_bar: {
    name: 'PoC',
    formula: 'argmax_price( buy_vol(price) + sell_vol(price) )',
    meaning: 'Point of control — price bucket with maximum volume inside the last closed bar.',
    howToRead: 'PoCs act as magnets; price returns to them. Aligned PoCs across bars form strong S/R.',
    profit: 'Fade moves away from aligned PoCs; enter bounces at them.',
    loss: 'A standalone PoC can be a liquidity grab before a reversal.',
    guideAnchor: 'hvn',
  },
  value_area_bar: {
    name: 'Value Area',
    formula: 'Smallest contiguous [VAL, VAH] such that ∑ volume ≥ 0.7 · total',
    meaning: 'Price range holding 70% of the bar\'s volume.',
    howToRead: 'Outside VAH → overbought short-term; outside VAL → oversold. Inside = fair value.',
    profit: 'Fade moves into VAL/VAH at S/R levels — they act like soft resistance to price discovery.',
    loss: 'On low-volume bars the VA is tiny and meaningless; filter by total_volume first.',
    guideAnchor: 'value-area',
  },
  stacked_imb_len_bar: {
    name: 'Stacked imbalance',
    formula: 'longest run of consecutive levels with one side ≥ 3 × the other',
    meaning: '3+ stacked cells with dominant flow = one side in total control of that price run.',
    howToRead: 'Sage stacking upward from the low = aggressive buying. Terracotta downward from the high = aggressive selling.',
    profit: 'Strong trend confirmation; often early trend initiation.',
    loss: 'Stacks at trend extremes = exhaustion (trapped aggressors about to reverse).',
    guideAnchor: 'stacked-imbalance',
  },
  cvd_slope_n: {
    name: 'CVD slope (N bars)',
    formula: '(CVD_now − CVD_{t−N}) / N',
    meaning: 'Average CVD change per bar over the last N closed candles (default N = 20).',
    howToRead: 'Sustained positive slope = persistent buying. Flips sign = regime change.',
    profit: 'Trade in the direction of slope while slope is consistent.',
    loss: 'Low slope magnitude is chop — signals have low information content.',
    guideAnchor: 'cumulative-delta',
  },
  divergence: {
    name: 'Δ divergence',
    formula: 'bullish: price LL + CVD HL.  bearish: price HH + CVD LH.  else none.',
    meaning: 'Opposing slopes of price and CVD — the reversal tell.',
    howToRead: 'Bullish at support or bearish at resistance = high-probability reversal.',
    profit: 'Fade the price extreme in the direction of the divergence at a known S/R level.',
    loss: 'News spikes create fake divergences. Mid-range divergences are low-probability.',
    guideAnchor: 'delta-divergence',
  },
}
```

- [ ] **Step 2: Compile**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep -E "featureExplanations" | head -5
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/featureExplanations.ts
git -c commit.gpgsign=false commit -m "feat(folio): featureExplanations content map for 8 v1 features"
```

---

## Task 13: `FeatureCard.tsx` (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/FeatureCard.tsx`
- Create: `apps/folio/tests/strategy/FeatureCard.test.tsx`

- [ ] **Step 1: Write failing test**

Create `apps/folio/tests/strategy/FeatureCard.test.tsx`:

```tsx
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect } from 'vitest'
import { render, fireEvent } from '@testing-library/react'

import { FeatureCard } from '@/components/strategy/FeatureCard'

describe('FeatureCard', () => {
  it('renders name and current value', () => {
    const { container } = render(
      <FeatureCard featureKey="cvd" displayValue="1,823.4" history={['1780', '1801', '1823']} />,
    )
    expect(container.textContent).toContain('CVD')
    expect(container.textContent).toContain('1,823.4')
  })

  it('renders a sparkline when history has ≥ 2 points', () => {
    const { container } = render(
      <FeatureCard featureKey="cvd" displayValue="1823" history={['1780', '1801', '1823']} />,
    )
    expect(container.querySelector('svg polyline')).toBeTruthy()
  })

  it('expands explanation on click', () => {
    const { getByRole, container } = render(
      <FeatureCard featureKey="cvd" displayValue="1823" history={['1780', '1823']} />,
    )
    const toggle = getByRole('button', { name: /what is this/i })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(container.textContent).toContain('cumulative volume delta')
  })

  it('shows em-dash in replay mode', () => {
    const { container } = render(
      <FeatureCard featureKey="cvd" displayValue="—" history={[]} replay />,
    )
    expect(container.textContent).toContain('—')
    expect(container.querySelector('svg polyline')).toBeFalsy()
  })
})
```

- [ ] **Step 2: Run — expect fail**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run tests/strategy/FeatureCard.test.tsx 2>&1 | tail -15
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/FeatureCard.tsx`:

```tsx
'use client'

import Link from 'next/link'
import { useState } from 'react'

import { FEATURE_EXPLANATIONS, type FeatureKey } from '@/components/strategy/featureExplanations'
import { Sparkline } from '@/components/strategy/sparkline'

export interface FeatureCardProps {
  featureKey: FeatureKey
  displayValue: string    // already formatted for display ("1,823.4" etc.)
  history: string[]       // up to 30 stringified Decimals
  replay?: boolean        // v1: historical feature stream not implemented
}

export function FeatureCard({ featureKey, displayValue, history, replay = false }: FeatureCardProps) {
  const [open, setOpen] = useState(false)
  const exp = FEATURE_EXPLANATIONS[featureKey]
  return (
    <article
      style={{
        background: 'var(--card)',
        border: '1px solid var(--border)',
        borderRadius: 6,
        padding: '14px 16px',
        marginBottom: 10,
      }}
    >
      <header style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          {exp.name}
        </span>
        <span style={{ fontSize: 18, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontVariantNumeric: 'tabular-nums', color: 'var(--text)' }}>
          {displayValue}
        </span>
      </header>
      {!replay && history.length >= 2 ? (
        <Sparkline values={history} width={320} height={32} ariaLabel={`${exp.name} sparkline`} />
      ) : (
        <div style={{ height: 32, display: 'flex', alignItems: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
          {replay ? 'Live only in v1 — historical features coming in Spec #2.5' : '—'}
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        style={{
          marginTop: 8, padding: 0, border: 'none', background: 'transparent',
          color: 'var(--text-subtle)', fontSize: 11, cursor: 'pointer', letterSpacing: '0.08em', textTransform: 'uppercase',
        }}
      >
        {open ? '−' : '+'} What is this?
      </button>
      {open && (
        <div style={{ marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 10, fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-subtle)' }}>
          <pre style={{ margin: '0 0 10px', padding: '8px 10px', background: 'var(--section-bg)', border: '1px solid var(--border)', borderRadius: 4, fontSize: 11.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {exp.formula}
          </pre>
          <p style={{ margin: '0 0 8px' }}><strong>Meaning:</strong> {exp.meaning}</p>
          <p style={{ margin: '0 0 8px' }}><strong>How to read:</strong> {exp.howToRead}</p>
          <p style={{ margin: '0 0 4px', color: 'var(--positive)' }}>+ {exp.profit}</p>
          <p style={{ margin: '0 0 8px', color: 'var(--negative)' }}>− {exp.loss}</p>
          <Link
            href={`/strategy/order-flow#${exp.guideAnchor}`}
            style={{ fontSize: 11, color: 'var(--positive)', textDecoration: 'none' }}
          >
            Learn more →
          </Link>
        </div>
      )}
    </article>
  )
}
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/FeatureCard.test.tsx 2>&1 | tail -10
```

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/FeatureCard.tsx \
        apps/folio/tests/strategy/FeatureCard.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): FeatureCard with expandable explanation + sparkline"
```

---

## Task 14: `FeatureInspectorDrawer.tsx` (TDD)

**Files:**
- Create: `apps/folio/src/components/strategy/FeatureInspectorDrawer.tsx`
- Create: `apps/folio/tests/strategy/FeatureInspectorDrawer.test.tsx`

- [ ] **Step 1: Write failing test**

Create `apps/folio/tests/strategy/FeatureInspectorDrawer.test.tsx`:

```tsx
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeEach } from 'vitest'
import { render, fireEvent } from '@testing-library/react'

import { FeatureInspectorDrawer } from '@/components/strategy/FeatureInspectorDrawer'
import type { FeatureSnapshot } from '@/components/strategy/types'

const mkSnap = (): FeatureSnapshot => ({
  current: {
    delta_trade: '0.5', cvd: '1823.4', delta_bar: '42', poc_bar: '65020',
    value_area_bar: ['64940', '65080'], stacked_imb_len_bar: 3,
    cvd_slope_n: '12.4', divergence: 'none',
  },
  history: {
    cvd: ['1780', '1801', '1823'],
    delta_bar: ['-10', '20', '42'],
    cvd_slope_n: ['10', '11', '12'],
    stacked_imb_len_bar: ['1', '2', '3'],
  },
})

beforeEach(() => {
  localStorage.clear()
})

describe('FeatureInspectorDrawer', () => {
  it('starts closed by default', () => {
    const { queryByText } = render(<FeatureInspectorDrawer snapshot={mkSnap()} />)
    expect(queryByText(/Feature inspector/i)).toBeFalsy()
  })

  it('opens when the tab is clicked', () => {
    const { getByRole, queryByText } = render(<FeatureInspectorDrawer snapshot={mkSnap()} />)
    fireEvent.click(getByRole('button', { name: /open feature inspector/i }))
    expect(queryByText(/Feature inspector/i)).toBeTruthy()
  })

  it('renders 8 feature cards when open', () => {
    const { getByRole, container } = render(<FeatureInspectorDrawer snapshot={mkSnap()} />)
    fireEvent.click(getByRole('button', { name: /open feature inspector/i }))
    // one <article> per card
    expect(container.querySelectorAll('article').length).toBe(8)
  })

  it('persists open state to localStorage', () => {
    const { getByRole } = render(<FeatureInspectorDrawer snapshot={mkSnap()} />)
    fireEvent.click(getByRole('button', { name: /open feature inspector/i }))
    expect(localStorage.getItem('strategy.featureDrawer.open')).toBe('true')
  })

  it('renders em-dash cards when snapshot is null (replay)', () => {
    const { getByRole, container } = render(<FeatureInspectorDrawer snapshot={null} replay />)
    fireEvent.click(getByRole('button', { name: /open feature inspector/i }))
    const articles = container.querySelectorAll('article')
    expect(articles.length).toBe(8)
    articles.forEach((a) => expect(a.textContent).toContain('—'))
  })
})
```

- [ ] **Step 2: Run — expect fail**

```bash
npx vitest run tests/strategy/FeatureInspectorDrawer.test.tsx 2>&1 | tail -15
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/FeatureInspectorDrawer.tsx`:

```tsx
'use client'

import { useEffect, useState } from 'react'

import { FeatureCard } from '@/components/strategy/FeatureCard'
import { type FeatureKey } from '@/components/strategy/featureExplanations'
import type { FeatureSnapshot } from '@/components/strategy/types'

const STORAGE_KEY = 'strategy.featureDrawer.open'

const FEATURE_ORDER: FeatureKey[] = [
  'cvd',
  'cvd_slope_n',
  'delta_bar',
  'delta_trade',
  'poc_bar',
  'value_area_bar',
  'stacked_imb_len_bar',
  'divergence',
]

export interface FeatureInspectorDrawerProps {
  snapshot: FeatureSnapshot | null
  replay?: boolean
}

function displayValue(
  snap: FeatureSnapshot | null,
  key: FeatureKey,
  replay: boolean,
): string {
  if (replay || !snap) return '—'
  const c = snap.current
  switch (key) {
    case 'delta_trade':   return c.delta_trade
    case 'cvd':           return c.cvd
    case 'delta_bar':     return c.delta_bar
    case 'poc_bar':       return c.poc_bar ?? '—'
    case 'value_area_bar':
      return c.value_area_bar ? `${c.value_area_bar[0]} – ${c.value_area_bar[1]}` : '—'
    case 'stacked_imb_len_bar': return String(c.stacked_imb_len_bar)
    case 'cvd_slope_n':   return c.cvd_slope_n
    case 'divergence':    return c.divergence
  }
}

function historyFor(snap: FeatureSnapshot | null, key: FeatureKey): string[] {
  if (!snap) return []
  return snap.history[key] ?? []
}

export function FeatureInspectorDrawer({ snapshot, replay = false }: FeatureInspectorDrawerProps) {
  const [open, setOpen] = useState<boolean>(false)

  // hydrate from localStorage after mount (avoids SSR mismatch)
  useEffect(() => {
    setOpen(localStorage.getItem(STORAGE_KEY) === 'true')
  }, [])

  const toggle = () => {
    setOpen((o) => {
      const next = !o
      localStorage.setItem(STORAGE_KEY, String(next))
      return next
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-label={open ? 'Close feature inspector' : 'Open feature inspector'}
        style={{
          position: 'fixed', right: open ? 360 : 0, top: 120,
          width: 28, height: 48, borderRadius: '6px 0 0 6px',
          border: '1px solid var(--border)', borderRight: 'none',
          background: 'var(--card)', color: 'var(--text-muted)',
          fontSize: 14, cursor: 'pointer', zIndex: 10,
        }}
      >
        {open ? '›' : '‹'}
      </button>
      {open && (
        <aside
          style={{
            position: 'fixed', right: 0, top: 80, bottom: 0,
            width: 360, background: 'var(--card)', borderLeft: '1px solid var(--border)',
            overflow: 'auto', padding: 16, zIndex: 9,
          }}
          aria-label="Feature inspector"
        >
          <header style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--text-muted)', fontWeight: 500 }}>
              Live features
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 400, letterSpacing: '-0.01em', margin: '4px 0 0', color: 'var(--text)' }}>
              Feature inspector
            </h2>
          </header>
          {FEATURE_ORDER.map((key) => (
            <FeatureCard
              key={key}
              featureKey={key}
              displayValue={displayValue(snapshot, key, replay)}
              history={historyFor(snapshot, key)}
              replay={replay}
            />
          ))}
        </aside>
      )}
    </>
  )
}
```

- [ ] **Step 4: Run — expect pass**

```bash
npx vitest run tests/strategy/FeatureInspectorDrawer.test.tsx 2>&1 | tail -10
```

- [ ] **Step 5: Run the full folio suite**

```bash
npx vitest run tests/strategy/ 2>&1 | tail -6
```

Expected: all strategy tests green.

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/components/strategy/FeatureInspectorDrawer.tsx \
        apps/folio/tests/strategy/FeatureInspectorDrawer.test.tsx
git -c commit.gpgsign=false commit -m "feat(folio): FeatureInspectorDrawer — collapsible drawer with 8 cards"
```

---

## Task 15: Wire drawer into the chart page

**Files:**
- Modify: `apps/folio/src/app/strategy/[symbol]/page.tsx`

- [ ] **Step 1: Read current imports + state**

Find the import block at the top of `page.tsx` and the WS `onmessage` handler.

- [ ] **Step 2: Add import + feature state**

Append import:

```typescript
import { FeatureInspectorDrawer } from '@/components/strategy/FeatureInspectorDrawer'
import type { FeatureSnapshot } from '@/components/strategy/types'
```

Inside the component state block (next to `candles`, `zoom`, etc.):

```typescript
const [features, setFeatures] = useState<FeatureSnapshot | null>(null)
```

- [ ] **Step 3: Extract features from WS messages**

In the `ws.onmessage` handler, after the existing `applyMessage` / `setCandles` call:

```typescript
if (msg.features) {
  setFeatures(msg.features)
}
```

- [ ] **Step 4: Mount the drawer**

At the bottom of the `<section>` returned by the component (after the chart card's closing `</div>`):

```tsx
<FeatureInspectorDrawer snapshot={features} replay={inReplay} />
```

- [ ] **Step 5: TypeCheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "strategy/\[symbol\]" | head -5
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/[symbol]/page.tsx
git -c commit.gpgsign=false commit -m "feat(folio): mount FeatureInspectorDrawer on strategy chart page"
```

---

## Task 16: Guide page — Value Area card + version bump + changelog

**Files:**
- Modify: `apps/folio/src/app/strategy/order-flow/page.tsx`

- [ ] **Step 1: Add Value Area IndicatorCard data**

Locate `INDICATORS: Indicator[]` in `order-flow/page.tsx`. Insert a new entry **between** `volume-profile` and `delta`:

```typescript
{
  id: 'value-area',
  name: 'Value Area (VAH / VAL)',
  oneLiner: 'The narrowest price range containing 70% of a bar\u2019s volume.',
  chartElement: 'Two horizontal lines per bar marking VAL (low) and VAH (high); the band between them is where 70% of the volume actually traded.',
  what: 'Starting from the PoC, widen outward — taking the heavier neighbor each step — until the cumulative volume reaches 70% of the bar\u2019s total. The low and high of that span are VAL and VAH.',
  howToIdentify: 'Price inside [VAL, VAH] = accepted / fair value. Outside = provisional — the market hasn\u2019t confirmed price at these levels yet. Narrow VA on low volume is noise; wide VA on high volume is a real regime.',
  example: 'Bar totals 1,000. PoC at 65,020 with 320. Expand: 65,010 (180), 65,030 (150), 65,000 (90)… cumulative 740 ≥ 700 → VAL=65,000, VAH=65,030. Price above 65,030 is provisional — fade or wait for VA to shift.',
  profit: 'Fade price back to VA when it extends outside at a known S/R. Target VAL/VAH from the opposite extreme.',
  loss: 'Low-volume bars have tiny, meaningless VAs. Filter by total_volume first, or require alignment across consecutive bars.',
},
```

- [ ] **Step 2: Bump `GUIDE_VERSION` and `GUIDE_UPDATED`**

The doc is currently being edited in a parallel branch `feat/guide-changelog`. On `main`, these constants don't exist yet — skip the bump on `main`. If/when `feat/guide-changelog` merges, revisit.

Mark this step as done without action: ✅ N/A on main.

- [ ] **Step 3: Compile**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx tsc --noEmit 2>&1 | grep "order-flow" | head -5
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git add apps/folio/src/app/strategy/order-flow/page.tsx
git -c commit.gpgsign=false commit -m "docs(folio): add Value Area indicator card to order-flow guide"
```

---

## Task 17: DoD verification

**Files:** None modified.

- [ ] **Step 1: Full test suites both ends**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run pytest -q
```

Expected: ≥ 181 passed (baseline) + ~40 new feature tests → ~220 passed.

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
npx vitest run 2>&1 | tail -5
```

Expected: all green. Strategy test count rises from 52 (baseline) to ~64.

- [ ] **Step 2: Lint + mypy on new files**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/strategy-api
uv run ruff check src/strategy_api/domain/features/ \
    src/strategy_api/application/feature_aggregator.py \
    tests/unit/domain/features/ \
    tests/unit/application/test_feature_aggregator.py \
    tests/unit/api/test_ws_features_field.py
uv run mypy src/strategy_api/domain src/strategy_api/application
```

Expected: no errors.

- [ ] **Step 3: Browser smoke test**

```bash
# Ensure docker-compose services are up
cd /home/cldsv01/Documents/github_repo/financial-platform/apps/folio
docker compose up -d minio postgres
# strategy-api (with features on)
cd ../strategy-api
FEATURES_ENABLED=true \
STRATEGY_SYMBOLS=BTCUSDT,ETHUSDT \
BINANCE_BACKFILL_HOURS=1 \
RECORDING_ENABLED=true \
STORAGE_BACKEND=minio \
MINIO_ENDPOINT=http://localhost:9002 \
MINIO_ACCESS_KEY=folio MINIO_SECRET_KEY=folio123 \
MINIO_BUCKET_TRADES=folio-trades MINIO_BUCKET_CANDLES=folio-candles \
uv run uvicorn strategy_api.api.main:app --host 127.0.0.1 --port 8001 --log-level info &
SERVER_PID=$!
sleep 60
```

In a browser: log into folio, navigate to `/strategy/BTCUSDT`. Click the pinned tab on the right edge — drawer slides open. Verify:

- 8 feature cards rendered.
- `CVD`, `Δ per bar`, `PoC`, `Value Area`, `Stacked imbalance`, `CVD slope (N bars)`, `Δ divergence` all show non-em-dash values within 2 minutes of boot.
- Sparklines render after ≥ 2 closed bars.
- Clicking `+ What is this?` on any card expands the explanation (formula, meaning, profit/loss).
- Clicking `Learn more →` scrolls `/strategy/order-flow` to the matching `IndicatorCard`.
- Refresh the page with drawer open → stays open (localStorage persistence).

```bash
kill $SERVER_PID; wait
```

- [ ] **Step 4: Close out**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform
git status
# If lint cleanups surfaced:
git add -u apps/
git -c commit.gpgsign=false commit -m "chore(strategy-api,folio): lint cleanup after Spec #2" || true
```

---

## Done Criteria

- [ ] `uv run pytest -q` all green on strategy-api; new feature tests cover every pure function (golden + property) + aggregator + WS contract.
- [ ] `npx vitest run` all green on folio; drawer, FeatureCard, and Sparkline tests included.
- [ ] `ruff check` + `mypy` clean on new files.
- [ ] With `FEATURES_ENABLED=true`, `/ws/candles/BTCUSDT` snapshot / forming / closed messages all carry `features.current` (8 keys) + `features.history` (≤ 30 per feature).
- [ ] Manual browser: drawer opens, 8 cards visible, sparklines render after enough closed bars, explanations expand, `Learn more →` links navigate correctly, state persists across reloads.
- [ ] Guide `/strategy/order-flow` has a Value Area indicator card between `volume-profile` and `delta` that is reachable from the TOC.
