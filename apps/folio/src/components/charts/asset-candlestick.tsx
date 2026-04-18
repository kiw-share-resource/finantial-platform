'use client'

import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/shared/theme/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface CandleData {
  date: string
  open: number
  close: number
  low: number
  high: number
}

interface Props {
  data: CandleData[]
}

export function AssetCandlestick({ data }: Props) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme

  const upColor = '#7A9B76'
  const downColor = '#C4786A'

  // ECharts candlestick data format: [open, close, low, high]
  const candleData = data.map(d => [d.open, d.close, d.low, d.high])

  const option = {
    backgroundColor: theme.backgroundColor,
    textStyle: theme.textStyle,
    tooltip: {
      ...theme.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      formatter: (params: Array<{ name: string; data: number[] }>) => {
        const p = params[0]
        if (!p?.data) return ''
        const [open, close, low, high] = p.data
        const color = close >= open ? upColor : downColor
        return [
          `<span style="color:#A09890;font-size:10px">${p.name}</span>`,
          `O: <span style="color:${color}"><b>$${open.toFixed(2)}</b></span>`,
          `C: <span style="color:${color}"><b>$${close.toFixed(2)}</b></span>`,
          `L: $${low.toFixed(2)}`,
          `H: $${high.toFixed(2)}`,
        ].join('&nbsp;&nbsp;')
      },
    },
    grid: { top: 8, right: 8, bottom: 24, left: 56, containLabel: false },
    xAxis: {
      type: 'category',
      data: data.map(d => d.date),
      ...theme.xAxis,
      scale: true,
    },
    yAxis: {
      type: 'value',
      ...theme.yAxis,
      scale: true,
      axisLabel: {
        ...theme.yAxis.axisLabel,
        formatter: (v: number) => `$${v.toFixed(0)}`,
      },
    },
    series: [
      {
        type: 'candlestick',
        data: candleData,
        itemStyle: {
          color: upColor,
          color0: downColor,
          borderColor: upColor,
          borderColor0: downColor,
        },
        barMaxWidth: 12,
      },
    ],
  }

  return (
    <ReactECharts
      option={option}
      style={{ height: 200, width: '100%' }}
      opts={{ renderer: 'svg' }}
    />
  )
}
