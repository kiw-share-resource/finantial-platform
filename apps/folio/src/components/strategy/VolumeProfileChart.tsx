'use client'

import ReactECharts from 'echarts-for-react'
import { aggregateVolumeProfile, bucketDecimals } from './volumeProfile'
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
  const decimals = bucketDecimals(bucketSize)
  const buckets = aggregateVolumeProfile(candles, bucketSize)

  // Index buckets by integer step (price / bucketSize) so lookups stay
  // stable even when the bucket size is fractional (e.g. 0.20 → FP drift
  // would make a price-keyed map miss).
  const priceMin = opts.priceMin
  const priceMax = opts.priceMax
  const byStep = new Map<number, { ask: number; bid: number }>()
  for (const b of buckets) {
    byStep.set(b.step, { ask: b.ask, bid: b.bid })
  }

  const categories: string[] = []
  const askData: number[] = []
  const bidData: number[] = []
  const usdByIndex: number[] = []
  if (candles.length > 0 || (priceMin !== undefined && priceMax !== undefined)) {
    let stepLo: number
    let stepHi: number
    if (priceMin !== undefined && priceMax !== undefined) {
      stepLo = Math.floor(priceMin / bucketSize)
      stepHi = Math.ceil(priceMax / bucketSize)
    } else {
      stepLo = buckets[0].step
      stepHi = buckets[buckets.length - 1].step
    }
    for (let s = stepLo; s <= stepHi; s++) {
      const price = s * bucketSize
      categories.push(price.toFixed(decimals))
      const entry = byStep.get(s)
      const ask = entry?.ask ?? 0
      const bid = entry?.bid ?? 0
      askData.push(ask)
      bidData.push(bid)
      usdByIndex.push((ask + bid) * price)
    }
  }

  function formatUsd(n: number): string {
    if (!Number.isFinite(n) || n <= 0) return ''
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M'
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'K'
    return Math.round(n).toString()
  }

  return {
    animation: false,
    tooltip: { show: false },
    // left margin reserves pixels for the total-volume labels which
    // sit outside the bars.
    grid: { left: 34, right: 4, top: 20, bottom: 50 },
    xAxis: {
      type: 'value',
      inverse: true,
      show: false,
    },
    yAxis: {
      // ECharts yAxis category default: index 0 at bottom, index n-1 at
      // top — matches a value axis (low at bottom, high at top) because
      // categories are in ascending price order.
      type: 'category',
      data: categories,
      // Show axis labels — repurposed to display the total volume per
      // row (instead of the raw price). Labels anchor to the left edge
      // of the plot regardless of bar length, with a visible axis line
      // acting as the divider between the totals column and the bars.
      show: true,
      axisLine: {
        show: true,
        lineStyle: { color: '#3a3a3a', width: 1 },
      },
      axisTick: { show: false },
      boundaryGap: false,
      axisLabel: {
        show: true,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        formatter: (_value: string, index: number) => {
          return formatUsd(usdByIndex[index] ?? 0)
        },
        fontSize: 9,
        color: '#bbb',
        fontFamily: 'monospace',
        align: 'left',
        // push labels away from the axis line so they sit flush to the
        // left edge of the chart rather than snug against the divider.
        margin: 26,
      },
    },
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
        // Totals are displayed via the yAxis axisLabel so they stay
        // flush-left regardless of bar length.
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
