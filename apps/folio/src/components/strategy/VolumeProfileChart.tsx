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
  const maxVol = buckets.reduce((m, b) => Math.max(m, b.ask + b.bid), 0) || 1

  // Custom series: each data point = [ask, bid, price].
  // renderItem places the bar in value space using api.coord().
  const data = buckets.map((b) => [b.ask, b.bid, b.price])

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
      min: 0,
      max: maxVol,
      inverse: true,
      show: false,
    },
    yAxis,
    series: [
      {
        name: 'Volume profile',
        type: 'custom',
        data,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        renderItem: (_params: unknown, api: any) => {
          const ask = api.value(0) as number
          const bid = api.value(1) as number
          const price = api.value(2) as number

          // vertical bucket extent
          const [, y1] = api.coord([0, price])
          const [, y2] = api.coord([0, price + bucketSize])
          const top = Math.min(y1, y2)
          const rowH = Math.max(Math.abs(y2 - y1), 1)

          // horizontal bar endpoints — anchored at x=0 in value space
          // (which maps to the right edge because of inverse: true),
          // extending to x=ask/bid (which maps leftward).
          const [xZero] = api.coord([0, price])
          const [xAsk] = api.coord([ask, price])
          const [xBid] = api.coord([bid, price])

          return {
            type: 'group',
            children: [
              {
                type: 'rect',
                shape: {
                  x: Math.min(xZero, xAsk),
                  y: top,
                  width: Math.abs(xAsk - xZero),
                  height: rowH * 0.48,
                },
                style: { fill: GREEN, opacity: 0.85 },
              },
              {
                type: 'rect',
                shape: {
                  x: Math.min(xZero, xBid),
                  y: top + rowH * 0.5,
                  width: Math.abs(xBid - xZero),
                  height: rowH * 0.48,
                },
                style: { fill: RED, opacity: 0.85 },
              },
            ],
          }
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
