'use client'

import ReactECharts from 'echarts-for-react'
import type { FPCandle } from './types'

export interface FootprintChartProps {
  candles: FPCandle[]
  height?: number
  bucketSize?: number
}

export function buildChartOption(candles: FPCandle[], bucketSize: number = 10): Record<string, unknown> {
  let maxVol = 0.001
  for (const c of candles) {
    for (const lv of c.levels) {
      const b = parseFloat(lv.buy_vol)
      const s = parseFloat(lv.sell_vol)
      if (b > maxVol) maxVol = b
      if (s > maxVol) maxVol = s
    }
  }

  return {
    animation: false,
    grid: { left: 60, right: 20, top: 20, bottom: 60 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
    },
    xAxis: {
      type: 'category',
      data: candles.map(c => c.open_time),
      axisLabel: {
        formatter: (val: string) => {
          const d = new Date(val)
          return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
        },
        rotate: 45,
      },
    },
    yAxis: {
      type: 'value',
      scale: true,
      splitLine: { show: true, lineStyle: { color: '#2a2a2a' } },
    },
    series: [
      {
        name: 'OHLC',
        type: 'candlestick',
        data: candles.map(c => [
          parseFloat(c.open),
          parseFloat(c.close),
          parseFloat(c.low),
          parseFloat(c.high),
        ]),
        itemStyle: {
          color: '#26a69a',
          color0: '#ef5350',
          borderColor: '#26a69a',
          borderColor0: '#ef5350',
        },
        z: 1,
      },
      {
        name: 'Footprint',
        type: 'custom',
        data: candles.map((_, i) => i),
        renderItem: (params: any, api: any) => {
          const idx = params.dataIndex as number
          const candle = candles[idx]
          if (!candle || candle.levels.length === 0) {
            return { type: 'group', children: [] }
          }
          const candleWidth = api.size([1, 0])[0] * 0.8
          const children: unknown[] = []
          for (const level of candle.levels) {
            const price = parseFloat(level.price)
            const [cx, y1] = api.coord([idx, price])
            const [, y2] = api.coord([idx, price + bucketSize])
            const top = Math.min(y1, y2)
            const h = Math.max(Math.abs(y2 - y1), 1)
            const buy = parseFloat(level.buy_vol)
            const sell = parseFloat(level.sell_vol)
            if (buy > 0) {
              const w = (buy / maxVol) * (candleWidth / 2)
              children.push({
                type: 'rect',
                shape: { x: cx - w, y: top, width: w, height: h },
                style: { fill: '#26a69a', opacity: 0.65 },
              })
            }
            if (sell > 0) {
              const w = (sell / maxVol) * (candleWidth / 2)
              children.push({
                type: 'rect',
                shape: { x: cx, y: top, width: w, height: h },
                style: { fill: '#ef5350', opacity: 0.65 },
              })
            }
          }
          return { type: 'group', children }
        },
        z: 5,
      },
    ],
  }
}

export function FootprintChart({ candles, height = 600, bucketSize = 10 }: FootprintChartProps) {
  const option = buildChartOption(candles, bucketSize)
  return (
    <ReactECharts
      option={option}
      style={{ height: `${height}px`, width: '100%' }}
      notMerge
      lazyUpdate
    />
  )
}
