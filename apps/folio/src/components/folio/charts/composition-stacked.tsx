'use client'

import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/shared/theme/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface SeriesItem {
  name: string
  data: number[]
  color: string
}

interface Props {
  dates: string[]
  series: SeriesItem[]
}

export function CompositionStacked({ dates, series }: Props) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme

  const option = {
    backgroundColor: theme.backgroundColor,
    textStyle: theme.textStyle,
    tooltip: {
      ...theme.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'cross', label: { show: false } },
    },
    legend: {
      bottom: 0,
      textStyle: theme.legend.textStyle,
      itemWidth: 10,
      itemHeight: 10,
      icon: 'circle',
    },
    grid: { top: 8, right: 8, bottom: 32, left: 48, containLabel: false },
    xAxis: {
      type: 'category',
      data: dates,
      ...theme.xAxis,
      boundaryGap: false,
    },
    yAxis: {
      type: 'value',
      ...theme.yAxis,
      axisLabel: {
        ...theme.yAxis.axisLabel,
        formatter: (v: number) => `$${(v / 1000).toFixed(0)}k`,
      },
    },
    series: series.map(s => ({
      name: s.name,
      type: 'line',
      stack: 'total',
      smooth: true,
      symbol: 'none',
      lineStyle: { color: s.color, width: 1.5 },
      areaStyle: {
        color: s.color + '4D',
      },
      data: s.data,
    })),
  }

  return (
    <ReactECharts
      option={option}
      style={{ height: 200, width: '100%' }}
      opts={{ renderer: 'svg' }}
    />
  )
}
