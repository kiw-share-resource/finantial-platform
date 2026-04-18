'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
} from '@dnd-kit/sortable'
import { SortableWidget } from '@/components/folio/dashboard/sortable-widget'
import { NetWorth } from '@/components/folio/dashboard/net-worth'
import { AssetBreakdown } from '@/components/folio/dashboard/asset-breakdown'
import { RecentTransactions } from '@/components/folio/dashboard/recent-transactions'
import { QuickActions } from '@/components/folio/dashboard/quick-actions'
import { AllocationDonut } from '@/components/folio/charts/allocation-donut'
import { PlatformTreemap } from '@/components/folio/charts/platform-treemap'
import { SavingsGauge } from '@/components/folio/charts/savings-gauge'
import { IncomeExpenseBar } from '@/components/folio/charts/income-expense-bar'
import { SpendingHeatmap } from '@/components/folio/charts/spending-heatmap'
import { HealthRadar } from '@/components/folio/charts/health-radar'
import { TxnExplorer, type ExplorerTransaction } from '@/components/folio/dashboard/txn-explorer'
import { TxnHeatmap } from '@/components/folio/dashboard/txn-heatmap'
import { PeriodSelector } from '@/components/folio/dashboard/period-selector'
import type { PeriodFilter } from '@/components/folio/dashboard/txn-filters'
import { WIDGET_DEFINITIONS } from '@/lib/widgets'
import type { WidgetConfig } from '@/types'

interface Account {
  id: string
  type: string
  balance: number
  currency: string
  subBalances: Record<string, number> | null
  platform?: { id: string; name: string; brandColor: string }
}

interface Holding {
  id: string
  assetType: string
  assetSymbol: string
  costBasis: number
  currency: string
  platformId: string
  platform?: { id: string; name: string; brandColor: string }
}

function buildDefaultConfigs(): WidgetConfig[] {
  return WIDGET_DEFINITIONS.map((def, i) => ({
    id: def.id,
    enabled: def.defaultEnabled,
    order: i,
  }))
}

function mergeConfigs(saved: WidgetConfig[]): WidgetConfig[] {
  const known = new Set(WIDGET_DEFINITIONS.map((d) => d.id))
  const savedById = new Map(saved.map((c) => [c.id, c]))
  const merged: WidgetConfig[] = []
  for (const c of saved) {
    if (known.has(c.id)) merged.push({ ...c, order: merged.length })
  }
  for (const def of WIDGET_DEFINITIONS) {
    if (!savedById.has(def.id)) {
      merged.push({ id: def.id, enabled: def.defaultEnabled, order: merged.length })
    }
  }
  return merged
}

const PALETTE = ['#7A9B76', '#C4A55A', '#8A7F76', '#C4786A', '#5A8A8A', '#9B6B8F']

function Placeholder({ note }: { note: string }) {
  return (
    <div style={{ padding: '28px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
      {note}
    </div>
  )
}

export default function DashboardPage() {
  const [widgetConfigs, setWidgetConfigs] = useState<WidgetConfig[]>(buildDefaultConfigs)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [holdings, setHoldings] = useState<Holding[]>([])
  const [transactions, setTransactions] = useState<ExplorerTransaction[]>([])
  const [loading, setLoading] = useState(true)
  const [usdToThb, setUsdToThb] = useState(35.0)
  // Dashboard-wide period filter. Shared by every period-aware widget below.
  const [period, setPeriod] = useState<PeriodFilter>('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  useEffect(() => {
    fetch('https://api.exchangerate-api.com/v4/latest/USD')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.rates?.THB) setUsdToThb(d.rates.THB) })
      .catch(() => {})
  }, [])

  useEffect(() => {
    async function fetchData() {
      try {
        const [accountsRes, holdingsRes, txnsRes, widgetsRes] = await Promise.all([
          fetch('/api/folio/accounts'),
          fetch('/api/folio/holdings'),
          fetch('/api/folio/transactions'),
          fetch('/api/folio/widgets'),
        ])

        if (widgetsRes.ok) {
          const saved = await widgetsRes.json()
          if (saved.widgets && saved.widgets.length > 0) setWidgetConfigs(mergeConfigs(saved.widgets))
        }
        if (accountsRes.ok) setAccounts(await accountsRes.json())
        if (holdingsRes.ok) setHoldings(await holdingsRes.json())
        if (txnsRes.ok) setTransactions(await txnsRes.json())
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [])

  const toThb = (amount: number, currency: string) =>
    currency === 'USD' ? amount * usdToThb : amount

  const totals = useMemo(() => {
    let cash = 0
    let credit = 0
    for (const acc of accounts) {
      if (acc.type === 'savings' || acc.type === 'cash') {
        cash += toThb(acc.balance, acc.currency)
        const sub = acc.subBalances ?? {}
        if (typeof sub.usd === 'number') cash += sub.usd * usdToThb
        if (typeof sub.fcd === 'number') cash += sub.fcd * usdToThb
      } else if (acc.type === 'credit_card' || acc.type === 'credit') {
        // Credit-card balance stored as negative when owed (transactions sum to
        // a negative). We track the magnitude of debt as a positive number so
        // the "Credit" bucket on the UI still reads positive.
        credit += Math.abs(toThb(acc.balance, acc.currency))
      }
    }

    let investments = 0
    let gold = 0
    for (const h of holdings) {
      const v = toThb(h.costBasis, h.currency)
      if (h.assetType === 'gold') gold += v
      else investments += v
    }

    return { cash, credit, investments, gold }
  }, [accounts, holdings, usdToThb])

  const netWorth = totals.cash + totals.investments + totals.gold - totals.credit

  const allocationData = useMemo(() => {
    const byType = new Map<string, number>()
    if (totals.cash > 0) byType.set('Cash', totals.cash)
    for (const h of holdings) {
      const key = h.assetType.charAt(0).toUpperCase() + h.assetType.slice(1)
      byType.set(key, (byType.get(key) ?? 0) + toThb(h.costBasis, h.currency))
    }
    return Array.from(byType.entries()).map(([name, value], i) => ({
      name, value, color: PALETTE[i % PALETTE.length],
    }))
  }, [holdings, totals.cash, usdToThb])

  const platformData = useMemo(() => {
    const byPlatform = new Map<string, { name: string; value: number; color?: string }>()
    for (const acc of accounts) {
      let v = toThb(acc.balance, acc.currency)
      const sub = acc.subBalances ?? {}
      if (typeof sub.usd === 'number') v += sub.usd * usdToThb
      if (typeof sub.fcd === 'number') v += sub.fcd * usdToThb
      const key = acc.platform?.id ?? acc.id
      const prev = byPlatform.get(key)
      byPlatform.set(key, {
        name: acc.platform?.name ?? 'Account',
        value: (prev?.value ?? 0) + v,
        color: acc.platform?.brandColor,
      })
    }
    for (const h of holdings) {
      const v = toThb(h.costBasis, h.currency)
      const key = h.platformId
      const prev = byPlatform.get(key)
      byPlatform.set(key, {
        name: prev?.name ?? h.platform?.name ?? 'Platform',
        value: (prev?.value ?? 0) + v,
        color: prev?.color ?? h.platform?.brandColor,
      })
    }
    return Array.from(byPlatform.values())
      .filter((x) => x.value > 0)
      .map((x, i) => ({ name: x.name, value: x.value, color: x.color || PALETTE[i % PALETTE.length] }))
  }, [accounts, holdings, usdToThb])

  const txnsThb = useMemo(
    () => transactions.map((t) => ({ ...t, amountThb: toThb(t.amount, t.currency) })),
    [transactions, usdToThb]
  )

  const incomeExpenseData = useMemo(() => {
    const now = new Date()
    const months: { key: string; label: string }[] = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString('en-US', { month: 'short' }) })
    }
    const buckets = new Map(months.map((m) => [m.key, { income: 0, expense: 0 }]))
    for (const t of txnsThb) {
      const d = new Date(t.date)
      const k = `${d.getFullYear()}-${d.getMonth()}`
      const b = buckets.get(k)
      if (!b) continue
      if (t.amountThb > 0) b.income += t.amountThb
      else b.expense += Math.abs(t.amountThb)
    }
    return months.map((m) => ({ month: m.label, income: buckets.get(m.key)!.income, expense: buckets.get(m.key)!.expense }))
  }, [txnsThb])

  const savingsData = useMemo(() => {
    const now = new Date()
    const key = `${now.getFullYear()}-${now.getMonth()}`
    let income = 0
    let expense = 0
    for (const t of txnsThb) {
      const d = new Date(t.date)
      if (`${d.getFullYear()}-${d.getMonth()}` !== key) continue
      if (t.amountThb > 0) income += t.amountThb
      else expense += Math.abs(t.amountThb)
    }
    const saved = Math.max(income - expense, 0)
    const rate = income > 0 ? Math.round((saved / income) * 100) : 0
    return { rate, saved, income }
  }, [txnsThb])

  const heatmapData = useMemo(() => {
    const map = new Map<string, number>()
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - 90)
    for (const t of txnsThb) {
      if (t.amountThb >= 0) continue
      const d = new Date(t.date)
      if (d < cutoff) continue
      const k = d.toISOString().slice(0, 10)
      map.set(k, (map.get(k) ?? 0) + Math.abs(t.amountThb))
    }
    return Array.from(map.entries()).map(([date, amount]) => ({ date, amount }))
  }, [txnsThb])

  const healthData = useMemo(() => {
    const assetTypes = new Set(holdings.map((h) => h.assetType))
    const diversification = Math.min(assetTypes.size * 25, 100)
    const liquidityDenom = totals.cash + totals.investments
    const liquidity = liquidityDenom > 0 ? Math.round((totals.cash / liquidityDenom) * 100) : 0
    const creditCapacity = totals.credit === 0 ? 100 : Math.max(0, 100 - Math.round((totals.credit / Math.max(totals.cash, 1)) * 100))
    const growth = totals.investments > 0 ? 70 : 20
    const savingsScore = savingsData.rate
    return [
      { axis: 'Diversification', value: diversification },
      { axis: 'Liquidity', value: liquidity },
      { axis: 'Credit', value: creditCapacity },
      { axis: 'Growth', value: growth },
      { axis: 'Savings', value: savingsScore },
    ]
  }, [holdings, totals, savingsData.rate])

  const defMap = useMemo(() => new Map(WIDGET_DEFINITIONS.map((d) => [d.id, d])), [])

  async function persistConfigs(next: WidgetConfig[]) {
    setWidgetConfigs(next)
    try {
      await fetch('/api/folio/widgets', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ widgets: next, preset: 'custom' }),
      })
    } catch { /* non-blocking */ }
  }

  function onHide(id: string) {
    const def = defMap.get(id)
    if (def?.alwaysOn) return
    persistConfigs(widgetConfigs.map((c) => (c.id === id ? { ...c, enabled: false } : c)))
  }

  function onResize(id: string) {
    const def = defMap.get(id)
    if (!def) return
    persistConfigs(widgetConfigs.map((c) => {
      if (c.id !== id) return c
      const current = c.size ?? def.size
      const nextSize = current === 'full' ? 'half' : 'full'
      return { ...c, size: nextSize }
    }))
  }

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const oldIndex = widgetConfigs.findIndex((c) => c.id === active.id)
    const newIndex = widgetConfigs.findIndex((c) => c.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    const next = arrayMove(widgetConfigs, oldIndex, newIndex).map((c, i) => ({ ...c, order: i }))
    persistConfigs(next)
  }

  // Map of widget id -> rendered children. The sort/enable logic outside
  // drives which ones actually show up and in what order.
  function renderChildren(id: string): React.ReactNode {
    switch (id) {
      case 'net-worth':
        return <NetWorth total={netWorth} monthlyChange={0} />
      case 'asset-breakdown':
        return (
          <AssetBreakdown
            cash={totals.cash}
            investments={totals.investments}
            creditCards={totals.credit}
            gold={totals.gold}
            total={Math.abs(totals.cash) + Math.abs(totals.investments) + Math.abs(totals.gold) + Math.abs(totals.credit)}
          />
        )
      case 'portfolio-area':
        return <Placeholder note="No history yet — portfolio value over time will appear here once snapshots are collected." />
      case 'allocation-donut':
        return allocationData.length > 0 ? <AllocationDonut data={allocationData} /> : <Placeholder note="No assets yet." />
      case 'platform-treemap':
        return platformData.length > 0 ? <PlatformTreemap data={platformData} /> : <Placeholder note="No platforms yet." />
      case 'composition-stacked':
        return <Placeholder note="No history yet — composition over time needs snapshot data." />
      case 'waterfall':
        return <Placeholder note="No history yet — waterfall needs month-over-month snapshots." />
      case 'health-radar':
        return <HealthRadar data={healthData} />
      case 'savings-gauge':
        return <SavingsGauge rate={savingsData.rate} saved={savingsData.saved} income={savingsData.income} />
      case 'income-expense-bar':
        return transactions.length > 0 ? <IncomeExpenseBar data={incomeExpenseData} /> : <Placeholder note="No transactions yet." />
      case 'spending-heatmap':
        return heatmapData.length > 0 ? <SpendingHeatmap data={heatmapData} /> : <Placeholder note="No spending in the last 90 days." />
      case 'risk-return-scatter':
        return <Placeholder note="No history yet — risk/return needs price history per asset." />
      case 'recent-transactions':
        return <RecentTransactions />
      case 'txn-explorer':
        return transactions.length > 0
          ? <TxnExplorer transactions={transactions} usdToThb={usdToThb} period={period} customFrom={customFrom} customTo={customTo} />
          : <Placeholder note="No transactions yet." />
      case 'txn-heatmap':
        return transactions.length > 0
          ? <TxnHeatmap transactions={transactions} usdToThb={usdToThb} period={period} customFrom={customFrom} customTo={customTo} />
          : <Placeholder note="No transactions yet." />
      case 'quick-actions':
        return <QuickActions />
      default:
        return null
    }
  }

  const visibleConfigs = widgetConfigs.filter((c) => {
    const def = defMap.get(c.id)
    if (!def) return false
    return c.enabled || def.alwaysOn
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: 18, fontWeight: 500, color: 'var(--text)', margin: 0 }}>Dashboard</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <PeriodSelector
            period={period}
            onPeriodChange={setPeriod}
            customFrom={customFrom}
            customTo={customTo}
            onCustomRangeChange={(f, t) => { setCustomFrom(f); setCustomTo(t) }}
          />
          <Link href="/settings" style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'underline' }}>
            Customize
          </Link>
        </div>
      </div>

      {loading ? (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading…</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={visibleConfigs.map((c) => c.id)} strategy={rectSortingStrategy}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
              {visibleConfigs.map((c) => {
                const def = defMap.get(c.id)
                if (!def) return null
                return (
                  <SortableWidget
                    key={c.id}
                    id={c.id}
                    title={def.name}
                    size={c.size ?? def.size}
                    alwaysOn={def.alwaysOn}
                    onHide={onHide}
                    onResize={onResize}
                  >
                    {renderChildren(c.id)}
                  </SortableWidget>
                )
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  )
}
