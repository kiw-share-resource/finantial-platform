'use client'

import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/shared/theme/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface ScatterPoint {
  symbol: string
  risk: number
  return: number
  size: number
}

interface Props {
  data: ScatterPoint[]
}

export function RiskReturnScatter({ data }: Props) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme

  const positiveColor = theme.color[0]
  const negativeColor = theme.color[3]

  // Normalize bubble sizes: min 8, max 40
  const sizes = data.map(d => d.size)
  const minSize = Math.min(...sizes)
  const maxSize = Math.max(...sizes)
  const sizeRange = maxSize - minSize || 1

  const scatterData = data.map(d => ({
    name: d.symbol,
    value: [d.risk, d.return, d.size],
    symbolSize: 8 + ((d.size - minSize) / sizeRange) * 32,
    itemStyle: {
      color: d.return >= 0 ? positiveColor + 'CC' : negativeColor + 'CC',
      borderColor: d.return >= 0 ? positiveColor : negativeColor,
      borderWidth: 1,
    },
  }))

  const option = {
    backgroundColor: theme.backgroundColor,
    textStyle: theme.textStyle,
    tooltip: {
      ...theme.tooltip,
      trigger: 'item',
      formatter: (params: { name: string; value: [number, number, number] }) =>
        [
          `<b>${params.name}</b>`,
          `Risk: ${params.value[0].toFixed(1)}%`,
          `Return: ${params.value[1] >= 0 ? '+' : ''}${params.value[1].toFixed(1)}%`,
          `Value: $${params.value[2].toLocaleString()}`,
        ].join('<br/>'),
    },
    grid: { top: 16, right: 16, bottom: 40, left: 48, containLabel: false },
    xAxis: {
      type: 'value',
      name: 'Risk (Volatility %)',
      nameLocation: 'middle',
      nameGap: 24,
      nameTextStyle: { color: '#A09890', fontSize: 10 },
      ...theme.xAxis,
      axisLabel: {
        ...theme.xAxis.axisLabel,
        formatter: (v: number) => `${v}%`,
      },
    },
    yAxis: {
      type: 'value',
      name: 'Return %',
      nameLocation: 'middle',
      nameGap: 36,
      nameTextStyle: { color: '#A09890', fontSize: 10 },
      ...theme.yAxis,
      axisLabel: {
        ...theme.yAxis.axisLabel,
        formatter: (v: number) => `${v > 0 ? '+' : ''}${v}%`,
      },
    },
    series: [
      {
        type: 'scatter',
        data: scatterData,
        label: {
          show: true,
          position: 'top',
          formatter: (params: { name: string }) => params.name,
          fontSize: 9,
          color: resolvedTheme === 'dark' ? '#A09890' : '#6B625A',
        },
        emphasis: {
          label: { show: true, fontWeight: 600 },
          scale: 1.1,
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
