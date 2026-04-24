'use client'

import ReactECharts from 'echarts-for-react'

export interface EquityPoint {
  bar_time: string
  equity: string
}

export interface EquityChartProps {
  points: EquityPoint[]
  height?: number
  showDrawdown?: boolean
}

export function EquityChart({ points, height = 280, showDrawdown = false }: EquityChartProps) {
  if (points.length === 0) {
    return (
      <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 14 }}>—</div>
    )
  }

  const data = points.map((p) => [Date.parse(p.bar_time), parseFloat(p.equity)] as [number, number])
  let runningPeak = -Infinity
  const drawdown = data.map(([t, eq]) => {
    runningPeak = Math.max(runningPeak, eq)
    return [t, eq - runningPeak] as [number, number]
  })

  const option = {
    grid: { left: 50, right: 20, top: 20, bottom: 30 },
    xAxis: { type: 'time' },
    yAxis: { type: 'value', scale: true },
    tooltip: { trigger: 'axis' },
    series: [
      {
        type: 'line',
        name: 'Equity',
        data,
        showSymbol: false,
        smooth: false,
        lineStyle: { color: 'var(--text)', width: 1.5 },
      },
      ...(showDrawdown
        ? [{
            type: 'line' as const,
            name: 'Drawdown',
            data: drawdown,
            showSymbol: false,
            smooth: false,
            yAxisIndex: 0,
            lineStyle: { color: 'var(--negative)', width: 0, opacity: 0 },
            areaStyle: { color: 'var(--negative)', opacity: 0.1 },
            stack: undefined,
            z: -1,
          }]
        : [{
            type: 'line' as const,
            name: 'Equity area',
            data,
            showSymbol: false,
            smooth: false,
            lineStyle: { color: 'var(--positive)', width: 0, opacity: 0 },
            areaStyle: { color: 'var(--positive)', opacity: 0.08 },
            stack: undefined,
            z: -1,
          }]),
    ],
  }

  return <ReactECharts option={option} style={{ height }} />
}
