'use client'

import { useEffect, useState } from 'react'
import { DropZone } from '@/components/upload/drop-zone'
import { ModelSelector } from '@/components/upload/model-selector'
import { ScanProgress } from '@/components/upload/scan-progress'
import { ReviewTransactions } from '@/components/upload/review-transactions'
import { ReviewHoldings } from '@/components/upload/review-holdings'
import type {
  DedupResult,
  ExtractedCash,
  ExtractedHolding,
  ExtractedTransaction,
  ScanResult,
} from '@/types'

// ─── Types from API responses ─────────────────────────────────────────────────

interface Platform {
  id: string
  name: string
  type: string // 'investment' | 'bank' | 'credit' | …
}

interface Account {
  id: string
  name: string
  platformId: string
  platform: Platform
}

// ─── Step type ────────────────────────────────────────────────────────────────

type Step = 'upload' | 'scanning' | 'review'

const AVAILABLE_MODELS = ['gemini-2.5-pro', 'gemini-2.0-flash', 'gpt-4o']

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function UploadPage() {
  // Data
  const [platforms, setPlatforms] = useState<Platform[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])

  // Selections
  const [platformId, setPlatformId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [model, setModel] = useState(AVAILABLE_MODELS[0])
  const [files, setFiles] = useState<File[]>([])

  // Flow state
  const [step, setStep] = useState<Step>('upload')
  const [scanResult, setScanResult] = useState<ScanResult | null>(null)
  const [txnResults, setTxnResults] = useState<DedupResult<ExtractedTransaction>[]>([])
  const [holdingResults, setHoldingResults] = useState<ExtractedHolding[]>([])
  const [cashResults, setCashResults] = useState<ExtractedCash[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [scanFileName, setScanFileName] = useState('')

  // ─── Fetch platforms & accounts on mount ────────────────────────────────────

  useEffect(() => {
    fetch('/api/platforms')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setPlatforms(data)
      })
      .catch(() => {})

    fetch('/api/accounts')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setAccounts(data)
      })
      .catch(() => {})
  }, [])

  // ─── Derived ────────────────────────────────────────────────────────────────

  const selectedPlatform = platforms.find((p) => p.id === platformId)
  const isInvestment = selectedPlatform?.type === 'investment'

  const filteredAccounts = accountId
    ? accounts
    : accounts.filter((a) => a.platformId === platformId)

  // ─── Handlers ───────────────────────────────────────────────────────────────

  const handleFiles = (incoming: File[]) => {
    setFiles(incoming)
    setErrorMsg(null)
  }

  const handleScan = async () => {
    if (!files.length || !platformId) return
    if (!isInvestment && !accountId) return

    setErrorMsg(null)
    setStep('scanning')
    setScanFileName(files.map((f) => f.name).join(', '))

    const formData = new FormData()
    files.forEach((f) => formData.append('files', f))
    formData.append('platformId', platformId)
    if (accountId) formData.append('accountId', accountId)
    formData.append('model', model)

    try {
      const res = await fetch('/api/scan', { method: 'POST', body: formData })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error || `Scan failed (${res.status})`)
      }
      const data: {
        transactions?: DedupResult<ExtractedTransaction>[]
        holdings?: ExtractedHolding[]
        cashBalances?: ExtractedCash[]
      } = await res.json()

      setTxnResults(data.transactions ?? [])
      setHoldingResults(data.holdings ?? [])
      setCashResults(data.cashBalances ?? [])
      setStep('review')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unexpected error')
      setStep('upload')
    }
  }

  const handleConfirmTransactions = async (selected: ExtractedTransaction[]) => {
    if (!accountId) return
    setErrorMsg(null)
    try {
      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId, transactions: selected }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error || `Import failed (${res.status})`)
      }
      setSuccessMsg(`${selected.length} transaction${selected.length !== 1 ? 's' : ''} imported.`)
      resetFlow()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unexpected error')
    }
  }

  const handleConfirmHoldings = async () => {
    if (!platformId) return
    setErrorMsg(null)
    try {
      const res = await fetch('/api/holdings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platformId,
          holdings: holdingResults,
          cashBalances: cashResults,
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error || `Holdings update failed (${res.status})`)
      }
      setSuccessMsg('Holdings updated.')
      resetFlow()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unexpected error')
    }
  }

  const handleRescan = () => {
    setStep('upload')
    setScanResult(null)
    setTxnResults([])
    setHoldingResults([])
    setCashResults([])
    setErrorMsg(null)
  }

  const resetFlow = () => {
    setStep('upload')
    setFiles([])
    setScanResult(null)
    setTxnResults([])
    setHoldingResults([])
    setCashResults([])
  }

  // ─── Render ──────────────────────────────────────────────────────────────────

  const canScan = files.length > 0 && platformId && (isInvestment || accountId)

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '28px' }}>
        <h1
          style={{
            fontSize: '20px',
            fontWeight: 600,
            color: 'var(--text)',
            margin: '0 0 4px',
          }}
        >
          Upload Statement
        </h1>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
          Scan a bank statement or investment screenshot.
        </p>
      </div>

      {/* Success banner */}
      {successMsg && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            backgroundColor: 'rgba(122,155,118,0.15)',
            color: 'var(--positive)',
            fontSize: '13px',
            fontWeight: 500,
            marginBottom: '16px',
          }}
        >
          {successMsg}
          <button
            onClick={() => setSuccessMsg(null)}
            style={{
              float: 'right',
              background: 'none',
              border: 'none',
              color: 'var(--positive)',
              cursor: 'pointer',
              padding: 0,
              fontWeight: 700,
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* Error banner */}
      {errorMsg && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            backgroundColor: 'rgba(196,120,106,0.12)',
            color: 'var(--negative)',
            fontSize: '13px',
            fontWeight: 500,
            marginBottom: '16px',
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* ── Step: upload ──────────────────────────────────────────────────── */}
      {step === 'upload' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Platform selector */}
          <div>
            <p className="label" style={{ marginBottom: '8px' }}>
              Platform
            </p>
            <select
              value={platformId}
              onChange={(e) => {
                setPlatformId(e.target.value)
                setAccountId('')
              }}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                backgroundColor: 'var(--bg)',
                color: 'var(--text)',
                fontSize: '13px',
                appearance: 'auto',
              }}
            >
              <option value="">Select platform…</option>
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Account selector — only for non-investment */}
          {platformId && !isInvestment && (
            <div>
              <p className="label" style={{ marginBottom: '8px' }}>
                Account
              </p>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  backgroundColor: 'var(--bg)',
                  color: 'var(--text)',
                  fontSize: '13px',
                  appearance: 'auto',
                }}
              >
                <option value="">Select account…</option>
                {filteredAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Model selector */}
          <div>
            <p className="label" style={{ marginBottom: '8px' }}>
              AI Model
            </p>
            <ModelSelector
              models={AVAILABLE_MODELS}
              selected={model}
              onSelect={setModel}
            />
          </div>

          {/* Drop zone */}
          {platformId && (
            <div>
              <p className="label" style={{ marginBottom: '8px' }}>
                File
              </p>
              <DropZone
                onFiles={handleFiles}
                accept={isInvestment ? 'image/*' : 'application/pdf'}
                platformType={isInvestment ? 'investment' : 'bank'}
              />
              {files.length > 0 && (
                <div style={{ marginTop: '8px' }}>
                  {files.map((f, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        backgroundColor: 'var(--section-bg)',
                        marginBottom: '4px',
                      }}
                    >
                      <span style={{ fontSize: '12px', color: 'var(--text)' }}>{f.name}</span>
                      <button
                        onClick={() =>
                          setFiles((prev) => prev.filter((_, j) => j !== i))
                        }
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          fontSize: '14px',
                          padding: '0 2px',
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Scan button */}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={handleScan}
              disabled={!canScan}
              style={{
                padding: '9px 20px',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: '8px',
                border: 'none',
                backgroundColor: canScan ? 'var(--text)' : 'var(--section-bg)',
                color: canScan ? 'var(--bg)' : 'var(--text-muted)',
                cursor: canScan ? 'pointer' : 'default',
                transition: 'all 0.15s ease',
              }}
            >
              Scan
            </button>
          </div>
        </div>
      )}

      {/* ── Step: scanning ────────────────────────────────────────────────── */}
      {step === 'scanning' && (
        <div className="card" style={{ textAlign: 'center' }}>
          <ScanProgress modelName={model} fileName={scanFileName} />
        </div>
      )}

      {/* ── Step: review ──────────────────────────────────────────────────── */}
      {step === 'review' && (
        <>
          {txnResults.length > 0 && (
            <ReviewTransactions
              results={txnResults}
              onConfirm={handleConfirmTransactions}
              onCancel={resetFlow}
              onRescan={handleRescan}
            />
          )}
          {holdingResults.length > 0 && (
            <ReviewHoldings
              holdings={holdingResults}
              cashBalances={cashResults}
              onConfirm={handleConfirmHoldings}
              onCancel={resetFlow}
              onRescan={handleRescan}
            />
          )}
          {txnResults.length === 0 && holdingResults.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
              <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: '0 0 16px' }}>
                No transactions or holdings were extracted.
              </p>
              <button
                onClick={handleRescan}
                style={{
                  padding: '8px 16px',
                  fontSize: '13px',
                  fontWeight: 500,
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  backgroundColor: 'transparent',
                  color: 'var(--text)',
                  cursor: 'pointer',
                }}
              >
                Try again
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
