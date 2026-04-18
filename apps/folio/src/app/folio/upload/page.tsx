'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { DropZone } from '@/components/folio/upload/drop-zone'
import { ModelSelector } from '@/components/folio/upload/model-selector'
import { ScanProgress } from '@/components/folio/upload/scan-progress'
import { ReviewTransactions } from '@/components/folio/upload/review-transactions'
import { ReviewHoldings } from '@/components/folio/upload/review-holdings'

interface Platform {
  id: string
  name: string
  type: string
  brandColor: string
}

interface Account {
  id: string
  name: string
  type: string
  balance: number
  platform: Platform
}

type Step = 'select-account' | 'upload' | 'scanning' | 'review'

const models = [
  { id: 'gemini', name: 'Gemini' },
  { id: 'minimax', name: 'Minimax' },
  { id: 'ollama', name: 'Ollama' },
]

export default function UploadPage() {
  const router = useRouter()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loading, setLoading] = useState(true)
  const [step, setStep] = useState<Step>('select-account')
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null)
  const [selectedModel, setSelectedModel] = useState('gemini')
  const [files, setFiles] = useState<File[]>([])
  const [scanResult, setScanResult] = useState<any>(null)

  useEffect(() => {
    fetch('/api/folio/accounts')
      .then((r) => r.json())
      .then((data) => { if (Array.isArray(data)) setAccounts(data) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  // Group accounts by platform type
  const bankAccounts = accounts.filter((a) => a.type === 'savings')
  const creditCards = accounts.filter((a) => a.type === 'credit_card')
  const investmentAccounts = accounts.filter((a) => a.platform.type === 'investment')

  function handleSelectAccount(account: Account) {
    setSelectedAccount(account)
    setStep('upload')
  }

  async function handleFiles(newFiles: File[]) {
    if (!selectedAccount) return
    setFiles(newFiles)
    setStep('scanning')

    const formData = new FormData()
    newFiles.forEach((f) => formData.append('files', f))
    formData.append('model', selectedModel)
    formData.append('platformId', selectedAccount.platform.id)
    formData.append('accountId', selectedAccount.id)

    try {
      const res = await fetch('/api/folio/scan', { method: 'POST', body: formData })
      const data = await res.json()
      setScanResult(data)
      setStep('review')
    } catch {
      setStep('upload')
    }
  }

  async function handleConfirmTransactions(transactions: any[]) {
    if (!selectedAccount) return
    await fetch('/api/folio/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId: selectedAccount.id,
        transactions,
        metadata: scanResult?.metadata,
      }),
    })
    router.push(`/accounts/${selectedAccount.id}`)
  }

  async function handleConfirmHoldings(holdings: any[], cash: any[]) {
    if (!selectedAccount) return
    await fetch('/api/folio/holdings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platformId: selectedAccount.platform.id,
        accountId: selectedAccount.id,
        holdings,
        cashBalances: cash,
      }),
    })
    router.push(`/accounts/${selectedAccount.id}`)
  }

  function resetUpload() {
    setStep('select-account')
    setSelectedAccount(null)
    setScanResult(null)
    setFiles([])
  }

  if (loading) {
    return (
      <div style={{ paddingTop: 40, textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Loading...</p>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 540, margin: '0 auto' }}>

      {/* Step 1: Select Account */}
      {step === 'select-account' && (
        <>
          <div className="label" style={{ marginBottom: 6 }}>Upload</div>
          <h1 style={{ fontSize: 20, fontWeight: 300, color: 'var(--text)', margin: '0 0 4px' }}>
            Scan a statement
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 24px' }}>
            Select which account to update
          </p>

          {accounts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px' }}>
              <p style={{ fontSize: 14, color: 'var(--text-muted)', margin: '0 0 12px' }}>
                No accounts yet. Create an account first.
              </p>
              <Link
                href="/accounts"
                className="pill pill-active"
                style={{ textDecoration: 'none', border: 'none' }}
              >
                Go to Accounts
              </Link>
            </div>
          ) : (
            <>
              {/* Bank Accounts */}
              {bankAccounts.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <p className="label" style={{ marginBottom: 8 }}>Bank Accounts</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {bankAccounts.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => handleSelectAccount(a)}
                        className="card"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          cursor: 'pointer',
                          textAlign: 'left',
                          border: '1px solid var(--border)',
                          padding: '12px 16px',
                        }}
                      >
                        <div
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            background: a.platform.brandColor,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#fff',
                            flexShrink: 0,
                          }}
                        >
                          {a.platform.name.charAt(0)}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{a.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{a.platform.name} · PDF statement</div>
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>›</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Credit Cards */}
              {creditCards.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <p className="label" style={{ marginBottom: 8 }}>Credit Cards</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {creditCards.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => handleSelectAccount(a)}
                        className="card"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          cursor: 'pointer',
                          textAlign: 'left',
                          border: '1px solid var(--border)',
                          padding: '12px 16px',
                        }}
                      >
                        <div
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            background: a.platform.brandColor,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#fff',
                            flexShrink: 0,
                          }}
                        >
                          {a.platform.name.charAt(0)}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{a.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{a.platform.name} · PDF statement</div>
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>›</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Investment Accounts */}
              {investmentAccounts.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <p className="label" style={{ marginBottom: 8 }}>Investment Platforms</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {investmentAccounts.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => handleSelectAccount(a)}
                        className="card"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          cursor: 'pointer',
                          textAlign: 'left',
                          border: '1px solid var(--border)',
                          padding: '12px 16px',
                        }}
                      >
                        <div
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            background: a.platform.brandColor,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#fff',
                            flexShrink: 0,
                          }}
                        >
                          {a.platform.name.charAt(0)}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{a.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{a.platform.name} · Screenshots</div>
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>›</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Step 2: Upload File */}
      {step === 'upload' && selectedAccount && (
        <>
          <button
            onClick={resetUpload}
            style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', marginBottom: 16 }}
          >
            ← Back to accounts
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: selectedAccount.platform.brandColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
                fontWeight: 700,
                color: '#fff',
              }}
            >
              {selectedAccount.platform.name.charAt(0)}
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--text)' }}>
                Upload to {selectedAccount.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {selectedAccount.platform.name}
              </div>
            </div>
          </div>

          <DropZone
            onFiles={handleFiles}
            accept={selectedAccount.platform.type === 'investment' ? 'image/*' : '.pdf'}
            platformType={selectedAccount.platform.type === 'investment' ? 'investment' : 'bank'}
          />

          <div style={{ marginTop: 16 }}>
            <ModelSelector models={models} selected={selectedModel} onSelect={setSelectedModel} />
          </div>
        </>
      )}

      {/* Step 3: Scanning */}
      {step === 'scanning' && (
        <ScanProgress
          step={2}
          modelName={models.find((m) => m.id === selectedModel)?.name || selectedModel}
          fileName={files.map((f) => f.name).join(', ')}
        />
      )}

      {/* Step 4: Review */}
      {step === 'review' && scanResult?.type === 'transactions' && (
        <ReviewTransactions
          results={scanResult.results}
          onConfirm={handleConfirmTransactions}
          onCancel={resetUpload}
          onRescan={() => { setStep('upload') }}
        />
      )}

      {step === 'review' && scanResult?.type === 'holdings' && (
        <ReviewHoldings
          holdings={scanResult.holdings || []}
          cashBalances={scanResult.cashBalances || []}
          holdingDedup={scanResult.holdingDedup || []}
          onConfirm={handleConfirmHoldings}
          onCancel={resetUpload}
        />
      )}
    </div>
  )
}
