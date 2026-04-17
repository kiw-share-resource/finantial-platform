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

export function CreateAccountModal({ onClose, onCreated }: CreateAccountModalProps) {
  const [platforms, setPlatforms] = useState<Platform[]>([])
  const [selectedPlatform, setSelectedPlatform] = useState('')
  const [name, setName] = useState('')
  const [type, setType] = useState<'savings' | 'credit_card' | 'cash'>('savings')
  const [creditLimit, setCreditLimit] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/platforms').then((r) => r.json()).then(setPlatforms)
  }, [])

  const selectedPlatformData = platforms.find((p) => p.id === selectedPlatform)

  // Auto-set type based on platform
  useEffect(() => {
    if (selectedPlatformData) {
      if (selectedPlatformData.type === 'credit_card') setType('credit_card')
      else if (selectedPlatformData.type === 'investment') setType('cash')
      else setType('savings')
    }
  }, [selectedPlatformData])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedPlatform || !name) return

    setSaving(true)
    const res = await fetch('/api/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platformId: selectedPlatform,
        name,
        type,
        balance: 0,
        creditLimit: creditLimit ? parseFloat(creditLimit) : undefined,
      }),
    })

    if (res.ok) {
      onCreated()
      onClose()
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
        style={{ width: 400, maxWidth: '90vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ fontSize: 16, fontWeight: 500, color: 'var(--text)', margin: '0 0 20px' }}>
          Add Account
        </h2>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Platform */}
          <div>
            <label className="label" style={{ display: 'block', marginBottom: 6 }}>Platform</label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {platforms.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlatform(p.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 14px',
                    borderRadius: 8,
                    border: selectedPlatform === p.id ? '2px solid var(--text)' : '1px solid var(--border)',
                    background: selectedPlatform === p.id ? 'var(--section-bg)' : 'var(--card)',
                    cursor: 'pointer',
                    fontSize: 13,
                    color: 'var(--text)',
                  }}
                >
                  <div
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 6,
                      background: p.brandColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 10,
                      fontWeight: 700,
                      color: '#fff',
                    }}
                  >
                    {p.name.charAt(0)}
                  </div>
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* Account Name */}
          <div>
            <label className="label" style={{ display: 'block', marginBottom: 6 }}>Account Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={selectedPlatformData ? `${selectedPlatformData.name} Savings` : 'e.g., SCB Savings'}
              style={inputStyle}
              required
            />
          </div>

          {/* Account Type */}
          <div>
            <label className="label" style={{ display: 'block', marginBottom: 6 }}>Type</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {[
                { id: 'savings' as const, label: 'Savings' },
                { id: 'credit_card' as const, label: 'Credit Card' },
                { id: 'cash' as const, label: 'Cash' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setType(t.id)}
                  className={`pill ${type === t.id ? 'pill-active' : 'pill-inactive'}`}
                  style={{ border: 'none', cursor: 'pointer' }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Credit Limit (only for credit cards) */}
          {type === 'credit_card' && (
            <div>
              <label className="label" style={{ display: 'block', marginBottom: 6 }}>Credit Limit</label>
              <input
                type="number"
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                placeholder="150000"
                style={inputStyle}
              />
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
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
