# Order Flow Chart Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the mixed OHLC+footprint chart with four self-contained order-flow components (FootprintChart, VolumeProfileChart, DeltaRow, CumulativeDeltaChart) that render the `FPCandle[]` stream directly — no candlestick rendering anywhere.

**Architecture:** Each chart is one file, one ECharts instance, pure presentational. A shared `priceRange` helper locks the y-axis of FootprintChart and VolumeProfileChart together. X-axis pan/zoom syncs across FootprintChart, DeltaRow, and CumulativeDeltaChart via `echarts.connect(groupId)`. Page owns the WebSocket and rolling candle buffer.

**Tech Stack:** TypeScript, React 19, Next.js 16 App Router, ECharts 6 via echarts-for-react 3, Vitest + jsdom, Testing Library.

**Spec:** `apps/folio/docs/superpowers/specs/2026-04-18-order-flow-chart-redesign.md`

---

## File Structure

**Created:**
- `apps/folio/src/components/strategy/priceRange.ts` — compute `{priceMin, priceMax}` from candles
- `apps/folio/src/components/strategy/hvn.ts` — HVN detection helper for FootprintChart
- `apps/folio/src/components/strategy/volumeProfile.ts` — aggregation helper for VolumeProfileChart
- `apps/folio/src/components/strategy/VolumeProfileChart.tsx`
- `apps/folio/src/components/strategy/DeltaRow.tsx`
- `apps/folio/tests/strategy/priceRange.test.ts`
- `apps/folio/tests/strategy/hvn.test.ts`
- `apps/folio/tests/strategy/volumeProfile.test.ts`
- `apps/folio/tests/strategy/VolumeProfileChart.test.tsx`
- `apps/folio/tests/strategy/DeltaRow.test.tsx`
- `apps/folio/tests/strategy/fixtures.ts` — shared `makeCandle()` helper

**Rewritten:**
- `apps/folio/src/components/strategy/FootprintChart.tsx` — drop candlestick series, switch to bid/ask terminology, add HVN outline, add `priceMin`/`priceMax` props
- `apps/folio/tests/strategy/FootprintChart.test.tsx` — drop candlestick assertions, add HVN + priceRange assertions

**Tuned:**
- `apps/folio/src/components/strategy/CumulativeDeltaChart.tsx` — verify junction-point logic against spec §5.4; no structural change expected

**Deleted:**
- `apps/folio/src/components/strategy/VolumeBarsChart.tsx`

**Modified:**
- `apps/folio/src/app/strategy/[symbol]/page.tsx` — drop VolumeBarsChart import/usage; compute `{priceMin, priceMax}` and pass to FootprintChart + VolumeProfileChart; compose the 4-component layout from spec §6

---

## Task 1: Shared test fixture

**Files:**
- Create: `apps/folio/tests/strategy/fixtures.ts`

- [ ] **Step 1: Create the fixture module**

Create `apps/folio/tests/strategy/fixtures.ts`:

```typescript
import type { FPCandle, FPLevel } from '@/components/strategy/types'

export interface MakeCandleOpts {
  levels?: Array<[price: number, buyVol: number, sellVol: number]>
  open?: number
  high?: number
  low?: number
  close?: number
  delta?: number
  totalVolume?: number
  isClosed?: boolean
}

export function makeCandle(openTime: string, opts: MakeCandleOpts = {}): FPCandle {
  const levels: FPLevel[] = (opts.levels ?? [[65000, 0.9, 0.6]]).map(([p, b, s]) => ({
    price: String(p),
    buy_vol: String(b),
    sell_vol: String(s),
  }))
  const totalVol = opts.totalVolume ?? levels.reduce(
    (acc, lv) => acc + parseFloat(lv.buy_vol) + parseFloat(lv.sell_vol),
    0,
  )
  const delta = opts.delta ?? levels.reduce(
    (acc, lv) => acc + parseFloat(lv.buy_vol) - parseFloat(lv.sell_vol),
    0,
  )
  return {
    open_time: openTime,
    close_time: openTime,
    open: String(opts.open ?? 65000),
    high: String(opts.high ?? 65050),
    low: String(opts.low ?? 64950),
    close: String(opts.close ?? 65010),
    total_volume: String(totalVol),
    delta: String(delta),
    is_closed: opts.isClosed ?? true,
    levels,
  }
}
```

- [ ] **Step 2: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
git add apps/folio/tests/strategy/fixtures.ts
git commit -m "test(strategy): extract shared makeCandle fixture helper"
```

---

## Task 2: `priceRange.ts` helper + tests

**Files:**
- Create: `apps/folio/src/components/strategy/priceRange.ts`
- Create: `apps/folio/tests/strategy/priceRange.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `apps/folio/tests/strategy/priceRange.test.ts`:

```typescript
import { describe, it, expect } from 'vitest'
import { computePriceRange } from '@/components/strategy/priceRange'
import { makeCandle } from './fixtures'

describe('computePriceRange', () => {
  it('returns {0, 0} for an empty candle list', () => {
    expect(computePriceRange([])).toEqual({ priceMin: 0, priceMax: 0 })
  })

  it('spans all level prices with a 2% pad', () => {
    const candles = [makeCandle('t0', { levels: [[100, 1, 1], [200, 1, 1]] })]
    const out = computePriceRange(candles)
    expect(out.priceMin).toBeLessThan(100)
    expect(out.priceMax).toBeGreaterThan(200)
    expect(out.priceMax - out.priceMin).toBeCloseTo(100 + 2 * 2, 5) // 100 range + 2% pad on each side
  })

  it('uses a minimum pad of 1 when the range is zero', () => {
    const candles = [makeCandle('t0', { levels: [[500, 1, 1]] })]
    const out = computePriceRange(candles)
    expect(out.priceMin).toBeLessThanOrEqual(499)
    expect(out.priceMax).toBeGreaterThanOrEqual(501)
  })

  it('covers both level prices and explicit candle high/low', () => {
    const candles = [makeCandle('t0', {
      levels: [[100, 1, 1]],
      low: 90,
      high: 110,
    })]
    const out = computePriceRange(candles)
    expect(out.priceMin).toBeLessThanOrEqual(90)
    expect(out.priceMax).toBeGreaterThanOrEqual(110)
  })
})
```

- [ ] **Step 2: Run the tests — expect them to fail**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio
pnpm test -- tests/strategy/priceRange.test.ts
```

Expected: all 4 tests fail with `Cannot find module '@/components/strategy/priceRange'` or similar.

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/priceRange.ts`:

```typescript
import type { FPCandle } from './types'

export interface PriceRange {
  priceMin: number
  priceMax: number
}

export function computePriceRange(candles: FPCandle[]): PriceRange {
  if (candles.length === 0) return { priceMin: 0, priceMax: 0 }
  let min = Infinity
  let max = -Infinity
  for (const c of candles) {
    for (const lv of c.levels) {
      const p = parseFloat(lv.price)
      if (Number.isFinite(p)) {
        if (p < min) min = p
        if (p > max) max = p
      }
    }
    const lo = parseFloat(c.low)
    const hi = parseFloat(c.high)
    if (Number.isFinite(lo) && lo < min) min = lo
    if (Number.isFinite(hi) && hi > max) max = hi
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { priceMin: 0, priceMax: 0 }
  }
  const pad = Math.max((max - min) * 0.02, 1)
  return { priceMin: min - pad, priceMax: max + pad }
}
```

- [ ] **Step 4: Run tests — expect them to pass**

```bash
pnpm test -- tests/strategy/priceRange.test.ts
```

Expected: 4 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
git add apps/folio/src/components/strategy/priceRange.ts apps/folio/tests/strategy/priceRange.test.ts
git commit -m "feat(strategy): add computePriceRange helper"
```

---

## Task 3: `hvn.ts` helper + tests

**Files:**
- Create: `apps/folio/src/components/strategy/hvn.ts`
- Create: `apps/folio/tests/strategy/hvn.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `apps/folio/tests/strategy/hvn.test.ts`:

```typescript
import { describe, it, expect } from 'vitest'
import { findHVNIndex } from '@/components/strategy/hvn'
import type { FPLevel } from '@/components/strategy/types'

const lv = (price: number, buy: number, sell: number): FPLevel => ({
  price: String(price),
  buy_vol: String(buy),
  sell_vol: String(sell),
})

describe('findHVNIndex', () => {
  it('returns null for an empty level list', () => {
    expect(findHVNIndex([])).toBeNull()
  })

  it('returns null when all levels have roughly equal volume', () => {
    const levels = [lv(100, 10, 10), lv(110, 11, 9), lv(120, 9, 11)]
    expect(findHVNIndex(levels)).toBeNull()
  })

  it('returns the index of the dominant level', () => {
    const levels = [lv(100, 1, 1), lv(110, 50, 50), lv(120, 1, 1)]
    expect(findHVNIndex(levels)).toBe(1)
  })

  it('respects the minRatio threshold', () => {
    const levels = [
      lv(100, 5, 5),    // total 10
      lv(110, 6, 6),    // total 12
      lv(120, 14, 14),  // total 28 → sorted [10, 12, 28], median 12, ratio ≈ 2.33
    ]
    expect(findHVNIndex(levels, 1.5)).toBe(2)
    expect(findHVNIndex(levels, 2.0)).toBe(2)
    expect(findHVNIndex(levels, 2.5)).toBeNull()
  })

  it('returns null when median is zero to avoid divide-by-zero', () => {
    const levels = [lv(100, 0, 0), lv(110, 0, 0), lv(120, 5, 5)]
    expect(findHVNIndex(levels)).toBeNull()
  })
})
```

- [ ] **Step 2: Run tests — expect failure**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio
pnpm test -- tests/strategy/hvn.test.ts
```

Expected: 5 tests fail.

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/hvn.ts`:

```typescript
import type { FPLevel } from './types'

/**
 * Identify the High Volume Node within a single footprint (one candle's levels).
 * Returns the index of the level whose total volume dominates the median by at
 * least `minRatio`. Returns `null` when there is no clear HVN (flat volume
 * distribution, empty list, or all zeros).
 */
export function findHVNIndex(levels: FPLevel[], minRatio = 1.5): number | null {
  if (levels.length === 0) return null
  const totals = levels.map((lv) => parseFloat(lv.buy_vol) + parseFloat(lv.sell_vol))
  const sorted = [...totals].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]
  if (median <= 0) return null
  const max = Math.max(...totals)
  if (max < median * minRatio) return null
  return totals.indexOf(max)
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
pnpm test -- tests/strategy/hvn.test.ts
```

Expected: 5 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
git add apps/folio/src/components/strategy/hvn.ts apps/folio/tests/strategy/hvn.test.ts
git commit -m "feat(strategy): add findHVNIndex helper for per-candle HVN detection"
```

---

## Task 4: `volumeProfile.ts` helper + tests

**Files:**
- Create: `apps/folio/src/components/strategy/volumeProfile.ts`
- Create: `apps/folio/tests/strategy/volumeProfile.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `apps/folio/tests/strategy/volumeProfile.test.ts`:

```typescript
import { describe, it, expect } from 'vitest'
import { aggregateVolumeProfile } from '@/components/strategy/volumeProfile'
import { makeCandle } from './fixtures'

describe('aggregateVolumeProfile', () => {
  it('returns an empty array for no candles', () => {
    expect(aggregateVolumeProfile([], 10)).toEqual([])
  })

  it('sums bid/ask volume per price bucket across candles', () => {
    const candles = [
      makeCandle('t0', { levels: [[100, 1, 2], [110, 3, 4]] }),
      makeCandle('t1', { levels: [[100, 5, 6], [110, 7, 8]] }),
    ]
    const result = aggregateVolumeProfile(candles, 10)
    expect(result).toHaveLength(2)
    // buy_vol is ask, sell_vol is bid (per spec §3)
    expect(result[0]).toEqual({ price: 100, ask: 6, bid: 8 })
    expect(result[1]).toEqual({ price: 110, ask: 10, bid: 12 })
  })

  it('floors prices into bucket_size multiples', () => {
    const candles = [makeCandle('t0', { levels: [[103, 1, 1], [108, 2, 2]] })]
    const result = aggregateVolumeProfile(candles, 10)
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual({ price: 100, ask: 3, bid: 3 })
  })

  it('returns buckets sorted ascending by price', () => {
    const candles = [makeCandle('t0', { levels: [[300, 1, 1], [100, 1, 1], [200, 1, 1]] })]
    const prices = aggregateVolumeProfile(candles, 10).map((b) => b.price)
    expect(prices).toEqual([100, 200, 300])
  })
})
```

- [ ] **Step 2: Run tests — expect failure**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio
pnpm test -- tests/strategy/volumeProfile.test.ts
```

Expected: 4 tests fail.

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/volumeProfile.ts`:

```typescript
import type { FPCandle } from './types'

export interface ProfileBucket {
  price: number  // bucket floor, e.g. 100 for bucket [100, 110)
  ask: number    // sum of buy_vol (aggressor lifted ask)
  bid: number    // sum of sell_vol (aggressor hit bid)
}

export function aggregateVolumeProfile(
  candles: FPCandle[],
  bucketSize: number,
): ProfileBucket[] {
  if (candles.length === 0) return []
  const buckets = new Map<number, { ask: number; bid: number }>()
  for (const c of candles) {
    for (const lv of c.levels) {
      const p = parseFloat(lv.price)
      if (!Number.isFinite(p)) continue
      const bucket = Math.floor(p / bucketSize) * bucketSize
      const entry = buckets.get(bucket) ?? { ask: 0, bid: 0 }
      entry.ask += parseFloat(lv.buy_vol)
      entry.bid += parseFloat(lv.sell_vol)
      buckets.set(bucket, entry)
    }
  }
  return Array.from(buckets.entries())
    .map(([price, { ask, bid }]) => ({ price, ask, bid }))
    .sort((a, b) => a.price - b.price)
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
pnpm test -- tests/strategy/volumeProfile.test.ts
```

Expected: 4 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
git add apps/folio/src/components/strategy/volumeProfile.ts apps/folio/tests/strategy/volumeProfile.test.ts
git commit -m "feat(strategy): add aggregateVolumeProfile helper"
```

---

## Task 5: Rewrite `FootprintChart.tsx`

**Files:**
- Modify: `apps/folio/src/components/strategy/FootprintChart.tsx`
- Modify: `apps/folio/tests/strategy/FootprintChart.test.tsx`

- [ ] **Step 1: Rewrite the test to match the new contract**

Overwrite `apps/folio/tests/strategy/FootprintChart.test.tsx` with:

```typescript
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { buildChartOption, FootprintChart } from '@/components/strategy/FootprintChart'
import { makeCandle } from './fixtures'

// Mock echarts-for-react — no canvas in jsdom.
vi.mock('echarts-for-react', () => ({
  default: ({ option }: { option: unknown }) => (
    <div
      data-testid="chart"
      data-option-json={JSON.stringify({
        xAxisLen: Array.isArray((option as any)?.xAxis?.data) ? (option as any).xAxis.data.length : 0,
        seriesLen: Array.isArray((option as any)?.series) ? (option as any).series.length : 0,
        firstSeriesType: (option as any)?.series?.[0]?.type,
        yMin: (option as any)?.yAxis?.min,
        yMax: (option as any)?.yAxis?.max,
      })}
    />
  ),
}))

describe('buildChartOption', () => {
  it('xAxis.data length matches candle count', () => {
    const candles = [0, 1, 2, 3, 4].map((i) => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const option = buildChartOption(candles)
    expect((option.xAxis as any).data).toHaveLength(5)
  })

  it('produces exactly one custom series and no candlestick series', () => {
    const option = buildChartOption([makeCandle('2024-01-01T00:00:00Z')])
    const series = option.series as any[]
    expect(series).toHaveLength(1)
    expect(series[0].type).toBe('custom')
  })

  it('custom series has one data item per candle', () => {
    const candles = [0, 1, 2].map((i) => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const option = buildChartOption(candles)
    const footprint = (option.series as any[])[0]
    expect(footprint.data).toHaveLength(3)
  })

  it('handles empty candle list without crashing', () => {
    const option = buildChartOption([])
    expect((option.xAxis as any).data).toEqual([])
    expect((option.series as any[])[0].data).toEqual([])
  })

  it('locks yAxis min/max when priceMin and priceMax are provided', () => {
    const option = buildChartOption([makeCandle('t0')], { priceMin: 100, priceMax: 200 })
    expect((option.yAxis as any).min).toBe(100)
    expect((option.yAxis as any).max).toBe(200)
  })

  it('leaves yAxis auto-scaling when priceMin/priceMax are omitted', () => {
    const option = buildChartOption([makeCandle('t0')])
    expect((option.yAxis as any).min).toBeUndefined()
    expect((option.yAxis as any).max).toBeUndefined()
  })
})

describe('FootprintChart', () => {
  it('renders a single custom series', () => {
    const candles = [0, 1, 2, 3, 4].map((i) => makeCandle(`2024-01-01T00:0${i}:00Z`))
    const { getByTestId } = render(<FootprintChart candles={candles} />)
    const parsed = JSON.parse(getByTestId('chart').getAttribute('data-option-json') ?? '{}')
    expect(parsed.xAxisLen).toBe(5)
    expect(parsed.seriesLen).toBe(1)
    expect(parsed.firstSeriesType).toBe('custom')
  })

  it('passes priceMin/priceMax through to the yAxis', () => {
    const { getByTestId } = render(
      <FootprintChart candles={[makeCandle('t0')]} priceMin={50} priceMax={150} />,
    )
    const parsed = JSON.parse(getByTestId('chart').getAttribute('data-option-json') ?? '{}')
    expect(parsed.yMin).toBe(50)
    expect(parsed.yMax).toBe(150)
  })
})
```

- [ ] **Step 2: Run tests — expect failure**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio
pnpm test -- tests/strategy/FootprintChart.test.tsx
```

Expected: tests fail because current implementation has 2 series (candlestick + custom) and does not accept `priceMin`/`priceMax`.

- [ ] **Step 3: Rewrite `FootprintChart.tsx`**

Overwrite `apps/folio/src/components/strategy/FootprintChart.tsx` with:

```typescript
'use client'

import ReactECharts from 'echarts-for-react'
import * as echarts from 'echarts'
import { useCallback } from 'react'
import { findHVNIndex } from './hvn'
import type { FPCandle } from './types'

export type FootprintMode = 'volume' | 'bidAsk'

export interface FootprintChartProps {
  candles: FPCandle[]
  bucketSize?: number
  mode?: FootprintMode
  height?: number
  priceMin?: number
  priceMax?: number
  groupId?: string
}

const GREEN = '#26a69a'
const RED = '#ef5350'
const NEUTRAL = '#555555'
const HVN_STROKE = '#000'

interface CellCtx {
  candles: FPCandle[]
  bucketSize: number
  mode: FootprintMode
}

function imbalanceColor(ask: number, bid: number): { fill: string; opacity: number } {
  const total = ask + bid
  if (total <= 0) return { fill: NEUTRAL, opacity: 0.2 }
  const imb = (ask - bid) / total
  if (imb > 0.05) return { fill: GREEN, opacity: 0.35 + Math.abs(imb) * 0.55 }
  if (imb < -0.05) return { fill: RED, opacity: 0.35 + Math.abs(imb) * 0.55 }
  return { fill: NEUTRAL, opacity: 0.2 }
}

function cellLabel(ask: number, bid: number, mode: FootprintMode): string {
  if (mode === 'volume') return Math.round(ask + bid).toString()
  return `${Math.round(bid)}×${Math.round(ask)}`
}

export function buildChartOption(
  candles: FPCandle[],
  opts: {
    bucketSize?: number
    mode?: FootprintMode
    priceMin?: number
    priceMax?: number
  } = {},
): Record<string, unknown> {
  const bucketSize = opts.bucketSize ?? 10
  const mode: FootprintMode = opts.mode ?? 'bidAsk'
  const times = candles.map((c) => c.open_time)
  const ctx: CellCtx = { candles, bucketSize, mode }

  const zoomCount = Math.min(80, Math.max(1, candles.length))
  const zoomStart = candles.length > 0
    ? ((candles.length - zoomCount) / candles.length) * 100
    : 0

  const yAxis: Record<string, unknown> = {
    type: 'value',
    scale: true,
    position: 'right',
    splitLine: { show: true, lineStyle: { color: '#2a2a2a' } },
    axisLabel: { fontSize: 10 },
  }
  if (opts.priceMin !== undefined) yAxis.min = opts.priceMin
  if (opts.priceMax !== undefined) yAxis.max = opts.priceMax

  return {
    animation: false,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      formatter: (params: unknown) => {
        const arr = params as Array<{ dataIndex: number }>
        const idx = arr[0]?.dataIndex
        if (idx == null) return ''
        const c = candles[idx]
        if (!c) return ''
        return [
          `<b>${c.open_time}</b>`,
          `Vol ${c.total_volume}   Δ ${parseFloat(c.delta).toFixed(2)}`,
        ].join('<br/>')
      },
    },
    grid: { left: 60, right: 60, top: 20, bottom: 50 },
    xAxis: {
      type: 'category',
      data: times,
      axisLabel: {
        formatter: (val: string) => {
          const d = new Date(val)
          return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
        },
        rotate: 45,
        fontSize: 10,
      },
    },
    yAxis,
    dataZoom: [
      { type: 'inside', start: zoomStart, end: 100 },
      { type: 'slider', start: zoomStart, end: 100, bottom: 10, height: 14 },
    ],
    series: [
      {
        name: 'Footprint',
        type: 'custom',
        data: candles.map((_, i) => i),
        renderItem: (params: unknown, api: unknown) =>
          renderFootprintCell(params, api, ctx),
        z: 5,
      },
    ],
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function renderFootprintCell(params: any, api: any, ctx: CellCtx): unknown {
  const idx = params.dataIndex as number
  const candle = ctx.candles[idx]
  if (!candle || candle.levels.length === 0) {
    return { type: 'group', children: [] }
  }
  const cellWidth = api.size([1, 0])[0] * 0.9
  const halfW = cellWidth / 2
  const hvnIdx = findHVNIndex(candle.levels)
  const children: unknown[] = []

  for (let i = 0; i < candle.levels.length; i++) {
    const level = candle.levels[i]
    const price = parseFloat(level.price)
    // In article terminology: ask = buy_vol (aggressor lifted ask), bid = sell_vol
    const ask = parseFloat(level.buy_vol)
    const bid = parseFloat(level.sell_vol)

    const [cx, y1] = api.coord([idx, price])
    const [, y2] = api.coord([idx, price + ctx.bucketSize])
    const top = Math.min(y1, y2)
    const h = Math.max(Math.abs(y2 - y1), 1)

    const { fill, opacity } = imbalanceColor(ask, bid)
    const isHVN = i === hvnIdx

    children.push({
      type: 'rect',
      shape: { x: cx - halfW, y: top, width: cellWidth, height: h },
      style: {
        fill,
        opacity,
        stroke: isHVN ? HVN_STROKE : 'rgba(255,255,255,0.06)',
        lineWidth: isHVN ? 2 : 1,
      },
    })

    if (cellWidth >= 22 && h >= 8) {
      const fontSize = Math.min(10, Math.max(7, h - 2))
      children.push({
        type: 'text',
        style: {
          x: cx,
          y: top + h / 2,
          text: cellLabel(ask, bid, ctx.mode),
          textAlign: 'center',
          textVerticalAlign: 'middle',
          fill: '#eee',
          font: `${fontSize}px monospace`,
        },
      })
    }
  }

  return { type: 'group', children }
}

export function FootprintChart({
  candles,
  bucketSize = 10,
  mode = 'bidAsk',
  height = 480,
  priceMin,
  priceMax,
  groupId,
}: FootprintChartProps) {
  const option = buildChartOption(candles, { bucketSize, mode, priceMin, priceMax })
  const onReady = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (chart: any) => {
      if (groupId) {
        chart.group = groupId
        echarts.connect(groupId)
      }
    },
    [groupId],
  )
  return (
    <ReactECharts
      option={option}
      style={{ height: `${height}px`, width: '100%' }}
      notMerge
      lazyUpdate
      onChartReady={onReady}
    />
  )
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
pnpm test -- tests/strategy/FootprintChart.test.tsx
```

Expected: 8 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
git add apps/folio/src/components/strategy/FootprintChart.tsx apps/folio/tests/strategy/FootprintChart.test.tsx
git commit -m "refactor(strategy): FootprintChart — pure footprint, no candlestick, HVN outline"
```

---

## Task 6: `VolumeProfileChart.tsx`

**Files:**
- Create: `apps/folio/src/components/strategy/VolumeProfileChart.tsx`
- Create: `apps/folio/tests/strategy/VolumeProfileChart.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `apps/folio/tests/strategy/VolumeProfileChart.test.tsx`:

```typescript
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import {
  buildVolumeProfileOption,
  VolumeProfileChart,
} from '@/components/strategy/VolumeProfileChart'
import { makeCandle } from './fixtures'

vi.mock('echarts-for-react', () => ({
  default: ({ option }: { option: unknown }) => (
    <div
      data-testid="chart"
      data-option-json={JSON.stringify({
        seriesLen: Array.isArray((option as any)?.series) ? (option as any).series.length : 0,
        seriesTypes: (option as any)?.series?.map((s: any) => s.type) ?? [],
        yMin: (option as any)?.yAxis?.min,
        yMax: (option as any)?.yAxis?.max,
        xInverse: (option as any)?.xAxis?.inverse,
      })}
    />
  ),
}))

describe('buildVolumeProfileOption', () => {
  it('produces two bar series: ask + bid', () => {
    const option = buildVolumeProfileOption(
      [makeCandle('t0', { levels: [[100, 1, 1]] })],
      { bucketSize: 10, priceMin: 90, priceMax: 110 },
    )
    const series = option.series as any[]
    expect(series).toHaveLength(2)
    expect(series.every((s) => s.type === 'bar')).toBe(true)
  })

  it('locks yAxis to the provided priceMin/priceMax', () => {
    const option = buildVolumeProfileOption(
      [makeCandle('t0')],
      { bucketSize: 10, priceMin: 42, priceMax: 420 },
    )
    expect((option.yAxis as any).min).toBe(42)
    expect((option.yAxis as any).max).toBe(420)
  })

  it('uses inverse xAxis so bars grow from right to left', () => {
    const option = buildVolumeProfileOption([makeCandle('t0')], { bucketSize: 10 })
    expect((option.xAxis as any).inverse).toBe(true)
  })

  it('handles empty candle list', () => {
    const option = buildVolumeProfileOption([], { bucketSize: 10 })
    const series = option.series as any[]
    expect(series[0].data).toEqual([])
    expect(series[1].data).toEqual([])
  })
})

describe('VolumeProfileChart', () => {
  it('renders two bar series with locked yAxis', () => {
    const { getByTestId } = render(
      <VolumeProfileChart
        candles={[makeCandle('t0', { levels: [[100, 1, 1]] })]}
        priceMin={50}
        priceMax={150}
      />,
    )
    const parsed = JSON.parse(getByTestId('chart').getAttribute('data-option-json') ?? '{}')
    expect(parsed.seriesLen).toBe(2)
    expect(parsed.seriesTypes).toEqual(['bar', 'bar'])
    expect(parsed.yMin).toBe(50)
    expect(parsed.yMax).toBe(150)
    expect(parsed.xInverse).toBe(true)
  })
})
```

- [ ] **Step 2: Run tests — expect failure**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio
pnpm test -- tests/strategy/VolumeProfileChart.test.tsx
```

Expected: tests fail with module not found.

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/VolumeProfileChart.tsx`:

```typescript
'use client'

import ReactECharts from 'echarts-for-react'
import { aggregateVolumeProfile } from './volumeProfile'
import type { FPCandle } from './types'

export interface VolumeProfileChartProps {
  candles: FPCandle[]
  bucketSize?: number
  priceMin?: number
  priceMax?: number
  width?: number
  height?: number
}

const GREEN = '#26a69a'
const RED = '#ef5350'

export function buildVolumeProfileOption(
  candles: FPCandle[],
  opts: {
    bucketSize?: number
    priceMin?: number
    priceMax?: number
  } = {},
): Record<string, unknown> {
  const bucketSize = opts.bucketSize ?? 10
  const buckets = aggregateVolumeProfile(candles, bucketSize)
  const askData = buckets.map((b) => [b.ask, b.price])
  const bidData = buckets.map((b) => [b.bid, b.price])

  const yAxis: Record<string, unknown> = {
    type: 'value',
    scale: true,
    show: false,
  }
  if (opts.priceMin !== undefined) yAxis.min = opts.priceMin
  if (opts.priceMax !== undefined) yAxis.max = opts.priceMax

  return {
    animation: false,
    tooltip: { show: false },
    grid: { left: 4, right: 4, top: 20, bottom: 50 },
    xAxis: {
      type: 'value',
      inverse: true,
      show: false,
    },
    yAxis,
    series: [
      {
        name: 'Ask',
        type: 'bar',
        stack: 'profile',
        data: askData,
        itemStyle: { color: GREEN, opacity: 0.85 },
        barCategoryGap: 0,
      },
      {
        name: 'Bid',
        type: 'bar',
        stack: 'profile',
        data: bidData,
        itemStyle: { color: RED, opacity: 0.85 },
        barCategoryGap: 0,
      },
    ],
  }
}

export function VolumeProfileChart({
  candles,
  bucketSize = 10,
  priceMin,
  priceMax,
  width = 80,
  height = 480,
}: VolumeProfileChartProps) {
  const option = buildVolumeProfileOption(candles, { bucketSize, priceMin, priceMax })
  return (
    <ReactECharts
      option={option}
      style={{ width: `${width}px`, height: `${height}px` }}
      notMerge
      lazyUpdate
    />
  )
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
pnpm test -- tests/strategy/VolumeProfileChart.test.tsx
```

Expected: 5 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
git add apps/folio/src/components/strategy/VolumeProfileChart.tsx apps/folio/tests/strategy/VolumeProfileChart.test.tsx
git commit -m "feat(strategy): add VolumeProfileChart — horizontal ask/bid histogram"
```

---

## Task 7: `DeltaRow.tsx`

**Files:**
- Create: `apps/folio/src/components/strategy/DeltaRow.tsx`
- Create: `apps/folio/tests/strategy/DeltaRow.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `apps/folio/tests/strategy/DeltaRow.test.tsx`:

```typescript
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { buildDeltaRowOption, DeltaRow } from '@/components/strategy/DeltaRow'
import { makeCandle } from './fixtures'

vi.mock('echarts-for-react', () => ({
  default: ({ option }: { option: unknown }) => (
    <div
      data-testid="chart"
      data-option-json={JSON.stringify({
        xAxisLen: Array.isArray((option as any)?.xAxis?.data) ? (option as any).xAxis.data.length : 0,
        seriesLen: Array.isArray((option as any)?.series) ? (option as any).series.length : 0,
        seriesType: (option as any)?.series?.[0]?.type,
        dataLen: Array.isArray((option as any)?.series?.[0]?.data) ? (option as any).series[0].data.length : 0,
      })}
    />
  ),
}))

describe('buildDeltaRowOption', () => {
  it('x-axis length matches candle count', () => {
    const candles = [0, 1, 2, 3].map((i) => makeCandle(`t${i}`, { delta: i - 1 }))
    const option = buildDeltaRowOption(candles)
    expect((option.xAxis as any).data).toHaveLength(4)
  })

  it('produces exactly one scatter series with one point per candle', () => {
    const candles = [0, 1, 2].map((i) => makeCandle(`t${i}`))
    const option = buildDeltaRowOption(candles)
    const series = option.series as any[]
    expect(series).toHaveLength(1)
    expect(series[0].type).toBe('scatter')
    expect(series[0].data).toHaveLength(3)
  })

  it('handles empty candle list', () => {
    const option = buildDeltaRowOption([])
    expect((option.xAxis as any).data).toEqual([])
    expect((option.series as any[])[0].data).toEqual([])
  })
})

describe('DeltaRow', () => {
  it('renders one scatter series with per-candle points', () => {
    const candles = [0, 1, 2, 3, 4].map((i) => makeCandle(`t${i}`, { delta: i - 2 }))
    const { getByTestId } = render(<DeltaRow candles={candles} />)
    const parsed = JSON.parse(getByTestId('chart').getAttribute('data-option-json') ?? '{}')
    expect(parsed.xAxisLen).toBe(5)
    expect(parsed.seriesLen).toBe(1)
    expect(parsed.seriesType).toBe('scatter')
    expect(parsed.dataLen).toBe(5)
  })
})
```

- [ ] **Step 2: Run tests — expect failure**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio
pnpm test -- tests/strategy/DeltaRow.test.tsx
```

- [ ] **Step 3: Implement**

Create `apps/folio/src/components/strategy/DeltaRow.tsx`:

```typescript
'use client'

import ReactECharts from 'echarts-for-react'
import * as echarts from 'echarts'
import { useCallback } from 'react'
import type { FPCandle } from './types'

export interface DeltaRowProps {
  candles: FPCandle[]
  height?: number
  groupId?: string
}

const GREEN = '#26a69a'
const RED = '#ef5350'

export function buildDeltaRowOption(candles: FPCandle[]): Record<string, unknown> {
  const times = candles.map((c) => c.open_time)
  const zoomCount = Math.min(80, Math.max(1, candles.length))
  const zoomStart = candles.length > 0
    ? ((candles.length - zoomCount) / candles.length) * 100
    : 0

  return {
    animation: false,
    tooltip: { show: false },
    grid: { left: 60, right: 60, top: 2, bottom: 2 },
    xAxis: {
      type: 'category',
      data: times,
      show: false,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { show: false },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 1,
      show: false,
    },
    dataZoom: [{ type: 'inside', start: zoomStart, end: 100 }],
    series: [
      {
        name: 'Delta',
        type: 'scatter',
        data: candles.map((_, i) => [i, 0.5]),
        symbolSize: 0,
        label: {
          show: true,
          position: 'inside',
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          formatter: (p: any) => {
            const c = candles[p.dataIndex]
            if (!c) return ''
            const d = parseFloat(c.delta)
            const rounded = Math.round(d)
            return rounded >= 0 ? `+${rounded}` : `${rounded}`
          },
          fontSize: 10,
          fontFamily: 'monospace',
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          color: (p: any) => {
            const c = candles[p.dataIndex]
            if (!c) return '#888'
            return parseFloat(c.delta) >= 0 ? GREEN : RED
          },
        },
      },
    ],
  }
}

export function DeltaRow({ candles, height = 24, groupId }: DeltaRowProps) {
  const option = buildDeltaRowOption(candles)
  const onReady = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (chart: any) => {
      if (groupId) {
        chart.group = groupId
        echarts.connect(groupId)
      }
    },
    [groupId],
  )
  return (
    <ReactECharts
      option={option}
      style={{ height: `${height}px`, width: '100%' }}
      notMerge
      lazyUpdate
      onChartReady={onReady}
    />
  )
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
pnpm test -- tests/strategy/DeltaRow.test.tsx
```

Expected: 4 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
git add apps/folio/src/components/strategy/DeltaRow.tsx apps/folio/tests/strategy/DeltaRow.test.tsx
git commit -m "feat(strategy): add DeltaRow — per-candle delta numbers aligned to xAxis"
```

---

## Task 8: Verify CumulativeDeltaChart against spec

**Files:**
- Read: `apps/folio/src/components/strategy/CumulativeDeltaChart.tsx`

- [ ] **Step 1: Read the current implementation**

```bash
cat /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio/src/components/strategy/CumulativeDeltaChart.tsx
```

- [ ] **Step 2: Checklist verification against spec §5.4**

Confirm each of the following is present in the current implementation. If any item is missing, fix it in a subsequent step.

- Two `type: 'line'` series, one green (`#26a69a`) for ascending segments, one red (`#ef5350`) for descending
- Both series share the same x-axis data (candle `open_time`s)
- Non-belonging points are `null` with `connectNulls: false`
- Junction points (direction transitions) are duplicated across both series so the line renders continuously
- `markLine` at `yAxis: 0`, dashed, `#666`
- `dataZoom: [{ type: 'inside' }]` — no slider
- yAxis position `'right'`, `scale: true`
- Accepts `groupId` prop; when set, wires `chart.group = groupId` and `echarts.connect(groupId)` in `onChartReady`

- [ ] **Step 3: Write a targeted test for the junction-point logic (if not already tested)**

Check if `apps/folio/tests/strategy/CumulativeDeltaChart.test.tsx` exists. If not, create it:

```typescript
import { describe, it, expect } from 'vitest'
import { buildCumulativeDeltaOption } from '@/components/strategy/CumulativeDeltaChart'
import { makeCandle } from './fixtures'

describe('buildCumulativeDeltaOption', () => {
  it('produces two line series (up + down) sharing x-axis length', () => {
    const candles = [0, 1, 2, 3].map((i) => makeCandle(`t${i}`, { delta: i - 1 }))
    const option = buildCumulativeDeltaOption(candles)
    const series = option.series as any[]
    expect(series).toHaveLength(2)
    expect(series.every((s) => s.type === 'line')).toBe(true)
    expect(series[0].data).toHaveLength(4)
    expect(series[1].data).toHaveLength(4)
  })

  it('marks direction-change junction points in both series for continuity', () => {
    // deltas: +1 → cum 1 (up), -2 → cum -1 (down), +3 → cum 2 (up)
    // Transition at index 1 and index 2 should have values in BOTH series.
    const candles = [
      makeCandle('t0', { delta: 1 }),
      makeCandle('t1', { delta: -2 }),
      makeCandle('t2', { delta: 3 }),
    ]
    const option = buildCumulativeDeltaOption(candles)
    const [up, down] = option.series as any[]
    // at index 1 (the turn-down point), both should have a value
    expect(up.data[1]).not.toBeNull()
    expect(down.data[1]).not.toBeNull()
  })

  it('includes a markLine at y=0 on the up series', () => {
    const option = buildCumulativeDeltaOption([makeCandle('t0', { delta: 1 })])
    const up = (option.series as any[])[0]
    expect(up.markLine?.data).toEqual([{ yAxis: 0 }])
  })

  it('uses inside-only dataZoom', () => {
    const option = buildCumulativeDeltaOption([makeCandle('t0')])
    const zoom = option.dataZoom as any[]
    expect(zoom).toHaveLength(1)
    expect(zoom[0].type).toBe('inside')
  })
})
```

- [ ] **Step 4: Run the test**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio
pnpm test -- tests/strategy/CumulativeDeltaChart.test.tsx
```

- [ ] **Step 5: Fix any failing assertions**

If a test fails, adjust `apps/folio/src/components/strategy/CumulativeDeltaChart.tsx` to match the spec. Common likely fixes:
- Ensure the junction-point duplication logic puts the current value into *both* `up` and `down` arrays at a transition index
- Ensure `markLine` is on the up series (first series)
- Ensure `dataZoom` is an array with a single `inside` entry

Re-run until green.

- [ ] **Step 6: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
git add apps/folio/src/components/strategy/CumulativeDeltaChart.tsx apps/folio/tests/strategy/CumulativeDeltaChart.test.tsx
git commit -m "test(strategy): pin CumulativeDeltaChart behavior to spec §5.4"
```

---

## Task 9: Delete `VolumeBarsChart.tsx`

**Files:**
- Delete: `apps/folio/src/components/strategy/VolumeBarsChart.tsx`
- Delete: `apps/folio/tests/strategy/VolumeBarsChart.test.tsx` (if present)

- [ ] **Step 1: Verify no other files import VolumeBarsChart**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
grep -rn "VolumeBarsChart" apps/folio/src apps/folio/tests 2>/dev/null
```

Expected: only `apps/folio/src/components/strategy/VolumeBarsChart.tsx` itself, plus its import in `apps/folio/src/app/strategy/[symbol]/page.tsx` (which is cleaned up in Task 10).

- [ ] **Step 2: Delete the component file and any associated test**

```bash
rm apps/folio/src/components/strategy/VolumeBarsChart.tsx
rm -f apps/folio/tests/strategy/VolumeBarsChart.test.tsx
```

- [ ] **Step 3: Commit**

```bash
git add -A apps/folio/src/components/strategy/ apps/folio/tests/strategy/
git commit -m "refactor(strategy): remove VolumeBarsChart — not part of the redesigned chart set"
```

---

## Task 10: Compose the page

**Files:**
- Modify: `apps/folio/src/app/strategy/[symbol]/page.tsx`

- [ ] **Step 1: Rewrite the page**

Overwrite `apps/folio/src/app/strategy/[symbol]/page.tsx` with:

```typescript
'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { FootprintChart, type FootprintMode } from '@/components/strategy/FootprintChart'
import { VolumeProfileChart } from '@/components/strategy/VolumeProfileChart'
import { DeltaRow } from '@/components/strategy/DeltaRow'
import { CumulativeDeltaChart } from '@/components/strategy/CumulativeDeltaChart'
import { computePriceRange } from '@/components/strategy/priceRange'
import type { FPCandle, WSMessage } from '@/components/strategy/types'

type Interval = '1m' | '5m' | '15m'
type ConnState = 'connecting' | 'open' | 'closed'

const WINDOW_SIZE = 500
const PROFILE_WIDTH = 80
const FOOTPRINT_HEIGHT = 480

export default function StrategySymbolPage() {
  const { symbol: rawSymbol } = useParams<{ symbol: string }>()
  const symbol = (rawSymbol ?? 'BTCUSDT').toUpperCase()
  const groupId = `strategy-${symbol}`

  const [interval, setInterval_] = useState<Interval>('1m')
  const [mode, setMode] = useState<FootprintMode>('bidAsk')
  const [candles, setCandles] = useState<FPCandle[]>([])
  const [conn, setConn] = useState<ConnState>('connecting')
  const [error, setError] = useState<string | null>(null)
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_STRATEGY_WS_URL ??
      `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/strategy`
    const url = `${base}/ws/candles/${symbol}?interval=${interval}`
    let cancelled = false
    setCandles([])
    setConn('connecting')
    setError(null)

    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => { if (!cancelled) setConn('open') }
    ws.onmessage = (ev) => {
      if (cancelled) return
      let msg: WSMessage
      try { msg = JSON.parse(ev.data) } catch { return }
      setCandles((prev) => applyMessage(prev, msg))
    }
    ws.onerror = () => { if (!cancelled) setError('websocket error') }
    ws.onclose = () => { if (!cancelled) setConn('closed') }

    return () => {
      cancelled = true
      ws.close()
      wsRef.current = null
    }
  }, [symbol, interval])

  const priceRange = useMemo(() => computePriceRange(candles), [candles])

  const headerStatus = useMemo(() => {
    if (conn === 'connecting') return 'connecting…'
    if (conn === 'open') return 'live'
    return 'disconnected'
  }, [conn])

  return (
    <section style={{ maxWidth: 1200, margin: '0 auto', padding: '16px 0' }}>
      <Link href="/strategy" style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none' }}>
        ← strategy
      </Link>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '12px 0 16px' }}>
        <div>
          <h1 style={{ fontSize: 24, margin: 0 }}>{symbol}</h1>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 0' }}>
            order flow · {candles.length} candles · {headerStatus}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['bidAsk', 'volume'] as FootprintMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                style={{
                  border: 'none',
                  borderRadius: 4,
                  padding: '4px 10px',
                  cursor: 'pointer',
                  fontSize: 12,
                  background: mode === m ? 'var(--accent, #26a69a)' : 'var(--surface-2, #2a2a2a)',
                  color: mode === m ? '#fff' : 'var(--text-muted, #888)',
                }}
              >
                {m === 'bidAsk' ? 'Bid×Ask' : 'Volume'}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['1m', '5m', '15m'] as Interval[]).map((v) => (
              <button
                key={v}
                disabled={v !== '1m'}
                onClick={() => v === '1m' && setInterval_(v)}
                title={v === '1m' ? '' : 'coming in Phase 4b'}
                style={{
                  border: 'none',
                  borderRadius: 4,
                  padding: '4px 10px',
                  cursor: v === '1m' ? 'pointer' : 'not-allowed',
                  fontSize: 12,
                  background: interval === v ? 'var(--accent, #26a69a)' : 'var(--surface-2, #2a2a2a)',
                  color: interval === v ? '#fff' : 'var(--text-muted, #888)',
                  opacity: v === '1m' ? 1 : 0.5,
                }}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div
          style={{
            padding: '8px 12px',
            marginBottom: 12,
            background: '#3a1a1a',
            border: '1px solid #ef5350',
            borderRadius: 4,
            color: '#ef5350',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {candles.length === 0 && conn === 'connecting' ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted, #888)' }}>
          Loading…
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', gap: 0 }}>
            <div style={{ flexShrink: 0, width: PROFILE_WIDTH }}>
              <VolumeProfileChart
                candles={candles}
                priceMin={priceRange.priceMin}
                priceMax={priceRange.priceMax}
                width={PROFILE_WIDTH}
                height={FOOTPRINT_HEIGHT}
              />
            </div>
            <div style={{ flexGrow: 1, minWidth: 0 }}>
              <FootprintChart
                candles={candles}
                mode={mode}
                height={FOOTPRINT_HEIGHT}
                priceMin={priceRange.priceMin}
                priceMax={priceRange.priceMax}
                groupId={groupId}
              />
            </div>
          </div>
          <div style={{ marginLeft: PROFILE_WIDTH }}>
            <DeltaRow candles={candles} groupId={groupId} />
          </div>
          <div style={{ marginLeft: PROFILE_WIDTH }}>
            <CumulativeDeltaChart candles={candles} groupId={groupId} />
          </div>
        </div>
      )}
    </section>
  )
}

function applyMessage(prev: FPCandle[], msg: WSMessage): FPCandle[] {
  if (msg.type === 'snapshot') {
    return msg.candles.slice(-WINDOW_SIZE)
  }
  if (msg.type === 'forming') {
    const candle = msg.candle
    if (prev.length > 0 && !prev[prev.length - 1].is_closed) {
      const next = [...prev.slice(0, -1), candle]
      return next.slice(-WINDOW_SIZE)
    }
    return [...prev, candle].slice(-WINDOW_SIZE)
  }
  // "closed"
  const candle = msg.candle
  if (prev.length > 0 && !prev[prev.length - 1].is_closed) {
    const next = [...prev.slice(0, -1), candle]
    return next.slice(-WINDOW_SIZE)
  }
  return [...prev, candle].slice(-WINDOW_SIZE)
}
```

- [ ] **Step 2: Run the whole test suite**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio
pnpm test
```

Expected: all tests pass (including any pre-existing tests unrelated to strategy).

- [ ] **Step 3: Run the Next.js build to catch type errors and route-level issues**

```bash
pnpm build
```

Expected: build completes without TypeScript or route errors.

- [ ] **Step 4: Commit**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
git add apps/folio/src/app/strategy/[symbol]/page.tsx
git commit -m "feat(strategy): compose redesigned order-flow chart layout"
```

---

## Task 11: Manual Definition-of-Done verification

**Files:**
- None modified.

- [ ] **Step 1: Ensure folio postgres is running**

```bash
docker start folio-postgres 2>&1 | tail -3
docker inspect folio-postgres --format '{{.State.Health.Status}}'
```

Expected: status `healthy` within ~10s.

- [ ] **Step 2: Start strategy-api on port 8001**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/strategy-api
uv run uvicorn strategy_api.api.main:app --host 127.0.0.1 --port 8001 --reload &
sleep 3
curl -s http://127.0.0.1:8001/health
```

Expected: `{"status":"ok"}` or equivalent 200 response.

- [ ] **Step 3: Start folio dev server**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio
pnpm dev &
sleep 5
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3001/strategy/BTCUSDT
```

Expected: `307` (redirect to login — auth-gated route compiled successfully).

- [ ] **Step 4: Log in and verify the chart in a browser**

Navigate to `http://127.0.0.1:3001/login`, sign in as `demo@folio.local` / `password123`, then visit `/strategy/BTCUSDT`. Confirm each item in the spec's §9 "Definition of done":

- [ ] Charts populate within ~1s of arriving on the page
- [ ] **No candlestick rendering visible anywhere** — no bodies, no wicks
- [ ] FootprintChart shows labeled cells in Bid×Ask mode; mode toggle switches labels to single-number totals
- [ ] VolumeProfileChart's y-axis aligns with FootprintChart's price range at default zoom and after zooming in/out
- [ ] DeltaRow numbers align directly under each FootprintChart column while scrolling through the dataZoom slider
- [ ] CumulativeDeltaChart line is green on ascending segments, red on descending; the dashed y=0 line is visible when the data crosses zero

- [ ] **Step 5: Stop dev servers**

```bash
# Find and stop background processes started above
jobs
# then kill by job number, e.g. `kill %1 %2`
```

- [ ] **Step 6: Final sweep — lint + typecheck**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3/apps/folio
pnpm lint
```

Expected: no errors. Fix any remaining lint issues.

- [ ] **Step 7: Commit any lint fixes and close out**

```bash
cd /home/cldsv01/Documents/github_repo/financial-platform/.worktrees/order-flow-phase-3
git status  # should be clean or show only lint fixes
# if there are lint fixes:
git add -u apps/folio
git commit -m "chore(strategy): lint cleanup after chart redesign"
```

---

## Done Criteria

- [ ] All Vitest tests pass: `pnpm test`
- [ ] Next.js production build succeeds: `pnpm build`
- [ ] No ESLint errors: `pnpm lint`
- [ ] `/strategy/BTCUSDT` renders the 4-component layout with live data and no candlestick glyphs
- [ ] Each spec §9 DoD item manually verified in the browser
