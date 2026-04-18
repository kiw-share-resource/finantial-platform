# Order Flow Chart — Redesign (Pure Footprint, No Candlestick)

**Date:** 2026-04-18
**Status:** design approved, awaiting implementation plan
**Supersedes:** the rendering section of `2026-04-18-order-flow-phase-4a-design.md` (§3.2 "FootprintChart.tsx" — single-component chart with OHLC candlesticks)
**Leaves intact:** the backend design in the same document (FPCandle/FPLevel data model, `candle_aggregator`, `SyntheticTradeGenerator`, `/api/candles`, `/ws/candles/{symbol}`)

---

## 1. Goal

Replace the current chart — which mixes OHLC candlesticks with a footprint overlay — with a set of **self-contained, single-purpose chart components** that together match the order-flow conventions described in [Trader Dale's Beginners Guide to Order Flow, Part 1](https://www.trader-dale.com/beginners-guide-to-order-flow-part-1-what-is-order-flow/) and shown in the reference screenshots under `example-chart/`.

**Hard rule:** no candlestick rendering. No body, no wick, no open/close marks. The chart visualizes executed orders directly — every pixel maps back to trade events.

## 2. Rationale

A standard candlestick collapses each interval into four points (O, H, L, C). An order-flow chart shows **what actually happened inside the interval** — which prices received volume, and which side of the book was hit. Mixing OHLC glyphs with a footprint creates visual noise (the body/wick draws the eye away from the cells that carry the actual information).

The backend already emits `FPCandle → FPLevel[]` with `buy_vol` / `sell_vol` per price bucket. This redesign changes only how the frontend *draws* that data.

## 3. Terminology (aligned with the Trader Dale article)

| Article term | Data source | Notes |
|---|---|---|
| **Ask volume** | `FPLevel.buy_vol` (aggressor bought → lifted the ask) | `is_buyer_maker = false` in raw trade events |
| **Bid volume** | `FPLevel.sell_vol` (aggressor sold → hit the bid) | `is_buyer_maker = true` |
| **Delta** | `ask − bid` for that interval (already precomputed as `FPCandle.delta`) | Sign convention: positive = buyers stronger |
| **Cumulative Delta** | Running sum of `FPCandle.delta` across the visible window | Computed client-side |
| **HVN** (High Volume Node) | Per-candle max-volume `FPLevel` | Within a single interval |
| **Volume Profile** | Window-wide aggregate of `(ask_vol, bid_vol)` per price bucket | Computed client-side |

## 4. Data Model

Unchanged. Components consume `FPCandle[]` (defined in `apps/folio/src/components/strategy/types.ts`).

```ts
interface FPLevel  { price: string; buy_vol: string; sell_vol: string }
interface FPCandle {
  open_time: string; close_time: string
  open: string; high: string; low: string; close: string  // present but unused for rendering
  total_volume: string; delta: string
  levels: FPLevel[]
  is_closed: boolean
}
```

OHLC fields remain in the wire format for backward compatibility but **are not referenced** by any component in this redesign.

## 5. Components

Each component is one file under `apps/folio/src/components/strategy/`. Each takes `candles: FPCandle[]` as its primary prop, owns no state, fetches no data, and renders a single ECharts instance.

### 5.1 FootprintChart.tsx

**Purpose:** one column of price-level cells per interval.

**Props**
```ts
interface FootprintChartProps {
  candles: FPCandle[]
  bucketSize?: number          // default 10
  mode?: 'volume' | 'bidAsk'   // default 'bidAsk'
  height?: number              // default 480
  priceMin?: number            // optional y-axis floor (locked by parent for alignment)
  priceMax?: number            // optional y-axis ceiling
  groupId?: string             // echarts.connect group for x-axis sync
}
```

**Rendering (single ECharts grid, single custom series)**
- xAxis: `type: 'category'`, data = `open_time` per candle
- yAxis: `type: 'value'`, `scale: true`, position right; if `priceMin`/`priceMax` provided, hardcode min/max
- One `type: 'custom'` series; `renderItem(params, api)` iterates `candles[idx].levels` and emits one `rect` per level
- Cell width: `api.size([1, 0])[0] * 0.9`
- Cell height: `|api.coord([idx, p + bucketSize])[1] − api.coord([idx, p])[1]|`, floor 1px

**Cell color rules** (signed imbalance `imb = (ask − bid) / (ask + bid)`)
- `imb > 0.05` → green (`#26a69a`), opacity `0.35 + |imb| * 0.55`
- `imb < -0.05` → red (`#ef5350`), opacity `0.35 + |imb| * 0.55`
- else → neutral grey (`#555`), opacity `0.2`

**Cell text** (shown only when `cellWidth ≥ 22 && cellHeight ≥ 8`; font size = `min(10, max(7, h − 2))`)
- `mode='volume'` → `round(ask + bid)`
- `mode='bidAsk'` → `"{round(bid)}×{round(ask)}"` (bid first to match NinjaTrader convention)

**HVN outline**
- Per candle, find `argmax(level.ask_vol + level.bid_vol)` — the dominant level
- Only mark when that level's volume ≥ `1.5 × median(levels.total)` for that candle (avoids degenerate outlines on flat-volume candles)
- Stroke: black (`#000`), width 2px, no fill change

**dataZoom**
- `inside` (mouse wheel, drag)
- `slider` at bottom, 14px tall
- Default window: last 80 candles, or full range if fewer

**Tooltip**
- `trigger: 'axis'`, `axisPointer: { type: 'cross' }`
- Body: `open_time`, `total_volume`, `delta`, plus a short table of the 5 most active levels

### 5.2 VolumeProfileChart.tsx

**Purpose:** horizontal histogram of window-aggregated volume per price bucket. Placed flush-left against FootprintChart; yAxis price scale matches.

**Props**
```ts
interface VolumeProfileChartProps {
  candles: FPCandle[]
  bucketSize?: number   // default 10
  width?: number        // default 80
  height?: number       // default 480
  priceMin?: number     // required for alignment with FootprintChart
  priceMax?: number
}
```

**Rendering**
- Single grid
- yAxis: `type: 'value'`, locked to `[priceMin, priceMax]`, axisLabel hidden, axisLine hidden, splitLine hidden
- xAxis: `type: 'value'`, `inverse: true` so bars grow right-to-left, `show: false`
- Two `type: 'bar'` series stacked:
  - `ask` series: green (`#26a69a`, opacity 0.85), data = `[ask_vol, price]` pairs
  - `bid` series: red (`#ef5350`, opacity 0.85), data = `[bid_vol, price]` pairs
- Bar width: derived from `bucketSize` via `barWidth` set to pixel height of one bucket in the y-axis
- No dataZoom, no tooltip, no axes visible — it's a passive decoration

**Aggregation**
- Iterate `candles`, for each `level`: `bucket = floor(parseFloat(level.price) / bucketSize) * bucketSize`, accumulate `(ask_vol, bid_vol)` into a `Map<number, {ask, bid}>`

### 5.3 DeltaRow.tsx

**Purpose:** single row of signed numbers — one per candle — showing that candle's `delta`. Aligns to FootprintChart's xAxis via `groupId`.

**Props**
```ts
interface DeltaRowProps {
  candles: FPCandle[]
  height?: number   // default 24
  groupId?: string
}
```

**Rendering (ECharts scatter series with labels, no visible points)**
- xAxis: `type: 'category'`, data = `open_time` (matches FootprintChart for groupId sync)
- yAxis: `type: 'value'`, fixed `[0, 1]`, hidden
- Single `type: 'scatter'` series:
  - `data: candles.map((c, i) => [i, 0.5])`
  - `symbolSize: 0` (invisible)
  - `label: { show: true, position: 'inside', formatter: (p) => formatDelta(candles[p.dataIndex].delta), color: by sign }`
- Color per label: green if `delta ≥ 0`, red if `< 0`; font size 10, monospace

### 5.4 CumulativeDeltaChart.tsx

**Purpose:** line of running-sum delta. Already exists in the tree; this section is the canonical contract — the existing implementation must satisfy every bullet below or be adjusted until it does.

**Props**
```ts
interface CumulativeDeltaChartProps {
  candles: FPCandle[]
  height?: number   // default 140
  groupId?: string
}
```

**Rendering**
- Single grid
- xAxis: `type: 'category'`, data = `open_time`
- yAxis: `type: 'value'`, `scale: true`, position right
- Two parallel `type: 'line'` series — one green (ascending segments), one red (descending segments) — both with shared data where non-belonging points are `null` and `connectNulls: false`. Junction points duplicated across both series so direction transitions render continuously.
- Horizontal `markLine` at `y = 0`, dashed, colour `#666`
- dataZoom: `inside` only (no slider — slave to FootprintChart's zoom via groupId)

## 6. Page composition — `app/strategy/[symbol]/page.tsx`

```
┌─────────────────────────────────────────────────────────────────┐
│  Header: symbol, live state, mode toggle (Bid×Ask / Volume),   │
│          interval buttons (1m active; 5m/15m disabled)         │
├─────────────────────────────────────────────────────────────────┤
│  ┌────────────┐ ┌──────────────────────────────────────────┐   │
│  │            │ │                                          │   │
│  │  Volume    │ │            FootprintChart                │   │
│  │  Profile   │ │            + dataZoom slider             │   │
│  │            │ │                                          │   │
│  └────────────┘ └──────────────────────────────────────────┘   │
│                  ┌──────────────────────────────────────────┐   │
│                  │  DeltaRow                                │   │
│                  └──────────────────────────────────────────┘   │
│                  ┌──────────────────────────────────────────┐   │
│                  │  CumulativeDeltaChart                    │   │
│                  └──────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

**Ownership**
- `page.tsx` owns: the WebSocket, the `candles` state (rolling window, `WINDOW_SIZE = 500`), the mode toggle, the interval toggle
- `page.tsx` computes a single `{ priceMin, priceMax }` from the visible candles and passes it to **both** `FootprintChart` and `VolumeProfileChart` so their yAxes lock to the same range (no drift)
- `page.tsx` assigns `groupId = "strategy-" + symbol` to FootprintChart, DeltaRow, and CumulativeDeltaChart. VolumeProfileChart is **not** grouped (its xAxis is volume, not time)

**Layout**
- CSS flex row for (VolumeProfileChart, FootprintChart); fixed-width profile column, flex-grow chart column
- Below the row: stacked DeltaRow and CumulativeDeltaChart, each sized to match the FootprintChart column width (margin-left equal to profile width)

## 7. File changes

**Rewrite**
- `apps/folio/src/components/strategy/FootprintChart.tsx` — drop OHLC candlestick series; keep only the footprint custom series; switch cell coloring from buy/sell imbalance to bid/ask dominance (rename variables accordingly); add HVN outline; add `priceMin`/`priceMax` props

**New**
- `apps/folio/src/components/strategy/VolumeProfileChart.tsx`
- `apps/folio/src/components/strategy/DeltaRow.tsx`

**Keep, minor tune**
- `apps/folio/src/components/strategy/CumulativeDeltaChart.tsx` — already segmented green/red; verify junction-point logic handles the edge cases

**Delete**
- `apps/folio/src/components/strategy/VolumeBarsChart.tsx` — not in the design (added by a prior iteration)

**Update**
- `apps/folio/src/app/strategy/[symbol]/page.tsx` — compose the 4 components as shown in §6; compute and pass `priceMin`/`priceMax`; remove the VolumeBarsChart usage

**Tests**
- `apps/folio/tests/strategy/FootprintChart.test.tsx` — remove the candlestick assertions; assert 1 custom series, xAxis length matches candle count, HVN-outline path when one level's volume dominates
- Add: `apps/folio/tests/strategy/VolumeProfileChart.test.tsx` — assert aggregation math, bar series count (2), yAxis range lock
- Add: `apps/folio/tests/strategy/DeltaRow.test.tsx` — assert one label per candle, color by sign

## 8. Out of scope (deferred to a follow-up spec)

- **Aligned-HVN yellow highlight** across consecutive footprints (cross-candle analysis; useful for S/R zones)
- **Summary panel** (table of Delta / CumΔ / Volume per footprint beneath the chart)
- **Price line chart** (the "price" panel above cumulative delta in screenshot 3) — reintroduce if the user asks
- **POC / Value Area** on the volume profile (typical NinjaTrader feature; POC = price bucket with max aggregate volume, Value Area = contiguous range containing 70% of volume)
- **Order-flow VWAP** (volume-weighted average price overlay) — NinjaTrader feature, would be a 5th chart component
- **Trade detector / pattern alerts** (absorption, exhaustion, stacked imbalances, unfinished-auction) — NinjaTrader feature
- **Market depth map** (L2 order-book heatmap) — requires L2 feed, not available from `SyntheticTradeGenerator`
- **Intervals other than 1m** — backend work for Phase 4b
- **Real Binance data** — still uses `SyntheticTradeGenerator`

## 9. Definition of done

- Navigate to `/strategy/BTCUSDT`, WebSocket connects, charts populate within ~1s
- No candlestick rendering visible anywhere
- FootprintChart shows labeled cells in Bid×Ask mode; mode toggle switches labels to single-number totals
- VolumeProfileChart's y-axis is visually locked to FootprintChart's price range at all zoom levels
- DeltaRow numbers align under each FootprintChart column when zooming
- CumulativeDeltaChart line is green on ascending segments, red on descending, with dashed y=0
- `pnpm test -- strategy` passes
- No TypeScript errors, no ESLint errors
