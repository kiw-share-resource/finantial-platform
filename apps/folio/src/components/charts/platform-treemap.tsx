'use client'

import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/shared/theme/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface PlatformItem {
  name: string
  value: number
  color: string
}

interface Props {
  data: PlatformItem[]
}

export function PlatformTreemap({ data }: Props) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme

  const option = {
    backgroundColor: theme.backgroundColor,
    textStyle: theme.textStyle,
    tooltip: {
      ...theme.tooltip,
      trigger: 'item',
      formatter: (params: { name: string; value: number }) =>
        `<b>${params.name}</b><br/>$${params.value.toLocaleString()}`,
    },
    series: [
      {
        type: 'treemap',
        data: data.map(d => ({
          name: d.name,
          value: d.value,
          itemStyle: { color: d.color, borderColor: resolvedTheme === 'dark' ? '#1A1612' : '#FAF8F5', borderWidth: 2 },
        })),
        width: '100%',
        height: '100%',
        roam: false,
        nodeClick: false,
        breadcrumb: { show: false },
        label: {
          show: true,
          formatter: (params: { name: string; value: number }) =>
            `{name|${params.name}}\n{value|$${(params.value / 1000).toFixed(1)}k}`,
          rich: {
            name: {
              fontSize: 11,
              color: '#FAF8F5',
              fontWeight: 500,
              lineHeight: 16,
            },
            value: {
              fontSize: 10,
              color: 'rgba(250,248,245,0.7)',
              lineHeight: 14,
            },
          },
        },
        emphasis: {
          label: { show: true },
          itemStyle: { shadowBlur: 8, shadowColor: 'rgba(0,0,0,0.2)' },
        },
        levels: [
          {
            itemStyle: {
              borderWidth: 0,
              gapWidth: 2,
            },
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
