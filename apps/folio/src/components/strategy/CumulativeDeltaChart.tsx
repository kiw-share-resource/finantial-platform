'use client'

import ReactECharts from 'echarts-for-react'
import * as echarts from 'echarts'
import { useCallback, useMemo, useRef } from 'react'
import type { FPCandle } from './types'

export interface CumulativeDeltaChartProps {
  candles: FPCandle[]
  height?: number
  groupId?: string
}

const GREEN = '#26a69a'
const RED = '#ef5350'

export function buildCumulativeDeltaOption(
  candles: FPCandle[],
): Record<string, unknown> {
  const times = candles.map((c) => c.open_time)
  const cumDelta: number[] = []
  let running = 0
  for (const c of candles) {
    running += parseFloat(c.delta)
    cumDelta.push(running)
  }

  // Segment the line so each segment is green when rising, red when falling.
  // Two parallel series both share full x-axis; each sets null for points
  // that don't belong to its direction (connecting the prior point so the
  // transition is continuous).
  const up: Array<number | null> = []
  const down: Array<number | null> = []
  for (let i = 0; i < cumDelta.length; i++) {
    const curr = cumDelta[i]
    const prev = i === 0 ? curr : cumDelta[i - 1]
    const rising = curr >= prev
    if (rising) {
      up.push(curr)
      // include prev value on the down series if previous segment was down
      down.push(i === 0 ? null : null)
    } else {
      down.push(curr)
      up.push(null)
    }
    // ensure continuity at direction changes: put the junction point in both
    if (i > 0) {
      const prevRising = cumDelta[i - 1] >= (i >= 2 ? cumDelta[i - 2] : cumDelta[i - 1])
      if (rising !== prevRising) {
        if (rising) {
          down[i] = curr
        } else {
          up[i] = curr
        }
      }
    }
  }

  const zoomCount = Math.min(15, Math.max(1, candles.length))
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
        return `${c.open_time}<br/>CumΔ ${cumDelta[idx].toFixed(2)}`
      },
    },
    grid: { left: 60, right: 60, top: 10, bottom: 30 },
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
      name: 'CumΔ',
      nameTextStyle: { fontSize: 10, color: '#888' },
    },
    dataZoom: [{ type: 'inside', start: zoomStart, end: 100 }],
    series: [
      {
        name: 'CumΔ up',
        type: 'line',
        data: up,
        symbol: 'none',
        lineStyle: { color: GREEN, width: 1.5 },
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
        name: 'CumΔ down',
        type: 'line',
        data: down,
        symbol: 'none',
        lineStyle: { color: RED, width: 1.5 },
        connectNulls: false,
      },
    ],
  }
}

export function CumulativeDeltaChart({
  candles,
  height = 120,
  groupId,
}: CumulativeDeltaChartProps) {
  const zoomRef = useRef<{ start: number; end: number } | null>(null)

  const option = useMemo(() => {
    const opt = buildCumulativeDeltaOption(candles)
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
