'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { formatThb } from '@/lib/currency'
import { DropZone } from '@/components/upload/drop-zone'
import { ModelSelector } from '@/components/upload/model-selector'
import { ScanProgress } from '@/components/upload/scan-progress'
import { ReviewTransactions } from '@/components/upload/review-transactions'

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
  foreignCurrency?: string | null
  fxRate?: number | null
}

interface Account {
  id: string
  name: string
  balance: number
  type: string
  lastUpdated: string | null
  creditLimit: number | null
  dueDate: string | null
  platform: Platform
  transactions: Transaction[]
}

type Filter = 'all' | 'in' | 'out'

function groupByDate(transactions: Transaction[]): Record<string, Transaction[]> {
  const groups: Record<string, Transaction[]> = {}
  for (const txn of transactions) {
    const date = new Date(txn.date).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
    if (!groups[date]) groups[date] = []
    groups[date].push(txn)
  }
  return groups
}

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [account, setAccount] = useState<Account | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('all')
  const [uploadStep, setUploadStep] = useState<'idle' | 'upload' | 'scanning' | 'review'>('idle')
  const [selectedModel, setSelectedModel] = useState('gemini')
  const [scanResult, setScanResult] = useState<any>(null)
  const [uploadFiles, setUploadFiles] = useState<File[]>([])
  const [scanError, setScanError] = useState('')

  const models = [
    { id: 'gemini', name: 'Gemini' },
    { id: 'minimax', name: 'Minimax' },
    { id: 'ollama', name: 'Ollama' },
  ]

  async function handleUploadFiles(files: File[]) {
    if (!account) return
    setUploadFiles(files)
    setUploadStep('scanning')
    setScanError('')

    const formData = new FormData()
    files.forEach((f) => formData.append('files', f))
    formData.append('model', selectedModel)
    formData.append('platformId', account.platform.id)
    formData.append('accountId', account.id)

    try {
      const res = await fetch('/api/scan', { method: 'POST', body: formData })
      const data = await res.json()

      if (!res.ok) {
        setScanError(data.error || `Scan failed (${res.status})`)
        setUploadStep('upload')
        return
      }

      setScanResult(data)
      setUploadStep('review')
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Network error — could not reach scanner')
      setUploadStep('upload')
    }
  }

  async function handleConfirmTransactions(transactions: any[]) {
    if (!account) return
    await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: account.id,
        transactions,
        metadata: scanResult?.metadata,
      }),
    })
    // Reload account data
    setUploadStep('idle')
    setScanResult(null)
    setUploadFiles([])
    fetch(`/api/accounts/${id}`)
      .then((r) => r.json())
      .then((data) => { if (data?.id) setAccount(data) })
  }

  useEffect(() => {
    if (!id) return
    fetch(`/api/accounts/${id}`)
      .then((r) => r.json())
      .then((data) => {
        if (data && data.id) setAccount(data)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div style={{ paddingTop: '40px', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Loading…</p>
      </div>
    )
  }

  if (!account) {
    return (
      <div style={{ paddingTop: '40px', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Account not found.</p>
        <Link
          href="/accounts"
          style={{ fontSize: '13px', color: 'var(--text-muted)', textDecoration: 'none' }}
        >
          ← Accounts
        </Link>
      </div>
    )
  }

  const filteredTransactions = account.transactions.filter((txn) => {
    if (filter === 'in') return txn.amount > 0
    if (filter === 'out') return txn.amount < 0
    return true
  })

  const grouped = groupByDate(filteredTransactions)
  const dateKeys = Object.keys(grouped)

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto' }}>
      {/* Back link */}
      <Link
        href="/accounts"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          fontSize: '13px',
          color: 'var(--text-muted)',
          textDecoration: 'none',
          marginBottom: '20px',
        }}
      >
        ← Accounts
      </Link>

      {/* Account header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '28px' }}>
        {/* Brand badge */}
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: '12px',
            backgroundColor: account.platform.brandColor,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span
            style={{
              fontSize: '16px',
              fontWeight: 700,
              color: '#fff',
              lineHeight: 1,
            }}
          >
            {account.platform.name.charAt(0).toUpperCase()}
          </span>
        </div>

        {/* Name + balance */}
        <div>
          <p
            style={{
              fontSize: '14px',
              color: 'var(--text-muted)',
              margin: '0 0 2px',
            }}
          >
            {account.platform.name}
          </p>
          <p
            style={{
              fontSize: '15px',
              fontWeight: 500,
              color: 'var(--text)',
              margin: '0 0 4px',
            }}
          >
            {account.name}
          </p>
          <p
            style={{
              fontSize: '24px',
              fontWeight: 300,
              color: 'var(--text)',
              margin: 0,
              letterSpacing: '-0.5px',
            }}
          >
            {formatThb(account.balance)}
          </p>
        </div>
      </div>

      {/* Filter pills */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
        {(['all', 'in', 'out'] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={filter === f ? 'pill pill-active' : 'pill pill-inactive'}
            style={{
              border: 'none',
              cursor: 'pointer',
              textTransform: 'capitalize',
            }}
          >
            {f === 'all' ? 'All' : f === 'in' ? 'In' : 'Out'}
          </button>
        ))}
      </div>

      {/* Transaction list */}
      {filteredTransactions.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '40px 20px',
            color: 'var(--text-muted)',
            fontSize: '14px',
          }}
        >
          No transactions found.
        </div>
      ) : (
        <div style={{ marginBottom: '28px' }}>
          {dateKeys.map((date) => (
            <div key={date} style={{ marginBottom: '4px' }}>
              {/* Date section header */}
              <div
                style={{
                  padding: '6px 12px',
                  backgroundColor: 'var(--section-bg)',
                  borderRadius: '6px',
                  marginBottom: '2px',
                }}
              >
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 500,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                  }}
                >
                  {date}
                </span>
              </div>

              {/* Transactions for this date */}
              {grouped[date].map((txn) => (
                <div
                  key={txn.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0, paddingRight: '12px' }}>
                    <p
                      style={{
                        fontSize: '13px',
                        color: 'var(--text)',
                        margin: 0,
                        lineHeight: 1.4,
                      }}
                    >
                      {txn.description}
                    </p>
                    {txn.foreignCurrency && txn.fxRate && (
                      <p
                        style={{
                          fontSize: '11px',
                          color: 'var(--text-muted)',
                          margin: '3px 0 0',
                        }}
                      >
                        {txn.foreignCurrency} · rate {txn.fxRate.toFixed(4)}
                      </p>
                    )}
                  </div>
                  <p
                    style={{
                      fontSize: '13px',
                      fontWeight: 500,
                      color: txn.amount >= 0 ? 'var(--positive)' : 'var(--negative)',
                      margin: 0,
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {txn.amount >= 0 ? '+' : ''}
                    {formatThb(txn.amount)}
                  </p>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Upload section */}
      <div style={{ marginBottom: 40 }}>
        <div className="divider" style={{ margin: '24px 0' }} />

        {uploadStep === 'idle' && (
          <div
            style={{
              border: '1.5px dashed var(--border)',
              borderRadius: 12,
              padding: 20,
              textAlign: 'center',
            }}
          >
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 12px' }}>
              Have a newer statement?
            </p>
            <button
              onClick={() => setUploadStep('upload')}
              className="pill pill-active"
              style={{ border: 'none', cursor: 'pointer' }}
            >
              Upload statement
            </button>
          </div>
        )}

        {uploadStep === 'upload' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <p className="label">Upload Statement</p>
              <button
                onClick={() => { setUploadStep('idle'); setScanError('') }}
                style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
              >
                Cancel
              </button>
            </div>

            {scanError && (
              <div
                style={{
                  padding: '10px 14px',
                  marginBottom: 12,
                  borderRadius: 8,
                  background: 'var(--warning-bg)',
                  border: '1px solid var(--negative)',
                  fontSize: 13,
                  color: 'var(--negative)',
                }}
              >
                {scanError}
              </div>
            )}

            <DropZone
              onFiles={handleUploadFiles}
              accept={account.type === 'credit_card' || account.type === 'savings' ? '.pdf' : 'image/*'}
              platformType={account.type === 'credit_card' || account.type === 'savings' ? 'bank' : 'investment'}
            />
            <div style={{ marginTop: 12 }}>
              <ModelSelector models={models} selected={selectedModel} onSelect={setSelectedModel} />
            </div>
          </div>
        )}

        {uploadStep === 'scanning' && (
          <ScanProgress
            step={2}
            modelName={models.find((m) => m.id === selectedModel)?.name || selectedModel}
            fileName={uploadFiles.map((f) => f.name).join(', ')}
          />
        )}

        {uploadStep === 'review' && scanResult?.type === 'transactions' && (
          <ReviewTransactions
            results={scanResult.results}
            onConfirm={handleConfirmTransactions}
            onCancel={() => { setUploadStep('idle'); setScanResult(null) }}
            onRescan={() => { setUploadStep('upload') }}
          />
        )}
      </div>
    </div>
  )
}
