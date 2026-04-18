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

  // Build a dense category axis from priceMin..priceMax (stepping by
  // bucketSize) so every row aligns with a fixed price. Bars are filled
  // in only for buckets that have volume; the rest stay empty.
  const priceMin = opts.priceMin
  const priceMax = opts.priceMax
  const askByPrice = new Map<number, number>()
  const bidByPrice = new Map<number, number>()
  for (const b of buckets) {
    askByPrice.set(b.price, b.ask)
    bidByPrice.set(b.price, b.bid)
  }

  // Pick the axis range: use explicit min/max when provided, else span
  // just the observed buckets. Empty-in, empty-out.
  const categories: string[] = []
  const askData: number[] = []
  const bidData: number[] = []
  if (candles.length > 0 || (priceMin !== undefined && priceMax !== undefined)) {
    let axisLo: number
    let axisHi: number
    if (priceMin !== undefined && priceMax !== undefined) {
      axisLo = Math.floor(priceMin / bucketSize) * bucketSize
      axisHi = Math.ceil(priceMax / bucketSize) * bucketSize
    } else {
      axisLo = buckets[0].price
      axisHi = buckets[buckets.length - 1].price
    }
    for (let p = axisLo; p <= axisHi; p += bucketSize) {
      categories.push(String(p))
      askData.push(askByPrice.get(p) ?? 0)
      bidData.push(bidByPrice.get(p) ?? 0)
    }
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
          const total = (askData[index] ?? 0) + (bidData[index] ?? 0)
          return total > 0 ? Math.round(total).toString() : ''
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
