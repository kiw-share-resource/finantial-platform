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
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canLoad = !loading && start && end && start < end

  async function handleLoad() {
    if (!canLoad) return
    setError(null)
    setLoading(true)
    try {
      await onLoad(start, end)
    } catch {
      setError('Failed to load replay data')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <style>{`
        .replay-input {
          padding: 5px 8px; border-radius: 6px; font-size: 11px; min-height: 28px;
          border: 1px solid var(--border);
          background: var(--card);
          color: var(--text);
          outline: none; transition: border-color 0.12s;
          color-scheme: dark;
        }
        .replay-input:focus { border-color: var(--positive); }
        .replay-btn {
          padding: 5px 12px; border-radius: 6px; font-size: 12px; font-weight: 500;
          min-height: 28px; min-width: 52px; border: none; cursor: pointer;
          transition: opacity 0.1s, background 0.1s;
        }
        .replay-btn:focus-visible { outline: 2px solid var(--positive); outline-offset: 1px; }
        .replay-btn-load {
          background: var(--positive); color: var(--bg);
        }
        .replay-btn-load:hover:not(:disabled) { opacity: 0.85; }
        .replay-btn-load:disabled { opacity: 0.35; cursor: not-allowed; }
        .replay-btn-live {
          background: var(--card); color: var(--text-muted);
          border: 1px solid var(--border);
        }
        .replay-btn-live:not(:disabled):hover { background: var(--section-bg); color: var(--text); }
        .replay-btn-live:disabled { cursor: default; }
        @keyframes pulse-dot { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }
        .live-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 5px; background: var(--positive); animation: pulse-dot 2s ease-in-out infinite; }
        .live-dot-off { background: var(--text-muted); animation: none; }
      `}</style>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="datetime-local"
            value={start}
            onChange={(e) => { setStart(e.target.value); setError(null) }}
            aria-label="Replay start time"
            disabled={loading}
            className="replay-input"
          />
          <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>→</span>
          <input
            type="datetime-local"
            value={end}
            onChange={(e) => { setEnd(e.target.value); setError(null) }}
            aria-label="Replay end time"
            disabled={loading}
            className="replay-input"
          />
          <button
            data-testid="replay-load"
            onClick={handleLoad}
            disabled={!canLoad}
            aria-label="Load replay"
            aria-busy={loading}
            className="replay-btn replay-btn-load"
          >
            {loading ? '…' : 'Load'}
          </button>
          <button
            data-testid="replay-live"
            onClick={onLive}
            disabled={live}
            aria-label="Switch to live"
            aria-pressed={live}
            className="replay-btn replay-btn-live"
          >
            <span className={`live-dot${live ? '' : ' live-dot-off'}`} aria-hidden="true" />
            Live
          </button>
        </div>
        {error && (
          <p role="alert" style={{ fontSize: 11, color: 'var(--negative)', margin: 0 }}>
            {error}
          </p>
        )}
        {!canLoad && start && end && start >= end && (
          <p role="alert" style={{ fontSize: 11, color: 'var(--negative)', margin: 0 }}>
            End must be after start
          </p>
        )}
      </div>
    </>
  )
}
