'use client'

import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/shared/theme/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface WaterfallItem {
  name: string
  value: number
  type: 'start' | 'positive' | 'negative' | 'end'
}

interface Props {
  data: WaterfallItem[]
}

export function Waterfall({ data }: Props) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme

  const positiveColor = '#7A9B76'
  const negativeColor = '#C4786A'
  const mutedColor = resolvedTheme === 'dark' ? '#4A4540' : '#C8C0B8'

  // Build waterfall data: transparent base + visible bar
  const baseData: number[] = []
  const barData: { value: number; itemStyle: { color: string } }[] = []

  let cumulative = 0

  data.forEach(item => {
    if (item.type === 'start') {
      baseData.push(0)
      barData.push({ value: item.value, itemStyle: { color: mutedColor } })
      cumulative = item.value
    } else if (item.type === 'end') {
      baseData.push(0)
      barData.push({ value: cumulative, itemStyle: { color: mutedColor } })
    } else if (item.type === 'positive') {
      baseData.push(cumulative)
      barData.push({ value: item.value, itemStyle: { color: positiveColor } })
      cumulative += item.value
    } else {
      // negative
      cumulative += item.value // item.value is already negative
      baseData.push(cumulative)
      barData.push({ value: Math.abs(item.value), itemStyle: { color: negativeColor } })
    }
  })

  const option = {
    backgroundColor: theme.backgroundColor,
    textStyle: theme.textStyle,
    tooltip: {
      ...theme.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: Array<{ name: string; seriesIndex: number; value: number }>) => {
        const visible = params.find(p => p.seriesIndex === 1)
        if (!visible) return ''
        const item = data[params[0] ? params.findIndex(p => p.name === params[0].name) : 0]
        const sign = item?.type === 'negative' ? '-' : ''
        return `<b>${params[0].name}</b><br/>${sign}$${visible.value.toLocaleString()}`
      },
    },
    grid: { top: 8, right: 8, bottom: 24, left: 56, containLabel: false },
    xAxis: {
      type: 'category',
      data: data.map(d => d.name),
      ...theme.xAxis,
    },
    yAxis: {
      type: 'value',
      ...theme.yAxis,
      axisLabel: {
        ...theme.yAxis.axisLabel,
        formatter: (v: number) => `$${(v / 1000).toFixed(0)}k`,
      },
    },
    series: [
      {
        type: 'bar',
        stack: 'total',
        itemStyle: { color: 'transparent', borderColor: 'transparent' },
        data: baseData,
        silent: true,
      },
      {
        type: 'bar',
        stack: 'total',
        data: barData,
        barMaxWidth: 40,
        label: {
          show: true,
          position: 'top',
          formatter: (params: { dataIndex: number }) => {
            const item = data[params.dataIndex]
            if (!item) return ''
            const sign = item.type === 'negative' ? '-' : item.type === 'positive' ? '+' : ''
            return `${sign}$${(Math.abs(item.value) / 1000).toFixed(1)}k`
          },
          fontSize: 9,
          color: resolvedTheme === 'dark' ? '#A09890' : '#6B625A',
        },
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
