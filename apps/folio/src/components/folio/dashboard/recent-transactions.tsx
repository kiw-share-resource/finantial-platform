'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { formatThb } from '@/lib/currency'

interface Transaction {
  id: string
  description: string
  amount: number
  date: string
  currency: string
}

export function RecentTransactions() {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        // Fetch accounts first, then get recent transactions from the first few accounts
        const accountsRes = await fetch('/api/folio/accounts')
        if (!accountsRes.ok) return

        const accounts: { id: string }[] = await accountsRes.json()
        if (!accounts.length) return

        // Collect transactions from up to 3 accounts, take 5 most recent overall
        const results: Transaction[] = []
        for (const account of accounts.slice(0, 3)) {
          const txRes = await fetch(`/api/transactions?accountId=${account.id}`)
          if (!txRes.ok) continue
          const txs: Transaction[] = await txRes.json()
          results.push(...txs.slice(0, 5))
        }

        // Sort by date desc and take top 5
        results.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        setTransactions(results.slice(0, 5))
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  if (loading) {
    return <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading…</p>
  }

  if (!transactions.length) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No transactions yet.</p>
        <Link href="/accounts" className="text-xs underline" style={{ color: 'var(--text-muted)' }}>
          View all →
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-0">
      {transactions.map((tx) => (
        <div
          key={tx.id}
          className="flex items-center justify-between py-2.5"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex flex-col gap-0.5">
            <p className="text-sm" style={{ color: 'var(--text)' }}>
              {tx.description}
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {new Date(tx.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
            </p>
          </div>
          <p
            className="text-sm font-medium"
            style={{ color: tx.amount >= 0 ? 'var(--positive)' : 'var(--negative)' }}
          >
            {tx.amount >= 0 ? '+' : ''}{formatThb(tx.amount)}
          </p>
        </div>
      ))}
      <Link
        href="/accounts"
        className="text-xs underline mt-3 self-start"
        style={{ color: 'var(--text-muted)' }}
      >
        View all →
      </Link>
    </div>
  )
}
