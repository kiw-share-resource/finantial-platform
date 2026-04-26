'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { formatThb } from '@/lib/currency'
import { DropZone } from '@/components/folio/upload/drop-zone'
import { ModelSelector } from '@/components/folio/upload/model-selector'
import { ScanProgress } from '@/components/folio/upload/scan-progress'
import { ReviewTransactions } from '@/components/folio/upload/review-transactions'
import { ReviewHoldings } from '@/components/folio/upload/review-holdings'
import { AccountCharts } from '@/components/folio/accounts/account-charts'
import { DimeAccountDetail } from '@/components/folio/accounts/dime-account-detail'
import { TransactionEditForm } from '@/components/folio/accounts/transaction-edit-form'

interface Platform {
  id: string
  name: string
  type: string
  brandColor: string
}

interface Transaction {
  id: string
  date: string
  description: string
  amount: number
  category?: string | null
  foreignCurrency?: string | null
  foreignAmount?: number | null
  fxRate?: number | null
  fxFee?: number | null
  source: string
  createdAt: string
}

interface Account {
  id: string
  name: string
  balance: number
  type: string
  currency: string
  lastUpdated: string | null
  accountNumber: string | null
  initialBalance: number | null
  subBalances: Record<string, number> | null
  creditLimit: number | null
  dueDate: string | null
  minPayment: number | null
  initialSetupAt: string | null
  createdAt: string
  platform: Platform
  transactions: Transaction[]
}

type Filter = 'all' | 'in' | 'out'
type Tab = 'overview' | 'activity' | 'audit' | 'upload'

interface ActivityLog {
  id: string
  action: string
  description: string
  metadata: Record<string, unknown> | null
  createdAt: string
}

// ── Helpers ──────────────────────────────────────────────

function groupByDate(transactions: Transaction[]): Record<string, Transaction[]> {
  const groups: Record<string, Transaction[]> = {}
  for (const txn of transactions) {
    const date = new Date(txn.date).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    })
    if (!groups[date]) groups[date] = []
    groups[date].push(txn)
  }
  return groups
}

function groupByMonth(transactions: Transaction[]): Record<string, { income: number; expense: number }> {
  const months: Record<string, { income: number; expense: number }> = {}
  for (const txn of transactions) {
    const month = new Date(txn.date).toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
    if (!months[month]) months[month] = { income: 0, expense: 0 }
    if (txn.amount > 0) months[month].income += txn.amount
    else months[month].expense += Math.abs(txn.amount)
  }
  return months
}

function buildCalendarData(transactions: Transaction[]) {
  const daily: Record<string, { total: number; txns: Transaction[] }> = {}
  for (const txn of transactions) {
    const key = new Date(txn.date).toISOString().split('T')[0]
    if (!daily[key]) daily[key] = { total: 0, txns: [] }
    if (txn.amount < 0) daily[key].total += Math.abs(txn.amount)
    daily[key].txns.push(txn)
  }
  return daily
}

function getCalendarWeeks(year: number, month: number) {
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const weeks: (Date | null)[][] = []
  let week: (Date | null)[] = []

  // Pad start
  const startDow = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1 // Mon=0
  for (let i = 0; i < startDow; i++) week.push(null)

  for (let d = 1; d <= lastDay.getDate(); d++) {
    week.push(new Date(year, month, d))
    if (week.length === 7) { weeks.push(week); week = [] }
  }
  if (week.length > 0) {
    while (week.length < 7) week.push(null)
    weeks.push(week)
  }
  return weeks
}

const HEAT_COLORS = ['var(--section-bg)', '#EDE0D4', '#D4A898', '#C4786A', '#8B4438']

function getHeatColor(amount: number, max: number): string {
  if (amount === 0) return HEAT_COLORS[0]
  const ratio = amount / max
  if (ratio < 0.25) return HEAT_COLORS[1]
  if (ratio < 0.5) return HEAT_COLORS[2]
  if (ratio < 0.75) return HEAT_COLORS[3]
  return HEAT_COLORS[4]
}

function SpendingCalendar({ transactions, onDayClick }: { transactions: Transaction[]; onDayClick: (date: string, txns: Transaction[]) => void }) {
  const daily = buildCalendarData(transactions)
  const maxSpend = Math.max(...Object.values(daily).map((d) => d.total), 1)

  // Determine which month to show (latest transaction or current)
  const latestDate = transactions.length > 0
    ? new Date(transactions[0].date)
    : new Date()
  const [viewYear, setViewYear] = useState(latestDate.getFullYear())
  const [viewMonth, setViewMonth] = useState(latestDate.getMonth())

  const weeks = getCalendarWeeks(viewYear, viewMonth)
  const monthLabel = new Date(viewYear, viewMonth).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  function prevMonth() {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(viewYear - 1) }
    else setViewMonth(viewMonth - 1)
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(viewYear + 1) }
    else setViewMonth(viewMonth + 1)
  }

  return (
    <div>
      {/* Month nav */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <button onClick={prevMonth} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 14 }}>‹</button>
        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{monthLabel}</span>
        <button onClick={nextMonth} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 14 }}>›</button>
      </div>

      {/* Day headers */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 3, marginBottom: 3 }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div key={d} style={{ fontSize: 9, color: 'var(--text-muted)', textAlign: 'center', padding: 2 }}>{d}</div>
        ))}
      </div>

      {/* Calendar grid */}
      {weeks.map((week, wi) => (
        <div key={wi} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 3, marginBottom: 3 }}>
          {week.map((day, di) => {
            if (!day) return <div key={di} />
            const key = day.toISOString().split('T')[0]
            const data = daily[key]
            const spend = data?.total ?? 0
            const color = getHeatColor(spend, maxSpend)
            const isToday = key === new Date().toISOString().split('T')[0]

            return (
              <button
                key={di}
                onClick={() => data && onDayClick(key, data.txns)}
                style={{
                  aspectRatio: '1',
                  borderRadius: 4,
                  background: color,
                  border: isToday ? '1.5px solid var(--text)' : 'none',
                  cursor: data ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 9,
                  color: spend > maxSpend * 0.5 ? '#FAF8F5' : 'var(--text-muted)',
                  fontWeight: isToday ? 600 : 400,
                }}
                title={spend > 0 ? `${formatThb(spend)} spent` : ''}
              >
                {day.getDate()}
              </button>
            )
          })}
        </div>
      ))}

      {/* Legend */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 3, justifyContent: 'center', marginTop: 8 }}>
        <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>Less</span>
        {HEAT_COLORS.map((c, i) => (
          <div key={i} style={{ width: 10, height: 10, borderRadius: 2, background: c, border: i === 0 ? '1px solid var(--border)' : 'none' }} />
        ))}
        <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>More</span>
      </div>
    </div>
  )
}

// ── Main Component ───────────────────────────────────────

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [account, setAccount] = useState<Account | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('overview')
  const [filter, setFilter] = useState<Filter>('all')
  const [selectedDay, setSelectedDay] = useState<{ date: string; txns: Transaction[] } | null>(null)
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([])
  const [activityLoading, setActivityLoading] = useState(false)
  const [taggingTxnId, setTaggingTxnId] = useState<string | null>(null)
  const [editingTxnId, setEditingTxnId] = useState<string | null>(null)

  const TAG_OPTIONS = ['Food', 'Transport', 'Shopping', 'Bills', 'Transfer', 'Salary', 'Entertainment', 'Health', 'Education', 'Other']

  async function handleTag(txnId: string, category: string | null) {
    await fetch(`/api/transactions/${txnId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category }),
    })
    setTaggingTxnId(null)
    loadAccount()
  }

  async function handleSaveTxn(txnId: string, patch: { date: string; description: string; amount: number; category: string | null }): Promise<string | null> {
    const res = await fetch(`/api/transactions/${txnId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      return data.error || `Failed (${res.status})`
    }
    setEditingTxnId(null)
    loadAccount()
    return null
  }

  async function handleDeleteTxn(txnId: string) {
    if (!confirm('Delete this transaction?')) return
    await fetch(`/api/transactions/${txnId}`, { method: 'DELETE' })
    loadAccount()
  }

  // Upload state
  const [uploadStep, setUploadStep] = useState<'idle' | 'preview' | 'scanning' | 'review'>('idle')
  const [selectedModel, setSelectedModel] = useState('gemini')
  const [scanResult, setScanResult] = useState<any>(null)
  const [uploadFiles, setUploadFiles] = useState<File[]>([])
  const [scanError, setScanError] = useState('')

  const models = [
    { id: 'gemini', name: 'Gemini' },
    { id: 'minimax', name: 'Minimax' },
    { id: 'ollama', name: 'Ollama' },
  ]

  function loadAccount() {
    if (!id) return
    fetch(`/api/accounts/${id}`)
      .then((r) => r.json())
      .then((data) => { if (data?.id) setAccount(data) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadAccount() }, [id])

  // Load activity logs when audit tab is selected
  useEffect(() => {
    if (tab === 'audit' && id) {
      setActivityLoading(true)
      fetch(`/api/activity?accountId=${id}`)
        .then((r) => r.json())
        .then((data) => { if (Array.isArray(data)) setActivityLogs(data) })
        .catch(() => {})
        .finally(() => setActivityLoading(false))
    }
  }, [tab, id])

  // Computed stats
  const stats = useMemo(() => {
    if (!account) return null
    const txns = account.transactions
    const totalIncome = txns.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)
    const totalExpense = txns.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0)
    const txnCount = txns.length
    const avgTransaction = txnCount > 0 ? (totalIncome + totalExpense) / txnCount : 0
    const largestIncome = txns.filter((t) => t.amount > 0).sort((a, b) => b.amount - a.amount)[0]
    const largestExpense = txns.filter((t) => t.amount < 0).sort((a, b) => a.amount - b.amount)[0]
    const monthlyData = groupByMonth(txns)
    const months = Object.entries(monthlyData)

    return { totalIncome, totalExpense, txnCount, avgTransaction, largestIncome, largestExpense, months, monthlyData }
  }, [account])

  // Upload handlers
  function handleUploadFiles(files: File[]) {
    setUploadFiles(files)
    setScanError('')
    setUploadStep('preview')
  }

  async function handleStartScan() {
    if (!account || uploadFiles.length === 0) return
    setUploadStep('scanning')

    const formData = new FormData()
    uploadFiles.forEach((f) => formData.append('files', f))
    formData.append('model', selectedModel)
    formData.append('platformId', account.platform.id)
    formData.append('accountId', account.id)

    try {
      const res = await fetch('/api/folio/scan', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok) {
        setScanError(data.error || `Scan failed (${res.status})`)
        setUploadStep('preview')
        return
      }

      const hasTransactions = data.results && data.results.length > 0
      const hasHoldings = data.holdings && data.holdings.length > 0
      const hasCash = data.cashBalances && data.cashBalances.length > 0

      if (!hasTransactions && !hasHoldings && !hasCash) {
        setScanError('No transactions or holdings found. Try a different file or AI model.')
        setUploadStep('preview')
        return
      }

      setScanResult(data)
      setUploadStep('review')
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Network error')
      setUploadStep('preview')
    }
  }

  const [filePreviews, setFilePreviews] = useState<string[]>([])

  // Generate previews when files change
  useEffect(() => {
    if (uploadFiles.length === 0) { setFilePreviews([]); return }
    const urls: string[] = []
    for (const file of uploadFiles) {
      if (file.type.startsWith('image/')) {
        urls.push(URL.createObjectURL(file))
      } else {
        urls.push('') // PDF — no preview image
      }
    }
    setFilePreviews(urls)
    return () => urls.forEach((u) => { if (u) URL.revokeObjectURL(u) })
  }, [uploadFiles])

  async function handleConfirmHoldings(holdings: any[], cash: any[]) {
    if (!account) return
    await fetch('/api/folio/holdings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platformId: account.platform.id,
        holdings,
        cashBalances: cash,
      }),
    })
    setUploadStep('idle')
    setScanResult(null)
    setUploadFiles([])
    setTab('overview')
    loadAccount()
  }

  async function handleConfirmTransactions(transactions: any[]) {
    if (!account) return
    await fetch('/api/folio/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: account.id, transactions, metadata: scanResult?.metadata }),
    })
    setUploadStep('idle')
    setScanResult(null)
    setUploadFiles([])
    setTab('activity')
    loadAccount()
  }

  if (loading) {
    return <div style={{ paddingTop: 40, textAlign: 'center' }}><p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Loading...</p></div>
  }

  if (!account) {
    return (
      <div style={{ paddingTop: 40, textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Account not found.</p>
        <Link href="/accounts" style={{ fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none' }}>← Accounts</Link>
      </div>
    )
  }

  const isCreditCard = account.type === 'credit_card'
  const utilization = isCreditCard && account.creditLimit ? Math.round((Math.abs(account.balance) / account.creditLimit) * 100) : null
  const filteredTransactions = account.transactions.filter((txn) => {
    if (filter === 'in') return txn.amount > 0
    if (filter === 'out') return txn.amount < 0
    return true
  })
  const grouped = groupByDate(filteredTransactions)

  return (
    <div style={{ maxWidth: 700, margin: '0 auto' }}>
      {/* Back link */}
      <Link href="/accounts" style={{ display: 'inline-flex', alignItems: 'center', fontSize: 13, color: 'var(--text-muted)', textDecoration: 'none', marginBottom: 16 }}>
        ← Accounts
      </Link>

      {/* ── Investment Platform: Dime-specific template (full page) ── */}
      {account.platform.type === 'investment' && (
        <DimeAccountDetail account={account} onReload={loadAccount} />
      )}

      {/* ── Bank / Credit Card: Standard header ── */}
      {account.platform.type !== 'investment' && (
        <>
          <div className="card" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: account.platform.brandColor, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontSize: account.platform.name.length <= 3 ? 16 : 12, fontWeight: 700, color: '#fff' }}>
                {account.platform.name.length <= 4 ? account.platform.name : account.platform.name.slice(0, 4)}
              </span>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 16, fontWeight: 500, color: 'var(--text)' }}>{account.name}</span>
                <span style={{
                  fontSize: 10, padding: '2px 8px', borderRadius: 10,
                  background: isCreditCard ? 'var(--warning-bg)' : 'var(--section-bg)',
                  color: isCreditCard ? 'var(--negative)' : 'var(--text-muted)',
                }}>
                  {isCreditCard ? 'Credit' : 'Savings'}
                </span>
              </div>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '2px 0 0' }}>
                {account.platform.name}
                {account.accountNumber && ` · ${account.accountNumber}`}
                {account.lastUpdated && ` · Updated ${new Date(account.lastUpdated).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: 28, fontWeight: 300, color: account.balance < 0 ? 'var(--negative)' : 'var(--text)', margin: 0, letterSpacing: -0.5 }}>
                {formatThb(account.balance)}
              </p>
              {isCreditCard && account.creditLimit && (
                <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '2px 0 0' }}>Limit: {formatThb(account.creditLimit)}</p>
              )}
            </div>
          </div>

          {/* Credit card utilization bar */}
          {isCreditCard && utilization !== null && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ height: 4, borderRadius: 2, background: 'var(--border)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.min(utilization, 100)}%`, background: utilization > 80 ? 'var(--negative)' : 'var(--warning)', borderRadius: 2 }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                <span style={{ fontSize: 11, color: utilization > 80 ? 'var(--negative)' : 'var(--text-muted)' }}>{utilization}% used</span>
                {account.dueDate && (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    Due {new Date(account.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </span>
                )}
              </div>
            </div>
          )}
      {/* ── Tab Navigation ── */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 20 }}>
        {([
          { id: 'overview' as Tab, label: 'Overview' },
          { id: 'activity' as Tab, label: 'Transactions' },
          { id: 'audit' as Tab, label: 'Activity Log' },
          { id: 'upload' as Tab, label: 'Upload' },
        ]).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`pill ${tab === t.id ? 'pill-active' : 'pill-inactive'}`}
            style={{ border: 'none', cursor: 'pointer' }}
          >
            {t.label}
            {t.id === 'activity' && account.transactions.length > 0 && (
              <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.7 }}>{account.transactions.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* ══════════════ OVERVIEW TAB ══════════════ */}
      {tab === 'overview' && stats && (
        <div>
          {/* Stat Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 20 }}>
            <div className="card" style={{ padding: 14 }}>
              <p className="label" style={{ marginBottom: 4 }}>Total Income</p>
              <p style={{ fontSize: 20, fontWeight: 300, color: 'var(--positive)', margin: 0 }}>{formatThb(stats.totalIncome)}</p>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <p className="label" style={{ marginBottom: 4 }}>Total Expense</p>
              <p style={{ fontSize: 20, fontWeight: 300, color: 'var(--negative)', margin: 0 }}>{formatThb(stats.totalExpense)}</p>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <p className="label" style={{ marginBottom: 4 }}>Transactions</p>
              <p style={{ fontSize: 20, fontWeight: 300, color: 'var(--text)', margin: 0 }}>{stats.txnCount}</p>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <p className="label" style={{ marginBottom: 4 }}>Avg per Transaction</p>
              <p style={{ fontSize: 20, fontWeight: 300, color: 'var(--text)', margin: 0 }}>{formatThb(stats.avgTransaction)}</p>
            </div>
          </div>

          {/* ECharts — type-specific charts */}
          <AccountCharts
            transactions={account.transactions}
            accountType={account.type}
            balance={account.balance}
            initialBalance={account.initialBalance ?? 0}
            creditLimit={account.creditLimit}
          />

          {/* Spending Calendar */}
          {account.transactions.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: selectedDay ? '1fr 1fr' : '1fr', gap: 10, marginBottom: 20 }}>
              <div className="card" style={{ padding: 16 }}>
                <p className="label" style={{ marginBottom: 10 }}>Spending Calendar</p>
                <SpendingCalendar
                  transactions={account.transactions}
                  onDayClick={(date, txns) => setSelectedDay({ date, txns })}
                />
              </div>

              {/* Day detail panel */}
              {selectedDay && (
                <div className="card" style={{ padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <div>
                      <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--text)', margin: 0 }}>
                        {new Date(selectedDay.date).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                      </p>
                      <p style={{ fontSize: 18, fontWeight: 300, color: 'var(--negative)', margin: '4px 0 0' }}>
                        {formatThb(selectedDay.txns.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0))} spent
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedDay(null)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, color: 'var(--text-muted)' }}
                    >
                      ✕
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                    {selectedDay.txns.map((txn) => (
                      <div key={txn.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                          <p style={{ fontSize: 12, color: 'var(--text)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {txn.description}
                          </p>
                          {txn.category && (
                            <span style={{ fontSize: 9, color: 'var(--text-muted)', background: 'var(--section-bg)', padding: '1px 6px', borderRadius: 8 }}>
                              {txn.category}
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 500, color: txn.amount >= 0 ? 'var(--positive)' : 'var(--negative)', flexShrink: 0 }}>
                          {txn.amount >= 0 ? '+' : ''}{formatThb(txn.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Notable Transactions */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 20 }}>
            {stats.largestIncome && (
              <div className="card" style={{ padding: 14 }}>
                <p className="label" style={{ marginBottom: 6 }}>Largest Income</p>
                <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', margin: '0 0 2px' }}>{stats.largestIncome.description}</p>
                <p style={{ fontSize: 15, color: 'var(--positive)', margin: '0 0 2px' }}>{formatThb(stats.largestIncome.amount)}</p>
                <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: 0 }}>
                  {new Date(stats.largestIncome.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </p>
              </div>
            )}
            {stats.largestExpense && (
              <div className="card" style={{ padding: 14 }}>
                <p className="label" style={{ marginBottom: 6 }}>Largest Expense</p>
                <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', margin: '0 0 2px' }}>{stats.largestExpense.description}</p>
                <p style={{ fontSize: 15, color: 'var(--negative)', margin: '0 0 2px' }}>{formatThb(stats.largestExpense.amount)}</p>
                <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: 0 }}>
                  {new Date(stats.largestExpense.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </p>
              </div>
            )}
          </div>

          {/* Recent Activity Preview */}
          {account.transactions.length > 0 && (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px' }}>
                <p className="label" style={{ margin: 0 }}>Recent Activity</p>
                <button onClick={() => setTab('activity')} style={{ fontSize: 11, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>
                  View all →
                </button>
              </div>
              {account.transactions.slice(0, 5).map((txn) => (
                <div key={txn.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 16px', borderTop: '1px solid var(--border)' }}>
                  <div style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
                    <p style={{ fontSize: 13, color: 'var(--text)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{txn.description}</p>
                    <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: '2px 0 0' }}>
                      {new Date(txn.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      {txn.source === 'scan' && ' · scanned'}
                    </p>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 500, color: txn.amount >= 0 ? 'var(--positive)' : 'var(--negative)', flexShrink: 0 }}>
                    {txn.amount >= 0 ? '+' : ''}{formatThb(txn.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {account.transactions.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: '32px 20px' }}>
              <p style={{ fontSize: 14, color: 'var(--text-muted)', margin: '0 0 12px' }}>No transactions yet</p>
              <button onClick={() => setTab('upload')} className="pill pill-active" style={{ border: 'none', cursor: 'pointer' }}>
                Upload first statement
              </button>
            </div>
          )}
        </div>
      )}

      {/* ══════════════ ACTIVITY LOG TAB ══════════════ */}
      {tab === 'activity' && (
        <div>
          {/* Filter pills */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['all', 'in', 'out'] as Filter[]).map((f) => (
                <button key={f} onClick={() => setFilter(f)} className={`pill ${filter === f ? 'pill-active' : 'pill-inactive'}`} style={{ border: 'none', cursor: 'pointer' }}>
                  {f === 'all' ? 'All' : f === 'in' ? 'Income' : 'Expense'}
                </button>
              ))}
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{filteredTransactions.length} transactions</span>
          </div>

          {/* Transaction list */}
          {filteredTransactions.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '32px 20px' }}>
              <p style={{ fontSize: 14, color: 'var(--text-muted)', margin: '0 0 12px' }}>No transactions found</p>
              <button onClick={() => setTab('upload')} className="pill pill-active" style={{ border: 'none', cursor: 'pointer' }}>
                Upload statement
              </button>
            </div>
          ) : (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              {Object.entries(grouped).map(([date, txns]) => (
                <div key={date}>
                  {/* Date header */}
                  <div style={{ padding: '8px 16px', background: 'var(--section-bg)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{date}</span>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      {formatThb(txns.reduce((s, t) => s + t.amount, 0))}
                    </span>
                  </div>

                  {/* Transactions */}
                  {txns.map((txn, i) => editingTxnId === txn.id ? (
                    <div key={txn.id} style={{ borderTop: i === 0 ? 'none' : '1px solid var(--border)' }}>
                      <TransactionEditForm
                        transaction={txn}
                        onSave={handleSaveTxn}
                        onCancel={() => setEditingTxnId(null)}
                      />
                    </div>
                  ) : (
                    <div key={txn.id} style={{
                      display: 'flex',
                      alignItems: 'center',
                      padding: '12px 16px',
                      borderTop: i === 0 ? 'none' : '1px solid var(--border)',
                      gap: 12,
                    }}>
                      {/* Amount indicator dot */}
                      <div style={{
                        width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                        background: txn.amount >= 0 ? 'var(--positive)' : 'var(--negative)',
                        opacity: 0.6,
                      }} />

                      {/* Description + meta */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 13, color: 'var(--text)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {txn.description}
                        </p>
                        <div style={{ display: 'flex', gap: 6, marginTop: 3, alignItems: 'center', flexWrap: 'wrap', position: 'relative' }}>
                          {txn.foreignCurrency && txn.fxRate && (
                            <span style={{ fontSize: 10, color: 'var(--warning)' }}>
                              {txn.foreignCurrency} {txn.foreignAmount?.toFixed(2)} · rate {txn.fxRate.toFixed(2)}
                              {txn.fxFee ? ` · fee ${formatThb(txn.fxFee)}` : ''}
                            </span>
                          )}

                          {/* Tag button / display */}
                          <button
                            onClick={(e) => { e.stopPropagation(); setTaggingTxnId(taggingTxnId === txn.id ? null : txn.id) }}
                            style={{
                              fontSize: 9,
                              color: txn.category ? 'var(--text-subtle)' : 'var(--text-muted)',
                              background: txn.category ? 'var(--section-bg)' : 'transparent',
                              padding: txn.category ? '1px 6px' : '1px 4px',
                              borderRadius: 8,
                              border: txn.category ? 'none' : '1px dashed var(--border)',
                              cursor: 'pointer',
                            }}
                          >
                            {txn.category || '+ tag'}
                          </button>

                          {/* Tag dropdown */}
                          {taggingTxnId === txn.id && (
                            <div style={{
                              position: 'absolute',
                              top: '100%',
                              left: 0,
                              zIndex: 20,
                              background: 'var(--card)',
                              border: '1px solid var(--border)',
                              borderRadius: 8,
                              padding: 6,
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: 4,
                              maxWidth: 260,
                              boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                            }}>
                              {TAG_OPTIONS.map((tag) => (
                                <button
                                  key={tag}
                                  onClick={() => handleTag(txn.id, tag)}
                                  style={{
                                    fontSize: 10,
                                    padding: '3px 8px',
                                    borderRadius: 10,
                                    border: 'none',
                                    cursor: 'pointer',
                                    background: txn.category === tag ? 'var(--text)' : 'var(--section-bg)',
                                    color: txn.category === tag ? 'var(--bg)' : 'var(--text-subtle)',
                                  }}
                                >
                                  {tag}
                                </button>
                              ))}
                              {txn.category && (
                                <button
                                  onClick={() => handleTag(txn.id, null)}
                                  style={{
                                    fontSize: 10,
                                    padding: '3px 8px',
                                    borderRadius: 10,
                                    border: 'none',
                                    cursor: 'pointer',
                                    background: 'var(--warning-bg)',
                                    color: 'var(--negative)',
                                  }}
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          )}

                          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            {txn.source === 'scan' ? 'scanned' : 'manual'}
                          </span>
                        </div>
                      </div>

                      {/* Amount */}
                      <span style={{ fontSize: 13, fontWeight: 500, color: txn.amount >= 0 ? 'var(--positive)' : 'var(--negative)', flexShrink: 0, whiteSpace: 'nowrap' }}>
                        {txn.amount >= 0 ? '+' : ''}{formatThb(txn.amount)}
                      </span>

                      {/* Edit / Remove (vertical stack) */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0, width: 70 }}>
                        <button
                          onClick={() => setEditingTxnId(txn.id)}
                          style={{ fontSize: 10, color: 'var(--text-muted)', background: 'none', border: '1px solid var(--border)', borderRadius: 4, padding: '3px 0', cursor: 'pointer', width: '100%' }}
                        >Edit</button>
                        <button
                          onClick={() => handleDeleteTxn(txn.id)}
                          style={{ fontSize: 10, color: 'var(--negative)', background: 'none', border: '1px solid var(--border)', borderRadius: 4, padding: '3px 0', cursor: 'pointer', width: '100%' }}
                        >Remove</button>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ══════════════ AUDIT / ACTIVITY LOG TAB ══════════════ */}
      {tab === 'audit' && (
        <div>
          <p className="label" style={{ marginBottom: 12 }}>User Activity</p>

          {activityLoading && (
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading...</p>
          )}

          {!activityLoading && activityLogs.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: '32px 20px' }}>
              <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>No activity recorded yet</p>
            </div>
          )}

          {!activityLoading && activityLogs.length > 0 && (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              {activityLogs.map((log, i) => {
                const actionIcons: Record<string, string> = {
                  'account.created': '＋',
                  'account.deleted': '✕',
                  'statement.uploaded': '↑',
                  'statement.scanned': '⊙',
                  'transactions.imported': '↓',
                  'holdings.updated': '↻',
                  'settings.changed': '⚙',
                  'user.login': '→',
                }
                const actionColors: Record<string, string> = {
                  'account.created': 'var(--positive)',
                  'account.deleted': 'var(--negative)',
                  'transactions.imported': 'var(--positive)',
                  'holdings.updated': 'var(--warning)',
                }
                const icon = actionIcons[log.action] ?? '•'
                const color = actionColors[log.action] ?? 'var(--text-muted)'
                const time = new Date(log.createdAt)
                const timeStr = time.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })

                return (
                  <div key={log.id} style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 12,
                    padding: '12px 16px',
                    borderTop: i === 0 ? 'none' : '1px solid var(--border)',
                  }}>
                    {/* Icon */}
                    <div style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: 'var(--section-bg)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 12,
                      color,
                      flexShrink: 0,
                      marginTop: 2,
                    }}>
                      {icon}
                    </div>

                    {/* Content */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13, color: 'var(--text)', margin: 0, lineHeight: 1.4 }}>
                        {log.description}
                      </p>
                      <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{timeStr}</span>
                        <span style={{
                          fontSize: 9,
                          color: 'var(--text-muted)',
                          background: 'var(--section-bg)',
                          padding: '1px 6px',
                          borderRadius: 8,
                        }}>
                          {log.action}
                        </span>
                        {log.metadata && typeof log.metadata === 'object' && 'count' in log.metadata && (
                          <span style={{ fontSize: 9, color: 'var(--text-muted)', background: 'var(--section-bg)', padding: '1px 6px', borderRadius: 8 }}>
                            {String(log.metadata.count)} items
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ══════════════ UPLOAD TAB ══════════════ */}
      {tab === 'upload' && (
        <div>
          {uploadStep === 'idle' && (
            <div>
              <div className="card" style={{ textAlign: 'center', padding: '32px 20px' }}>
                <p style={{ fontSize: 15, fontWeight: 400, color: 'var(--text)', margin: '0 0 6px' }}>
                  Upload Statement
                </p>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 20px' }}>
                  {account.platform.type === 'investment'
                    ? 'Capture screenshots from your app to import holdings'
                    : 'Upload your PDF statement to import transactions'}
                </p>

                <DropZone
                  onFiles={handleUploadFiles}
                  accept={account.platform.type === 'investment' ? 'image/*' : '.pdf'}
                  platformType={account.platform.type === 'investment' ? 'investment' : 'bank'}
                />

                <div style={{ marginTop: 16 }}>
                  <ModelSelector models={models} selected={selectedModel} onSelect={setSelectedModel} />
                </div>
              </div>

              {/* Upload history hint */}
              {account.transactions.length > 0 && (
                <p style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 12 }}>
                  Duplicate transactions will be automatically detected
                </p>
              )}
            </div>
          )}

          {/* Preview step */}
          {uploadStep === 'preview' && (
            <div>
              <div className="card" style={{ padding: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--text)', margin: 0 }}>
                    Preview ({uploadFiles.length} file{uploadFiles.length !== 1 ? 's' : ''})
                  </p>
                  <button
                    onClick={() => { setUploadStep('idle'); setUploadFiles([]); setScanError('') }}
                    style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                </div>

                {/* File previews */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                  {uploadFiles.map((file, i) => (
                    <div key={i} style={{ borderRadius: 8, border: '1px solid var(--border)', overflow: 'hidden' }}>
                      {/* Image preview */}
                      {filePreviews[i] && (
                        <div style={{ maxHeight: 300, overflow: 'hidden', background: 'var(--section-bg)' }}>
                          <img
                            src={filePreviews[i]}
                            alt={file.name}
                            style={{ width: '100%', height: 'auto', display: 'block', objectFit: 'contain', maxHeight: 300 }}
                          />
                        </div>
                      )}
                      {/* PDF icon */}
                      {!filePreviews[i] && (
                        <div style={{ padding: 24, textAlign: 'center', background: 'var(--section-bg)' }}>
                          <div style={{ fontSize: 32, marginBottom: 8, color: 'var(--negative)' }}>PDF</div>
                        </div>
                      )}
                      {/* File info */}
                      <div style={{ padding: '8px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <p style={{ fontSize: 12, color: 'var(--text)', margin: 0 }}>{file.name}</p>
                          <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: '2px 0 0' }}>
                            {(file.size / 1024).toFixed(0)} KB · {file.type || 'unknown type'}
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            const next = uploadFiles.filter((_, j) => j !== i)
                            if (next.length === 0) { setUploadStep('idle'); setUploadFiles([]) }
                            else setUploadFiles(next)
                          }}
                          style={{ fontSize: 11, color: 'var(--negative)', background: 'none', border: 'none', cursor: 'pointer' }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add more files */}
                <div style={{ marginBottom: 16 }}>
                  <label style={{
                    display: 'inline-block', padding: '6px 14px', fontSize: 12,
                    border: '1px dashed var(--border)', borderRadius: 8, cursor: 'pointer',
                    color: 'var(--text-muted)',
                  }}>
                    + Add more files
                    <input
                      type="file"
                      accept={account.platform.type === 'investment' ? 'image/*' : '.pdf'}
                      multiple
                      onChange={(e) => {
                        const more = Array.from(e.target.files || [])
                        setUploadFiles([...uploadFiles, ...more])
                      }}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>

                {/* Model selector */}
                <ModelSelector models={models} selected={selectedModel} onSelect={setSelectedModel} />

                {/* Scan button */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                  <button
                    onClick={handleStartScan}
                    className="pill pill-active"
                    style={{ border: 'none', cursor: 'pointer', padding: '8px 20px' }}
                  >
                    Scan with {models.find((m) => m.id === selectedModel)?.name}
                  </button>
                </div>
              </div>
            </div>
          )}

          {uploadStep === 'scanning' && (
            <div className="card" style={{ padding: 24 }}>
              <ScanProgress
                modelName={models.find((m) => m.id === selectedModel)?.name || selectedModel}
                fileName={uploadFiles.map((f) => f.name).join(', ')}
              />
            </div>
          )}

          {scanError && (
            <div style={{ padding: '10px 14px', marginTop: 12, borderRadius: 8, background: 'var(--warning-bg)', border: '1px solid var(--negative)', fontSize: 13, color: 'var(--negative)' }}>
              {scanError}
              <button
                onClick={() => setScanError('')}
                style={{ marginLeft: 8, background: 'none', border: 'none', color: 'var(--negative)', cursor: 'pointer', fontSize: 12, textDecoration: 'underline' }}
              >
                Dismiss
              </button>
            </div>
          )}

          {uploadStep === 'review' && scanResult?.type === 'transactions' && (
            <ReviewTransactions
              results={scanResult.results}
              onConfirm={handleConfirmTransactions}
              onCancel={() => { setUploadStep('idle'); setScanResult(null); setScanError(''); setUploadFiles([]) }}
              onRescan={() => { setUploadStep('preview') }}
            />
          )}

          {uploadStep === 'review' && scanResult?.type === 'holdings' && (
            <ReviewHoldings
              holdings={scanResult.holdings || []}
              cashBalances={scanResult.cashBalances || []}
              holdingDedup={scanResult.holdingDedup || []}
              onConfirm={handleConfirmHoldings}
              onCancel={() => { setUploadStep('idle'); setScanResult(null); setScanError(''); setUploadFiles([]) }}
            />
          )}
        </div>
      )}
      </>
      )}  {/* end: bank/credit card only */}
    </div>
  )
}
