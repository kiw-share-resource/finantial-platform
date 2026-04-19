'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { FootprintChart, type FootprintMode } from '@/components/strategy/FootprintChart'
import { VolumeProfileChart } from '@/components/strategy/VolumeProfileChart'
import { DeltaRow } from '@/components/strategy/DeltaRow'
import { CumulativeDeltaChart } from '@/components/strategy/CumulativeDeltaChart'
import { DeltaDivergenceChart } from '@/components/strategy/DeltaDivergenceChart'
import { SymbolPicker } from '@/components/strategy/SymbolPicker'
import { ReplayForm } from '@/components/strategy/ReplayForm'
import { computePriceRange } from '@/components/strategy/priceRange'
import { aggregateByInterval } from '@/components/strategy/aggregateInterval'
import type { FPCandle, WSMessage } from '@/components/strategy/types'

type Interval = '1m' | '5m' | '15m' | '30m'

const INTERVAL_MINUTES: Record<Interval, number> = {
  '1m': 1,
  '5m': 5,
  '15m': 15,
  '30m': 30,
}
type ConnState = 'connecting' | 'open' | 'closed'

const WINDOW_SIZE = 500
const PROFILE_WIDTH = 110
const FOOTPRINT_HEIGHT = 680
const VISIBLE_CANDLES = 15

export default function StrategySymbolPage() {
  const { symbol: rawSymbol } = useParams<{ symbol: string }>()
  const symbol = (rawSymbol ?? 'BTCUSDT').toUpperCase()
  const groupId = `strategy-${symbol}`

  const router = useRouter()
  interface SymbolConfig { symbol: string; bucket_size: string }
  const [symbolConfigs, setSymbolConfigs] = useState<SymbolConfig[] | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/strategy/api/symbols')
      .then((r) => (r.ok ? r.json() : []))
      .then((list: SymbolConfig[]) => {
        if (!cancelled) setSymbolConfigs(list)
      })
      .catch(() => {
        if (!cancelled) setSymbolConfigs([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const availableSymbols = symbolConfigs?.map((c) => c.symbol) ?? null
  const symbolNotSupported =
    availableSymbols !== null &&
    availableSymbols.length > 0 &&
    !availableSymbols.includes(symbol)
  const bucketSize = Number(
    symbolConfigs?.find((c) => c.symbol === symbol)?.bucket_size ?? 10,
  )

  const [interval, setInterval_] = useState<Interval>('1m')
  const [mode, setMode] = useState<FootprintMode>('count')
  const [candles, setCandles] = useState<FPCandle[]>([])
  const [conn, setConn] = useState<ConnState>('connecting')
  const [error, setError] = useState<string | null>(null)
  const [zoom, setZoom] = useState<{ start: number; end: number } | null>(null)
  const [replayRange, setReplayRange] = useState<{ start: string; end: string } | null>(null)
  const [replayCandles, setReplayCandles] = useState<FPCandle[] | null>(null)
  const inReplay = replayRange !== null
  const wsRef = useRef<WebSocket | null>(null)
  const zoomTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Debounced zoom handler: fires only after user stops dragging the slider
  // for ~200ms, avoiding one-setState-per-pixel while a drag is in flight.
  const handleZoomChange = useCallback((z: { start: number; end: number }) => {
    if (zoomTimeoutRef.current) clearTimeout(zoomTimeoutRef.current)
    zoomTimeoutRef.current = setTimeout(() => {
      setZoom(z)
    }, 200)
  }, [])

  const loadReplay = useCallback(async (startIso: string, endIso: string) => {
    setReplayRange({ start: startIso, end: endIso })
    const url = `/api/strategy/api/replay?symbol=${symbol}&start=${encodeURIComponent(startIso)}:00Z&end=${encodeURIComponent(endIso)}:00Z&interval=${interval}`
    const r = await fetch(url)
    if (!r.ok) { setReplayCandles([]); return }
    const data = (await r.json()) as FPCandle[]
    setReplayCandles(data)
  }, [symbol, interval])

  const goLive = useCallback(() => {
    setReplayRange(null)
    setReplayCandles(null)
  }, [])

  useEffect(() => {
    return () => {
      if (zoomTimeoutRef.current) clearTimeout(zoomTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    if (inReplay) return
    const base = process.env.NEXT_PUBLIC_STRATEGY_WS_URL ??
      `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/strategy`
    // Backend only emits 1m candles — larger intervals (5m/15m/30m) are
    // aggregated client-side from the 1m stream.
    const url = `${base}/ws/candles/${symbol}?interval=1m`
    let cancelled = false
    setCandles([])
    setConn('connecting')
    setError(null)

    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => { if (!cancelled) setConn('open') }
    ws.onmessage = (ev) => {
      if (cancelled) return
      let msg: WSMessage
      try { msg = JSON.parse(ev.data) } catch { return }
      setCandles((prev) => applyMessage(prev, msg))
    }
    ws.onerror = () => { if (!cancelled) setError('websocket error') }
    ws.onclose = () => { if (!cancelled) setConn('closed') }

    return () => {
      cancelled = true
      ws.close()
      wsRef.current = null
    }
  }, [symbol, inReplay])

  // Re-aggregate the 1m buffer into the selected interval.
  // In replay mode, use the fetched replay candles instead.
  const displayCandles: FPCandle[] = useMemo(
    () => (inReplay ? (replayCandles ?? []) : aggregateByInterval(candles, INTERVAL_MINUTES[interval], bucketSize)),
    [candles, interval, inReplay, replayCandles, bucketSize],
  )

  // yAxis range tracks the visible zoom window. When user drags the
  // slider, the debounced zoom state updates, and priceRange recomputes
  // from just the candles in that window — so scrolling through time
  // refits the yAxis to whatever prices traded in that slice.
  const priceRange = useMemo(() => {
    let slice: FPCandle[]
    if (zoom && displayCandles.length > 0) {
      const lo = Math.max(0, Math.floor((displayCandles.length * zoom.start) / 100))
      const hi = Math.min(displayCandles.length, Math.ceil((displayCandles.length * zoom.end) / 100))
      slice = displayCandles.slice(lo, hi)
    } else {
      slice = displayCandles.slice(-VISIBLE_CANDLES)
    }
    const raw = computePriceRange(
      slice.length > 0 ? slice : displayCandles.slice(-VISIBLE_CANDLES),
      { minPad: bucketSize },
    )
    return {
      priceMin: Math.floor(raw.priceMin / bucketSize) * bucketSize,
      priceMax: Math.ceil(raw.priceMax / bucketSize) * bucketSize,
    }
  }, [displayCandles, zoom, bucketSize])

  const headerStatus = useMemo(() => {
    if (inReplay && replayRange) {
      const fmt = (s: string) => s.slice(0, 16).replace('T', ' ')
      return `Replaying ${fmt(replayRange.start)} → ${fmt(replayRange.end)}`
    }
    if (conn === 'connecting') return 'connecting…'
    if (conn === 'open') return 'live'
    return 'disconnected'
  }, [conn, inReplay, replayRange])

  if (symbolNotSupported) {
    return (
      <section style={{ maxWidth: 720, margin: '60px auto', padding: '0 24px', textAlign: 'center' }}>
        <div
          style={{
            fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.12em',
            color: 'var(--text-muted)', marginBottom: 10,
          }}
        >
          Strategy · Order Flow
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 300, margin: 0 }}>
          Symbol <code>{symbol}</code> is not supported
        </h1>
        <p style={{ marginTop: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          This server runs with a fixed whitelist. Available symbols:{' '}
          {availableSymbols!.join(', ')}.
        </p>
        <Link
          href="/strategy"
          style={{
            display: 'inline-block', marginTop: 18, padding: '8px 16px',
            border: '1px solid var(--positive)', borderRadius: 4, fontSize: 13,
            color: 'var(--positive)', textDecoration: 'none',
          }}
        >
          ← Back to strategy
        </Link>
      </section>
    )
  }

  return (
    <section style={{ width: '100%', margin: '0 auto', padding: '16px 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Link href="/strategy" style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none' }}>
          ← strategy
        </Link>
        <Link
          href="/strategy/order-flow"
          style={{ fontSize: 12, color: '#8ab4f8', textDecoration: 'none' }}
        >
          📖 guide
        </Link>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '12px 0 16px' }}>
        <div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1 }}>
            Strategy · Order Flow
          </div>
          <h1 style={{ fontSize: 24, margin: '2px 0 0' }}>{symbol}</h1>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 0' }}>
            {displayCandles.length} {interval} candles · {headerStatus}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {availableSymbols && availableSymbols.length > 0 && (
            <SymbolPicker
              symbols={availableSymbols}
              current={symbol}
              onChange={(s) => router.push(`/strategy/${s}`)}
            />
          )}
          <div style={{ display: 'flex', gap: 6 }}>
            {(['bidAsk', 'volume', 'count'] as FootprintMode[]).map((m) => (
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
                {m === 'bidAsk' ? 'Bid×Ask' : m === 'count' ? 'Count' : 'Volume'}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['1m', '5m', '15m', '30m'] as Interval[]).map((v) => (
              <button
                key={v}
                onClick={() => setInterval_(v)}
                style={{
                  border: 'none',
                  borderRadius: 4,
                  padding: '4px 10px',
                  cursor: 'pointer',
                  fontSize: 12,
                  background: interval === v ? 'var(--accent, #26a69a)' : 'var(--surface-2, #2a2a2a)',
                  color: interval === v ? '#fff' : 'var(--text-muted, #888)',
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <ReplayForm onLoad={loadReplay} onLive={goLive} live={!inReplay} />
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
        // key forces a full remount of the chart tree whenever the interval
        // changes — switching 1m→5m swaps out every candle's shape, and
        // remounting avoids ECharts trying to diff-merge incompatible data
        // (which was triggering Cannot-read-getRawIndex crashes).
        <div key={interval} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {/* Footprint + volume profile + delta row, all inside one box so
              the delta under each candle stick reads as part of the same
              chart, not a separate widget. */}
          <div
            style={{
              border: '1px solid #2a2a2a',
              borderRadius: 4,
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', gap: 0 }}>
              <div style={{ flexShrink: 0, width: PROFILE_WIDTH, borderRight: '1px solid #2a2a2a' }}>
                <VolumeProfileChart
                  candles={displayCandles}
                  bucketSize={bucketSize}
                  priceMin={priceRange.priceMin}
                  priceMax={priceRange.priceMax}
                  width={PROFILE_WIDTH}
                  height={FOOTPRINT_HEIGHT}
                />
              </div>
              <div style={{ flexGrow: 1, minWidth: 0 }}>
                <FootprintChart
                  candles={displayCandles}
                  mode={mode}
                  bucketSize={bucketSize}
                  height={FOOTPRINT_HEIGHT}
                  priceMin={priceRange.priceMin}
                  priceMax={priceRange.priceMax}
                  groupId={groupId}
                  onZoomChange={handleZoomChange}
                />
              </div>
            </div>
            {/* Delta + total volume per candle, aligned to the footprint
                x-axis via shared groupId. Offset left by the profile width
                so labels sit directly under each candle column. */}
            <div
              style={{
                marginLeft: PROFILE_WIDTH,
                borderTop: '1px solid #2a2a2a',
                background: '#0f0f0f',
              }}
            >
              <DeltaRow candles={displayCandles} groupId={groupId} />
            </div>
          </div>
          <div
            style={{
              marginLeft: PROFILE_WIDTH,
              border: '1px solid #2a2a2a',
              borderRadius: 4,
              overflow: 'hidden',
            }}
          >
            <CumulativeDeltaChart candles={displayCandles} groupId={groupId} />
          </div>
          <div
            style={{
              marginLeft: PROFILE_WIDTH,
              border: '1px solid #2a2a2a',
              borderRadius: 4,
              overflow: 'hidden',
            }}
          >
            <DeltaDivergenceChart candles={displayCandles} groupId={groupId} />
          </div>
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
