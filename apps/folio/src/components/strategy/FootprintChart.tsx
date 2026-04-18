'use client'

import ReactECharts from 'echarts-for-react'
import { useCallback, useMemo, useRef } from 'react'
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
  onZoomChange?: (zoom: { start: number; end: number }) => void
}

const GREEN = '#26a69a'
const GREEN_BRIGHT = '#4fdb9f'
const RED = '#ef5350'
const RED_BRIGHT = '#ff8078'
const NEUTRAL = '#555555'
const HVN_STROKE = '#000'
const BODY_STROKE = '#3a3a3a'
const STACKED_IMBALANCE_RATIO = 3

interface CellCtx {
  candles: FPCandle[]
  bucketSize: number
  mode: FootprintMode
}

function imbalanceColor(ask: number, bid: number): { fill: string; opacity: number } {
  const total = ask + bid
  if (total <= 0) return { fill: NEUTRAL, opacity: 0.2 }
  // Stacked imbalance: one side is 3x+ the other
  const minSide = Math.min(ask, bid)
  const maxSide = Math.max(ask, bid)
  const stacked = minSide > 0 ? maxSide / minSide >= STACKED_IMBALANCE_RATIO : true
  const imb = (ask - bid) / total
  if (imb > 0.05) {
    return {
      fill: stacked ? GREEN_BRIGHT : GREEN,
      opacity: stacked ? 0.9 : 0.35 + Math.abs(imb) * 0.45,
    }
  }
  if (imb < -0.05) {
    return {
      fill: stacked ? RED_BRIGHT : RED,
      opacity: stacked ? 0.9 : 0.35 + Math.abs(imb) * 0.45,
    }
  }
  return { fill: NEUTRAL, opacity: 0.2 }
}

function formatNum(n: number): string {
  return Math.round(n).toString()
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

  const zoomCount = Math.min(15, Math.max(1, candles.length))
  const zoomStart = candles.length > 0
    ? ((candles.length - zoomCount) / candles.length) * 100
    : 0

  const yAxis: Record<string, unknown> = {
    type: 'value',
    scale: true,
    position: 'right',
    splitLine: { show: true, lineStyle: { color: '#2a2a2a' } },
    axisLabel: { fontSize: 11, color: '#aaa' },
  }
  if (opts.priceMin !== undefined) yAxis.min = opts.priceMin
  if (opts.priceMax !== undefined) yAxis.max = opts.priceMax

  return {
    animation: false,
    // trigger:'item' is safer than 'axis' with custom series under rapid
    // notMerge updates — 'axis' uses axisPointer.getRawIndex which can
    // hit an undefined series during the tear-down/rebuild cycle.
    tooltip: {
      trigger: 'item',
      formatter: (params: unknown) => {
        const p = params as { dataIndex?: number }
        const idx = p?.dataIndex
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
  const colWidth = api.size([1, 0])[0]
  const cellWidth = colWidth * 0.88 // small gap between candles
  const halfW = cellWidth / 2
  const hvnIdx = findHVNIndex(candle.levels)
  const children: unknown[] = []

  // Candle body outline — spans from the lowest to highest level with volume
  if (candle.levels.length > 0) {
    const prices = candle.levels.map((l) => parseFloat(l.price))
    const minPrice = Math.min(...prices)
    const maxPrice = Math.max(...prices) + ctx.bucketSize
    const [bx, by1] = api.coord([idx, minPrice])
    const [, by2] = api.coord([idx, maxPrice])
    const bodyTop = Math.min(by1, by2)
    const bodyH = Math.max(Math.abs(by2 - by1), 1)
    children.push({
      type: 'rect',
      shape: { x: bx - halfW, y: bodyTop, width: cellWidth, height: bodyH },
      style: {
        fill: 'transparent',
        stroke: BODY_STROKE,
        lineWidth: 1,
      },
      z: 1,
    })
  }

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
        lineWidth: isHVN ? 2 : 0.5,
      },
      z: 2,
    })

    if (cellWidth >= 14 && h >= 5) {
      const fontSize = Math.min(10, Math.max(6, h - 1))
      const textY = top + h / 2
      if (ctx.mode === 'volume') {
        children.push({
          type: 'text',
          style: {
            x: cx,
            y: textY,
            text: formatNum(ask + bid),
            textAlign: 'center',
            textVerticalAlign: 'middle',
            fill: '#fff',
            font: `${fontSize}px monospace`,
          },
          z: 3,
        })
      } else {
        // Bid on left, Ask on right — matches NinjaTrader-style footprint
        const pad = Math.max(3, cellWidth * 0.08)
        children.push({
          type: 'text',
          style: {
            x: cx - halfW + pad,
            y: textY,
            text: formatNum(bid),
            textAlign: 'left',
            textVerticalAlign: 'middle',
            fill: '#fff',
            font: `${fontSize}px monospace`,
          },
          z: 3,
        })
        children.push({
          type: 'text',
          style: {
            x: cx + halfW - pad,
            y: textY,
            text: formatNum(ask),
            textAlign: 'right',
            textVerticalAlign: 'middle',
            fill: '#fff',
            font: `${fontSize}px monospace`,
          },
          z: 3,
        })
      }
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
  onZoomChange,
}: FootprintChartProps) {
  // User's current zoom position. Captured from ECharts 'datazoom' events
  // so new candles don't snap the view back to the default.
  const zoomRef = useRef<{ start: number; end: number } | null>(null)

  const option = useMemo(() => {
    const opt = buildChartOption(candles, { bucketSize, mode, priceMin, priceMax })
    const savedZoom = zoomRef.current
    if (savedZoom) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(opt.dataZoom as any[]).forEach((dz: any) => {
        dz.start = savedZoom.start
        dz.end = savedZoom.end
      })
    }
    return opt
  }, [candles, bucketSize, mode, priceMin, priceMax])

  // Group connection intentionally disabled — echarts.connect combined
  // with notMerge: true + rapid candle updates caused internal state
  // corruption (getRawIndex crash). Each chart now operates independently.
  const onReady = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (_chart: any) => {
      // no-op (groupId reserved for future reconnect)
      void groupId
    },
    [groupId],
  )

  const onEvents = useMemo(
    () => ({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      datazoom: (params: any) => {
        const start = params?.start ?? params?.batch?.[0]?.start
        const end = params?.end ?? params?.batch?.[0]?.end
        if (typeof start === 'number' && typeof end === 'number') {
          zoomRef.current = { start, end }
          onZoomChange?.({ start, end })
        }
      },
    }),
    [onZoomChange],
  )

  return (
    <ReactECharts
      option={option}
      style={{ height: `${height}px`, width: '100%' }}
      notMerge
      lazyUpdate
      onChartReady={onReady}
      onEvents={onEvents}
    />
  )
}
