'use client'

import ReactECharts from 'echarts-for-react'

interface TradeLite {
  pnl: string
  entry_snapshot: unknown | null
}

function extractSlope(snap: unknown): number | null {
  if (!snap || typeof snap !== 'object') return null
  const current = (snap as Record<string, unknown>).current
  if (!current || typeof current !== 'object') return null
  const v = (current as Record<string, unknown>).cvd_slope_n
  if (typeof v !== 'string' && typeof v !== 'number') return null
  const n = typeof v === 'number' ? v : parseFloat(v)
  return Number.isFinite(n) ? n : null
}

export function EntryScatterCard({ trades }: { trades: TradeLite[] }) {
  const wins: [number, number][] = []
  const losses: [number, number][] = []
  for (const t of trades) {
    const slope = extractSlope(t.entry_snapshot)
    if (slope === null) continue
    const pnl = parseFloat(t.pnl)
    if (pnl >= 0) wins.push([slope, pnl])
    else losses.push([slope, pnl])
  }

  if (wins.length + losses.length === 0) {
    return (
      <>
        <div className="label" style={{ marginBottom: 14 }}>Entry quality · cvd_slope vs pnl</div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No entry snapshots available for this run.</p>
      </>
    )
  }

  const option = {
    grid: { left: 50, right: 20, top: 20, bottom: 40 },
    xAxis: { type: 'value', name: 'cvd_slope_n', nameLocation: 'middle', nameGap: 28, scale: true },
    yAxis: { type: 'value', name: 'pnl', nameLocation: 'middle', nameGap: 40, scale: true },
    tooltip: { trigger: 'item', formatter: (p: { value: [number, number] }) => `slope ${p.value[0].toFixed(3)}<br/>pnl ${p.value[1].toFixed(2)}` },
    series: [
      { type: 'scatter', name: 'wins', data: wins, symbolSize: 6, itemStyle: { color: 'var(--positive)' } },
      { type: 'scatter', name: 'losses', data: losses, symbolSize: 6, itemStyle: { color: 'var(--negative)' } },
    ],
  }

  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Entry quality · cvd_slope vs pnl</div>
      <ReactECharts option={option} style={{ height: 300 }} />
      <p style={{ fontSize: 13, color: 'var(--text-subtle)', lineHeight: 1.65, marginTop: 10 }}>
        Losses clustered near slope=0 indicate the signal is firing inside the noise window — raise <code style={{ background: 'var(--section-bg)', padding: '1px 6px', borderRadius: 3 }}>divergence_lookback</code>.
      </p>
    </>
  )
}
