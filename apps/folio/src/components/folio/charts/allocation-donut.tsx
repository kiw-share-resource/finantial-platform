'use client'

import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/shared/theme/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface AllocationItem {
  name: string
  value: number
  color: string
}

interface Props {
  data: AllocationItem[]
}

export function AllocationDonut({ data }: Props) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme

  const total = data.reduce((sum, d) => sum + d.value, 0)

  const option = {
    backgroundColor: theme.backgroundColor,
    textStyle: theme.textStyle,
    tooltip: {
      ...theme.tooltip,
      trigger: 'item',
      formatter: (params: { name: string; value: number; percent: number }) =>
        `<b>${params.name}</b><br/>$${params.value.toLocaleString()} (${params.percent}%)`,
    },
    legend: {
      orient: 'vertical',
      right: 8,
      top: 'middle',
      textStyle: theme.legend.textStyle,
      itemWidth: 10,
      itemHeight: 10,
      icon: 'circle',
    },
    series: [
      {
        type: 'pie',
        radius: ['50%', '70%'],
        center: ['38%', '50%'],
        data: data.map(d => ({
          name: d.name,
          value: d.value,
          itemStyle: { color: d.color },
        })),
        label: { show: false },
        labelLine: { show: false },
        emphasis: {
          itemStyle: { shadowBlur: 8, shadowColor: 'rgba(0,0,0,0.15)' },
        },
      },
    ],
    graphic: [
      {
        type: 'text',
        left: '38%',
        top: '44%',
        style: {
          text: `$${(total / 1000).toFixed(0)}k`,
          textAlign: 'center',
          fill: resolvedTheme === 'dark' ? '#E8E2DA' : '#3D3531',
          fontSize: 14,
          fontWeight: 500,
          fontFamily: 'Inter, -apple-system, sans-serif',
        },
      },
      {
        type: 'text',
        left: '38%',
        top: '56%',
        style: {
          text: 'Total',
          textAlign: 'center',
          fill: '#A09890',
          fontSize: 10,
          fontFamily: 'Inter, -apple-system, sans-serif',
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
