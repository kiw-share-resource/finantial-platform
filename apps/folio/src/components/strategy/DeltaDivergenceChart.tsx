'use client'

import ReactECharts from 'echarts-for-react'
import { useCallback, useMemo, useRef } from 'react'
import type { FPCandle } from './types'

export interface DeltaDivergenceChartProps {
  candles: FPCandle[]
  height?: number
  groupId?: string
}

const PRICE_LINE = '#8ab4f8'
const DELTA_UP = '#26a69a'
const DELTA_DOWN = '#ef5350'

/**
 * Compute close-price and cumulative-delta series aligned to the same
 * x-axis. Overlaying them on one chart makes divergence visible:
 * when the price line trends one way but the cumulative-delta line
 * trends the opposite way, that's a divergence signal.
 */
export function divergenceSeriesData(candles: FPCandle[]) {
  const price: Array<number | null> = []
  const cumDelta: number[] = []
  const up: Array<number | null> = []
  const down: Array<number | null> = []
  let running = 0
  let prev = 0
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]
    const closePx = parseFloat(c.close)
    price.push(Number.isFinite(closePx) ? closePx : null)
    const d = parseFloat(c.delta)
    running += Number.isFinite(d) ? d : 0
    cumDelta.push(running)
    if (i === 0) {
      up.push(running)
      down.push(null)
    } else {
      const rising = running >= prev
      if (rising) {
        up.push(running)
        down.push(null)
      } else {
        up.push(null)
        down.push(running)
      }
      // junction duplication for continuous segment colour change
      const prevRising = i >= 2 ? cumDelta[i - 1] >= cumDelta[i - 2] : true
      if (rising !== prevRising) {
        if (rising) down[i] = running
        else up[i] = running
      }
    }
    prev = running
  }
  return { price, cumDelta, up, down }
}

export function buildDeltaDivergenceOption(
  candles: FPCandle[],
): Record<string, unknown> {
  const times = candles.map((c) => c.open_time)
  const { price, up, down } = divergenceSeriesData(candles)
  const zoomCount = Math.min(15, Math.max(1, candles.length))
  const zoomStart = candles.length > 0
    ? ((candles.length - zoomCount) / candles.length) * 100
    : 0

  return {
    animation: false,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
    },
    legend: {
      data: ['Price', 'CumΔ'],
      top: 2,
      left: 60,
      textStyle: { color: '#aaa', fontSize: 10 },
      itemWidth: 14,
      itemHeight: 8,
    },
    grid: { left: 60, right: 60, top: 24, bottom: 30 },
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
    yAxis: [
      // Left axis: price
      {
        type: 'value',
        scale: true,
        position: 'left',
        splitLine: { show: true, lineStyle: { color: '#2a2a2a' } },
        axisLabel: { fontSize: 10, color: '#aaa' },
        name: 'Price',
        nameTextStyle: { fontSize: 10, color: PRICE_LINE },
      },
      // Right axis: cumulative delta
      {
        type: 'value',
        scale: true,
        position: 'right',
        splitLine: { show: false },
        axisLabel: { fontSize: 10, color: '#aaa' },
        name: 'CumΔ',
        nameTextStyle: { fontSize: 10, color: '#aaa' },
      },
    ],
    dataZoom: [{ type: 'inside', start: zoomStart, end: 100 }],
    series: [
      {
        name: 'Price',
        type: 'line',
        yAxisIndex: 0,
        data: price,
        symbol: 'none',
        lineStyle: { color: PRICE_LINE, width: 1.5 },
        connectNulls: false,
      },
      {
        name: 'CumΔ',
        type: 'line',
        yAxisIndex: 1,
        data: up,
        symbol: 'none',
        lineStyle: { color: DELTA_UP, width: 1.25 },
        connectNulls: false,
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: '#666', type: 'dashed', width: 1 },
          data: [{ yAxis: 0 }],
          label: { show: false },
        },
      },
      {
        name: 'CumΔ-down',
        type: 'line',
        yAxisIndex: 1,
        data: down,
        symbol: 'none',
        lineStyle: { color: DELTA_DOWN, width: 1.25 },
        connectNulls: false,
      },
    ],
  }
}

export function DeltaDivergenceChart({
  candles,
  height = 160,
  groupId,
}: DeltaDivergenceChartProps) {
  const zoomRef = useRef<{ start: number; end: number } | null>(null)

  const option = useMemo(() => {
    const opt = buildDeltaDivergenceOption(candles)
    const savedZoom = zoomRef.current
    if (savedZoom) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(opt.dataZoom as any[]).forEach((dz: any) => {
        dz.start = savedZoom.start
        dz.end = savedZoom.end
      })
    }
    return opt
  }, [candles])

  const onReady = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (_chart: any) => {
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
        }
      },
    }),
    [],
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
