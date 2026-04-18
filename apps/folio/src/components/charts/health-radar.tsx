'use client'

import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/shared/theme/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface RadarDataPoint {
  axis: string
  value: number
}

interface Props {
  data: RadarDataPoint[]
}

export function HealthRadar({ data }: Props) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme

  const positiveColor = theme.color[0]
  const gridColor = resolvedTheme === 'dark' ? '#2E2A25' : '#EDE8E3'
  const labelColor = resolvedTheme === 'dark' ? '#6B625A' : '#A09890'

  const indicator = data.map(d => ({ name: d.axis, max: 100 }))

  const option = {
    backgroundColor: theme.backgroundColor,
    textStyle: theme.textStyle,
    tooltip: {
      ...theme.tooltip,
      trigger: 'item',
      formatter: (params: { name: string; value: number[] }) => {
        return data
          .map((d, i) => `${d.axis}: <b>${params.value[i]}</b>`)
          .join('<br/>')
      },
    },
    radar: {
      indicator,
      center: ['50%', '50%'],
      radius: '70%',
      axisName: {
        color: labelColor,
        fontSize: 10,
        fontFamily: 'Inter, -apple-system, sans-serif',
      },
      splitLine: { lineStyle: { color: gridColor } },
      splitArea: { show: false },
      axisLine: { lineStyle: { color: gridColor } },
    },
    series: [
      {
        type: 'radar',
        data: [
          {
            value: data.map(d => d.value),
            name: 'Health Score',
            lineStyle: { color: positiveColor, width: 2 },
            itemStyle: { color: positiveColor },
            areaStyle: { color: positiveColor + '26' },
            symbol: 'circle',
            symbolSize: 4,
          },
        ],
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
