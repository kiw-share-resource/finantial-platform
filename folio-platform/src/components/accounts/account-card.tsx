'use client'

import Link from 'next/link'
import { useState } from 'react'
import { formatThb } from '@/lib/currency'

interface AccountCardProps {
  id: string
  name: string
  balance: number
  platformName: string
  platformColor: string
  type: string
  lastUpdated: string | null
  creditLimit?: number | null
  dueDate?: string | null
  onDelete?: (id: string) => void
}

export function AccountCard({
  id,
  name,
  balance,
  platformName,
  platformColor,
  type,
  lastUpdated,
  creditLimit,
  dueDate,
  onDelete,
}: AccountCardProps) {
  const [showConfirm, setShowConfirm] = useState(false)
  const isCreditCard = type === 'credit_card'
  const utilization =
    isCreditCard && creditLimit && creditLimit > 0
      ? Math.min(100, Math.round((Math.abs(balance) / creditLimit) * 100))
      : null

  const formattedDate = lastUpdated
    ? new Date(lastUpdated).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null

  const formattedDue = dueDate
    ? new Date(dueDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })
    : null

  return (
    <div style={{ position: 'relative' }}>
      {/* Delete confirmation overlay */}
      {showConfirm && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'var(--card)',
            borderRadius: 12,
            border: '1px solid var(--negative)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            zIndex: 10,
            padding: 16,
          }}
        >
          <span style={{ fontSize: 13, color: 'var(--text)' }}>Delete {name}?</span>
          <button
            onClick={() => { onDelete?.(id); setShowConfirm(false) }}
            className="pill"
            style={{ background: 'var(--negative)', color: '#fff', border: 'none', cursor: 'pointer', fontSize: 12 }}
          >
            Delete
          </button>
          <button
            onClick={() => setShowConfirm(false)}
            style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
          >
            Cancel
          </button>
        </div>
      )}

      {/* Delete button */}
      {onDelete && (
        <button
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowConfirm(true) }}
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            width: 24,
            height: 24,
            borderRadius: 6,
            background: 'var(--section-bg)',
            border: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 12,
            color: 'var(--text-muted)',
            zIndex: 5,
          }}
          title="Delete account"
        >
          ✕
        </button>
      )}

    <Link href={`/accounts/${id}`} style={{ textDecoration: 'none', display: 'block' }}>
      <div
        className="card"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          cursor: 'pointer',
          transition: 'border-color 0.15s ease',
        }}
      >
        {/* Top row: badge + name + balance */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Platform badge */}
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: '10px',
              backgroundColor: platformColor,
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              style={{
                fontSize: '13px',
                fontWeight: 700,
                color: '#fff',
                lineHeight: 1,
              }}
            >
              {platformName.charAt(0).toUpperCase()}
            </span>
          </div>

          {/* Name + last updated */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <p
              style={{
                fontSize: '14px',
                fontWeight: 500,
                color: 'var(--text)',
                margin: 0,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {name}
            </p>
            {formattedDate && (
              <p
                style={{
                  fontSize: '11px',
                  color: 'var(--text-muted)',
                  margin: '2px 0 0',
                }}
              >
                Updated {formattedDate}
              </p>
            )}
          </div>

          {/* Balance */}
          <p
            style={{
              fontSize: '15px',
              fontWeight: 500,
              color: 'var(--text)',
              margin: 0,
              flexShrink: 0,
            }}
          >
            {formatThb(balance)}
          </p>
        </div>

        {/* Credit card extras */}
        {isCreditCard && utilization !== null && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {/* Utilization bar */}
            <div
              style={{
                height: '3px',
                borderRadius: '2px',
                backgroundColor: 'var(--border)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${utilization}%`,
                  backgroundColor: 'var(--negative)',
                  borderRadius: '2px',
                  transition: 'width 0.3s ease',
                }}
              />
            </div>

            {/* Utilization text + due date */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: '11px', color: 'var(--negative)' }}>
                {utilization}% used
              </span>
              {formattedDue && (
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Due {formattedDue}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </Link>
    </div>
  )
}
