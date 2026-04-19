'use client'

import { useState } from 'react'
import ReactECharts from 'echarts-for-react'
import { useTheme } from '@/shared/theme/theme-provider'
import { mujiLightTheme, mujiDarkTheme } from './muji-theme'

interface DataPoint {
  date: string
  value: number
}

type Period = '1W' | '1M' | '3M' | '6M' | '1Y' | 'All'

interface Props {
  data: DataPoint[]
  defaultPeriod?: Period
}

const PERIODS: Period[] = ['1W', '1M', '3M', '6M', '1Y', 'All']

function filterByPeriod(data: DataPoint[], period: Period): DataPoint[] {
  if (period === 'All') return data
  const now = new Date()
  const cutoff = new Date(now)
  switch (period) {
    case '1W': cutoff.setDate(now.getDate() - 7); break
    case '1M': cutoff.setMonth(now.getMonth() - 1); break
    case '3M': cutoff.setMonth(now.getMonth() - 3); break
    case '6M': cutoff.setMonth(now.getMonth() - 6); break
    case '1Y': cutoff.setFullYear(now.getFullYear() - 1); break
  }
  return data.filter(d => new Date(d.date) >= cutoff)
}

export function PortfolioArea({ data, defaultPeriod = '1Y' }: Props) {
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'dark' ? mujiDarkTheme : mujiLightTheme
  const [period, setPeriod] = useState<Period>(defaultPeriod)

  const filtered = filterByPeriod(data, period)
  const positiveColor = theme.color[0]

  const option = {
    backgroundColor: theme.backgroundColor,
    textStyle: theme.textStyle,
    tooltip: {
      ...theme.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: positiveColor, width: 1, type: 'dashed' } },
      formatter: (params: Array<{ axisValue: string; value: number }>) => {
        const p = params[0]
        return `<span style="font-size:10px;color:#A09890">${p.axisValue}</span><br/><b>$${p.value.toLocaleString()}</b>`
      },
    },
    grid: { top: 8, right: 8, bottom: 24, left: 48, containLabel: false },
    xAxis: {
      type: 'category',
      data: filtered.map(d => d.date),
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
    series: [
      {
        type: 'line',
        data: filtered.map(d => d.value),
        smooth: true,
        symbol: 'none',
        lineStyle: { color: positiveColor, width: 2 },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: positiveColor + '26' },
              { offset: 1, color: positiveColor + '00' },
            ],
          },
        },
      },
    ],
  }

  const pillBase = 'px-3 py-1 text-xs rounded-full cursor-pointer transition-colors'
  // Muji pill: neutral section-bg for active (not heavy dark), subtle border,
  // matches .pill-inactive pattern in globals.css. Active uses text-color outline.
  void resolvedTheme
  const activeStyle = { background: 'var(--section-bg)', color: 'var(--text)', border: '1px solid var(--border)' }
  const inactiveStyle = { background: 'transparent', color: 'var(--text-muted)', border: '1px solid transparent' }

  return (
    <div>
      <div className="flex gap-1 mb-3">
        {PERIODS.map(p => (
          <button
            key={p}
            className={pillBase}
            style={period === p ? activeStyle : inactiveStyle}
            onClick={() => setPeriod(p)}
          >
            {p}
          </button>
        ))}
      </div>
      <ReactECharts
        option={option}
        style={{ height: 200, width: '100%' }}
        opts={{ renderer: 'svg' }}
      />
    </div>
  )
}
