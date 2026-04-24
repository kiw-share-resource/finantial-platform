'use client'

interface TradeLite { pnl: string; exit_reason: string | null }

function pct(n: number, d: number): number {
  return d === 0 ? 0 : n / d
}

export function ExitReasonCard({ trades }: { trades: TradeLite[] }) {
  const losing = trades.filter((t) => parseFloat(t.pnl) < 0)
  const n = losing.length
  const byReason = {
    time_stop: losing.filter((t) => t.exit_reason === 'time_stop').length,
    opposite_signal: losing.filter((t) => t.exit_reason === 'opposite_signal').length,
    end_of_window: losing.filter((t) => t.exit_reason === 'end_of_window').length,
  }

  if (n === 0) {
    return (
      <>
        <div className="label" style={{ marginBottom: 14 }}>Why losing trades exited</div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No losing trades in this run.</p>
      </>
    )
  }

  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Why losing trades exited</div>
      <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', background: 'var(--section-bg)' }}>
        <div style={{ background: 'var(--negative)', width: `${pct(byReason.time_stop, n) * 100}%` }} />
        <div style={{ background: 'var(--text-muted)', width: `${pct(byReason.opposite_signal, n) * 100}%` }} />
        <div style={{ background: 'var(--border)', width: `${pct(byReason.end_of_window, n) * 100}%` }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12, fontSize: 12 }}>
        <Legend color="var(--negative)" label="time-stop" count={byReason.time_stop} total={n} />
        <Legend color="var(--text-muted)" label="opposite signal" count={byReason.opposite_signal} total={n} />
        <Legend color="var(--border)" label="end-of-window" count={byReason.end_of_window} total={n} />
      </div>
      <p style={{ fontSize: 13, color: 'var(--text-subtle)', lineHeight: 1.65, marginTop: 12 }}>
        Time-stop dominance means the strategy runs out the clock without recognising the mistake; raise <code style={{ background: 'var(--section-bg)', padding: '1px 6px', borderRadius: 3 }}>max_holding_bars</code>. Opposite-signal dominance at short holding times means whipsaw; raise <code style={{ background: 'var(--section-bg)', padding: '1px 6px', borderRadius: 3 }}>divergence_lookback</code>.
      </p>
    </>
  )
}

function Legend({ color, label, count, total }: { color: string; label: string; count: number; total: number }) {
  const p = Math.round((count / total) * 100)
  return (
    <div>
      <span style={{ display: 'inline-block', width: 8, height: 8, background: color, borderRadius: 2, marginRight: 6 }} />
      <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{p}%</span>{' '}
      <span style={{ color: 'var(--text-subtle)' }}>{label} (n={count})</span>
    </div>
  )
}
