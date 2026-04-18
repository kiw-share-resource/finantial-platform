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
      show: false,
      boundaryGap: false,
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
        // Label on the top-of-stack series shows the combined total
        // (ask + bid). 'left' places it OUTSIDE the bar at the value-end
        // — with inverse xAxis, that's the far-left pixel edge of the
        // column, clear of the coloured bars.
        label: {
          show: true,
          position: 'left',
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          formatter: (p: any) => {
            const i = p.dataIndex as number
            const total = (askData[i] ?? 0) + (bidData[i] ?? 0)
            return total > 0 ? Math.round(total).toString() : ''
          },
          fontSize: 9,
          fontFamily: 'monospace',
          color: '#bbb',
        },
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
