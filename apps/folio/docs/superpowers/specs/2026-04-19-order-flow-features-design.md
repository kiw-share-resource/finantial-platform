# Order Flow Features (Spec #2, trade-only v1) — Design

**Date:** 2026-04-19
**Status:** design approved, awaiting implementation plan
**Builds on:** Phase 4b-3 (session recording) — strategy-api consumes Binance aggTrade per whitelisted symbol and broadcasts per-symbol WS candles; every trade is already persisted to MinIO as hourly Parquet.

**Precedes:** Spec #3 Backtest Engine, Spec #4 Strategy Runner + Signals, Spec #5 Paper Trading. The features built here are the primary input to all three.

---

## 1. Goal

Compute a fixed set of 8 order-flow features per symbol in real time, deliver them piggybacked on the existing `/ws/candles/{symbol}` stream, and surface them in a Feature Inspector drawer on `/strategy/[symbol]` — with in-line explanations, formulas, and sparklines — so the user can understand each number while watching it move.

Features are the first-class inputs the future strategy runner (#4) and paper-trading engine (#5) will consume. Designing them as pure functions now means the backtest engine (#3) can replay them over recorded Parquet with zero rework.

## 2. Scope

### 2.1 In scope

- 8 trade-only features computed per symbol:
  1. `delta_trade` — signed size of the current trade (+size for buyer-initiated, −size for seller-initiated).
  2. `cvd` — running cumulative volume delta since the start of the live session.
  3. `delta_bar` — per-candle delta at 1m close (already emitted by footprint; formalized).
  4. `poc_bar` — point of control: price bucket with maximum total volume inside the bar.
  5. `value_area_bar` — VAH / VAL: narrowest price range containing 70% of the bar's volume.
  6. `stacked_imb_len_bar` — length of the longest vertical run of ≥ 3:1-imbalance cells inside the bar (0 if none).
  7. `cvd_slope_n` — slope of CVD over the last N closed candles (default N = 20); computed by simple end-to-end `(CVD_now − CVD_{N bars ago}) / N`.
  8. `divergence` — enum `{ bullish, bearish, none }`: true when the last 2 candle pivots on `close` price and `CVD` point opposite directions.
- `FeatureAggregator` — pure orchestrator that given (trades, candles) returns a `FeatureSnapshot`.
- Piggyback features on the existing `forming` / `close` / `snapshot` WS messages — **one new key `features`** per message. No new WS channel.
- Backend sends the **last 30 values** per feature with every message so sparklines render instantly.
- New UI component `FeatureInspectorDrawer` on `/strategy/[symbol]` showing all 8 features with live values, sparklines, and expandable explanation blocks.
- Guide page enrichment: add a **Value Area** card to `/strategy/order-flow` (the other 7 features already have indicator cards). Bump `GUIDE_VERSION` to `v0.4.0`.
- Pure-function unit tests (Python, golden vectors + property tests) and drawer unit tests (Vitest).

### 2.2 Out of scope (deferred)

- **OFI (Order Flow Imbalance)** — requires L2 depth recording (Binance `depthUpdate` stream + state machine). Future spec, likely Phase 4b-5.
- **Microprice / book-pressure / weighted mid** — needs top-of-book (Binance `bookTicker`). Deferred to Spec #2.5.
- **TPS (trades per second), VWAP, session aggregates (session PoC, rolling N-candle VA)** — not required for the first signals; add incrementally.
- **Replay feature stream** — `/api/replay` already loads historical candles; for v1, the drawer shows `—` during replay. Historical feature REST is Spec #2.5.
- **Feature persistence to Parquet** — features are pure functions of recorded trades; Spec #3 backtest will recompute from Parquet. No separate feature store.
- **Feature toggling / user preferences** — all 8 are always on for v1; persist only "drawer open / closed" in localStorage.
- **Auth / per-user gating** — Phase 4b-4 will close the backend; Spec #2 assumes the same access model as today.
- **Multi-interval features** — v1 computes only for the 1m base interval; client-side interval aggregation (5m/15m/30m) re-derives features from the aggregated candle. Backend does not send features for aggregated intervals.

## 3. Architecture

```
Binance aggTrade WS
        │
        ▼
CandleManager._consume_trades ──────► TradeRecorder (Phase 4b-3, unchanged)
        │
        ├──► (existing) update _current_trades, emit forming/close
        │
        └──► FeatureAggregator.compute(trades_window, candles_window)
                     │
                     ▼
           FeatureSnapshot {
             delta_trade, cvd, delta_bar, poc_bar, value_area_bar,
             stacked_imb_len_bar, cvd_slope_n, divergence,
             history: { <feature_name>: [last 30 values] }
           }
                     │
                     ▼
           WS message: { type, candle|candles, features: FeatureSnapshot }
                     │
                     ▼
           Folio Next.js app → /strategy/[symbol]
                     │
                     ▼
           FeatureInspectorDrawer (strategy bounded context)
```

### 3.1 Backend placement

All pure feature functions live under the **domain** layer (they are business logic, no I/O, no orchestration):

```
apps/strategy-api/src/strategy_api/domain/features/
├── __init__.py            (re-exports; FeatureName enum; FeatureSnapshot dataclass)
├── delta.py               (delta_trade, delta_bar, cvd)
├── profile.py             (poc, value_area, stacked_imbalance_len)
├── slope.py               (cvd_slope)
└── divergence.py          (price_cvd_divergence)
```

`FeatureAggregator` orchestrates them — sits in the application layer next to `candle_aggregator.py`:

```
apps/strategy-api/src/strategy_api/application/
├── candle_aggregator.py              (existing, unchanged)
└── feature_aggregator.py             (new)
```

`feature_aggregator.FeatureAggregator` holds the sliding windows (last 1m of trades per symbol for trade-level features; last 30 closed candles for slope/divergence/history) and a 30-deep history deque per feature. `CandleManager` constructs one per symbol at startup and calls `.on_trade(trade)` + `.on_close(candle)` from its existing hot path. No separate task.

Each pure function has a typed signature and is side-effect-free:

```python
# domain/features/delta.py
def cvd(trades: Sequence[TradeEvent], since_ns: int | None = None) -> Decimal: ...
def delta_bar(levels: Sequence[FPLevel]) -> Decimal: ...

# domain/features/profile.py
def poc(levels: Sequence[FPLevel]) -> Decimal | None: ...
def value_area(levels: Sequence[FPLevel], coverage: Decimal = Decimal("0.7")) -> tuple[Decimal, Decimal] | None: ...
def stacked_imbalance_len(levels: Sequence[FPLevel], min_ratio: Decimal = Decimal("3")) -> int: ...

# domain/features/slope.py
def cvd_slope(cvd_series: Sequence[Decimal], n: int = 20) -> Decimal: ...

# domain/features/divergence.py
def price_cvd_divergence(closes: Sequence[Decimal], cvds: Sequence[Decimal], lookback: int = 8) -> Literal["bullish", "bearish", "none"]: ...
```

`levels` is the existing `FPLevel` list already produced by the footprint aggregator — features reuse it without recomputing.

### 3.2 Frontend placement

All UI changes live in the **strategy bounded context** (`apps/folio/` is a shared Next.js app; `components/strategy/` is the strategy side per MVP §2):

```
apps/folio/src/components/strategy/
├── FeatureInspectorDrawer.tsx        (new: drawer shell, open/close state)
├── FeatureCard.tsx                   (new: one card per feature)
├── featureExplanations.ts            (new: 8-entry content map — formula, meaning, how-to-read, profit/loss, guide anchor)
└── sparkline.tsx                     (new: 30-point line, theme-aware colours)

apps/folio/src/app/strategy/[symbol]/page.tsx   (modified: mount drawer, read `features` from WS payload)
apps/folio/src/app/strategy/order-flow/page.tsx (modified: add Value Area IndicatorCard; bump GUIDE_VERSION → v0.4.0; new CHANGELOG entry)

apps/folio/tests/strategy/
├── FeatureInspectorDrawer.test.tsx   (new)
└── sparkline.test.tsx                (new)
```

Zero imports from `components/folio/`, `domains/folio/`, `app/folio/*`, or `app/api/folio/*`. The only shared surface is `src/shared/theme/` (CSS variable tokens) — already allowed by MVP §2.

## 4. WS schema change

### 4.1 Current messages (unchanged shape, new field)

`snapshot` (on client connect):
```json
{
  "type": "snapshot",
  "candles": [ /* FPCandleOut[] */ ],
  "features": {
    "current": { "delta_trade": "0", "cvd": "1823.4", "delta_bar": "42.5",
                 "poc_bar": "65020", "value_area_bar": ["64940", "65080"],
                 "stacked_imb_len_bar": 3, "cvd_slope_n": "12.4",
                 "divergence": "none" },
    "history": { "cvd": ["1780.2", "1801.7", /* ...29 more */],
                 "delta_bar": ["-12", "44", /* ... */],
                 "cvd_slope_n": ["10.1", "11.3", /* ... */],
                 /* ...one series per feature */ }
  }
}
```

`forming` (mid-bar tick):
```json
{ "type": "forming", "candle": {...}, "features": { "current": {...}, "history": {...} } }
```

`close` (bar close):
```json
{ "type": "close", "candle": {...}, "features": { "current": {...}, "history": {...} } }
```

`history` always holds the **last 30 values** per feature. `cvd_slope_n` and `divergence` use N-bar-aligned history (one entry per closed candle); trade-level features update their history on `forming` / `close` by sampling the current value at the event time.

### 4.2 Decimal serialization

Consistent with existing candle fields, all numeric feature values are JSON strings (`"42.5"`) to preserve precision. `divergence` is the plain string enum. `value_area_bar` is a 2-tuple `[VAL, VAH]`.

### 4.3 Backwards compatibility

The `features` key is additive. Clients that ignore it see no behavioural change. Existing WS tests stay green.

## 5. Feature Inspector drawer (UI contract)

### 5.1 Shell

Right-docked, 360px wide, collapsible via a pinned tab on the chart's right edge. Open/closed state in `localStorage["strategy.featureDrawer.open"]`. When closed, shows only a thin rail with the pinned tab; click expands. When open, overlays the chart's right 360px (chart shrinks responsively); Escape closes.

Muji styling: `var(--card)` background, hairline `var(--border)`, 6px radius on the outer frame, section-bg header.

### 5.2 Feature cards

8 stacked cards, scrollable. Each card fixed structure:

```
┌─────────────────────────────────────────────┐
│  CVD                              1,823.4   │  ← name + current value (tabular-nums, 18px)
│  since 10:30 UTC                            │  ← tiny caption (when CVD reset / meaningful)
│  ╱╱───╲╲╱──╱╲───                            │  ← 30-point sparkline (sage rising, terracotta falling)
│  [+]  What is this?                         │  ← expandable
└─────────────────────────────────────────────┘
```

Expanded "What is this?" panel:
1. **Formula** — monospace block (same Muji style as the guide's method cards).
2. **Meaning** — 1-line plain English.
3. **How to read on the chart** — concrete: which chart element, what colour change means what.
4. **Profit / Loss conditions** — abbreviated two-bullet version of the guide entry (positive + negative Pills, like `IndicatorCard`).
5. **Learn more →** — internal link to `#<indicator-id>` on `/strategy/order-flow` (scrolls + highlights).

Content lives in `featureExplanations.ts` as a typed map — one entry per feature. Formulas rendered as plain monospace (no KaTeX; keeps bundle light, matches guide style). Rationale: the guide is already the long-form source; the drawer is the glance-and-confirm version.

### 5.3 Sparkline

Inline SVG, 30 points, 40px tall, theme-aware. Colour: sage if the last point is above the first, terracotta if below. No axes, no labels — pure visual trend. Falls back to `—` when history has < 2 points.

### 5.4 Replay mode

When `inReplay` is true, the drawer renders each card's value + sparkline as `—` with a muted caption "Live only in v1 — historical features coming in Spec #2.5". No crashes, no fake values.

## 6. Guide enrichment

One new `IndicatorCard` in `INDICATORS[]` on `/strategy/order-flow`:

```ts
{
  id: 'value-area',
  name: 'Value Area (VAH / VAL)',
  oneLiner: 'The narrowest price range containing 70% of a bar\'s (or session\'s) volume.',
  chartElement: 'Two horizontal lines inside each candle marking VAL (low) and VAH (high).',
  what: '…',
  howToIdentify: '…',
  example: '…',
  profit: '…',
  loss: '…',
}
```

Ordered between `volume-profile` and `delta` in the list (PoC → Value Area → Delta reads as a natural progression).

CHANGELOG gains one entry:

```
v0.4.0 — 2026-04-19
- Spec #2 Order Flow Features shipped: 8 live feature calculators delivered
  on the candle WS with a Feature Inspector drawer on the chart page.
- Value Area indicator card added to Part 1 of the guide.
- FeatureAggregator + pure-function feature library under
  strategy_api/domain/features/.
```

`RELEASE_PLAN` flips `phase-4b-5` / `phase-4c` / `phase-5a` entries accordingly and marks **Spec #2** from `planned` → `in-progress`.

## 7. Testing

### 7.1 Backend (pytest)

Per-feature golden vectors — tiny hand-computed fixtures for each pure function:

```python
def test_cvd_simple_flip():
    trades = [buy("65000", "1"), buy("65010", "2"), sell("65020", "1")]
    assert cvd(trades) == Decimal("2")  # +1 +2 -1

def test_value_area_70_percent():
    levels = mk_levels([(100, 1), (101, 8), (102, 1)])
    # total = 10; 70% = 7; PoC=101; expand until cumulative ≥ 7 → [101,101]
    assert value_area(levels, Decimal("0.7")) == (Decimal("101"), Decimal("101"))

def test_stacked_imbalance_len_detects_run_of_3():
    # 3+ consecutive levels with ask >= 3x bid → stacked imbalance
    levels = mk_levels_bidask([(100, 1, 5), (101, 1, 6), (102, 1, 7), (103, 5, 1)])
    assert stacked_imbalance_len(levels) == 3
```

Property-based tests (Hypothesis): `VAL ≤ PoC ≤ VAH`; `cvd` is antisymmetric under trade-sign flip; `stacked_imbalance_len` monotonic under adding same-sign cells.

Integration: `FeatureAggregator.on_trade()` + `.on_close()` fed a synthetic 60-second stream reproducing expected snapshot.

### 7.2 WS contract test

One FastAPI WS test round-trips a synthetic trade stream and asserts `features.current` + `features.history` shapes, types, and bounds on the emitted JSON.

### 7.3 Frontend (Vitest)

`FeatureInspectorDrawer.test.tsx`:
- Renders 8 cards when given a full `features` payload.
- Expand / collapse cards (aria-expanded flips).
- Open / closed persists in localStorage under `strategy.featureDrawer.open`.
- `—` rendering when `inReplay = true`.

`sparkline.test.tsx`:
- 30-point input → 30 `<line>` or equivalent segments.
- Sage when last > first, terracotta when last < first.
- Empty / <2-point input → plain `—`.

## 8. Rollout + flags

- `FEATURES_ENABLED=true` env default-on in strategy-api (disables the `features` field in WS messages when false, leaving legacy shape intact).
- No DB migration.
- Zero impact on Phase 4b-3 recording.
- Drawer state `localStorage["strategy.featureDrawer.open"]` defaults to `false` — users opt in on first click.

## 9. Done criteria

- `uv run pytest` all green; new feature tests ≥ one per pure function plus property tests plus aggregator integration.
- `pnpm test` all green; drawer + sparkline tests in strategy bounded context.
- `ruff check` + `mypy` clean on new files.
- With `FEATURES_ENABLED=true`, `/ws/candles/BTCUSDT` snapshot contains 8 `features.current` keys and 8 `features.history` series of length ≤ 30.
- Manual browser check: `/strategy/BTCUSDT` → drawer opens, 8 cards visible, live values update on each close, sparklines render, "Learn more" links scroll the guide to the correct indicator.
- Guide `/strategy/order-flow` has a Value Area card and `GUIDE_VERSION === "v0.4.0"`.

## 10. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Feature computation blows up the WS hot path (8 pure calls per forming tick) | Pure functions are O(levels) or O(N-candles), both small. Profile; if `cvd_slope_n` regression becomes hot, switch its 20-point slope to incremental O(1) update. |
| `history` bloats WS payload | 30 values × 8 features ≈ 240 short strings per message. With gzip (uvicorn default), negligible. If it matters later, emit full history only on `snapshot` and deltas on `forming`/`close`. |
| Divergence detector is noisy | Require 2 confirmed pivots with `lookback = 8`; no partial pivots. Add a `min_magnitude` gate in Spec #2.5 if false positives appear. |
| Drawer state pollutes Next.js hydration | Use `useEffect` to hydrate the `open` state from localStorage after mount; SSR returns closed drawer by default. |
| Stacked imbalance semantics drift from guide | One test pins: the 4-card stacked example from the guide's `stacked-imbalance` indicator must produce `stacked_imbalance_len >= 3`. |
| Replay mode UX surprise (empty drawer) | Explicit "Live only in v1" caption per card + tooltip pointing to Spec #2.5. |

## 11. Follow-up specs unlocked

- **Spec #2.5** — historical feature REST (`GET /api/features/{symbol}?start&end&names`) replaying pure functions over recorded Parquet → drawer works in replay mode.
- **Spec #3 Backtest Engine** — reuses the same pure functions; adds event-driven replay harness + walk-forward + PnL.
- **Spec #4 Strategy Runner + Signals** — first strategy consumes `FeatureSnapshot` fields directly; no plumbing gap.
- **Spec #5 Paper Trading** — signal → paper order → fill → PnL, all per-user.
- **Phase 4b-5 (later, out of Spec #2)** — L2 depth recorder unlocking OFI, microprice, book pressure.
