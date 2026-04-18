# Footprint Chart — Order Flow Redesign

## Goal

Rebuild `FootprintChart` to show three vertically stacked equal-height panels giving a full order-flow view, matching the NinjaTrader-style reference screenshots in `.worktrees/order-flow-phase-3/example-chart/`.

## Layout

Three ECharts grids stacked top-to-bottom, each ~33% height, sharing the X axis (time).

```
┌─────────────────────────────┐
│  1. Footprint candles       │  ~33%
│     OHLC + bid×ask cells    │
├─────────────────────────────┤
│  2. Volume bars per candle  │  ~33%
│     buy green / sell red    │
├─────────────────────────────┤
│  3. Cumulative delta line   │  ~33%
│     green > 0 / red < 0     │
└─────────────────────────────┘
```

## Panel 1 — Footprint

- `candlestick` series with muted wick color (neutral body fill; footprint cells carry the information).
- Second series `type: "custom"` with `renderItem` drawing per-level cells inside each candle:
  - Rect at `(cx - halfWidth, price) → (cx + halfWidth, price + bucketSize)`.
  - Cell fill color computed from level imbalance:
    - `imbalance = (buy - sell) / (buy + sell)` when total > 0, else 0
    - `imbalance > 0.05` → green, scale opacity `0.3 + min(|imbalance|, 0.9) * 0.7`
    - `imbalance < -0.05` → red, same opacity scale
    - else → neutral gray `#555`, opacity 0.25
  - Text label centered in cell:
    - **Volume mode**: `(buy + sell).toFixed(2)`
    - **Bid×Ask mode**: `` `${buy.toFixed(2)} × ${sell.toFixed(2)}` ``
  - Font size auto-hidden when `candleWidth < 60px` or `cellHeight < 12px` (fallback: cell color only).

## Panel 2 — Volume per candle

- Two stacked `bar` series keyed by candle `open_time`:
  - `buyVolume[i] = sum(levels[i].buy_vol)` → green (`#26a69a`, opacity 0.8)
  - `sellVolume[i] = sum(levels[i].sell_vol)` → red (`#ef5350`, opacity 0.8), stacked above buy.
- Y axis auto-scaled to max total across visible window.

## Panel 3 — Cumulative delta

- Compute `cumDelta[i] = cumDelta[i-1] + parseFloat(candles[i].delta)`, starting at 0.
- Single `line` series with `visualMap` piecewise:
  - `≥ 0` → green, area fill opacity 0.15
  - `< 0` → red, area fill opacity 0.15
- `symbol: 'none'`, smooth line disabled (step sharpness preserves signal).
- Horizontal zero line via `markLine`.

## Shared axis & interaction

- X axis `type: 'category'`, values = `candles.map(c => c.open_time)`.
- X axis labels only on bottom grid (panels 1 & 2 suppress labels).
- `axisPointer: { link: [{ xAxisIndex: 'all' }] }` — crosshair spans all panels.
- Tooltip (trigger: 'axis') shows time + OHLC + total volume + delta + cumulative delta at hovered candle.

## Component API

```ts
export interface FootprintChartProps {
  candles: FPCandle[]
  height?: number        // total px, split 1:1:1 among grids (default 720)
  bucketSize?: number    // price bucket (default 10)
  mode?: 'volume' | 'bidAsk'   // cell label format (default 'bidAsk')
}
```

Component remains a single file: `src/components/strategy/FootprintChart.tsx`. The pure `buildChartOption(candles, opts)` helper is exported for unit testing.

## Page integration

`src/app/strategy/[symbol]/page.tsx` adds a toggle between `Volume` and `Bid×Ask` next to the existing interval buttons, state local to the page, passed as `mode` to `FootprintChart`.

## Testing

- Unit test `buildChartOption` with a 3-candle fixture:
  - Asserts 3 grids present, x-axis shared, cumulative delta values correct.
  - Asserts imbalance → color mapping at boundaries (−0.05, 0, +0.05).
- Manual verification against the running strategy-api WebSocket.

## Out of scope

- Left-side volume profile (dropped in favor of per-candle volume bars).
- Interval switching beyond 1m (unchanged; buttons for 5m/15m remain disabled).
- Persistent mode preference across page loads.
