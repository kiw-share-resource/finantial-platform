'use client'

import { useState } from 'react'

export interface TransactionEditable {
  id: string
  date: string
  description: string
  amount: number
  category?: string | null
}

interface Props {
  transaction: TransactionEditable
  onSave: (id: string, patch: { date: string; description: string; amount: number; category: string | null }) => Promise<string | null>
  onCancel: () => void
}

export function TransactionEditForm({ transaction, onSave, onCancel }: Props) {
  const [form, setForm] = useState({
    date: transaction.date.slice(0, 10), // YYYY-MM-DD
    description: transaction.description,
    amount: String(transaction.amount),
    category: transaction.category ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    const amt = parseFloat(form.amount)
    if (Number.isNaN(amt)) { setError('Amount must be a number'); return }
    if (!form.date) { setError('Date is required'); return }
    if (!form.description.trim()) { setError('Description is required'); return }
    setSaving(true)
    setError('')
    const err = await onSave(transaction.id, {
      date: form.date,
      description: form.description.trim(),
      amount: amt,
      category: form.category.trim() || null,
    })
    setSaving(false)
    if (err) setError(err)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 16px', background: 'var(--section-bg)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div>
          <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Date</label>
          <input
            type="date" value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
            style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none' }}
          />
        </div>
        <div>
          <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Amount (negative = expense)</label>
          <input
            type="number" step="0.01" value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none' }}
          />
        </div>
      </div>
      <div>
        <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Description</label>
        <input
          type="text" value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none' }}
        />
      </div>
      <div>
        <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Category</label>
        <input
          type="text" value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value })}
          placeholder="Food / Transport / ..."
          style={{ width: '100%', padding: '6px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', outline: 'none' }}
        />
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
