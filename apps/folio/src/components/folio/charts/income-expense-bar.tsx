'use client'

import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/shared/theme/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface MonthData {
  month: string
  income: number
  expense: number
}

interface Props {
  data: MonthData[]
}

export function IncomeExpenseBar({ data }: Props) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme

  const incomeColor = '#7A9B76'
  const expenseColor = '#C4786A'

  const option = {
    backgroundColor: theme.backgroundColor,
    textStyle: theme.textStyle,
    tooltip: {
      ...theme.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: Array<{ seriesName: string; value: number; marker: string }>) =>
        params
          .map(p => `${p.marker} ${p.seriesName}: <b>$${p.value.toLocaleString()}</b>`)
          .join('<br/>'),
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
      data: data.map(d => d.month),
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
        name: 'Income',
        type: 'bar',
        data: data.map(d => d.income),
        itemStyle: { color: incomeColor, borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 24,
      },
      {
        name: 'Expense',
        type: 'bar',
        data: data.map(d => d.expense),
        itemStyle: { color: expenseColor, borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 24,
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
