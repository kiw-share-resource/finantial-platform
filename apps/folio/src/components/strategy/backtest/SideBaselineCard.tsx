'use client'

interface TradeLite { side: 'long' | 'short'; pnl: string }

function aggregate(trades: TradeLite[], side: 'long' | 'short') {
  const ours = trades.filter((t) => t.side === side)
  const n = ours.length
  const pnl = ours.reduce((acc, t) => acc + parseFloat(t.pnl), 0)
  const wins = ours.filter((t) => parseFloat(t.pnl) > 0).length
  const grossWin = ours.filter((t) => parseFloat(t.pnl) > 0).reduce((a, t) => a + parseFloat(t.pnl), 0)
  const grossLoss = Math.abs(ours.filter((t) => parseFloat(t.pnl) < 0).reduce((a, t) => a + parseFloat(t.pnl), 0))
  return {
    n,
    pnl,
    winRate: n === 0 ? 0 : wins / n,
    profitFactor: grossLoss === 0 ? Infinity : grossWin / grossLoss,
  }
}

export function SideBaselineCard({
  trades, baselinePnl, baselineReturn,
}: {
  trades: TradeLite[]
  baselinePnl: number | null
  baselineReturn: number | null
}) {
  const longs = aggregate(trades, 'long')
  const shorts = aggregate(trades, 'short')
  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Side breakdown + baseline</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <SideRow label="Long" agg={longs} />
        <SideRow label="Short" agg={shorts} />
        <BaselineRow pnl={baselinePnl} ret={baselineReturn} />
      </div>
    </>
  )
}

function SideRow({ label, agg }: { label: string; agg: ReturnType<typeof aggregate> }) {
  const color = agg.pnl >= 0 ? 'var(--positive)' : 'var(--negative)'
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 6 }}>
      <div>
        <div className="label">{label} (n={agg.n})</div>
        <div style={{ fontSize: 11, color: 'var(--text-subtle)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', marginTop: 3 }}>
          win {(agg.winRate * 100).toFixed(0)}% · pf {isFinite(agg.profitFactor) ? agg.profitFactor.toFixed(2) : '∞'}
        </div>
      </div>
      <div style={{ color, fontSize: 18, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontVariantNumeric: 'tabular-nums' }}>
        {agg.pnl >= 0 ? '+' : ''}${agg.pnl.toFixed(0)}
      </div>
    </div>
  )
}

function BaselineRow({ pnl, ret }: { pnl: number | null; ret: number | null }) {
  if (pnl === null || ret === null) {
    return (
      <div style={{ padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 6, borderLeft: '3px solid var(--positive)', color: 'var(--text-muted)', fontSize: 12 }}>
        Buy-and-hold baseline unavailable for this run.
      </div>
    )
  }
  const color = pnl >= 0 ? 'var(--positive)' : 'var(--negative)'
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 6, borderLeft: '3px solid var(--positive)' }}>
      <div>
        <div className="label" style={{ color: 'var(--positive)' }}>Buy-and-hold</div>
        <div style={{ fontSize: 11, color: 'var(--text-subtle)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', marginTop: 3 }}>
          market moved {(ret * 100).toFixed(2)}% over window
        </div>
      </div>
      <div style={{ color, fontSize: 18, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontVariantNumeric: 'tabular-nums' }}>
        {pnl >= 0 ? '+' : ''}${pnl.toFixed(0)}
      </div>
    </div>
  )
}
