'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useTheme } from '@/components/theme-provider'
import { formatThb, formatCurrency } from '@/lib/currency'
import { DropZone } from '@/components/upload/drop-zone'
import { ModelSelector } from '@/components/upload/model-selector'
import { ScanProgress } from '@/components/upload/scan-progress'
import { ReviewHoldings } from '@/components/upload/review-holdings'
import { ReviewTransactions } from '@/components/upload/review-transactions'

const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false })

interface Platform {
  id: string
  name: string
  type: string
  brandColor: string
}

interface Account {
  id: string
  name: string
  balance: number
  type: string
  currency: string
  initialBalance: number | null
  lastUpdated: string | null
  platform: Platform
}

interface Holding {
  id: string
  assetSymbol: string
  assetName: string
  quantity: number
  costBasis: number
  currency: string
  assetType: string
  updatedAt: string
  platform: { id: string; name: string }
}

interface DimeAccountDetailProps {
  account: Account
  onReload: () => void
}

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

// ── Determine Dime sub-type from account name ──
function getDimeType(name: string): 'save' | 'usd' | 'fcd' | 'stock' {
  const lower = name.toLowerCase()
  if (lower.includes('stock') || lower.includes('etf')) return 'stock'
  if (lower.includes('fcd')) return 'fcd'
  if (lower.includes('usd')) return 'usd'
  return 'save'
}

export function DimeAccountDetail({ account, onReload }: DimeAccountDetailProps) {
  const { resolvedTheme } = useTheme()
  const c = getColors(resolvedTheme)
  const dimeType = getDimeType(account.name)

  const [holdings, setHoldings] = useState<Holding[]>([])
  const [loadingHoldings, setLoadingHoldings] = useState(false)

  // Upload state
  const [uploadStep, setUploadStep] = useState<'idle' | 'preview' | 'scanning' | 'review'>('idle')
  const [selectedModel, setSelectedModel] = useState('gemini')
  const [scanType, setScanType] = useState<'auto' | 'balance' | 'holdings' | 'transactions'>('auto')
  const [uploadFiles, setUploadFiles] = useState<File[]>([])
  const [filePreviews, setFilePreviews] = useState<string[]>([])
  const [scanResult, setScanResult] = useState<any>(null)
  const [scanError, setScanError] = useState('')

  const SCAN_TYPES = [
    { id: 'auto' as const, label: 'Auto Detect', desc: 'AI decides what to extract' },
    { id: 'balance' as const, label: 'Cash Balance', desc: 'Extract current balance' },
    { id: 'holdings' as const, label: 'Stock Holdings', desc: 'Extract portfolio positions' },
    { id: 'transactions' as const, label: 'Transactions', desc: 'Extract buy/sell history' },
  ]

  // Load holdings for stock accounts
  useEffect(() => {
    if (dimeType === 'stock') {
      setLoadingHoldings(true)
      fetch(`/api/holdings`)
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setHoldings(data.filter((h: Holding) => h.platform.id === account.platform.id))
          }
        })
        .catch(() => {})
        .finally(() => setLoadingHoldings(false))
    }
  }, [dimeType, account.platform.id])

  // File previews
  useEffect(() => {
    if (uploadFiles.length === 0) { setFilePreviews([]); return }
    const urls = uploadFiles.map((f) => f.type.startsWith('image/') ? URL.createObjectURL(f) : '')
    setFilePreviews(urls)
    return () => urls.forEach((u) => { if (u) URL.revokeObjectURL(u) })
  }, [uploadFiles])

  function handleFiles(files: File[]) {
    setUploadFiles(files)
    setScanError('')
    setUploadStep('preview')
  }

  async function handleScan() {
    setUploadStep('scanning')
    const formData = new FormData()
    uploadFiles.forEach((f) => formData.append('files', f))
    formData.append('model', selectedModel)
    formData.append('platformId', account.platform.id)
    formData.append('accountId', account.id)
    if (scanType !== 'auto') formData.append('scanType', scanType)

    try {
      const res = await fetch('/api/scan', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok) { setScanError(data.error || 'Scan failed'); setUploadStep('preview'); return }
      if (!data.holdings?.length && !data.cashBalances?.length && !data.results?.length) {
        setScanError('No data found. Try a clearer screenshot.'); setUploadStep('preview'); return
      }
      setScanResult(data)
      setUploadStep('review')
    } catch { setScanError('Network error'); setUploadStep('preview') }
  }

  async function handleConfirmTransactions(transactions: any[]) {
    await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: account.id, transactions }),
    })
    setUploadStep('idle'); setScanResult(null); setUploadFiles([])
    onReload()
  }

  async function handleConfirmHoldings(h: any[], cash: any[]) {
    await fetch('/api/holdings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platformId: account.platform.id, holdings: h, cashBalances: cash }),
    })
    setUploadStep('idle'); setScanResult(null); setUploadFiles([])
    onReload()
    if (dimeType === 'stock') {
      // Reload holdings
      const res = await fetch('/api/holdings')
      const data = await res.json()
      if (Array.isArray(data)) setHoldings(data.filter((x: Holding) => x.platform.id === account.platform.id))
    }
  }

  const displayCurrency = account.currency || 'THB'

  // ── CASH TYPE (Save / USD / FCD) ──
  if (dimeType !== 'stock') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Balance Card */}
        <div className="card" style={{ textAlign: 'center', padding: '28px 20px' }}>
          <p className="label" style={{ marginBottom: 8 }}>
            {dimeType === 'save' ? 'Savings Balance' : dimeType === 'fcd' ? 'FCD Balance' : 'USD Holding'}
          </p>
          <p style={{ fontSize: 36, fontWeight: 300, color: 'var(--text)', margin: 0, letterSpacing: -1 }}>
            {formatCurrency(account.balance, displayCurrency)}
          </p>
          {account.initialBalance !== null && account.initialBalance !== account.balance && (
            <p style={{ fontSize: 12, color: account.balance >= account.initialBalance ? 'var(--positive)' : 'var(--negative)', marginTop: 6 }}>
              {account.balance >= account.initialBalance ? '+' : ''}
              {formatCurrency(account.balance - account.initialBalance, displayCurrency)} from initial
            </p>
          )}
          {dimeType === 'fcd' && (
            <div style={{ marginTop: 12, padding: '8px 16px', borderRadius: 20, background: 'var(--section-bg)', display: 'inline-block' }}>
              <span style={{ fontSize: 12, color: 'var(--positive)', fontWeight: 500 }}>4.5% interest</span>
            </div>
          )}
          {account.lastUpdated && (
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 8 }}>
              Last updated: {new Date(account.lastUpdated).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </p>
          )}
        </div>

        {/* Quick Info */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
          <div className="card" style={{ padding: 14 }}>
            <p className="label" style={{ marginBottom: 4 }}>Currency</p>
            <p style={{ fontSize: 18, fontWeight: 400, color: 'var(--text)', margin: 0 }}>{displayCurrency}</p>
          </div>
          <div className="card" style={{ padding: 14 }}>
            <p className="label" style={{ marginBottom: 4 }}>Account Type</p>
            <p style={{ fontSize: 14, fontWeight: 400, color: 'var(--text)', margin: 0 }}>
              {dimeType === 'save' ? 'Dime! Save' : dimeType === 'fcd' ? 'Dime! FCD' : 'Dime! USD'}
            </p>
          </div>
        </div>

        {/* Upload to Update Balance */}
        <div className="card" style={{ padding: 16 }}>
          <p className="label" style={{ marginBottom: 12 }}>Update Balance</p>

          {uploadStep === 'idle' && (
            <>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px' }}>
                Capture a screenshot showing your current balance
              </p>
              <DropZone onFiles={handleFiles} accept="image/*" platformType="investment" />
              <div style={{ marginTop: 12 }}>
                <ModelSelector models={models} selected={selectedModel} onSelect={setSelectedModel} />
              <div style={{ marginTop: 10 }}>
                <p className="label" style={{ marginBottom: 6 }}>Scan Type</p>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {SCAN_TYPES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setScanType(t.id)}
                      className={`pill ${scanType === t.id ? 'pill-active' : 'pill-inactive'}`}
                      style={{ border: 'none', cursor: 'pointer', fontSize: 11 }}
                      title={t.desc}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              </div>
            </>
          )}

          {uploadStep === 'preview' && (
            <div>
              {filePreviews.map((url, i) => url && (
                <div key={i} style={{ borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)', marginBottom: 8 }}>
                  <img src={url} alt="" style={{ width: '100%', maxHeight: 200, objectFit: 'contain', display: 'block', background: 'var(--section-bg)' }} />
                  <div style={{ padding: '6px 10px', display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{uploadFiles[i]?.name}</span>
                    <button onClick={() => { setUploadFiles([]); setUploadStep('idle') }} style={{ fontSize: 11, color: 'var(--negative)', background: 'none', border: 'none', cursor: 'pointer' }}>Remove</button>
                  </div>
                </div>
              ))}
              {scanError && <p style={{ fontSize: 12, color: 'var(--negative)', margin: '8px 0' }}>{scanError}</p>}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                <ModelSelector models={models} selected={selectedModel} onSelect={setSelectedModel} />
              <div style={{ marginTop: 10 }}>
                <p className="label" style={{ marginBottom: 6 }}>Scan Type</p>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {SCAN_TYPES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setScanType(t.id)}
                      className={`pill ${scanType === t.id ? 'pill-active' : 'pill-inactive'}`}
                      style={{ border: 'none', cursor: 'pointer', fontSize: 11 }}
                      title={t.desc}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
                <button onClick={handleScan} className="pill pill-active" style={{ border: 'none', cursor: 'pointer' }}>
                  Scan
                </button>
              </div>
            </div>
          )}

          {uploadStep === 'scanning' && (
            <ScanProgress modelName={models.find((m) => m.id === selectedModel)?.name || ''} fileName={uploadFiles[0]?.name || ''} />
          )}

          {uploadStep === 'review' && scanResult?.type === 'holdings' && (
            <ReviewHoldings
              holdings={scanResult.holdings || []}
              cashBalances={scanResult.cashBalances || []}
              holdingDedup={scanResult.holdingDedup || []}
              onConfirm={handleConfirmHoldings}
              onCancel={() => { setUploadStep('idle'); setScanResult(null); setUploadFiles([]) }}
            />
          )}
          {uploadStep === 'review' && scanResult?.type === 'transactions' && (
            <ReviewTransactions
              results={scanResult.results || []}
              onConfirm={handleConfirmTransactions}
              onCancel={() => { setUploadStep('idle'); setScanResult(null); setUploadFiles([]) }}
              onRescan={() => setUploadStep('preview')}
            />
          )}
        </div>
      </div>
    )
  }

  // ── STOCK TYPE ──
  const thbHoldings = holdings.filter((h) => h.currency === 'THB')
  const usdHoldings = holdings.filter((h) => h.currency === 'USD')
  const totalCost = holdings.reduce((s, h) => s + h.costBasis, 0)

  // Allocation data for donut
  const allocationData = holdings.map((h) => ({ name: h.assetSymbol, value: h.costBasis }))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Portfolio Summary */}
      <div className="card" style={{ textAlign: 'center', padding: '24px 20px' }}>
        <p className="label" style={{ marginBottom: 8 }}>Dime Stocks Portfolio</p>
        <p style={{ fontSize: 32, fontWeight: 300, color: 'var(--text)', margin: 0, letterSpacing: -1 }}>
          {formatThb(totalCost)}
        </p>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
          {holdings.length} holding{holdings.length !== 1 ? 's' : ''}
        </p>
      </div>

      {/* Allocation Chart */}
      {holdings.length > 0 && (
        <div className="card" style={{ padding: 16 }}>
          <p className="label" style={{ marginBottom: 8 }}>Allocation</p>
          <ReactECharts
            style={{ height: 200 }}
            option={{
              tooltip: {
                trigger: 'item', backgroundColor: c.text, borderWidth: 0,
                textStyle: { color: c.bg, fontSize: 11 },
                formatter: (p: any) => `${p.name}: ${formatThb(p.value)} (${p.percent}%)`,
              },
              series: [{
                type: 'pie', radius: ['40%', '68%'], center: ['40%', '50%'],
                data: allocationData, color: c.palette,
                label: { show: false },
                emphasis: { label: { show: true, fontSize: 12, color: c.text } },
              }],
              legend: {
                orient: 'vertical', right: 10, top: 'center',
                textStyle: { color: c.muted, fontSize: 10 }, itemWidth: 8, itemHeight: 8, itemGap: 6,
              },
            }}
          />
        </div>
      )}

      {/* Holdings List */}
      {loadingHoldings && <p style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center' }}>Loading holdings...</p>}

      {thbHoldings.length > 0 && (
        <div>
          <p className="label" style={{ marginBottom: 8 }}>THB Holdings</p>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {thbHoldings.map((h, i) => (
              <div key={h.id} style={{
                display: 'flex', alignItems: 'center', padding: '12px 16px', gap: 12,
                borderTop: i > 0 ? '1px solid var(--border)' : 'none',
              }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{h.assetSymbol}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{h.assetType} · {h.quantity} units</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 13, color: 'var(--text)' }}>{formatThb(h.costBasis)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {usdHoldings.length > 0 && (
        <div>
          <p className="label" style={{ marginBottom: 8 }}>USD Holdings</p>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {usdHoldings.map((h, i) => (
              <div key={h.id} style={{
                display: 'flex', alignItems: 'center', padding: '12px 16px', gap: 12,
                borderTop: i > 0 ? '1px solid var(--border)' : 'none',
              }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{h.assetSymbol}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{h.assetType} · {h.quantity} shares</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 13, color: 'var(--text)' }}>{formatCurrency(h.costBasis, 'USD')}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {holdings.length === 0 && !loadingHoldings && (
        <div className="card" style={{ textAlign: 'center', padding: '24px 20px' }}>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 12px' }}>No holdings yet</p>
        </div>
      )}

      {/* Upload Screenshots */}
      <div className="card" style={{ padding: 16 }}>
        <p className="label" style={{ marginBottom: 12 }}>
          {holdings.length > 0 ? 'Update Holdings' : 'Import Holdings'}
        </p>

        {uploadStep === 'idle' && (
          <>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px' }}>
              Capture screenshots of your Dime stock portfolio
            </p>
            <DropZone onFiles={handleFiles} accept="image/*" platformType="investment" />
            <div style={{ marginTop: 12 }}>
              <ModelSelector models={models} selected={selectedModel} onSelect={setSelectedModel} />
              <div style={{ marginTop: 10 }}>
                <p className="label" style={{ marginBottom: 6 }}>Scan Type</p>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {SCAN_TYPES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setScanType(t.id)}
                      className={`pill ${scanType === t.id ? 'pill-active' : 'pill-inactive'}`}
                      style={{ border: 'none', cursor: 'pointer', fontSize: 11 }}
                      title={t.desc}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {uploadStep === 'preview' && (
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              {filePreviews.map((url, i) => url && (
                <div key={i} style={{ width: 120, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
                  <img src={url} alt="" style={{ width: '100%', height: 80, objectFit: 'cover', display: 'block' }} />
                  <div style={{ padding: 4, textAlign: 'center' }}>
                    <button onClick={() => {
                      const next = uploadFiles.filter((_, j) => j !== i)
                      if (next.length === 0) { setUploadStep('idle'); setUploadFiles([]) }
                      else setUploadFiles(next)
                    }} style={{ fontSize: 9, color: 'var(--negative)', background: 'none', border: 'none', cursor: 'pointer' }}>Remove</button>
                  </div>
                </div>
              ))}
              <label style={{
                width: 120, height: 100, borderRadius: 6, border: '1.5px dashed var(--border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                fontSize: 11, color: 'var(--text-muted)',
              }}>
                + More
                <input type="file" accept="image/*" multiple onChange={(e) => {
                  const more = Array.from(e.target.files || [])
                  setUploadFiles([...uploadFiles, ...more])
                }} style={{ display: 'none' }} />
              </label>
            </div>
            {scanError && <p style={{ fontSize: 12, color: 'var(--negative)', margin: '8px 0' }}>{scanError}</p>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button onClick={() => { setUploadStep('idle'); setUploadFiles([]) }} style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}>Cancel</button>
              <button onClick={handleScan} className="pill pill-active" style={{ border: 'none', cursor: 'pointer' }}>
                Scan {uploadFiles.length} screenshot{uploadFiles.length !== 1 ? 's' : ''}
              </button>
            </div>
          </div>
        )}

        {uploadStep === 'scanning' && (
          <ScanProgress modelName={models.find((m) => m.id === selectedModel)?.name || ''} fileName={`${uploadFiles.length} screenshot${uploadFiles.length !== 1 ? 's' : ''}`} />
        )}

        {uploadStep === 'review' && scanResult && (
          <ReviewHoldings
            holdings={scanResult.holdings || []}
            cashBalances={scanResult.cashBalances || []}
            holdingDedup={scanResult.holdingDedup || []}
            onConfirm={handleConfirmHoldings}
            onCancel={() => { setUploadStep('idle'); setScanResult(null); setUploadFiles([]) }}
          />
        )}
      </div>
    </div>
  )
}
