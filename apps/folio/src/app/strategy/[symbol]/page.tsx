'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { FootprintChart, type FootprintMode } from '@/components/strategy/FootprintChart'
import { VolumeBarsChart } from '@/components/strategy/VolumeBarsChart'
import { CumulativeDeltaChart } from '@/components/strategy/CumulativeDeltaChart'
import type { FPCandle, WSMessage } from '@/components/strategy/types'

type Interval = '1m' | '5m' | '15m'
type ConnState = 'connecting' | 'open' | 'closed'

const WINDOW_SIZE = 500

export default function StrategySymbolPage() {
  const { symbol: rawSymbol } = useParams<{ symbol: string }>()
  const symbol = (rawSymbol ?? 'BTCUSDT').toUpperCase()

  const [interval, setInterval_] = useState<Interval>('1m')
  const [mode, setMode] = useState<FootprintMode>('bidAsk')
  const [candles, setCandles] = useState<FPCandle[]>([])
  const [conn, setConn] = useState<ConnState>('connecting')
  const [error, setError] = useState<string | null>(null)
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_STRATEGY_WS_URL ??
      `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/strategy`
    const url = `${base}/ws/candles/${symbol}?interval=${interval}`
    let cancelled = false
    setCandles([])
    setConn('connecting')
    setError(null)

    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => {
      if (cancelled) return
      setConn('open')
    }

    ws.onmessage = (ev) => {
      if (cancelled) return
      let msg: WSMessage
      try {
        msg = JSON.parse(ev.data)
      } catch {
        return
      }
      setCandles((prev) => applyMessage(prev, msg))
    }

    ws.onerror = () => {
      if (cancelled) return
      setError('websocket error')
    }

    ws.onclose = () => {
      if (cancelled) return
      setConn('closed')
    }

    return () => {
      cancelled = true
      ws.close()
      wsRef.current = null
    }
  }, [symbol, interval])

  const headerStatus = useMemo(() => {
    if (conn === 'connecting') return 'connecting…'
    if (conn === 'open') return 'live'
    return 'disconnected'
  }, [conn])

  return (
    <section style={{ maxWidth: 1200, margin: '0 auto', padding: '16px 0' }}>
      <Link
        href="/strategy"
        style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none' }}
      >
        ← strategy
      </Link>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          margin: '12px 0 16px',
        }}
      >
        <div>
          <h1 style={{ fontSize: 24, margin: 0 }}>{symbol}</h1>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 0' }}>
            footprint · {candles.length} candles · {headerStatus}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['bidAsk', 'volume'] as FootprintMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                style={{
                  border: 'none',
                  borderRadius: 4,
                  padding: '4px 10px',
                  cursor: 'pointer',
                  fontSize: 12,
                  background: mode === m ? 'var(--accent, #26a69a)' : 'var(--surface-2, #2a2a2a)',
                  color: mode === m ? '#fff' : 'var(--text-muted, #888)',
                }}
              >
                {m === 'bidAsk' ? 'Bid×Ask' : 'Volume'}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['1m', '5m', '15m'] as Interval[]).map((v) => (
              <button
                key={v}
                disabled={v !== '1m'}
                onClick={() => v === '1m' && setInterval_(v)}
                title={v === '1m' ? '' : 'coming in Phase 4b'}
                style={{
                  border: 'none',
                  borderRadius: 4,
                  padding: '4px 10px',
                  cursor: v === '1m' ? 'pointer' : 'not-allowed',
                  fontSize: 12,
                  background: interval === v ? 'var(--accent, #26a69a)' : 'var(--surface-2, #2a2a2a)',
                  color: interval === v ? '#fff' : 'var(--text-muted, #888)',
                  opacity: v === '1m' ? 1 : 0.5,
                }}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div
          style={{
            padding: '8px 12px',
            marginBottom: 12,
            background: '#3a1a1a',
            border: '1px solid #ef5350',
            borderRadius: 4,
            color: '#ef5350',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {candles.length === 0 && conn === 'connecting' ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted, #888)' }}>
          Loading…
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <FootprintChart candles={candles} height={480} mode={mode} groupId={`strategy-${symbol}`} />
          <VolumeBarsChart candles={candles} height={120} groupId={`strategy-${symbol}`} />
          <CumulativeDeltaChart candles={candles} height={140} groupId={`strategy-${symbol}`} />
        </div>
      )}
    </section>
  )
}

function applyMessage(prev: FPCandle[], msg: WSMessage): FPCandle[] {
  if (msg.type === 'snapshot') {
    return msg.candles.slice(-WINDOW_SIZE)
  }
  if (msg.type === 'forming') {
    const candle = msg.candle
    if (prev.length > 0 && !prev[prev.length - 1].is_closed) {
      const next = [...prev.slice(0, -1), candle]
      return next.slice(-WINDOW_SIZE)
    }
    return [...prev, candle].slice(-WINDOW_SIZE)
  }
  // "closed"
  const candle = msg.candle
  if (prev.length > 0 && !prev[prev.length - 1].is_closed) {
    const next = [...prev.slice(0, -1), candle]
    return next.slice(-WINDOW_SIZE)
  }
  return [...prev, candle].slice(-WINDOW_SIZE)
}
