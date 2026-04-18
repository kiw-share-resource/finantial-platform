'use client'

import ReactECharts from 'echarts-for-react'
import * as echarts from 'echarts'
import { useCallback, useMemo, useRef } from 'react'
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
  const zoomCount = Math.min(15, Math.max(1, candles.length))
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
      // Delta (top, colored by sign)
      {
        name: 'Delta',
        type: 'scatter',
        data: candles.map((_, i) => [i, 0.72]),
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
      // Total volume (bottom, neutral)
      {
        name: 'Volume',
        type: 'scatter',
        data: candles.map((_, i) => [i, 0.28]),
        symbolSize: 0,
        label: {
          show: true,
          position: 'inside',
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          formatter: (p: any) => {
            const c = candles[p.dataIndex]
            if (!c) return ''
            return Math.round(parseFloat(c.total_volume)).toString()
          },
          fontSize: 9,
          fontFamily: 'monospace',
          color: '#aaa',
        },
      },
    ],
  }
}

export function DeltaRow({ candles, height = 36, groupId }: DeltaRowProps) {
  const zoomRef = useRef<{ start: number; end: number } | null>(null)

  const option = useMemo(() => {
    const opt = buildDeltaRowOption(candles)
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
    (chart: any) => {
      if (groupId) {
        chart.group = groupId
        echarts.connect(groupId)
      }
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
