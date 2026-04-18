'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useTheme } from '@/shared/theme/theme-provider'
import { formatThb, formatCurrency } from '@/lib/currency'
import { DropZone } from '@/components/folio/upload/drop-zone'
import { ModelSelector } from '@/components/folio/upload/model-selector'
import { ScanProgress } from '@/components/folio/upload/scan-progress'
import { ReviewHoldings } from '@/components/folio/upload/review-holdings'
import { ReviewTransactions } from '@/components/folio/upload/review-transactions'
import { InitialHoldingRow } from '@/components/folio/accounts/initial-holding-row'
import { HoldingEditForm } from '@/components/folio/accounts/holding-edit-form'

const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false })

interface Platform { id: string; name: string; type: string; brandColor: string }
interface Account {
  id: string; name: string; balance: number; type: string; currency: string
  initialBalance: number | null; subBalances: Record<string, number> | null
  initialSetupAt: string | null
  lastUpdated: string | null; platform: Platform
}
interface Holding {
  id: string; assetSymbol: string; assetName: string; quantity: number
  costBasis: number; currency: string; assetType: string; updatedAt: string
  platform: { id: string; name: string }
}

interface DimeAccountDetailProps { account: Account; onReload: () => void }

type DimeSection = 'overview' | 'stocks' | 'activity' | 'upload'
type ScanType = 'balance_thb' | 'balance_usd' | 'balance_fcd' | 'transactions'

const models = [
  { id: 'gemini', name: 'Gemini' },
  { id: 'minimax', name: 'Minimax' },
  { id: 'ollama', name: 'Ollama' },
]

function getColors(theme: string) {
  return theme === 'dark'
    ? { text: '#E8E2DA', muted: '#6B625A', border: '#2E2A25', bg: '#1C1A17', positive: '#8BAF86', negative: '#C4786A', warning: '#C4A55A', palette: ['#8BAF86', '#C4A55A', '#8A7F76', '#C4786A', '#6B9B9B', '#B07FA5'] }
    : { text: '#3D3531', muted: '#A09890', border: '#EDE8E3', bg: '#FAF8F5', positive: '#7A9B76', negative: '#C4786A', warning: '#C4A55A', palette: ['#7A9B76', '#C4A55A', '#8A7F76', '#C4786A', '#5A8A8A', '#9B6B8F'] }
}

export function DimeAccountDetail({ account, onReload }: DimeAccountDetailProps) {
  const { resolvedTheme } = useTheme()
  const c = getColors(resolvedTheme)

  const [section, setSection] = useState<DimeSection>('overview')
  const [holdings, setHoldings] = useState<Holding[]>([])
  const [loadingHoldings, setLoadingHoldings] = useState(true)
  const [activityLogs, setActivityLogs] = useState<{ id: string; action: string; description: string; metadata: any; createdAt: string }[]>([])
  const [activityLoading, setActivityLoading] = useState(false)

  // Price data for P&L calculation
  const [prices, setPrices] = useState<Record<string, { price: number; currency: string }>>({})
  const [fetchingPrices, setFetchingPrices] = useState(false)
  const [usdToThb, setUsdToThb] = useState<number>(35.0) // default fallback

  async function fetchPrices() {
    setFetchingPrices(true)
    try {
      const res = await fetch('/api/folio/prices', { method: 'POST' })
      if (res.ok) {
        const data = await res.json()
        const map: Record<string, { price: number; currency: string }> = {}
        for (const p of data.prices || []) {
          map[p.symbol] = { price: p.price, currency: p.currency }
        }
        setPrices(map)
      }
    } catch {}
    setFetchingPrices(false)
  }

  // Fetch USD/THB exchange rate
  async function fetchExchangeRate() {
    try {
      const res = await fetch('https://api.exchangerate-api.com/v4/latest/USD')
      if (res.ok) {
        const data = await res.json()
        if (data.rates?.THB) setUsdToThb(data.rates.THB)
      }
    } catch {}
  }

  useEffect(() => { fetchExchangeRate() }, [])

  // Load activity logs when tab selected
  useEffect(() => {
    if (section === 'activity') {
      setActivityLoading(true)
      fetch(`/api/activity?accountId=${account.id}`)
        .then((r) => r.json())
        .then((data) => { if (Array.isArray(data)) setActivityLogs(data) })
        .catch(() => {})
        .finally(() => setActivityLoading(false))
    }
  }, [section, account.id])

  // Fetch prices when holdings load
  useEffect(() => {
    if (holdings.length > 0) fetchPrices()
  }, [holdings.length])

  // Initial mode: account hasn't been confirmed yet — user is setting up balances
  // Once confirmed, switch to running mode — balance only changes via transactions
  // Sub-balances stored in account JSON
  const subBalances = (account.subBalances || {}) as Record<string, number>

  // Initial mode persists until the user explicitly confirms — setting balances
  // alone does not auto-exit. `saveNotSet` is still used per-row to decide
  // whether to show the "Set Initial" button on the Save card.
  const saveNotSet = account.initialBalance === null || account.initialBalance === 0
  const isInitialMode = !account.initialSetupAt

  // Manual stock entry
  const [showAddStock, setShowAddStock] = useState(false)
  const [stockForm, setStockForm] = useState({ ticker: '', name: '', quantity: '', costBasis: '', currency: 'USD', assetType: 'stock' })
  const [addingStock, setAddingStock] = useState(false)
  const [stockError, setStockError] = useState('')
  const [editingStockId, setEditingStockId] = useState<string | null>(null)
  async function handleSaveHoldingEdit(id: string, patch: { quantity: number; costBasis: number; assetName: string; assetSymbol: string }): Promise<string | null> {
    const res = await fetch(`/api/holdings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      return data.error || `Failed (${res.status})`
    }
    reloadHoldings()
    onReload()
    return null
  }

  async function handleDeleteHolding(id: string) {
    if (!confirm('Remove this stock?')) return
    await fetch(`/api/holdings/${id}`, { method: 'DELETE' })
    reloadHoldings()
    onReload()
  }

  async function handleAddStockManual() {
    if (!stockForm.ticker || !stockForm.quantity || !stockForm.costBasis) return
    setAddingStock(true)
    setStockError('')
    try {
      const res = await fetch('/api/folio/holdings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platformId: account.platform.id,
          accountId: account.id,
          holdings: [{
            assetName: stockForm.name || stockForm.ticker,
            ticker: stockForm.ticker.toUpperCase(),
            quantity: parseFloat(stockForm.quantity),
            costBasis: parseFloat(stockForm.costBasis),
            currentValue: parseFloat(stockForm.costBasis),
            currency: stockForm.currency,
            assetType: stockForm.assetType,
            unrealizedPnL: 0,
          }],
          cashBalances: [],
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setStockError(data.error || `Failed (${res.status})`)
        setAddingStock(false)
        return
      }
    } catch (e) {
      setStockError(e instanceof Error ? e.message : 'Network error')
      setAddingStock(false)
      return
    }
    setAddingStock(false)
    setStockForm({ ticker: '', name: '', quantity: '', costBasis: '', currency: 'USD', assetType: 'stock' })
    setShowAddStock(false)
    reloadHoldings()
    onReload()
  }

  // Inline balance editing
  const [editingBalance, setEditingBalance] = useState<string | null>(null) // 'save' | 'usd' | 'fcd'
  const [editValue, setEditValue] = useState('')
  const [savingBalance, setSavingBalance] = useState(false)

  // Upload state
  const [uploadStep, setUploadStep] = useState<'idle' | 'preview' | 'scanning' | 'review'>('idle')
  const [selectedModel, setSelectedModel] = useState('gemini')
  const [scanType, setScanType] = useState<ScanType>('transactions')
  const [uploadFiles, setUploadFiles] = useState<File[]>([])
  const [filePreviews, setFilePreviews] = useState<string[]>([])
  const [scanResult, setScanResult] = useState<any>(null)
  const [scanError, setScanError] = useState('')

  // Load holdings
  useEffect(() => {
    setLoadingHoldings(true)
    fetch('/api/folio/holdings')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setHoldings(data.filter((h: Holding) => h.platform.id === account.platform.id))
      })
      .catch(() => {})
      .finally(() => setLoadingHoldings(false))
  }, [account.platform.id])

  // File previews
  useEffect(() => {
    if (uploadFiles.length === 0) { setFilePreviews([]); return }
    const urls = uploadFiles.map((f) => f.type.startsWith('image/') ? URL.createObjectURL(f) : '')
    setFilePreviews(urls)
    return () => urls.forEach((u) => { if (u) URL.revokeObjectURL(u) })
  }, [uploadFiles])

  // Computed values
  const thbHoldings = holdings.filter((h) => h.currency === 'THB')
  const usdHoldings = holdings.filter((h) => h.currency === 'USD')
  const thbHoldingsValue = thbHoldings.reduce((s, h) => s + h.costBasis, 0)
  const usdHoldingsValue = usdHoldings.reduce((s, h) => s + h.costBasis, 0)
  const totalHoldingsValue = thbHoldingsValue + (usdHoldingsValue * usdToThb)
  const usdCashTotal = (subBalances.usd || 0) + (subBalances.fcd || 0)
  const totalPortfolioThb = account.balance + totalHoldingsValue + (usdCashTotal * usdToThb)

  // Upload handlers
  function handleFiles(files: File[]) {
    setUploadFiles(files); setScanError(''); setUploadStep('preview')
  }

  async function handleScan() {
    setUploadStep('scanning')
    const formData = new FormData()
    uploadFiles.forEach((f) => formData.append('files', f))
    formData.append('model', selectedModel)
    formData.append('platformId', account.platform.id)
    formData.append('accountId', account.id)
    formData.append('scanType', scanType === 'transactions' ? 'transactions' : 'balance')

    try {
      const res = await fetch('/api/folio/scan', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok) { setScanError(data.error || 'Scan failed'); setUploadStep('preview'); return }
      if (!data.holdings?.length && !data.cashBalances?.length && !data.results?.length) {
        setScanError('No data found. Try a clearer screenshot or different scan type.'); setUploadStep('preview'); return
      }
      setScanResult(data); setUploadStep('review')
    } catch { setScanError('Network error'); setUploadStep('preview') }
  }

  async function handleConfirmHoldings(h: any[], cash: any[]) {
    await fetch('/api/folio/holdings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platformId: account.platform.id, accountId: account.id, holdings: h, cashBalances: cash }),
    })
    resetUpload(); onReload(); reloadHoldings()
  }

  async function handleConfirmTransactions(transactions: any[]) {
    await fetch('/api/folio/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: account.id, transactions }),
    })
    resetUpload(); onReload()
  }

  async function handleConfirmStockOrders(transactions: any[]) {
    // Save transactions (cash flow)
    await fetch('/api/folio/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: account.id, transactions }),
    })
    // Save holdings (stock positions)
    if (scanResult?.holdings?.length) {
      await fetch('/api/folio/holdings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platformId: account.platform.id,
          accountId: account.id,
          holdings: scanResult.holdings,
          cashBalances: [],
        }),
      })
    }
    resetUpload(); onReload(); reloadHoldings()
  }

  function resetUpload() { setUploadStep('idle'); setScanResult(null); setUploadFiles([]); setScanError('') }

  const [balanceError, setBalanceError] = useState('')

  async function handleSetInitialBalance(type: string) {
    if (!editValue) return
    setSavingBalance(true)
    setBalanceError('')
    const val = parseFloat(editValue)

    let body: Record<string, unknown>
    if (type === 'save') {
      body = { balance: val, initialBalance: val }
    } else {
      const currentSub = subBalances
      body = { subBalances: { ...currentSub, [type]: val } }
    }

    try {
      const res = await fetch(`/api/accounts/${account.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json()
        setBalanceError(data.error || 'Failed to save')
        setSavingBalance(false)
        return
      }
    } catch {
      setBalanceError('Network error')
      setSavingBalance(false)
      return
    }

    setSavingBalance(false)
    setEditingBalance(null)
    setEditValue('')
    onReload()
  }

  function reloadHoldings() {
    fetch('/api/folio/holdings').then((r) => r.json()).then((data) => {
      if (Array.isArray(data)) setHoldings(data.filter((h: Holding) => h.platform.id === account.platform.id))
    })
  }

  const SCAN_TYPE_OPTIONS: { id: ScanType; label: string; desc: string; icon: string }[] = [
    { id: 'balance_thb', label: 'Dime! Save', desc: 'Capture deposit/withdrawal transactions', icon: '฿' },
    { id: 'balance_usd', label: 'Dime! USD', desc: 'Capture USD transactions', icon: '$' },
    { id: 'balance_fcd', label: 'Dime! FCD', desc: 'Capture FCD transactions', icon: '$' },
    { id: 'transactions', label: 'Stock Orders', desc: 'Capture buy/sell order screenshots to add stocks', icon: '↕' },
  ]

  const sections: { id: DimeSection; label: string }[] = isInitialMode
    ? [{ id: 'overview', label: 'Initial Setup' }]
    : [
        { id: 'overview', label: 'Overview' },
        { id: 'stocks', label: 'Stocks' },
        { id: 'activity', label: 'Activity Log' },
        { id: 'upload', label: 'Upload' },
      ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* ── Header ── */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: account.platform.brandColor, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>Dime</span>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 16, fontWeight: 500, color: 'var(--text)' }}>{account.name}</span>
            <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 10, background: 'var(--section-bg)', color: 'var(--text-muted)' }}>Investment</span>
            {isInitialMode && (
              <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 10, background: 'var(--warning-bg)', color: 'var(--warning)' }}>Setting up</span>
            )}
          </div>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '2px 0 0' }}>
            {holdings.length} holdings · {account.lastUpdated ? `Updated ${new Date(account.lastUpdated).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : 'No data yet'}
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <p style={{ fontSize: 24, fontWeight: 300, color: 'var(--text)', margin: 0, letterSpacing: -0.5 }}>
            {formatThb(totalPortfolioThb)}
          </p>
          <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: '2px 0 0' }}>
            Total portfolio · 1 USD = {formatThb(usdToThb)}
          </p>
        </div>
      </div>

      {/* ── Section Tabs ── */}
      <div style={{ display: 'flex', gap: 6 }}>
        {sections.map((s) => (
          <button key={s.id} onClick={() => setSection(s.id)}
            className={`pill ${section === s.id ? 'pill-active' : 'pill-inactive'}`}
            style={{ border: 'none', cursor: 'pointer' }}>
            {s.label}
          </button>
        ))}
      </div>

      {/* ══════════ OVERVIEW ══════════ */}
      {section === 'overview' && (
        <>
          {/* Cash Balances — vertical cards with edit button */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { key: 'save', label: 'Dime! Save', value: account.balance, initial: account.initialBalance, currency: 'THB', sub: 'THB savings account', badge: null },
              { key: 'usd', label: 'Dime! USD', value: subBalances.usd ?? null, initial: subBalances.usd ?? null, currency: 'USD', sub: 'USD holding account', badge: null },
              { key: 'fcd', label: 'Dime! FCD', value: subBalances.fcd ?? null, initial: subBalances.fcd ?? null, currency: 'USD', sub: 'Foreign currency deposit', badge: '4.5% interest' },
            ].map((item) => (
              <div key={item.key} className="card" style={{ padding: '14px 16px' }}>
                {editingBalance === item.key ? (
                  /* Edit mode */
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                      <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{item.label}</span>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{item.currency}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input
                        type="number"
                        step="0.01"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        placeholder="0.00"
                        autoFocus
                        style={{
                          flex: 1, fontSize: 16, fontWeight: 300, padding: '6px 10px',
                          border: '1px solid var(--border)', borderRadius: 6,
                          background: 'var(--bg)', color: 'var(--text)', outline: 'none',
                        }}
                      />
                      <button
                        onClick={() => handleSetInitialBalance(item.key)}
                        disabled={savingBalance}
                        className="pill pill-active"
                        style={{ border: 'none', cursor: savingBalance ? 'not-allowed' : 'pointer', fontSize: 11, padding: '6px 14px' }}
                      >
                        {savingBalance ? '...' : 'Set Initial'}
                      </button>
                      <button
                        onClick={() => { setEditingBalance(null); setEditValue(''); setBalanceError('') }}
                        style={{ fontSize: 11, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
                      >
                        Cancel
                      </button>
                    </div>
                    {balanceError && (
                      <p style={{ fontSize: 11, color: 'var(--negative)', margin: '6px 0 0' }}>{balanceError}</p>
                    )}
                  </div>
                ) : (
                  /* Display mode */
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {/* Left: label + sub */}
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text)' }}>{item.label}</span>
                        {item.badge && (
                          <span style={{ fontSize: 9, color: 'var(--positive)', background: 'var(--section-bg)', padding: '2px 8px', borderRadius: 10 }}>{item.badge}</span>
                        )}
                      </div>
                      <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '2px 0 0' }}>{item.sub}</p>
                    </div>

                    {/* Right: balance + edit button */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontSize: 18, fontWeight: 300, color: item.value !== null ? 'var(--text)' : 'var(--text-muted)', margin: 0 }}>
                          {item.value !== null ? formatCurrency(item.value, item.currency) : '—'}
                        </p>
                        {item.value !== null && item.currency === 'USD' && (
                          <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: '2px 0 0' }}>
                            ≈ {formatThb(item.value * usdToThb)}
                          </p>
                        )}
                        {item.initial !== null && item.initial !== undefined && item.initial > 0 && item.currency === 'THB' && (
                          <p style={{ fontSize: 9, color: 'var(--text-muted)', margin: '2px 0 0' }}>
                            Initial: {formatCurrency(item.initial, item.currency)}
                          </p>
                        )}
                        {item.value === null && (
                          <p style={{ fontSize: 9, color: 'var(--text-muted)', margin: '2px 0 0' }}>Not set</p>
                        )}
                      </div>
                      {(item.initial === null || item.initial === 0) && (
                        <button
                          onClick={() => { setEditingBalance(item.key); setEditValue('') }}
                          style={{
                            padding: '4px 10px', fontSize: 10, borderRadius: 6,
                            border: '1px solid var(--border)', background: 'var(--section-bg)',
                            color: 'var(--text-muted)', cursor: 'pointer',
                          }}
                        >
                          Set Initial
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Stocks Summary */}
          <div className="card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <p className="label" style={{ margin: 0 }}>Stock Holdings</p>
              <button onClick={() => setSection('stocks')} style={{ fontSize: 11, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>
                View all →
              </button>
            </div>

            {holdings.length === 0 && !loadingHoldings && (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '12px 0' }}>No holdings yet — upload a screenshot to import</p>
            )}

            {loadingHoldings && <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center' }}>Loading...</p>}

            {holdings.length > 0 && (
              <>
                <p style={{ fontSize: 22, fontWeight: 300, color: 'var(--text)', margin: '0 0 12px' }}>
                  {formatThb(totalHoldingsValue)}
                </p>
                {/* Top 3 holdings */}
                {holdings.sort((a, b) => b.costBasis - a.costBasis).slice(0, 3).map((h) => (
                  <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <div>
                      <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text)' }}>{h.assetSymbol}</span>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 6 }}>{h.quantity} {h.assetType === 'stock' ? 'shares' : 'units'}</span>
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--text)' }}>{formatCurrency(h.costBasis, h.currency)}</span>
                  </div>
                ))}
                {holdings.length > 3 && (
                  <p style={{ fontSize: 10, color: 'var(--text-muted)', textAlign: 'center', marginTop: 8 }}>
                    +{holdings.length - 3} more
                  </p>
                )}
              </>
            )}
          </div>

          {/* Allocation Chart */}
          {holdings.length > 0 && (
            <div className="card" style={{ padding: 16 }}>
              <p className="label" style={{ marginBottom: 8 }}>Portfolio Allocation</p>
              <ReactECharts
                style={{ height: 200 }}
                option={{
                  tooltip: { trigger: 'item', backgroundColor: c.text, borderWidth: 0, textStyle: { color: c.bg, fontSize: 11 }, formatter: (p: any) => `${p.name}: ${formatThb(p.value)} (${p.percent}%)` },
                  series: [{ type: 'pie', radius: ['40%', '68%'], center: ['40%', '50%'], data: holdings.map((h) => ({ name: h.assetSymbol, value: h.costBasis })), color: c.palette, label: { show: false }, emphasis: { label: { show: true, fontSize: 12, color: c.text } } }],
                  legend: { orient: 'vertical', right: 10, top: 'center', textStyle: { color: c.muted, fontSize: 10 }, itemWidth: 8, itemHeight: 8, itemGap: 6 },
                }}
              />
            </div>
          )}

          {/* Initial Mode: Add stocks manually + confirm */}
          {isInitialMode && (
            <>
              {/* Add Stock Manually */}
              <div className="card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showAddStock ? 14 : 0 }}>
                  <p className="label" style={{ margin: 0 }}>Initial Stock Holdings</p>
                  {!showAddStock && (
                    <button
                      onClick={() => setShowAddStock(true)}
                      style={{ fontSize: 12, color: 'var(--text)', background: 'none', border: '1px solid var(--border)', borderRadius: 6, padding: '4px 12px', cursor: 'pointer' }}
                    >
                      + Add Stock
                    </button>
                  )}
                </div>

                {showAddStock && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {/* Row 1: Ticker + Name */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 8 }}>
                      <div>
                        <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Ticker</label>
                        <input
                          type="text" value={stockForm.ticker} placeholder="AAPL"
                          onChange={(e) => setStockForm({ ...stockForm, ticker: e.target.value })}
                          style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none', textTransform: 'uppercase' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Name (optional)</label>
                        <input
                          type="text" value={stockForm.name} placeholder="Apple Inc"
                          onChange={(e) => setStockForm({ ...stockForm, name: e.target.value })}
                          style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none' }}
                        />
                      </div>
                    </div>

                    {/* Row 2: Quantity + Cost Basis */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div>
                        <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Quantity (shares)</label>
                        <input
                          type="number" step="0.01" value={stockForm.quantity} placeholder="10"
                          onChange={(e) => setStockForm({ ...stockForm, quantity: e.target.value })}
                          style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Total Cost</label>
                        <input
                          type="number" step="0.01" value={stockForm.costBasis} placeholder="1850.00"
                          onChange={(e) => setStockForm({ ...stockForm, costBasis: e.target.value })}
                          style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none' }}
                        />
                      </div>
                    </div>

                    {/* Row 3: Currency + Type */}
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      <div>
                        <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Currency</label>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {['THB', 'USD'].map((c) => (
                            <button key={c} type="button" onClick={() => setStockForm({ ...stockForm, currency: c })}
                              className={`pill ${stockForm.currency === c ? 'pill-active' : 'pill-inactive'}`}
                              style={{ border: 'none', cursor: 'pointer', fontSize: 11, padding: '3px 10px' }}>
                              {c}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Type</label>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {[{ id: 'stock', label: 'Stock' }, { id: 'etf', label: 'ETF' }, { id: 'mutual_fund', label: 'Fund' }].map((t) => (
                            <button key={t.id} type="button" onClick={() => setStockForm({ ...stockForm, assetType: t.id })}
                              className={`pill ${stockForm.assetType === t.id ? 'pill-active' : 'pill-inactive'}`}
                              style={{ border: 'none', cursor: 'pointer', fontSize: 11, padding: '3px 10px' }}>
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {stockError && (
                      <p style={{ fontSize: 11, color: 'var(--negative)', margin: 0 }}>{stockError}</p>
                    )}

                    {/* Actions */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                      <button onClick={() => { setShowAddStock(false); setStockError('') }} style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}>Cancel</button>
                      <button
                        onClick={handleAddStockManual}
                        disabled={!stockForm.ticker || !stockForm.quantity || !stockForm.costBasis || addingStock}
                        className="pill pill-active"
                        style={{ border: 'none', cursor: 'pointer', fontSize: 12, padding: '6px 16px', opacity: (!stockForm.ticker || !stockForm.quantity || !stockForm.costBasis || addingStock) ? 0.5 : 1 }}
                      >
                        {addingStock ? 'Adding...' : `Add ${stockForm.ticker.toUpperCase() || 'Stock'}`}
                      </button>
                    </div>
                  </div>
                )}

                {/* Show existing holdings added during setup */}
                {holdings.length > 0 && (
                  <div style={{ marginTop: showAddStock ? 14 : 10 }}>
                    {holdings.map((h, i) => (
                      <InitialHoldingRow
                        key={h.id}
                        holding={h}
                        isFirst={i === 0}
                        onSave={handleSaveHoldingEdit}
                        onDelete={handleDeleteHolding}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Confirm Initial Setup — button always shown, disabled until all 3 balances set */}
              {(() => {
                const allSet = !saveNotSet && !!subBalances.usd && !!subBalances.fcd
                const missing = [
                  saveNotSet && 'Dime! Save',
                  !subBalances.usd && 'Dime! USD',
                  !subBalances.fcd && 'Dime! FCD',
                ].filter(Boolean).join(', ')
                return (
                  <div className="card" style={{ padding: 16, textAlign: 'center', borderLeft: `3px solid ${allSet ? 'var(--positive)' : 'var(--border)'}` }}>
                    <p style={{ fontSize: 13, color: 'var(--text)', margin: '0 0 6px' }}>
                      {allSet ? 'All balances set. Confirm to lock initial values.' : `Set initial balance for ${missing} to enable confirm`}
                    </p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '0 0 12px' }}>
                      After confirming, everything updates only via transaction screenshots.
                    </p>
                    <button
                      disabled={!allSet}
                      onClick={async () => {
                        await fetch(`/api/accounts/${account.id}`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ initialSetupAt: new Date().toISOString() }),
                        })
                        onReload()
                      }}
                      className={allSet ? 'pill pill-active' : 'pill pill-inactive'}
                      style={{ border: 'none', cursor: allSet ? 'pointer' : 'not-allowed', padding: '8px 24px', opacity: allSet ? 1 : 0.6 }}
                    >
                      Confirm Initial Setup
                    </button>
                  </div>
                )
              })()}
            </>
          )}

          {/* Running Mode: no button here — use Upload tab */}
        </>
      )}

      {/* ══════════ STOCKS ══════════ */}
      {section === 'stocks' && (
        <>
          {/* Update prices button */}
          {holdings.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
              <button
                onClick={fetchPrices}
                disabled={fetchingPrices}
                style={{ fontSize: 11, color: 'var(--text-muted)', background: 'none', border: '1px solid var(--border)', borderRadius: 6, padding: '4px 10px', cursor: fetchingPrices ? 'not-allowed' : 'pointer' }}
              >
                {fetchingPrices ? 'Updating...' : 'Update Prices'}
              </button>
            </div>
          )}

          {[
            { label: 'THB Holdings', items: thbHoldings, cur: 'THB' },
            { label: 'USD Holdings', items: usdHoldings, cur: 'USD' },
          ].filter((g) => g.items.length > 0).map((group) => (
            <div key={group.label} style={{ marginBottom: 16 }}>
              <p className="label" style={{ marginBottom: 8 }}>{group.label}</p>
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                {/* Header */}
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr auto', gap: 8, padding: '8px 16px', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Asset</span>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', textAlign: 'center' }}>Cost</span>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', textAlign: 'center' }}>Market Value</span>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', textAlign: 'center' }}>P&L</span>
                  <span style={{ width: 70 }} />
                </div>

                {group.items.map((h, i) => {
                  const priceData = prices[h.assetSymbol]
                  const marketValue = priceData ? priceData.price * h.quantity : null
                  const pnl = marketValue !== null ? marketValue - h.costBasis : null
                  const pnlPct = pnl !== null && h.costBasis > 0 ? (pnl / h.costBasis) * 100 : null
                  const avgCost = h.quantity > 0 ? h.costBasis / h.quantity : 0

                  if (editingStockId === h.id) {
                    return (
                      <div key={h.id} style={{ padding: '12px 16px', borderTop: i > 0 ? '1px solid var(--border)' : 'none' }}>
                        <HoldingEditForm
                          holding={h}
                          onSave={async (id, patch) => {
                            const err = await handleSaveHoldingEdit(id, patch)
                            if (!err) setEditingStockId(null)
                            return err
                          }}
                          onCancel={() => setEditingStockId(null)}
                        />
                      </div>
                    )
                  }

                  return (
                    <div key={h.id} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr auto', gap: 8, padding: '12px 16px', alignItems: 'center', borderTop: i > 0 ? '1px solid var(--border)' : 'none' }}>
                      {/* Asset info */}
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{h.assetSymbol}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                          {h.quantity} {h.assetType === 'stock' ? 'shares' : 'units'}
                          {priceData && ` · ${formatCurrency(priceData.price, h.currency)}/share`}
                        </div>
                        <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 1 }}>
                          Avg cost: {formatCurrency(avgCost, h.currency)}
                        </div>
                      </div>

                      {/* Cost basis */}
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 12, color: 'var(--text)' }}>{formatCurrency(h.costBasis, h.currency)}</div>
                      </div>

                      {/* Market value */}
                      <div style={{ textAlign: 'center' }}>
                        {marketValue !== null ? (
                          <div style={{ fontSize: 12, color: 'var(--text)', fontWeight: 500 }}>{formatCurrency(marketValue, h.currency)}</div>
                        ) : (
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</div>
                        )}
                      </div>

                      {/* P&L */}
                      <div style={{ textAlign: 'center' }}>
                        {pnl !== null && pnlPct !== null ? (
                          <>
                            <div style={{ fontSize: 12, fontWeight: 500, color: pnl >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                              {pnl >= 0 ? '+' : ''}{formatCurrency(pnl, h.currency)}
                            </div>
                            <div style={{ fontSize: 10, color: pnl >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                              {pnl >= 0 ? '+' : ''}{pnlPct.toFixed(2)}%
                            </div>
                          </>
                        ) : (
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</div>
                        )}
                      </div>

                      {/* Actions */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 70 }}>
                        <button
                          onClick={() => setEditingStockId(h.id)}
                          style={{ fontSize: 10, color: 'var(--text-muted)', background: 'none', border: '1px solid var(--border)', borderRadius: 4, padding: '4px 0', cursor: 'pointer', width: '100%' }}
                        >Edit</button>
                        <button
                          onClick={() => handleDeleteHolding(h.id)}
                          style={{ fontSize: 10, color: 'var(--negative)', background: 'none', border: '1px solid var(--border)', borderRadius: 4, padding: '4px 0', cursor: 'pointer', width: '100%' }}
                        >Remove</button>
                      </div>
                    </div>
                  )
                })}

                {/* Group totals */}
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr auto', gap: 8, padding: '10px 16px', borderTop: '1px solid var(--border)', background: 'var(--section-bg)' }}>
                  <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text)' }}>Total</span>
                  <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text)', textAlign: 'center' }}>
                    {formatCurrency(group.items.reduce((s, h) => s + h.costBasis, 0), group.cur)}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text)', textAlign: 'center' }}>
                    {(() => {
                      const total = group.items.reduce((s, h) => {
                        const p = prices[h.assetSymbol]
                        return s + (p ? p.price * h.quantity : h.costBasis)
                      }, 0)
                      return formatCurrency(total, group.cur)
                    })()}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 500, textAlign: 'center', color: (() => {
                    const totalCost = group.items.reduce((s, h) => s + h.costBasis, 0)
                    const totalMarket = group.items.reduce((s, h) => { const p = prices[h.assetSymbol]; return s + (p ? p.price * h.quantity : h.costBasis) }, 0)
                    return totalMarket >= totalCost ? 'var(--positive)' : 'var(--negative)'
                  })() }}>
                    {(() => {
                      const totalCost = group.items.reduce((s, h) => s + h.costBasis, 0)
                      const totalMarket = group.items.reduce((s, h) => { const p = prices[h.assetSymbol]; return s + (p ? p.price * h.quantity : h.costBasis) }, 0)
                      const pnl = totalMarket - totalCost
                      const pct = totalCost > 0 ? (pnl / totalCost) * 100 : 0
                      return `${pnl >= 0 ? '+' : ''}${pct.toFixed(2)}%`
                    })()}
                  </span>
                  <span style={{ width: 70 }} />
                </div>
              </div>
            </div>
          ))}

          {holdings.length === 0 && !loadingHoldings && (
            <div className="card" style={{ textAlign: 'center', padding: '32px 20px' }}>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 12px' }}>No holdings yet</p>
              <button onClick={() => { setSection('upload'); setScanType('transactions') }} className="pill pill-active" style={{ border: 'none', cursor: 'pointer' }}>
                Upload order screenshot
              </button>
            </div>
          )}
        </>
      )}

      {/* ══════════ ACTIVITY LOG ══════════ */}
      {section === 'activity' && (
        <div>
          <p className="label" style={{ marginBottom: 12 }}>User Activity</p>
          {activityLoading && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading...</p>}
          {!activityLoading && activityLogs.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: '32px 20px' }}>
              <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>No activity recorded yet</p>
            </div>
          )}
          {!activityLoading && activityLogs.length > 0 && (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              {activityLogs.map((log, i) => {
                const icons: Record<string, string> = {
                  'account.created': '＋', 'account.deleted': '✕', 'transactions.imported': '↓',
                  'holdings.updated': '↻', 'settings.changed': '⚙', 'statement.scanned': '⊙',
                }
                const colors: Record<string, string> = {
                  'account.created': 'var(--positive)', 'account.deleted': 'var(--negative)',
                  'transactions.imported': 'var(--positive)', 'holdings.updated': 'var(--warning)',
                }
                const time = new Date(log.createdAt)
                const timeStr = time.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })

                return (
                  <div key={log.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 16px', borderTop: i > 0 ? '1px solid var(--border)' : 'none' }}>
                    <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--section-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: colors[log.action] || 'var(--text-muted)', flexShrink: 0, marginTop: 2 }}>
                      {icons[log.action] || '•'}
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: 13, color: 'var(--text)', margin: 0 }}>{log.description}</p>
                      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{timeStr}</span>
                        <span style={{ fontSize: 9, color: 'var(--text-muted)', background: 'var(--section-bg)', padding: '1px 6px', borderRadius: 8 }}>{log.action}</span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ══════════ UPLOAD ══════════ */}
      {section === 'upload' && (
        <div className="card" style={{ padding: 20 }}>
          <p style={{ fontSize: 15, fontWeight: 500, color: 'var(--text)', margin: '0 0 16px' }}>Upload Screenshot</p>

          {uploadStep === 'idle' && (
            <>
              {/* Scan Type Selection */}
              <div style={{ marginBottom: 16 }}>
                <p className="label" style={{ marginBottom: 8 }}>What are you scanning?</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {SCAN_TYPE_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setScanType(t.id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px',
                        borderRadius: 8, width: '100%', textAlign: 'left',
                        border: scanType === t.id ? '2px solid var(--text)' : '1px solid var(--border)',
                        background: scanType === t.id ? 'var(--section-bg)' : 'var(--card)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{
                        width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                        background: scanType === t.id ? 'var(--text)' : 'var(--section-bg)',
                        color: scanType === t.id ? 'var(--bg)' : 'var(--text-muted)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 14, fontWeight: 500,
                      }}>
                        {t.icon}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: scanType === t.id ? 500 : 400, color: 'var(--text)' }}>{t.label}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{t.desc}</div>
                      </div>
                      <div style={{
                        width: 16, height: 16, borderRadius: '50%', flexShrink: 0,
                        border: scanType === t.id ? 'none' : '1.5px solid var(--border)',
                        background: scanType === t.id ? 'var(--text)' : 'transparent',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        {scanType === t.id && <span style={{ color: 'var(--bg)', fontSize: 9, fontWeight: 700 }}>✓</span>}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <DropZone onFiles={handleFiles} accept="image/*" platformType="investment" />

              <div style={{ marginTop: 12 }}>
                <ModelSelector models={models} selected={selectedModel} onSelect={setSelectedModel} />
              </div>
            </>
          )}

          {uploadStep === 'preview' && (
            <div>
              {/* Selected scan type badge */}
              <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="label" style={{ margin: 0 }}>Scanning:</span>
                <span style={{ fontSize: 12, color: 'var(--text)', fontWeight: 500 }}>
                  {SCAN_TYPE_OPTIONS.find((t) => t.id === scanType)?.label}
                </span>
                <button onClick={() => { setUploadStep('idle') }} style={{ fontSize: 10, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>change</button>
              </div>

              {/* Thumbnails */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                {filePreviews.map((url, i) => url && (
                  <div key={i} style={{ width: 100, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
                    <img src={url} alt="" style={{ width: '100%', height: 70, objectFit: 'cover', display: 'block' }} />
                    <div style={{ padding: 3, textAlign: 'center' }}>
                      <button onClick={() => {
                        const next = uploadFiles.filter((_, j) => j !== i)
                        if (next.length === 0) { setUploadStep('idle'); setUploadFiles([]) }
                        else setUploadFiles(next)
                      }} style={{ fontSize: 9, color: 'var(--negative)', background: 'none', border: 'none', cursor: 'pointer' }}>Remove</button>
                    </div>
                  </div>
                ))}
                <label style={{
                  width: 100, height: 90, borderRadius: 6, border: '1.5px dashed var(--border)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                  fontSize: 10, color: 'var(--text-muted)',
                }}>
                  + More
                  <input type="file" accept="image/*" multiple onChange={(e) => {
                    setUploadFiles([...uploadFiles, ...Array.from(e.target.files || [])])
                  }} style={{ display: 'none' }} />
                </label>
              </div>

              {scanError && <p style={{ fontSize: 12, color: 'var(--negative)', margin: '8px 0' }}>{scanError}</p>}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                <button onClick={() => { resetUpload() }} style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}>Cancel</button>
                <button onClick={handleScan} className="pill pill-active" style={{ border: 'none', cursor: 'pointer', padding: '8px 16px' }}>
                  Scan {uploadFiles.length} screenshot{uploadFiles.length !== 1 ? 's' : ''}
                </button>
              </div>
            </div>
          )}

          {uploadStep === 'scanning' && (
            <ScanProgress modelName={models.find((m) => m.id === selectedModel)?.name || ''} fileName={`${uploadFiles.length} screenshot${uploadFiles.length !== 1 ? 's' : ''}`} />
          )}

          {uploadStep === 'review' && scanResult?.type === 'holdings' && (
            <ReviewHoldings
              holdings={scanResult.holdings || []}
              cashBalances={scanResult.cashBalances || []}
              holdingDedup={scanResult.holdingDedup || []}
              onConfirm={handleConfirmHoldings}
              onCancel={resetUpload}
            />
          )}

          {uploadStep === 'review' && scanResult?.type === 'transactions' && (
            <ReviewTransactions
              results={scanResult.results || []}
              onConfirm={handleConfirmTransactions}
              onCancel={resetUpload}
              onRescan={() => setUploadStep('preview')}
            />
          )}

          {/* Stock Orders: show transactions + holdings summary */}
          {uploadStep === 'review' && scanResult?.type === 'stock_orders' && (
            <div>
              {/* Holdings that will be created/updated */}
              {scanResult.holdings?.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <p className="label" style={{ marginBottom: 8 }}>Stock Positions</p>
                  <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                    {scanResult.holdings.map((h: any, i: number) => {
                      const isUpdate = scanResult.holdingDedup?.find((d: any) => d.ticker === h.ticker)?.isUpdate
                      return (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', padding: '10px 16px', borderTop: i > 0 ? '1px solid var(--border)' : 'none', gap: 10 }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{h.ticker}</div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                              {h.quantity > 0 ? 'BUY' : 'SELL'} {Math.abs(h.quantity)} shares · {h.assetType}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 12, color: 'var(--text)' }}>{formatCurrency(h.costBasis, h.currency)}</div>
                          </div>
                          <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 8, background: isUpdate ? 'var(--section-bg)' : 'rgba(122,155,118,0.15)', color: isUpdate ? 'var(--text-muted)' : 'var(--positive)' }}>
                            {isUpdate ? 'update' : 'new'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Transactions (cash flow) */}
              {scanResult.results?.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <p className="label" style={{ marginBottom: 8 }}>Cash Flow</p>
                  <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                    {scanResult.results.map((r: any, i: number) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', padding: '10px 16px', borderTop: i > 0 ? '1px solid var(--border)' : 'none', gap: 10 }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: r.item.amount >= 0 ? 'var(--positive)' : 'var(--negative)', opacity: 0.6, flexShrink: 0 }} />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 12, color: 'var(--text)' }}>{r.item.description}</div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{r.item.date}</div>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 500, color: r.item.amount >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                          {r.item.amount >= 0 ? '+' : ''}{formatCurrency(r.item.amount, r.item.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <button onClick={resetUpload} style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}>Cancel</button>
                <button
                  onClick={() => {
                    const txns = scanResult.results?.map((r: any) => r.item) || []
                    handleConfirmStockOrders(txns)
                  }}
                  className="pill pill-active"
                  style={{ border: 'none', cursor: 'pointer', padding: '8px 16px' }}
                >
                  Confirm {scanResult.holdings?.length || 0} stocks + {scanResult.results?.length || 0} transactions
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
