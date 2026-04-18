'use client'

import ReactECharts from 'echarts-for-react'
import * as echarts from 'echarts'
import { useCallback } from 'react'
import type { FPCandle } from './types'

export interface VolumeBarsChartProps {
  candles: FPCandle[]
  height?: number
  groupId?: string
}

const GREEN = '#26a69a'
const RED = '#ef5350'

export function buildVolumeBarsOption(candles: FPCandle[]): Record<string, unknown> {
  const times = candles.map((c) => c.open_time)
  const buyVolumes: number[] = []
  const sellVolumes: number[] = []
  for (const c of candles) {
    let b = 0
    let s = 0
    for (const lv of c.levels) {
      b += parseFloat(lv.buy_vol)
      s += parseFloat(lv.sell_vol)
    }
    buyVolumes.push(b)
    sellVolumes.push(s)
  }

  const zoomCount = Math.min(80, Math.max(1, candles.length))
  const zoomStart = candles.length > 0
    ? ((candles.length - zoomCount) / candles.length) * 100
    : 0

  return {
    animation: false,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const arr = params as Array<{ dataIndex: number; seriesName: string; value: number }>
        const idx = arr[0]?.dataIndex
        if (idx == null) return ''
        const buy = buyVolumes[idx]?.toFixed(2) ?? '0'
        const sell = sellVolumes[idx]?.toFixed(2) ?? '0'
        return `${candles[idx]?.open_time}<br/>Buy ${buy}<br/>Sell ${sell}`
      },
    },
    grid: { left: 60, right: 60, top: 10, bottom: 20 },
    xAxis: {
      type: 'category',
      data: times,
      axisLabel: { show: false },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      scale: true,
      position: 'right',
      splitLine: { show: true, lineStyle: { color: '#2a2a2a' } },
      axisLabel: { fontSize: 10 },
      name: 'Volume',
      nameTextStyle: { fontSize: 10, color: '#888' },
    },
    dataZoom: [{ type: 'inside', start: zoomStart, end: 100 }],
    series: [
      {
        name: 'Buy',
        type: 'bar',
        stack: 'vol',
        data: buyVolumes,
        itemStyle: { color: GREEN, opacity: 0.85 },
        barCategoryGap: '20%',
      },
      {
        name: 'Sell',
        type: 'bar',
        stack: 'vol',
        data: sellVolumes,
        itemStyle: { color: RED, opacity: 0.85 },
      },
    ],
  }
}

export function VolumeBarsChart({
  candles,
  height = 140,
  groupId,
}: VolumeBarsChartProps) {
  const option = buildVolumeBarsOption(candles)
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
