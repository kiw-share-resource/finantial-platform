'use client'

import dynamic from 'next/dynamic'
import { useTheme } from '@/shared/theme/theme-provider'
import { formatThb } from '@/lib/currency'

const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false })

interface Transaction {
  id: string
  date: string
  description: string
  amount: number
  category?: string | null
}

interface AccountChartsProps {
  transactions: Transaction[]
  accountType: string // savings | credit_card | cash
  balance: number
  initialBalance: number
  creditLimit?: number | null
}

function getColors(theme: string) {
  return theme === 'dark'
    ? {
        text: '#E8E2DA', muted: '#6B625A', border: '#2E2A25', bg: '#1C1A17',
        positive: '#8BAF86', negative: '#C4786A', warning: '#C4A55A',
        palette: ['#8BAF86', '#C4A55A', '#8A7F76', '#C4786A', '#6B9B9B', '#B07FA5', '#A09890', '#7A9B76', '#D4A898', '#C4B5A5'],
      }
    : {
        text: '#3D3531', muted: '#A09890', border: '#EDE8E3', bg: '#FAF8F5',
        positive: '#7A9B76', negative: '#C4786A', warning: '#C4A55A',
        palette: ['#7A9B76', '#C4A55A', '#8A7F76', '#C4786A', '#5A8A8A', '#9B6B8F', '#A09890', '#6B8B6B', '#C4A080', '#B5A595'],
      }
}

// ── Spending by Category (Donut) ──
function CategoryDonut({ transactions, theme }: { transactions: Transaction[]; theme: string }) {
  const c = getColors(theme)
  const categories: Record<string, number> = {}
  for (const txn of transactions) {
    if (txn.amount >= 0) continue
    const cat = txn.category || 'Uncategorized'
    categories[cat] = (categories[cat] ?? 0) + Math.abs(txn.amount)
  }

  const data = Object.entries(categories)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))

  if (data.length === 0) return null

  return (
    <div className="card" style={{ padding: 16 }}>
      <p className="label" style={{ marginBottom: 8 }}>Spending by Category</p>
      <ReactECharts
        style={{ height: 220 }}
        option={{
          tooltip: {
            trigger: 'item',
            backgroundColor: c.text, borderWidth: 0,
            textStyle: { color: c.bg, fontSize: 11 },
            formatter: (p: any) => `${p.name}: ${formatThb(p.value)} (${p.percent}%)`,
          },
          series: [{
            type: 'pie',
            radius: ['45%', '70%'],
            center: ['40%', '50%'],
            data,
            color: c.palette,
            label: { show: false },
            emphasis: { label: { show: true, fontSize: 12, color: c.text } },
          }],
          legend: {
            orient: 'vertical', right: 10, top: 'center',
            textStyle: { color: c.muted, fontSize: 10 },
            itemWidth: 8, itemHeight: 8, itemGap: 6,
          },
        }}
      />
    </div>
  )
}

// ── Daily Balance Trend (Area) ──
function BalanceTrend({ transactions, initialBalance, theme }: { transactions: Transaction[]; initialBalance: number; theme: string }) {
  const c = getColors(theme)

  // Build daily balance from oldest to newest
  const sorted = [...transactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
  if (sorted.length === 0) return null

  let running = initialBalance
  const points: { date: string; balance: number }[] = []
  const seen = new Set<string>()

  for (const txn of sorted) {
    const day = txn.date.split('T')[0]
    running += txn.amount
    if (!seen.has(day)) seen.add(day)
    // Update last point for this day
    const existing = points.find((p) => p.date === day)
    if (existing) existing.balance = running
    else points.push({ date: day, balance: running })
  }

  return (
    <div className="card" style={{ padding: 16 }}>
      <p className="label" style={{ marginBottom: 8 }}>Balance Trend</p>
      <ReactECharts
        style={{ height: 200 }}
        option={{
          tooltip: {
            trigger: 'axis',
            backgroundColor: c.text, borderWidth: 0,
            textStyle: { color: c.bg, fontSize: 11 },
            formatter: (p: any) => `${p[0].axisValue}<br/>${formatThb(p[0].value)}`,
          },
          grid: { left: 60, right: 16, top: 16, bottom: 28 },
          xAxis: {
            type: 'category',
            data: points.map((p) => {
              const d = new Date(p.date)
              return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
            }),
            axisLine: { lineStyle: { color: c.border } },
            axisLabel: { color: c.muted, fontSize: 9 },
          },
          yAxis: {
            type: 'value',
            axisLine: { show: false },
            axisLabel: { color: c.muted, fontSize: 9, formatter: (v: number) => `฿${(v / 1000).toFixed(0)}K` },
            splitLine: { lineStyle: { color: c.border } },
          },
          series: [{
            type: 'line',
            data: points.map((p) => p.balance),
            smooth: true,
            showSymbol: false,
            lineStyle: { color: c.positive, width: 2 },
            areaStyle: {
              color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [
                { offset: 0, color: c.positive + '30' },
                { offset: 1, color: c.positive + '05' },
              ]},
            },
          }],
        }}
      />
    </div>
  )
}

// ── Income vs Expense Bar (ECharts version) ──
function IncomeExpenseBar({ transactions, theme }: { transactions: Transaction[]; theme: string }) {
  const c = getColors(theme)

  const monthly: Record<string, { income: number; expense: number }> = {}
  for (const txn of transactions) {
    const month = new Date(txn.date).toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
    if (!monthly[month]) monthly[month] = { income: 0, expense: 0 }
    if (txn.amount > 0) monthly[month].income += txn.amount
    else monthly[month].expense += Math.abs(txn.amount)
  }

  const months = Object.keys(monthly)
  if (months.length === 0) return null

  return (
    <div className="card" style={{ padding: 16 }}>
      <p className="label" style={{ marginBottom: 8 }}>Income vs Expense</p>
      <ReactECharts
        style={{ height: 200 }}
        option={{
          tooltip: {
            trigger: 'axis',
            backgroundColor: c.text, borderWidth: 0,
            textStyle: { color: c.bg, fontSize: 11 },
          },
          grid: { left: 60, right: 16, top: 16, bottom: 28 },
          xAxis: {
            type: 'category',
            data: months,
            axisLine: { lineStyle: { color: c.border } },
            axisLabel: { color: c.muted, fontSize: 9 },
          },
          yAxis: {
            type: 'value',
            axisLine: { show: false },
            axisLabel: { color: c.muted, fontSize: 9, formatter: (v: number) => `฿${(v / 1000).toFixed(0)}K` },
            splitLine: { lineStyle: { color: c.border } },
          },
          series: [
            {
              name: 'Income', type: 'bar', barGap: '10%',
              data: months.map((m) => monthly[m].income),
              itemStyle: { color: c.positive, borderRadius: [3, 3, 0, 0] },
            },
            {
              name: 'Expense', type: 'bar',
              data: months.map((m) => monthly[m].expense),
              itemStyle: { color: c.negative, borderRadius: [3, 3, 0, 0] },
            },
          ],
          legend: {
            bottom: 0,
            textStyle: { color: c.muted, fontSize: 10 },
            itemWidth: 8, itemHeight: 8,
          },
        }}
      />
    </div>
  )
}

// ── Top Spending (Horizontal Bar) ──
function TopSpending({ transactions, theme }: { transactions: Transaction[]; theme: string }) {
  const c = getColors(theme)

  const spending: Record<string, number> = {}
  for (const txn of transactions) {
    if (txn.amount >= 0) continue
    const key = txn.description.slice(0, 30)
    spending[key] = (spending[key] ?? 0) + Math.abs(txn.amount)
  }

  const sorted = Object.entries(spending).sort((a, b) => b[1] - a[1]).slice(0, 8)
  if (sorted.length === 0) return null

  return (
    <div className="card" style={{ padding: 16 }}>
      <p className="label" style={{ marginBottom: 8 }}>Top Spending</p>
      <ReactECharts
        style={{ height: Math.max(160, sorted.length * 28) }}
        option={{
          tooltip: {
            trigger: 'axis', axisPointer: { type: 'shadow' },
            backgroundColor: c.text, borderWidth: 0,
            textStyle: { color: c.bg, fontSize: 11 },
            formatter: (p: any) => `${p[0].name}: ${formatThb(p[0].value)}`,
          },
          grid: { left: 120, right: 40, top: 8, bottom: 8 },
          xAxis: {
            type: 'value',
            axisLine: { show: false },
            axisLabel: { color: c.muted, fontSize: 9, formatter: (v: number) => `฿${(v / 1000).toFixed(0)}K` },
            splitLine: { lineStyle: { color: c.border } },
          },
          yAxis: {
            type: 'category',
            data: sorted.map(([name]) => name).reverse(),
            axisLine: { show: false },
            axisLabel: { color: c.muted, fontSize: 10, width: 110, overflow: 'truncate' },
            axisTick: { show: false },
          },
          series: [{
            type: 'bar',
            data: sorted.map(([, val]) => val).reverse(),
            itemStyle: { color: c.negative, borderRadius: [0, 3, 3, 0] },
            barWidth: 14,
          }],
        }}
      />
    </div>
  )
}

// ── Credit Card: Spending Timeline ──
function CreditSpendingTimeline({ transactions, creditLimit, theme }: { transactions: Transaction[]; creditLimit: number; theme: string }) {
  const c = getColors(theme)

  const sorted = [...transactions].filter((t) => t.amount < 0).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
  if (sorted.length === 0) return null

  let running = 0
  const points: { date: string; spent: number }[] = []
  for (const txn of sorted) {
    running += Math.abs(txn.amount)
    const day = txn.date.split('T')[0]
    const existing = points.find((p) => p.date === day)
    if (existing) existing.spent = running
    else points.push({ date: day, spent: running })
  }

  return (
    <div className="card" style={{ padding: 16 }}>
      <p className="label" style={{ marginBottom: 8 }}>Spending vs Limit</p>
      <ReactECharts
        style={{ height: 200 }}
        option={{
          tooltip: {
            trigger: 'axis',
            backgroundColor: c.text, borderWidth: 0,
            textStyle: { color: c.bg, fontSize: 11 },
          },
          grid: { left: 60, right: 16, top: 16, bottom: 28 },
          xAxis: {
            type: 'category',
            data: points.map((p) => new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })),
            axisLine: { lineStyle: { color: c.border } },
            axisLabel: { color: c.muted, fontSize: 9 },
          },
          yAxis: {
            type: 'value',
            max: creditLimit * 1.1,
            axisLine: { show: false },
            axisLabel: { color: c.muted, fontSize: 9, formatter: (v: number) => `฿${(v / 1000).toFixed(0)}K` },
            splitLine: { lineStyle: { color: c.border } },
          },
          series: [
            {
              type: 'line', data: points.map((p) => p.spent),
              smooth: true, showSymbol: false,
              lineStyle: { color: c.negative, width: 2 },
              areaStyle: { color: c.negative + '20' },
            },
            {
              type: 'line', data: points.map(() => creditLimit),
              lineStyle: { color: c.warning, width: 1, type: 'dashed' },
              showSymbol: false, silent: true,
            },
          ],
        }}
      />
    </div>
  )
}

// ── Main Export ──
export function AccountCharts({ transactions, accountType, balance, initialBalance, creditLimit }: AccountChartsProps) {
  const { resolvedTheme } = useTheme()

  if (transactions.length === 0) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
      {/* All account types get balance trend */}
      <BalanceTrend transactions={transactions} initialBalance={initialBalance} theme={resolvedTheme} />

      {/* Savings: income vs expense + category donut + top spending */}
      {accountType === 'savings' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <IncomeExpenseBar transactions={transactions} theme={resolvedTheme} />
            <CategoryDonut transactions={transactions} theme={resolvedTheme} />
          </div>
          <TopSpending transactions={transactions} theme={resolvedTheme} />
        </>
      )}

      {/* Credit card: category donut + spending vs limit + top spending */}
      {accountType === 'credit_card' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <CategoryDonut transactions={transactions} theme={resolvedTheme} />
            {creditLimit && <CreditSpendingTimeline transactions={transactions} creditLimit={creditLimit} theme={resolvedTheme} />}
          </div>
          <TopSpending transactions={transactions} theme={resolvedTheme} />
        </>
      )}

      {/* Investment/cash: income vs expense + category */}
      {accountType === 'cash' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <IncomeExpenseBar transactions={transactions} theme={resolvedTheme} />
          <CategoryDonut transactions={transactions} theme={resolvedTheme} />
        </div>
      )}
    </div>
  )
}
