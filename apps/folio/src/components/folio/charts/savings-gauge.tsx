'use client'

import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/shared/theme/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface Props {
  rate: number    // 0-100
  saved: number
  income: number
}

export function SavingsGauge({ rate, saved, income }: Props) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme

  const positiveColor = theme.color[0]
  const trackColor = resolvedTheme === 'dark' ? '#2E2A25' : '#EDE8E3'
  const textColor = resolvedTheme === 'dark' ? '#E8E2DA' : '#3D3531'
  const mutedColor = resolvedTheme === 'dark' ? '#6B625A' : '#A09890'

  const option = {
    backgroundColor: theme.backgroundColor,
    textStyle: theme.textStyle,
    series: [
      {
        type: 'gauge',
        startAngle: 180,
        endAngle: 0,
        center: ['50%', '65%'],
        radius: '90%',
        min: 0,
        max: 100,
        splitNumber: 5,
        axisLine: {
          lineStyle: {
            width: 16,
            color: [[rate / 100, positiveColor], [1, trackColor]],
          },
        },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        detail: {
          valueAnimation: true,
          formatter: `{rate|${rate}%}\n{label|savings rate}`,
          rich: {
            rate: {
              fontSize: 20,
              fontWeight: 600,
              color: textColor,
              lineHeight: 28,
              fontFamily: 'Inter, -apple-system, sans-serif',
            },
            label: {
              fontSize: 10,
              color: mutedColor,
              lineHeight: 16,
              fontFamily: 'Inter, -apple-system, sans-serif',
            },
          },
          offsetCenter: [0, '-10%'],
        },
        data: [{ value: rate }],
      },
    ],
    graphic: [
      {
        type: 'text',
        left: '20%',
        bottom: '12%',
        style: {
          text: `$${saved.toLocaleString()}\nSaved`,
          textAlign: 'center',
          fill: mutedColor,
          fontSize: 10,
          lineHeight: 14,
          fontFamily: 'Inter, -apple-system, sans-serif',
        },
      },
      {
        type: 'text',
        right: '20%',
        bottom: '12%',
        style: {
          text: `$${income.toLocaleString()}\nIncome`,
          textAlign: 'center',
          fill: mutedColor,
          fontSize: 10,
          lineHeight: 14,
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
