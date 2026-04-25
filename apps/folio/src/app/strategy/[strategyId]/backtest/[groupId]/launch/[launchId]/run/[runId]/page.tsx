'use client'

import Link from 'next/link'
import { use, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'

import type { BacktestStatsValues } from '@/components/strategy/BacktestStats'
import type { BacktestTrade } from '@/components/strategy/BacktestTradeTable'
import type { EquityPoint } from '@/components/strategy/EquityChart'

import { BacktestWidgetGrid } from '@/components/strategy/backtest/BacktestWidgetGrid'
import { VerdictCard } from '@/components/strategy/backtest/VerdictCard'
import { StatsCard } from '@/components/strategy/backtest/StatsCard'
import { EquityCurveCard } from '@/components/strategy/backtest/EquityCurveCard'
import { EntryScatterCard } from '@/components/strategy/backtest/EntryScatterCard'
import { ExitReasonCard } from '@/components/strategy/backtest/ExitReasonCard'
import { SideBaselineCard } from '@/components/strategy/backtest/SideBaselineCard'
import { TradesTableCard } from '@/components/strategy/backtest/TradesTableCard'
import { buildVerdict } from '@/lib/build-verdict'
import type { VerdictParams } from '@/lib/build-verdict'

interface BacktestDetail {
  id: string
  symbol: string
  start: string
  end: string
  strategy: string
  status: string
  error_message: string | null
  starting_capital?: string
  final_equity: string | null
  sharpe: number | null
  max_drawdown_pct: number | null
  win_rate: number | null
  profit_factor: number | null
  trade_count: number | null
  baseline_return: string | null
  baseline_pnl: string | null
  params: Record<string, unknown> | null
  trades: BacktestTrade[]
  equity: EquityPoint[]
}

export default function BacktestDetailPage(props: { params: Promise<{ strategyId: string; groupId: string; launchId: string; runId: string }> }) {
  const { strategyId, groupId, launchId, runId } = use(props.params)
  const router = useRouter()
  const [run, setRun] = useState<BacktestDetail | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const r = await fetch(`/api/strategy/backtest/${runId}`)
        if (!r.ok) {
          if (!cancelled) setError(r.status === 401 ? 'Please sign in again.' : `Load failed (${r.status}).`)
          return
        }
        const body = (await r.json()) as BacktestDetail
        if (!cancelled) setRun(body)
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Load failed.')
      }
    })()
    return () => { cancelled = true }
  }, [runId])

  const stats: BacktestStatsValues | null = useMemo(() => {
    if (!run || run.status !== 'done' || run.final_equity === null) return null
    return {
      final_equity: run.final_equity,
      sharpe: run.sharpe ?? 0,
      max_drawdown_pct: run.max_drawdown_pct ?? 0,
      win_rate: run.win_rate ?? 0,
      profit_factor: run.profit_factor ?? 0,
      trade_count: run.trade_count ?? 0,
    }
  }, [run])

  const verdict = useMemo(() => {
    if (!run || run.status !== 'done' || run.final_equity === null) return null
    const p = (run.params as Partial<VerdictParams>) ?? null
    const mergedParams = {
      max_holding_bars: p?.max_holding_bars ?? 30,
      divergence_lookback: p?.divergence_lookback ?? 8,
      slope_n: p?.slope_n ?? 20,
    }
    return buildVerdict({
      starting_capital: run.starting_capital ?? '10000',
      final_equity: run.final_equity,
      trades: run.trades.map((t) => ({
        side: t.side as 'long' | 'short',
        pnl: t.pnl,
        entry_time: t.entry_time,
        exit_time: t.exit_time,
        exit_reason: t.exit_reason ?? null,
      })),
      params: mergedParams,
    })
  }, [run])

  function handleRerun() {
    if (!verdict?.paramDelta || !run) return
    const baseParams = (run.params as Record<string, number | string> | null) ?? {}
    const qs = new URLSearchParams({
      symbol: run.symbol,
      start: run.start,
      end: run.end,
      ...Object.fromEntries(Object.entries(baseParams).map(([k, v]) => [k, String(v)])),
      ...Object.fromEntries(Object.entries(verdict.paramDelta).map(([k, v]) => [k, String(v)])),
    })
    router.push(`/strategy/order-flow/backtest?${qs.toString()}`)
  }

  function renderChildren(id: string) {
    if (!run) return null
    switch (id) {
      case 'bt-verdict':
        return verdict
          ? <VerdictCard verdict={verdict} onRerun={handleRerun} />
          : <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Verdict unavailable for this run.</p>
      case 'bt-stats':
        return <StatsCard stats={stats} />
      case 'bt-equity':
        return <EquityCurveCard points={run.equity} />
      case 'bt-entry-scatter':
        return <EntryScatterCard trades={run.trades} />
      case 'bt-exit-reason':
        return <ExitReasonCard trades={run.trades.map((t) => ({ pnl: t.pnl, exit_reason: t.exit_reason ?? null }))} />
      case 'bt-side-baseline':
        return <SideBaselineCard
          trades={run.trades.map((t) => ({ side: t.side as 'long' | 'short', pnl: t.pnl }))}
          baselinePnl={run.baseline_pnl ? parseFloat(run.baseline_pnl) : null}
          baselineReturn={run.baseline_return ? parseFloat(run.baseline_return) : null}
        />
      case 'bt-trades':
        return <TradesTableCard trades={run.trades} />
      default:
        return null
    }
  }

  if (error) {
    return (
      <section style={{ maxWidth: 1100, margin: '0 auto', padding: '28px 24px' }}>
        <p style={{ color: 'var(--negative)' }}>{error}</p>
      </section>
    )
  }

  return (
    <section style={{ maxWidth: 1100, margin: '0 auto', padding: '28px 24px 48px', color: 'var(--text)' }}>
      <nav style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
        <Link href={`/strategy/${strategyId}/backtest/${groupId}/launch/${launchId}`} style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'none' }}>← launch</Link>
      </nav>
      <header style={{ padding: '20px 0 24px', borderBottom: '1px solid var(--border)', marginBottom: 24 }}>
        <div className="label">Strategy · Backtest · {runId.slice(0, 8)}</div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: '-0.02em', margin: '8px 0 0' }}>
          {run ? `${run.symbol} · ${run.start.slice(0, 16).replace('T', ' ')} → ${run.end.slice(0, 16).replace('T', ' ')}` : 'Loading…'}
        </h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--text-subtle)', margin: '10px 0 0' }}>
          Status: {run?.status ?? '—'} {run?.error_message ? `· ${run.error_message}` : ''}
        </p>
      </header>

      {run && <BacktestWidgetGrid renderChildren={renderChildren} />}
    </section>
  )
}
