# Spec #3.2 — Editable Backtest Parameters + Per-Trade Feature Trace

**Date:** 2026-04-19
**Status:** Design — awaiting user review before plan.
**Depends on:** Spec #3 (Backtest Engine, shipped).
**Complements:** Spec #3.1 (Dataset Catalog, planned).

---

## 1. Goal

Give the user two interlocking controls over a backtest run:

1. **Editable parameters** — five tunable knobs exposed in the form behind an "Advanced" toggle. One strategy-level (`max_holding_bars`) and four feature-level (`divergence.lookback`, `cvd_slope.n`, `stacked_imbalance.min_ratio`, `value_area.coverage`). The backtest runs with those values for this run only; defaults are preserved.

2. **Per-trade feature trace** — for every closed trade, persist the `FeatureSnapshot` at the entry bar and the exit bar. Render them inline in the Trades table on the results page: click a row's disclosure caret → Entry Snapshot + Exit Snapshot appear, showing all 8 feature values and the decision reason (which field caused entry, which caused exit).

Together they make the engine legible and experimentable. Without trace, parameter tuning is guesswork. Without parameters, trace is sight-seeing.

## 2. Scope

### In
- New `FeatureParams` dataclass carrying the 5 tunable values with defaults.
- `FeatureAggregator.__init__` accepts `FeatureParams`; passes each value through to the underlying pure functions on every bar.
- `DivergenceV1`: `max_holding_bars` already accepted; plumbing only.
- `BacktestRunner.run` records the snapshot at entry and exit bars and attaches them to each `TradeRecord`.
- `POST /api/backtest/execute` accepts an optional `params` object; missing fields fall back to defaults. Response includes `entry_snapshot` + `exit_snapshot` on each trade.
- Folio: `BacktestForm` gains an Advanced accordion with the 5 inputs + Reset button.
- Folio: `/api/strategy/backtest` POST forwards the `params` to strategy-api and persists the snapshots on each `BacktestTrade` row.
- Folio: `BacktestTradeTable` rows become expandable; new `FeatureSnapshotCard` component renders one snapshot block (entry or exit).
- Prisma migration: two nullable JSONB columns on `BacktestTrade` — `entrySnapshot` + `exitSnapshot`.

### Out
- No new strategies (still `divergence_v1` only).
- No changes to WS live features or `CandleManager`.
- Per-bar (full timeline) snapshots — only per-decision in this spec.
- Parameter presets, save-as-template, or run comparison.
- Sensitivity analysis / grid search (a future Spec #3.3).
- Persisting parameters used on the `BacktestRun` row (optional enhancement, noted below).

## 3. Data contracts

### 3.1 `FeatureParams` (Python dataclass, domain layer)
```python
# apps/strategy-api/src/strategy_api/domain/features/params.py
from dataclasses import dataclass
from decimal import Decimal

@dataclass(frozen=True)
class FeatureParams:
    slope_n: int = 20                      # cvd_slope.n
    divergence_lookback: int = 8           # price_cvd_divergence.lookback
    stacked_min_ratio: Decimal = Decimal("3")  # stacked_imbalance_len.min_ratio
    value_area_coverage: Decimal = Decimal("0.70")  # value_area.coverage
```

### 3.2 `BacktestParams` (Pydantic wire type)

```python
# apps/strategy-api/src/strategy_api/api/routes/schemas.py
class BacktestParams(BaseModel):
    max_holding_bars: int = Field(default=30, ge=1, le=5000)         # strategy
    slope_n: int = Field(default=20, ge=1, le=500)                   # feature
    divergence_lookback: int = Field(default=8, ge=2, le=100)        # feature
    stacked_min_ratio: Decimal = Field(default=Decimal("3"), ge=Decimal("1"), le=Decimal("20"))  # feature
    value_area_coverage: Decimal = Field(default=Decimal("0.70"), gt=Decimal("0"), le=Decimal("1"))  # feature
```

Request body adds `params: BacktestParams | None = None`:

```json
{
  "symbol": "BTCUSDT",
  "start": "...",
  "end": "...",
  "strategy": "divergence_v1",
  "starting_capital": "10000",
  "params": {
    "max_holding_bars": 30,
    "divergence_lookback": 8,
    "slope_n": 20,
    "stacked_min_ratio": "3",
    "value_area_coverage": "0.70"
  }
}
```

`params` optional (defaults used when absent). `BacktestParams` splits into two at the route boundary: `max_holding_bars` feeds `DivergenceV1`, the other four feed `FeatureParams` used by `FeatureAggregator`. This separation keeps the Pydantic wire type flat for the UI while the Python domain stays cleanly layered.

### 3.3 Snapshot JSON shape (stored on `BacktestTrade`)
Exactly the wire shape already produced by the live WS + Spec #3 execute endpoint (`BacktestExecuteResponse.trades[*].entry_snapshot`):

```json
{
  "current": {
    "delta_trade": "0.5",
    "cvd": "1823.4",
    "delta_bar": "42",
    "poc_bar": "65020",
    "value_area_bar": ["64940", "65080"],
    "stacked_imb_len_bar": 3,
    "cvd_slope_n": "12.4",
    "divergence": "bullish"
  }
}
```

`history` is not stored — only the point-in-time `current`. Keeps each snapshot ~200 bytes.

### 3.4 Decision reason
Derived on the fly in the component from the snapshot. `entry_reason` = `divergence` field value at entry (`"bullish"` / `"bearish"`). `exit_reason` computed from a small client-side rule: if the exit-snapshot `divergence` is the opposite of the position side, label `"opposite divergence"`; else `"time stop"`. No new field persisted — keeps storage minimal.

## 4. Schema migration

```prisma
model BacktestTrade {
  id            String   @id @default(cuid())
  runId         String
  entryTime     DateTime
  exitTime      DateTime
  side          String
  entryPrice    Decimal
  exitPrice     Decimal
  size          Decimal
  pnl           Decimal
  fees          Decimal

  // NEW — Spec #3.2
  entrySnapshot Json?
  exitSnapshot  Json?

  run           BacktestRun @relation(fields: [runId], references: [id], onDelete: Cascade)

  @@index([runId, entryTime])
}
```

Both columns nullable — existing rows keep working, they simply show an em-dash when expanded.

## 5. Backend changes

### 5.1 `FeatureAggregator` — accept `FeatureParams`

```python
class FeatureAggregator:
    def __init__(self, params: FeatureParams | None = None) -> None:
        self._params = params or FeatureParams()
        # ... existing state ...

    def on_close(self, candle: FPCandle) -> None:
        # ...
        simb = stacked_imbalance_len(candle.levels, min_ratio=self._params.stacked_min_ratio)
        # ...
        slope = cvd_slope(list(self._cvd_history), n=self._params.slope_n)
        # ...

    def snapshot(self) -> FeatureSnapshot:
        # ...
        va = value_area(self._last_closed_levels, coverage=self._params.value_area_coverage)
        # ...
        div = price_cvd_divergence(
            list(self._close_history),
            list(self._cvd_history),
            lookback=self._params.divergence_lookback,
        )
        # ...
```

The existing constructor args `slope_n=20, divergence_lookback=8` are **removed**. Live `CandleManager` is updated to instantiate `FeatureAggregator()` (zero args — uses defaults). No behaviour change for Spec #2.

### 5.2 `BacktestRunner` — record decision snapshots

```python
@dataclass(frozen=True)
class TradeRecord:
    # ... existing fields ...
    entry_snapshot: "dict | None" = None
    exit_snapshot: "dict | None" = None
```

In `BacktestRunner.run`, when a fill opens a new position, capture `aggregator.snapshot()._current_as_dict()` into `entry_snapshot` on a pending trade. When a fill closes the position, attach the current snapshot as `exit_snapshot` before appending to `trades`. Implementation detail: `PnlState` gains a private `_open_entry_snapshot` field that parallels `_open_entry_fees`. Immutable-state pattern preserved.

`FeatureSnapshot` gains a small `to_wire_dict()` helper that returns the `{"current": {…}}` shape above (reusing existing serialization from `BacktestTradeOut.from_domain`).

### 5.3 Execute endpoint

`BacktestExecuteRequest` gains `params: BacktestParams | None = None` (shape in §3.2). At the top of the `execute` handler:

```python
p = req.params or BacktestParams()
strategy = DivergenceV1(starting_capital=req.starting_capital, max_holding_bars=p.max_holding_bars)
feature_params = FeatureParams(
    slope_n=p.slope_n,
    divergence_lookback=p.divergence_lookback,
    stacked_min_ratio=p.stacked_min_ratio,
    value_area_coverage=p.value_area_coverage,
)
runner = BacktestRunner(
    strategy=strategy,
    starting_capital=req.starting_capital,
    feature_params=feature_params,
)
```

Validation bounds are enforced by the `BacktestParams` Pydantic `Field` constraints (§3.2). Out-of-range → HTTP 422 with a field-level error message (FastAPI default).

### 5.4 Folio API

`POST /api/strategy/backtest` accepts the optional `params` field in its body, forwards it to strategy-api verbatim. On the response, the two per-trade snapshot dicts get persisted as JSON on `BacktestTrade` via `db.backtestTrade.createMany`.

`GET /api/strategy/backtest/[id]` includes the two JSONB fields in its response. No new route.

## 6. Frontend changes

### 6.1 `BacktestForm` — Advanced accordion

```tsx
// apps/folio/src/components/strategy/BacktestForm.tsx
interface BacktestFormValues {
  symbol: string
  start: string
  end: string
  strategy: string
  starting_capital: string
  params: BacktestParams    // new
}

interface BacktestParams {
  max_holding_bars: number
  divergence_lookback: number
  slope_n: number
  stacked_min_ratio: string      // Decimal-as-string
  value_area_coverage: string
}

const DEFAULTS: BacktestParams = {
  max_holding_bars: 30,
  divergence_lookback: 8,
  slope_n: 20,
  stacked_min_ratio: "3",
  value_area_coverage: "0.70",
}
```

Advanced section rendered as a `<details>` element for no-JS fallback accessibility, with visible styled chrome. Collapsed by default. Reset button sets params back to `DEFAULTS` in one click.

Out-of-range values get `aria-invalid="true"` + inline hint (`var(--negative)`); submit stays enabled but server rejects.

### 6.2 `BacktestTradeTable` — expandable rows

```tsx
// Each trade row becomes a disclosure:
<tr>
  <td>
    <button type="button" aria-expanded={open} aria-controls={`trade-${i}-detail`}
            onClick={toggle} onKeyDown={handleKey}>
      <span aria-hidden>▸</span>
      <span className="sr-only">{open ? "Collapse" : "Expand"} trade {i + 1}</span>
    </button>
  </td>
  {/* entry, exit, side, prices, size, pnl, fees */}
</tr>
{open && (
  <tr>
    <td colSpan={9}>
      <section id={`trade-${i}-detail`} role="region" aria-label={`Trade ${i + 1} detail`}>
        <FeatureSnapshotCard kind="entry" timestamp={t.entry_time} snapshot={t.entry_snapshot} side={t.side} />
        <FeatureSnapshotCard kind="exit"  timestamp={t.exit_time}  snapshot={t.exit_snapshot}  side={t.side} />
      </section>
    </td>
  </tr>
)}
```

Keyboard: Enter/Space on the caret toggle. Tab lands on the caret, then on any links inside the expanded panel.

### 6.3 `FeatureSnapshotCard` (new)

Renders one snapshot (entry or exit). Two columns: 8 feature values on the left, decision-reason row on the right. Uses the same typography as Feature Inspector cards (10 px eyebrow, monospace value). Handles `null` snapshot → em-dash placeholder. ~80 lines.

### 6.4 Theme + a11y — committed tokens

| Surface | Token |
|---|---|
| Form bg, trade row bg, snapshot bg | `var(--card)` |
| Section separators, input borders | `var(--border)` |
| Expanded panel bg, advanced bg | `var(--section-bg)` |
| Primary text | `var(--text)` |
| Eyebrow, muted labels, caret idle | `var(--text-muted)` |
| Body copy in snapshots | `var(--text-subtle)` |
| Long side, positive PnL, bullish reason, submit button bg, active accent, caret open | `var(--positive)` |
| Short side, negative PnL, bearish reason, validation errors | `var(--negative)` |
| Reset button (ghost) | `background: transparent` · `border: 1px solid var(--border)` · `color: var(--text-muted)` |

No hex colours anywhere in the implementation. Both light and dark themes inherit through CSS vars — no per-theme code branches.

## 7. Testing

### Backend
- `test_feature_params.py` — defaults match existing hardcoded values (regression guard).
- `test_feature_aggregator.py` — extended: passing custom `FeatureParams` changes `cvd_slope_n`, `stacked_imb_len_bar`, `value_area_bar`, `divergence` outputs on fixed inputs.
- `test_backtest_runner.py` — one new test: runs a 4-bar script and asserts `result.trades[0].entry_snapshot["current"]["divergence"] == "bullish"`.
- `test_backtest_routes.py` — one test POSTing a `params` object with non-default values; response `trades[*].entry_snapshot` present.
- `test_backtest_routes.py` — one test asserting HTTP 422 on out-of-range `params.slope_n = 0`.

### Frontend
- `BacktestForm.test.tsx` — extended: Advanced toggle opens and closes, Reset restores defaults, submit payload includes `params`.
- `BacktestTradeTable.test.tsx` — extended: caret button exists and has `aria-expanded=false` by default, click toggles to `true`, panel with `role="region"` appears.
- `FeatureSnapshotCard.test.tsx` (new) — renders 8 values when snapshot present; renders em-dash when snapshot is null; entry card shows entry reason; exit card shows exit reason derived from side.

## 8. Backward compatibility

- Old `BacktestTrade` rows have `entrySnapshot = null` / `exitSnapshot = null`. Expanding a row on an old run shows em-dash cards with a "No trace recorded — older run" note.
- Execute request without `params` works identically to Spec #3 (same defaults).
- `FeatureAggregator()` zero-arg construction continues to work; live `CandleManager` requires no changes beyond the constructor signature update.

## 9. Done criteria

- [ ] Prisma migration applied; `entrySnapshot` + `exitSnapshot` columns exist on `BacktestTrade`.
- [ ] `pnpm -F folio test` green; new suites for `FeatureSnapshotCard`, extended `BacktestForm` + `BacktestTradeTable`.
- [ ] `uv run pytest -q` green; extended feature-aggregator, runner, routes.
- [ ] Form: Advanced toggle closes by default; opening reveals 5 inputs; Reset restores; invalid values show an inline hint but still submit (server validates).
- [ ] Manual browser: run a 1-day BTCUSDT backtest with `max_holding_bars=10`; confirm trades close at or before bar 10. Run again with `max_holding_bars=100`; confirm average holding time grows.
- [ ] Trade table: click caret → expand panel shows entry + exit snapshots with all 8 feature values and the reason. Em-dash fallback for old rows.
- [ ] Keyboard nav: Tab to caret, Enter or Space toggles; focus visible; sr-only label updates.
- [ ] Dark + light themes both legible, all surfaces via `var(--…)` tokens.

## 10. Future work hooked here

- **Spec #3.3 sensitivity analysis** — given a param range, runs the backtest N times and plots equity curves overlaid. Reuses the `params` contract.
- **Saved presets** — `BacktestPreset` table keyed by userId + name, storing a `FeatureParams` + `max_holding_bars`. Form dropdown picks one.
- **Per-bar timeline replay** (Spec #3.4, bigger) — adds a third column `BacktestEquityPoint.featureSnapshot`; results page gains a scrubber chart.
- **Strategy-registry expansion (Spec #4)** — when more strategies land, each one declares its own schema for `params`; the form renders different controls per strategy. The current contract (typed dict per strategy key) extends naturally.
