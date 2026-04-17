'use client'

import { useState, useEffect } from 'react'

interface Platform {
  id: string
  name: string
  type: string
  brandColor: string
}

interface CreateAccountModalProps {
  onClose: () => void
  onCreated: () => void
}

// Sub-account types per platform type
interface SubAccountOption {
  id: string
  label: string
  accountType: 'savings' | 'credit_card' | 'cash'
  uploadFormat: string
  description: string
  nameSuffix: string
  showCreditLimit: boolean
  showInitialBalance: boolean
  showInterestRate: boolean
  currencyHint?: string
}

const PLATFORM_SUB_ACCOUNTS: Record<string, SubAccountOption[]> = {
  bank: [
    {
      id: 'savings',
      label: 'Savings Account',
      accountType: 'savings',
      uploadFormat: 'PDF Statement',
      description: 'Upload bank statement PDF to import transactions',
      nameSuffix: 'Savings',
      showCreditLimit: false,
      showInitialBalance: true,
      showInterestRate: false,
    },
  ],
  credit_card: [
    {
      id: 'credit_card',
      label: 'Credit Card',
      accountType: 'credit_card',
      uploadFormat: 'PDF Statement',
      description: 'Upload credit card statement PDF to import transactions',
      nameSuffix: 'Credit Card',
      showCreditLimit: true,
      showInitialBalance: false,
      showInterestRate: false,
    },
  ],
  investment: [
    {
      id: 'save',
      label: 'Cash Savings (THB)',
      accountType: 'savings',
      uploadFormat: 'Screenshot',
      description: 'THB savings — track balance with screenshots',
      nameSuffix: 'Save',
      showCreditLimit: false,
      showInitialBalance: true,
      showInterestRate: false,
      currencyHint: 'THB',
    },
    {
      id: 'usd',
      label: 'USD Holding',
      accountType: 'cash',
      uploadFormat: 'Screenshot',
      description: 'USD cash holding — track balance with screenshots',
      nameSuffix: 'USD',
      showCreditLimit: false,
      showInitialBalance: true,
      showInterestRate: false,
      currencyHint: 'USD',
    },
    {
      id: 'fcd',
      label: 'Foreign Currency Deposit',
      accountType: 'cash',
      uploadFormat: 'Screenshot',
      description: 'FCD with interest rate — track balance with screenshots',
      nameSuffix: 'FCD',
      showCreditLimit: false,
      showInitialBalance: true,
      showInterestRate: true,
      currencyHint: 'USD',
    },
    {
      id: 'stock',
      label: 'Stocks / ETFs',
      accountType: 'cash',
      uploadFormat: 'Screenshot',
      description: 'Capture transaction screenshots to import stock trades',
      nameSuffix: 'Stocks',
      showCreditLimit: false,
      showInitialBalance: false,
      showInterestRate: false,
    },
  ],
}

export function CreateAccountModal({ onClose, onCreated }: CreateAccountModalProps) {
  const [platforms, setPlatforms] = useState<Platform[]>([])
  const [selectedPlatform, setSelectedPlatform] = useState('')
  const [selectedSubAccount, setSelectedSubAccount] = useState<SubAccountOption | null>(null)
  const [name, setName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [initialBalance, setInitialBalance] = useState('')
  const [creditLimit, setCreditLimit] = useState('')
  const [interestRate, setInterestRate] = useState('')
  const [currency, setCurrency] = useState('THB')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/platforms').then((r) => r.json()).then(setPlatforms)
  }, [])

  const selectedPlatformData = platforms.find((p) => p.id === selectedPlatform)
  const subAccounts = selectedPlatformData ? PLATFORM_SUB_ACCOUNTS[selectedPlatformData.type] ?? [] : []

  // Auto-select first sub-account when platform changes (if only one option)
  useEffect(() => {
    if (subAccounts.length === 1) {
      setSelectedSubAccount(subAccounts[0])
    } else {
      setSelectedSubAccount(null)
    }
  }, [selectedPlatform])

  // Auto-fill name when sub-account is selected
  useEffect(() => {
    if (selectedPlatformData && selectedSubAccount) {
      setName(`${selectedPlatformData.name} ${selectedSubAccount.nameSuffix}`)
      if (selectedSubAccount.currencyHint) setCurrency(selectedSubAccount.currencyHint)
      else setCurrency('THB')
    }
  }, [selectedPlatformData, selectedSubAccount])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedPlatform || !name || !selectedSubAccount) return

    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platformId: selectedPlatform,
          name,
          type: selectedSubAccount.accountType,
          accountNumber: accountNumber || undefined,
          balance: initialBalance ? parseFloat(initialBalance) : 0,
          currency,
          creditLimit: creditLimit ? parseFloat(creditLimit) : undefined,
        }),
      })

      if (res.ok) {
        onCreated()
        onClose()
      } else {
        const data = await res.json()
        setError(data.error || 'Failed to create account')
      }
    } catch {
      setError('Network error')
    }
    setSaving(false)
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 12px',
    fontSize: 13,
    borderRadius: 8,
    border: '1px solid var(--border)',
    background: 'var(--card)',
    color: 'var(--text)',
    outline: 'none',
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{ width: 440, maxWidth: '90vw', maxHeight: '90vh', overflow: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ fontSize: 16, fontWeight: 500, color: 'var(--text)', margin: '0 0 20px' }}>
          Add Account
        </h2>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* ── Step 1: Platform Selection ── */}
          <div>
            <label className="label" style={{ display: 'block', marginBottom: 8 }}>Platform</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {platforms.map((p) => {
                const isSelected = selectedPlatform === p.id
                const subs = PLATFORM_SUB_ACCOUNTS[p.type] ?? []
                const typeLabel = subs.length === 1 ? subs[0].label : `${subs.length} account types`
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPlatform(p.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '12px 14px', borderRadius: 10, width: '100%', textAlign: 'left',
                      border: isSelected ? '2px solid var(--text)' : '1px solid var(--border)',
                      background: isSelected ? 'var(--section-bg)' : 'var(--card)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{
                      width: 36, height: 36, borderRadius: 8, background: p.brandColor, flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: p.name.length <= 3 ? 12 : 9, fontWeight: 700, color: '#fff',
                    }}>
                      {p.name.length <= 4 ? p.name : p.name.slice(0, 4)}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: isSelected ? 500 : 400, color: 'var(--text)' }}>{p.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{typeLabel}</div>
                    </div>
                    <div style={{
                      width: 18, height: 18, borderRadius: '50%', flexShrink: 0,
                      border: isSelected ? 'none' : '1.5px solid var(--border)',
                      background: isSelected ? 'var(--text)' : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {isSelected && <span style={{ color: 'var(--bg)', fontSize: 10, fontWeight: 700 }}>✓</span>}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* ── Step 2: Sub-account type (if multiple options) ── */}
          {selectedPlatformData && subAccounts.length > 1 && (
            <div>
              <label className="label" style={{ display: 'block', marginBottom: 8 }}>Account Type</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {subAccounts.map((sub) => {
                  const isSelected = selectedSubAccount?.id === sub.id
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSelectedSubAccount(sub)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 12,
                        padding: '10px 14px', borderRadius: 8, width: '100%', textAlign: 'left',
                        border: isSelected ? '2px solid var(--text)' : '1px solid var(--border)',
                        background: isSelected ? 'var(--section-bg)' : 'var(--card)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: isSelected ? 500 : 400, color: 'var(--text)' }}>
                          {sub.label}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                          {sub.description}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                        <span style={{
                          fontSize: 9, padding: '2px 6px', borderRadius: 8,
                          background: 'var(--section-bg)', color: 'var(--text-muted)',
                        }}>
                          {sub.uploadFormat}
                        </span>
                        {sub.currencyHint && (
                          <span style={{
                            fontSize: 9, padding: '2px 6px', borderRadius: 8,
                            background: 'var(--section-bg)', color: 'var(--text-muted)',
                          }}>
                            {sub.currencyHint}
                          </span>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* ── Step 3: Account Details ── */}
          {selectedSubAccount && (
            <>
              {/* Info bar */}
              <div style={{
                padding: '8px 12px', borderRadius: 8, background: 'var(--section-bg)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {selectedSubAccount.label}
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {selectedSubAccount.uploadFormat}
                  {selectedSubAccount.currencyHint && ` · ${selectedSubAccount.currencyHint}`}
                </span>
              </div>

              {/* Account Name */}
              <div>
                <label className="label" style={{ display: 'block', marginBottom: 6 }}>Account Name</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} required />
              </div>

              {/* Account Number (bank + credit card) */}
              {selectedSubAccount.accountType !== 'cash' && (
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6 }}>
                    {selectedSubAccount.accountType === 'credit_card' ? 'Card Number (last 4)' : 'Account Number'}
                  </label>
                  <input
                    type="text" value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder={selectedSubAccount.accountType === 'credit_card' ? 'e.g., 8834' : 'e.g., xxx-x-x4521'}
                    style={inputStyle}
                  />
                </div>
              )}

              {/* Currency (for investment sub-accounts) */}
              {selectedSubAccount.currencyHint && (
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6 }}>Currency</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {['THB', 'USD'].map((c) => (
                      <button
                        key={c} type="button" onClick={() => setCurrency(c)}
                        className={`pill ${currency === c ? 'pill-active' : 'pill-inactive'}`}
                        style={{ border: 'none', cursor: 'pointer' }}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Initial Balance */}
              {selectedSubAccount.showInitialBalance && (
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6 }}>Initial Balance</label>
                  <input
                    type="number" step="0.01" value={initialBalance}
                    onChange={(e) => setInitialBalance(e.target.value)}
                    placeholder={currency === 'USD' ? 'e.g., 1500.00' : 'e.g., 50000'}
                    style={inputStyle}
                  />
                  <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: '4px 0 0' }}>
                    Current balance — updated when you upload
                  </p>
                </div>
              )}

              {/* Credit Limit */}
              {selectedSubAccount.showCreditLimit && (
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6 }}>Credit Limit</label>
                  <input
                    type="number" value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    placeholder="e.g., 150000"
                    style={inputStyle}
                  />
                </div>
              )}

              {/* Interest Rate */}
              {selectedSubAccount.showInterestRate && (
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6 }}>Interest Rate (%)</label>
                  <input
                    type="number" step="0.01" value={interestRate}
                    onChange={(e) => setInterestRate(e.target.value)}
                    placeholder="e.g., 4.5"
                    style={inputStyle}
                  />
                </div>
              )}
            </>
          )}

          {/* Error */}
          {error && (
            <div style={{ padding: '8px 12px', borderRadius: 8, background: 'var(--warning-bg)', fontSize: 12, color: 'var(--negative)' }}>
              {error}
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <button
              type="button" onClick={onClose}
              style={{ fontSize: 13, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedPlatform || !selectedSubAccount || !name || saving}
              className="pill pill-active"
              style={{ border: 'none', cursor: saving ? 'not-allowed' : 'pointer', opacity: (!selectedPlatform || !selectedSubAccount || !name || saving) ? 0.5 : 1 }}
            >
              {saving ? 'Creating...' : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
