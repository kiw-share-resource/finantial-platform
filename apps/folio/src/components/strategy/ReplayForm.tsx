'use client'

import { useState } from 'react'

export interface ReplayFormProps {
  onLoad: (startIso: string, endIso: string) => void
  onLive: () => void
  live: boolean
}

export function ReplayForm({ onLoad, onLive, live }: ReplayFormProps) {
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-muted)' }}>
      <input
        type="datetime-local"
        value={start}
        onChange={(e) => setStart(e.target.value)}
        style={{
          padding: '3px 6px', borderRadius: 4,
          border: '1px solid var(--border)', background: 'var(--surface-2, #2a2a2a)',
          color: 'var(--text)', fontSize: 11,
        }}
      />
      <span>→</span>
      <input
        type="datetime-local"
        value={end}
        onChange={(e) => setEnd(e.target.value)}
        style={{
          padding: '3px 6px', borderRadius: 4,
          border: '1px solid var(--border)', background: 'var(--surface-2, #2a2a2a)',
          color: 'var(--text)', fontSize: 11,
        }}
      />
      <button
        data-testid="replay-load"
        onClick={() => { if (start && end) onLoad(start, end) }}
        style={{
          padding: '4px 10px', borderRadius: 4, fontSize: 11, fontWeight: 500,
          border: 'none', cursor: 'pointer',
          background: 'var(--accent, #26a69a)', color: '#fff',
        }}
      >
        Load
      </button>
      <button
        data-testid="replay-live"
        onClick={onLive}
        disabled={live}
        style={{
          padding: '4px 10px', borderRadius: 4, fontSize: 11, fontWeight: 500,
          border: 'none', cursor: live ? 'default' : 'pointer',
          background: live ? 'var(--surface-2, #2a2a2a)' : 'var(--positive)',
          color: live ? 'var(--text-muted)' : 'var(--bg)',
        }}
      >
        Live
      </button>
    </div>
  )
}
