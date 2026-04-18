'use client'

import ReactECharts from 'echarts-for-react'
import * as echarts from 'echarts'
import { useCallback } from 'react'
import type { FPCandle } from './types'

export type FootprintMode = 'volume' | 'bidAsk'

export interface FootprintChartProps {
  candles: FPCandle[]
  height?: number
  bucketSize?: number
  mode?: FootprintMode
  groupId?: string
}

const GREEN = '#26a69a'
const RED = '#ef5350'
const NEUTRAL = '#555555'

interface CellRenderCtx {
  candles: FPCandle[]
  bucketSize: number
  mode: FootprintMode
}

function imbalanceColor(buy: number, sell: number): { fill: string; opacity: number } {
  const total = buy + sell
  if (total <= 0) return { fill: NEUTRAL, opacity: 0.2 }
  const imb = (buy - sell) / total
  if (imb > 0.05) return { fill: GREEN, opacity: 0.35 + Math.abs(imb) * 0.55 }
  if (imb < -0.05) return { fill: RED, opacity: 0.35 + Math.abs(imb) * 0.55 }
  return { fill: NEUTRAL, opacity: 0.2 }
}

function cellLabel(buy: number, sell: number, mode: FootprintMode): string {
  if (mode === 'volume') return (buy + sell).toFixed(0)
  return `${buy.toFixed(0)}×${sell.toFixed(0)}`
}

export function buildChartOption(
  candles: FPCandle[],
  opts: { bucketSize?: number; mode?: FootprintMode } = {},
): Record<string, unknown> {
  const bucketSize = opts.bucketSize ?? 10
  const mode: FootprintMode = opts.mode ?? 'bidAsk'
  const times = candles.map((c) => c.open_time)
  const ctx: CellRenderCtx = { candles, bucketSize, mode }

  const zoomCount = Math.min(80, Math.max(1, candles.length))
  const zoomStart = candles.length > 0
    ? ((candles.length - zoomCount) / candles.length) * 100
    : 0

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
          `O ${c.open}  H ${c.high}  L ${c.low}  C ${c.close}`,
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
    yAxis: {
      type: 'value',
      scale: true,
      position: 'right',
      splitLine: { show: true, lineStyle: { color: '#2a2a2a' } },
      axisLabel: { fontSize: 10 },
    },
    dataZoom: [
      { type: 'inside', start: zoomStart, end: 100 },
      { type: 'slider', start: zoomStart, end: 100, bottom: 10, height: 14 },
    ],
    series: [
      {
        name: 'OHLC',
        type: 'candlestick',
        data: candles.map((c) => [
          parseFloat(c.open),
          parseFloat(c.close),
          parseFloat(c.low),
          parseFloat(c.high),
        ]),
        itemStyle: {
          color: 'rgba(38,166,154,0.15)',
          color0: 'rgba(239,83,80,0.15)',
          borderColor: GREEN,
          borderColor0: RED,
        },
        z: 1,
      },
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
function renderFootprintCell(params: any, api: any, ctx: CellRenderCtx): unknown {
  const idx = params.dataIndex as number
  const candle = ctx.candles[idx]
  if (!candle || candle.levels.length === 0) {
    return { type: 'group', children: [] }
  }
  const candleWidth = api.size([1, 0])[0] * 0.9
  const halfW = candleWidth / 2
  const children: unknown[] = []

  for (const level of candle.levels) {
    const price = parseFloat(level.price)
    const buy = parseFloat(level.buy_vol)
    const sell = parseFloat(level.sell_vol)

    const [cx, y1] = api.coord([idx, price])
    const [, y2] = api.coord([idx, price + ctx.bucketSize])
    const top = Math.min(y1, y2)
    const h = Math.max(Math.abs(y2 - y1), 1)

    const { fill, opacity } = imbalanceColor(buy, sell)

    children.push({
      type: 'rect',
      shape: { x: cx - halfW, y: top, width: candleWidth, height: h },
      style: {
        fill,
        opacity,
        stroke: 'rgba(255,255,255,0.06)',
        lineWidth: 1,
      },
    })

    if (candleWidth >= 22 && h >= 8) {
      const fontSize = Math.min(10, Math.max(7, h - 2))
      children.push({
        type: 'text',
        style: {
          x: cx,
          y: top + h / 2,
          text: cellLabel(buy, sell, ctx.mode),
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
  height = 480,
  bucketSize = 10,
  mode = 'bidAsk',
  groupId,
}: FootprintChartProps) {
  const option = buildChartOption(candles, { bucketSize, mode })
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
