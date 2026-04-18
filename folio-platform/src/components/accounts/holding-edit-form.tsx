'use client'

import { useState } from 'react'

export interface HoldingEditable {
  id: string
  assetSymbol: string
  assetName: string
  quantity: number
  costBasis: number
  currency: string
}

interface Props {
  holding: HoldingEditable
  onSave: (id: string, patch: { quantity: number; costBasis: number; assetName: string; assetSymbol: string }) => Promise<string | null>
  onCancel: () => void
}

export function HoldingEditForm({ holding, onSave, onCancel }: Props) {
  const [form, setForm] = useState({
    assetSymbol: holding.assetSymbol,
    assetName: holding.assetName,
    quantity: String(holding.quantity),
    costBasis: String(holding.costBasis),
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    const q = parseFloat(form.quantity)
    const c = parseFloat(form.costBasis)
    const symbol = form.assetSymbol.trim().toUpperCase()
    if (!symbol) { setError('Ticker is required'); return }
    if (Number.isNaN(q) || Number.isNaN(c)) { setError('Quantity and cost must be numbers'); return }
    setSaving(true)
    setError('')
    const err = await onSave(holding.id, {
      quantity: q,
      costBasis: c,
      assetName: form.assetName.trim() || symbol,
      assetSymbol: symbol,
    })
    setSaving(false)
    if (err) setError(err)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{holding.currency}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 8 }}>
        <div>
          <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Ticker</label>
          <input
            type="text" value={form.assetSymbol}
            onChange={(e) => setForm({ ...form, assetSymbol: e.target.value })}
            style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none', textTransform: 'uppercase' }}
          />
        </div>
        <div>
          <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Name</label>
          <input
            type="text" value={form.assetName}
            onChange={(e) => setForm({ ...form, assetName: e.target.value })}
            placeholder="Apple Inc"
            style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none' }}
          />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div>
          <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Quantity</label>
          <input
            type="number" step="0.01" value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none' }}
          />
        </div>
        <div>
          <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Total Cost</label>
          <input
            type="number" step="0.01" value={form.costBasis}
            onChange={(e) => setForm({ ...form, costBasis: e.target.value })}
            style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none' }}
          />
        </div>
      </div>
      {error && <p style={{ fontSize: 11, color: 'var(--negative)', margin: 0 }}>{error}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button onClick={onCancel} style={{ fontSize: 11, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}>Cancel</button>
        <button onClick={handleSave} disabled={saving} className="pill pill-active" style={{ border: 'none', cursor: saving ? 'not-allowed' : 'pointer', fontSize: 11, padding: '4px 12px', opacity: saving ? 0.5 : 1 }}>
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </div>
  )
}
