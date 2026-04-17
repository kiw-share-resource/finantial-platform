'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { formatThb } from '@/lib/currency'

interface Platform {
  id: string
  name: string
  color: string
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
            backgroundColor: account.platform.color,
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

      {/* Upload prompt */}
      <div
        style={{
          border: '1.5px dashed var(--border)',
          borderRadius: '12px',
          padding: '20px',
          textAlign: 'center',
          marginBottom: '40px',
        }}
      >
        <p
          style={{
            fontSize: '13px',
            color: 'var(--text-muted)',
            margin: '0 0 12px',
          }}
        >
          Have a newer statement?
        </p>
        <Link
          href="/upload"
          style={{
            display: 'inline-block',
            padding: '8px 20px',
            fontSize: '13px',
            fontWeight: 600,
            borderRadius: '8px',
            backgroundColor: 'var(--text)',
            color: 'var(--bg)',
            textDecoration: 'none',
            transition: 'opacity 0.15s ease',
          }}
        >
          Upload
        </Link>
      </div>
    </div>
  )
}
