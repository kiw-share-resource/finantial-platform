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

  const zoomCount = Math.min(25, Math.max(1, candles.length))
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

    if (cellWidth >= 16 && h >= 7) {
      const fontSize = Math.min(10, Math.max(6, h - 2))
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
