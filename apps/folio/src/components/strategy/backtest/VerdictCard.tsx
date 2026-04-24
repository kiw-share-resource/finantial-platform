'use client'

import type { Verdict } from '@/lib/build-verdict'

export interface VerdictCardProps {
  verdict: Verdict
  onRerun?: () => void
  onExplain?: () => void
}

export function VerdictCard({ verdict, onRerun, onExplain }: VerdictCardProps) {
  const showRerun = verdict.paramDelta !== null

  return (
    <div
      className="card"
      style={{
        background: 'var(--warning-bg)',
        border: '1px solid var(--warning)',
        borderRadius: 12,
        padding: '20px 22px',
      }}
    >
      <div className="label" style={{ color: 'var(--warning)', marginBottom: 10 }}>
        Verdict · auto-derived
      </div>
      <div style={{ fontSize: 16, fontWeight: 400, lineHeight: 1.6, marginBottom: 12 }}>
        {verdict.headline}
      </div>
      <div style={{ fontSize: 13, color: 'var(--text-subtle)', lineHeight: 1.65, marginBottom: 16 }}>
        {verdict.suggestion}
      </div>
      {(showRerun || onExplain) && (
        <div style={{ display: 'flex', gap: 8 }}>
          {showRerun && (
            <button
              onClick={onRerun}
              className="pill"
              style={{ background: 'var(--text)', color: 'var(--bg)', border: '1px solid var(--text)', cursor: 'pointer' }}
            >
              Re-run with suggestion
            </button>
          )}
          {onExplain && (
            <button onClick={onExplain} className="pill" style={{ cursor: 'pointer' }}>
              Why this suggestion?
            </button>
          )}
        </div>
      )}
    </div>
  )
}
