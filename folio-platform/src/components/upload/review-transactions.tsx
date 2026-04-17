'use client'

import { useState } from 'react'
import type { DedupResult, ExtractedTransaction } from '@/types'
import { DedupIndicator } from './dedup-indicator'

interface ReviewTransactionsProps {
  results: DedupResult<ExtractedTransaction>[]
  onConfirm: (selected: ExtractedTransaction[]) => void | Promise<void>
  onCancel: () => void
  onRescan: () => void
}

function fmt(amount: number, currency: string) {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

export function ReviewTransactions({
  results,
  onConfirm,
  onCancel,
  onRescan,
}: ReviewTransactionsProps) {
  // Pre-select everything that is not a duplicate
  const [checked, setChecked] = useState<Set<number>>(
    () => new Set(results.flatMap((r, i) => (r.status !== 'duplicate' ? [i] : [])))
  )

  const toggle = (i: number) => {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })
  }

  const [saving, setSaving] = useState(false)

  const newCount = results.filter((r) => r.status === 'new').length
  const similarCount = results.filter((r) => r.status === 'similar').length
  const dupCount = results.filter((r) => r.status === 'duplicate').length
  const importCount = checked.size

  const handleConfirm = async () => {
    setSaving(true)
    const selected = [...checked].map((i) => results[i].item)
    await onConfirm(selected)
    setSaving(false)
  }

  return (
    <div>
      {/* Summary */}
      <div
        style={{
          display: 'flex',
          gap: '16px',
          marginBottom: '16px',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          <strong style={{ color: 'var(--text)' }}>{results.length}</strong> scanned
        </span>
        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          <strong style={{ color: 'var(--positive)' }}>{newCount}</strong> new
        </span>
        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          <strong style={{ color: 'var(--warning)' }}>{similarCount}</strong> similar
        </span>
        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          <strong style={{ color: 'var(--text-muted)' }}>{dupCount}</strong> duplicates
        </span>
      </div>

      {/* Transaction list */}
      <div
        className="card"
        style={{
          padding: 0,
          overflow: 'hidden',
          marginBottom: '16px',
        }}
      >
        {results.map((result, i) => {
          const { item, status } = result
          const isDup = status === 'duplicate'
          const isSimilar = status === 'similar'
          const isChecked = checked.has(i)

          return (
            <label
              key={i}
              htmlFor={`txn-${i}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '12px 16px',
                borderBottom: i < results.length - 1 ? '1px solid var(--border)' : 'none',
                backgroundColor: isSimilar ? 'var(--warning-bg)' : 'transparent',
                opacity: isDup ? 0.45 : 1,
                cursor: isDup ? 'default' : 'pointer',
                transition: 'background-color 0.1s ease',
              }}
            >
              <input
                id={`txn-${i}`}
                type="checkbox"
                checked={isChecked}
                disabled={isDup}
                onChange={() => !isDup && toggle(i)}
                style={{ flexShrink: 0, accentColor: 'var(--text)' }}
              />

              <div style={{ flex: 1, minWidth: 0 }}>
                <p
                  style={{
                    margin: 0,
                    fontSize: '13px',
                    color: 'var(--text)',
                    fontWeight: 500,
                    textDecoration: isDup ? 'line-through' : 'none',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.description}
                </p>
                <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-muted)' }}>
                  {item.date}
                  {item.category && ` · ${item.category}`}
                </p>
              </div>

              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <p
                  style={{
                    margin: '0 0 2px',
                    fontSize: '13px',
                    fontWeight: 600,
                    color: item.amount < 0 ? 'var(--negative)' : 'var(--text)',
                    textDecoration: isDup ? 'line-through' : 'none',
                  }}
                >
                  {fmt(item.amount, item.currency)}
                </p>
                <DedupIndicator status={status} />
              </div>
            </label>
          )
        })}
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <button
          onClick={onCancel}
          style={{
            padding: '8px 16px',
            fontSize: '13px',
            fontWeight: 500,
            borderRadius: '8px',
            border: '1px solid var(--border)',
            backgroundColor: 'transparent',
            color: 'var(--text-muted)',
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
        <button
          onClick={onRescan}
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
          Re-scan
        </button>
        <button
          onClick={handleConfirm}
          disabled={importCount === 0 || saving}
          style={{
            padding: '8px 16px',
            fontSize: '13px',
            fontWeight: 500,
            borderRadius: '8px',
            border: 'none',
            backgroundColor: (importCount === 0 || saving) ? 'var(--section-bg)' : 'var(--text)',
            color: (importCount === 0 || saving) ? 'var(--text-muted)' : 'var(--bg)',
            cursor: (importCount === 0 || saving) ? 'not-allowed' : 'pointer',
            opacity: saving ? 0.7 : 1,
            transition: 'all 0.15s ease',
          }}
        >
          {saving ? 'Saving...' : `Import ${importCount} transaction${importCount !== 1 ? 's' : ''}`}
        </button>
      </div>
    </div>
  )
}
