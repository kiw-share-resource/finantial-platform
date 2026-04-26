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
import { FeatureInspectorPanel } from '@/components/strategy/FeatureInspectorPanel'
import type { FPCandle, FeatureSnapshot, StorageStatus, WSMessage } from '@/components/strategy/types'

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

function bucketDecimalsFor(n: number): number {
  if (n >= 10) return 0
  if (n >= 1) return 1
  if (n >= 0.01) return 2
  if (n >= 0.0001) return 4
  return 6
}

function formatCell(n: number): string {
  return '$' + n.toFixed(bucketDecimalsFor(n))
}

function formatHm(ms: number): string {
  const d = new Date(ms)
  const h = String(d.getUTCHours()).padStart(2, '0')
  const m = String(d.getUTCMinutes()).padStart(2, '0')
  return `${h}:${m}`
}

function formatDuration(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes}m`
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

const SELECT_CSS = `
  .of-select {
    appearance: none; -webkit-appearance: none;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 5px 28px 5px 10px;
    min-height: 28px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 500;
    background: var(--card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23888'/%3E%3C/svg%3E") no-repeat right 9px center;
    color: var(--text);
    outline: none;
    transition: border-color 0.12s;
  }
  .of-select:hover { border-color: var(--text-subtle); }
  .of-select:focus-visible { border-color: var(--positive); outline: 2px solid var(--positive); outline-offset: 1px; }
`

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
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    fetch('/api/strategy/api/storage-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: StorageStatus | null) => {
        if (!cancelled) setStorageStatus(data)
      })
      .catch(() => {
        if (!cancelled) setStorageStatus(null)
      })
    return () => { cancelled = true }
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
  const [features, setFeatures] = useState<FeatureSnapshot | null>(null)
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null)
  const inReplay = replayRange !== null
  const wsRef = useRef<WebSocket | null>(null)
  const zoomTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Debounced zoom: avoids one-setState-per-pixel while dragging.
  const handleZoomChange = useCallback((z: { start: number; end: number }) => {
    if (zoomTimeoutRef.current) clearTimeout(zoomTimeoutRef.current)
    zoomTimeoutRef.current = setTimeout(() => setZoom(z), 200)
  }, [])

  // Fetch replay data BEFORE switching inReplay to true so the live WS stays
  // connected during loading and we never enter a limbo state on fetch failure.
  const loadReplay = useCallback(async (startIso: string, endIso: string) => {
    // datetime-local gives local time; convert to UTC so the server window matches.
    const startUtc = new Date(startIso).toISOString()
    const endUtc = new Date(endIso).toISOString()
    const url = `/api/strategy/api/replay?symbol=${symbol}&start=${encodeURIComponent(startUtc)}&end=${encodeURIComponent(endUtc)}&interval=1m`
    const r = await fetch(url)
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const data = (await r.json()) as FPCandle[]
    setReplayRange({ start: startIso, end: endIso })
    setReplayCandles(data)
  }, [symbol])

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
    // Backend only emits 1m candles; larger intervals are aggregated client-side.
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
      if (msg.features) setFeatures(msg.features)
    }
    ws.onerror = () => { if (!cancelled) setError('websocket error') }
    ws.onclose = () => { if (!cancelled) setConn('closed') }

    return () => {
      cancelled = true
      ws.close()
      wsRef.current = null
    }
  }, [symbol, inReplay])

  const displayBucketSize = bucketSize * INTERVAL_MINUTES[interval]

  const displayCandles: FPCandle[] = useMemo(
    () => aggregateByInterval(inReplay ? (replayCandles ?? []) : candles, INTERVAL_MINUTES[interval], bucketSize),
    [candles, interval, inReplay, replayCandles, bucketSize],
  )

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
      { minPad: displayBucketSize },
    )
    return {
      priceMin: Math.floor(raw.priceMin / displayBucketSize) * displayBucketSize,
      priceMax: Math.ceil(raw.priceMax / displayBucketSize) * displayBucketSize,
    }
  }, [displayCandles, zoom, displayBucketSize])

  // Visible window — derived from the ECharts zoom slider so the "timeframe"
  // (start/end wall clock + duration) follows whatever the user is viewing.
  const visibleWindow = useMemo(() => {
    if (displayCandles.length === 0) return null
    const start = zoom?.start ?? (((displayCandles.length - Math.min(VISIBLE_CANDLES, displayCandles.length)) / displayCandles.length) * 100)
    const end = zoom?.end ?? 100
    const lo = Math.max(0, Math.floor((displayCandles.length * start) / 100))
    const hi = Math.min(displayCandles.length, Math.ceil((displayCandles.length * end) / 100))
    if (hi <= lo) return null
    const first = displayCandles[lo]
    const last = displayCandles[hi - 1]
    if (!first || !last) return null
    const startMs = Date.parse(first.open_time)
    // include the last candle's own duration so the window closes at close_time
    const endMs = Date.parse(last.open_time) + INTERVAL_MINUTES[interval] * 60_000
    const durMin = Math.max(1, Math.round((endMs - startMs) / 60_000))
    return { startMs, endMs, durMin, count: hi - lo }
  }, [displayCandles, zoom, interval])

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
        <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--text-muted)', marginBottom: 10 }}>
          Strategy · Order Flow
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 300, margin: 0, color: 'var(--text)' }}>
          Symbol <code>{symbol}</code> is not supported
        </h1>
        <p style={{ marginTop: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          This server runs with a fixed whitelist. Available symbols:{' '}
          {availableSymbols!.join(', ')}.
        </p>
        <Link
          href="/strategy"
          style={{ display: 'inline-block', marginTop: 18, padding: '8px 16px', border: '1px solid var(--positive)', borderRadius: 4, fontSize: 13, color: 'var(--positive)', textDecoration: 'none' }}
        >
          ← Back to strategy
        </Link>
      </section>
    )
  }

  return (
    <div style={{ display: 'flex', gap: 0, alignItems: 'stretch' }}>
      <section style={{ flex: 1, minWidth: 0, padding: '16px 24px 48px', color: 'var(--text)' }}>
      <style>{SELECT_CSS}</style>

      {/* Breadcrumb — Muji-style minimal nav */}
      <nav
        aria-label="Breadcrumb"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0' }}
      >
        <Link
          href="/strategy"
          style={{ fontSize: 12, lineHeight: 1.55, color: 'var(--text-muted)', textDecoration: 'none' }}
        >
          ← strategy
        </Link>
        <Link
          href="/strategy/order-flow"
          style={{ fontSize: 12, lineHeight: 1.55, color: 'var(--positive)', textDecoration: 'none' }}
        >
          guide →
        </Link>
      </nav>

      {/* Header — eyebrow + thin-weight title + muted status */}
      <header style={{ padding: '28px 0 24px', borderBottom: '1px solid var(--border)' }}>
        <div
          style={{
            fontSize: 10,
            textTransform: 'uppercase',
            letterSpacing: '0.12em',
            color: 'var(--text-muted)',
            fontWeight: 500,
            marginBottom: 10,
          }}
        >
          Strategy · Order Flow
        </div>
        <h1
          style={{
            fontSize: 32,
            fontWeight: 300,
            letterSpacing: '-0.02em',
            lineHeight: 1.2,
            margin: 0,
            color: 'var(--text)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {symbol}
        </h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--text-subtle)', margin: '10px 0 0', fontWeight: 400 }}>
          {displayCandles.length} {interval} candles · {headerStatus}
          {storageStatus && (
            <span style={{ marginLeft: 12 }}>
              <span style={{
                display: 'inline-block',
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: storageStatus.healthy ? 'var(--positive)' : 'var(--negative)',
                marginRight: 5,
                verticalAlign: 'middle',
              }} />
              <span style={{ color: storageStatus.healthy ? 'var(--positive)' : 'var(--negative)', fontSize: 11 }}>
                {storageStatus.backend === 'none' ? 'no storage' : storageStatus.healthy ? storageStatus.backend : 'storage error'}
              </span>
            </span>
          )}
        </p>
      </header>

      {/* Error banner */}
      {error && (
        <div
          style={{
            padding: '10px 14px',
            marginTop: 20,
            background: 'var(--warning-bg)',
            border: '1px solid var(--negative)',
            borderRadius: 4,
            color: 'var(--negative)',
            fontSize: 13,
            lineHeight: 1.55,
          }}
        >
          {error}
        </div>
      )}

      {/* Chart card — Muji: 6px radius, hairline border, no shadow */}
      <div
        style={{
          marginTop: 24,
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 6,
          overflow: 'hidden',
        }}
      >

        {/* Toolbar — generous padding, subtle section-bg, Muji spacing */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--section-bg)',
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          {availableSymbols && availableSymbols.length > 0 && (
            <SymbolPicker
              symbols={availableSymbols}
              current={symbol}
              onChange={(s) => router.push(`/strategy/${s}`)}
            />
          )}
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as FootprintMode)}
            className="of-select"
            aria-label="Display mode"
          >
            <option value="bidAsk">Bid×Ask</option>
            <option value="volume">Volume</option>
            <option value="count">Count</option>
          </select>
          <select
            value={interval}
            onChange={(e) => setInterval_(e.target.value as Interval)}
            className="of-select"
            aria-label="Candle interval"
          >
            <option value="1m">1m</option>
            <option value="5m">5m</option>
            <option value="15m">15m</option>
            <option value="30m">30m</option>
          </select>
          <ReplayForm onLoad={loadReplay} onLive={goLive} live={!inReplay} />
        </div>

        {/* Visible-window strip — the timeframe follows the chart's dataZoom slider */}
        <div
          style={{
            padding: '10px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            flexWrap: 'wrap',
            fontSize: 11,
            color: 'var(--text-muted)',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            background: 'var(--card)',
          }}
        >
          <span style={{ letterSpacing: '0.12em', textTransform: 'uppercase', fontFamily: 'Inter, sans-serif', fontWeight: 500 }}>
            Window
          </span>
          {visibleWindow ? (
            <>
              <span style={{ color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
                {formatHm(visibleWindow.startMs)} → {formatHm(visibleWindow.endMs)} UTC
              </span>
              <span style={{ color: 'var(--text-subtle)' }}>·</span>
              <span style={{ color: 'var(--text-subtle)' }}>{formatDuration(visibleWindow.durMin)}</span>
              <span style={{ color: 'var(--text-subtle)' }}>·</span>
              <span style={{ color: 'var(--text-subtle)' }}>{visibleWindow.count} × {interval}</span>
            </>
          ) : (
            <span style={{ color: 'var(--text-subtle)' }}>—</span>
          )}
        </div>

        {/* Cell-size calculation strip — per-interval price bucket math */}
        <div
          style={{
            padding: '10px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            flexWrap: 'wrap',
            fontSize: 11,
            color: 'var(--text-muted)',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            background: 'var(--card)',
          }}
        >
          <span style={{ letterSpacing: '0.12em', textTransform: 'uppercase', fontFamily: 'Inter, sans-serif', fontWeight: 500 }}>
            Cell size
          </span>
          <span style={{ color: 'var(--text-subtle)' }}>
            base={formatCell(bucketSize)} × interval_min
          </span>
          <span style={{ flex: 1, height: 1, background: 'var(--border)', minWidth: 20 }} />
          {(['1m', '5m', '15m', '30m'] as const).map((iv) => {
            const n = INTERVAL_MINUTES[iv]
            const cell = bucketSize * n
            const isActive = iv === interval
            return (
              <button
                key={iv}
                type="button"
                onClick={() => setInterval_(iv)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'baseline',
                  gap: 6,
                  padding: '4px 10px',
                  borderRadius: 4,
                  border: `1px solid ${isActive ? 'var(--positive)' : 'var(--border)'}`,
                  background: isActive ? 'color-mix(in srgb, var(--positive) 10%, var(--card))' : 'transparent',
                  color: isActive ? 'var(--text)' : 'var(--text-muted)',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: 11,
                }}
                aria-pressed={isActive}
                aria-label={`Switch to ${iv} interval, cell size ${formatCell(cell)}`}
              >
                <span style={{ fontWeight: 600, color: isActive ? 'var(--text)' : 'var(--text-subtle)' }}>{iv}</span>
                <span>= {bucketSize.toFixed(bucketDecimalsFor(bucketSize))} × {n}</span>
                <span style={{ color: isActive ? 'var(--positive)' : 'var(--text-muted)', fontWeight: 500 }}>
                  {formatCell(cell)}
                </span>
              </button>
            )
          })}
        </div>

        {/* Charts — key forces full remount on interval change to avoid ECharts diff crashes */}
        {candles.length === 0 && conn === 'connecting' && !inReplay ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
            Loading…
          </div>
        ) : (
          <div key={interval}>
            {/* Footprint + volume profile side by side */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
              {/* Vol Profile column */}
              <div style={{ flexShrink: 0, width: PROFILE_WIDTH, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
                <div style={{ padding: '8px 10px', fontSize: 10, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 500, background: 'var(--section-bg)' }}>Vol Profile</div>
                <VolumeProfileChart
                  candles={displayCandles}
                  bucketSize={displayBucketSize}
                  priceMin={priceRange.priceMin}
                  priceMax={priceRange.priceMax}
                  width={PROFILE_WIDTH}
                  height={FOOTPRINT_HEIGHT}
                />
              </div>
              {/* Footprint column */}
              <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <div style={{ padding: '8px 20px', fontSize: 10, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 500, background: 'var(--section-bg)' }}>Order Flow Footprint — Buy / Sell pressure per price level</div>
                <FootprintChart
                  candles={displayCandles}
                  mode={mode}
                  bucketSize={displayBucketSize}
                  height={FOOTPRINT_HEIGHT}
                  priceMin={priceRange.priceMin}
                  priceMax={priceRange.priceMax}
                  groupId={groupId}
                  onZoomChange={handleZoomChange}
                />
              </div>
            </div>
            {/* Delta totals aligned under footprint columns */}
            <div style={{ marginLeft: PROFILE_WIDTH, borderTop: '1px solid var(--border)', background: 'var(--bg)' }}>
              <div style={{ padding: '8px 20px', fontSize: 10, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 500, background: 'var(--section-bg)' }}>Delta per Candle — Signed buy/sell difference each bar</div>
              <DeltaRow candles={displayCandles} groupId={groupId} />
            </div>
            {/* Cumulative delta */}
            <div style={{ marginLeft: PROFILE_WIDTH, borderTop: '1px solid var(--border)' }}>
              <div style={{ padding: '8px 20px', fontSize: 10, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 500, background: 'var(--section-bg)' }}>Cumulative Delta — Net buy vs sell volume over time</div>
              <CumulativeDeltaChart candles={displayCandles} groupId={groupId} />
            </div>
            {/* Delta divergence */}
            <div style={{ marginLeft: PROFILE_WIDTH, borderTop: '1px solid var(--border)' }}>
              <div style={{ padding: '8px 20px', fontSize: 10, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 500, background: 'var(--section-bg)' }}>Price × Delta Divergence — Price trend vs delta direction mismatch</div>
              <DeltaDivergenceChart candles={displayCandles} groupId={groupId} />
            </div>
          </div>
        )}
      </div>
      </section>
      <FeatureInspectorPanel snapshot={features} replay={inReplay} />
    </div>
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
