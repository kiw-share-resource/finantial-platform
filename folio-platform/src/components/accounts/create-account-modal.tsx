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

// Platform determines everything
const PLATFORM_CONFIG: Record<string, {
  accountType: 'savings' | 'credit_card' | 'cash'
  typeLabel: string
  uploadFormat: string
  namePlaceholder: string
  description: string
  showCreditLimit: boolean
}> = {
  bank: {
    accountType: 'savings',
    typeLabel: 'Savings Account',
    uploadFormat: 'PDF Statement',
    namePlaceholder: 'Savings',
    description: 'Upload bank statement PDF to import transactions',
    showCreditLimit: false,
  },
  credit_card: {
    accountType: 'credit_card',
    typeLabel: 'Credit Card',
    uploadFormat: 'PDF Statement',
    namePlaceholder: 'Credit Card',
    description: 'Upload credit card statement PDF to import transactions',
    showCreditLimit: true,
  },
  investment: {
    accountType: 'cash',
    typeLabel: 'Investment Account',
    uploadFormat: 'Screenshot',
    namePlaceholder: 'Portfolio',
    description: 'Capture screenshots from the app to import holdings',
    showCreditLimit: false,
  },
}

export function CreateAccountModal({ onClose, onCreated }: CreateAccountModalProps) {
  const [platforms, setPlatforms] = useState<Platform[]>([])
  const [selectedPlatform, setSelectedPlatform] = useState('')
  const [name, setName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [initialBalance, setInitialBalance] = useState('')
  const [creditLimit, setCreditLimit] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/platforms').then((r) => r.json()).then(setPlatforms)
  }, [])

  const selectedPlatformData = platforms.find((p) => p.id === selectedPlatform)
  const config = selectedPlatformData ? PLATFORM_CONFIG[selectedPlatformData.type] : null
  const isCreditCard = config?.accountType === 'credit_card'

  // Auto-fill name when platform changes
  useEffect(() => {
    if (selectedPlatformData && config) {
      setName(`${selectedPlatformData.name} ${config.namePlaceholder}`)
    }
  }, [selectedPlatformData, config])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedPlatform || !name || !config) return

    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platformId: selectedPlatform,
          name,
          type: config.accountType,
          accountNumber: accountNumber || undefined,
          balance: initialBalance ? parseFloat(initialBalance) : 0,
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
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{ width: 420, maxWidth: '90vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ fontSize: 16, fontWeight: 500, color: 'var(--text)', margin: '0 0 20px' }}>
          Add Account
        </h2>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Platform Selection — vertical cards */}
          <div>
            <label className="label" style={{ display: 'block', marginBottom: 8 }}>Select Platform</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {platforms.map((p) => {
                const pConfig = PLATFORM_CONFIG[p.type]
                const isSelected = selectedPlatform === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPlatform(p.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '12px 14px',
                      borderRadius: 10,
                      border: isSelected ? '2px solid var(--text)' : '1px solid var(--border)',
                      background: isSelected ? 'var(--section-bg)' : 'var(--card)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      width: '100%',
                    }}
                  >
                    {/* Platform badge */}
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 8,
                        background: p.brandColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: p.name.length <= 3 ? 12 : 9,
                        fontWeight: 700,
                        color: '#fff',
                        flexShrink: 0,
                      }}
                    >
                      {p.name.length <= 4 ? p.name : p.name.slice(0, 4)}
                    </div>

                    {/* Name + type + format */}
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: isSelected ? 500 : 400, color: 'var(--text)' }}>
                        {p.name}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {pConfig?.typeLabel} · {pConfig?.uploadFormat}
                      </div>
                    </div>

                    {/* Selection indicator */}
                    <div
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: '50%',
                        border: isSelected ? 'none' : '1.5px solid var(--border)',
                        background: isSelected ? 'var(--text)' : 'transparent',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {isSelected && (
                        <span style={{ color: 'var(--bg)', fontSize: 10, fontWeight: 700 }}>✓</span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Platform-specific info */}
          {config && selectedPlatformData && (
            <>
              {/* Auto-detected info */}
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: 'var(--section-bg)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Type</span>
                  <span
                    style={{
                      fontSize: 11,
                      padding: '2px 10px',
                      borderRadius: 10,
                      background: config.accountType === 'credit_card' ? 'var(--warning-bg)' : 'var(--card)',
                      color: config.accountType === 'credit_card' ? 'var(--negative)' : 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {config.typeLabel}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Upload format</span>
                  <span style={{ fontSize: 11, color: 'var(--text)' }}>{config.uploadFormat}</span>
                </div>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '4px 0 0', lineHeight: 1.4 }}>
                  {config.description}
                </p>
              </div>

              {/* Account Name */}
              <div>
                <label className="label" style={{ display: 'block', marginBottom: 6 }}>Account Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>

              {/* Account Number (savings and credit cards) */}
              {config.accountType !== 'cash' && (
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6 }}>
                    {isCreditCard ? 'Card Number (last 4 digits)' : 'Account Number'}
                  </label>
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder={isCreditCard ? 'e.g., 8834' : 'e.g., xxx-x-x4521'}
                    style={inputStyle}
                  />
                </div>
              )}

              {/* Initial Balance (savings and investment accounts) */}
              {!config.showCreditLimit && (
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6 }}>Initial Balance</label>
                  <input
                    type="number"
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(e.target.value)}
                    placeholder="e.g., 185000"
                    style={inputStyle}
                  />
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '4px 0 0' }}>
                    Current balance — will be updated when you upload a statement
                  </p>
                </div>
              )}

              {/* Credit Limit (credit cards only) */}
              {config.showCreditLimit && (
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6 }}>Credit Limit</label>
                  <input
                    type="number"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    placeholder="e.g., 150000"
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
              type="button"
              onClick={onClose}
              style={{ fontSize: 13, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedPlatform || !name || saving}
              className="pill pill-active"
              style={{ border: 'none', cursor: saving ? 'not-allowed' : 'pointer', opacity: (!selectedPlatform || !name || saving) ? 0.5 : 1 }}
            >
              {saving ? 'Creating...' : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
