'use client'

import { useMemo, useState } from 'react'
import { formatThb } from '@/lib/currency'
import {
  TxnFilters,
  UNCATEGORIZED,
  resolvePeriod,
  type FlowDirection,
  type AccountTypeFilter,
  type PeriodFilter,
} from '@/components/folio/dashboard/txn-filters'

interface TxnAccount {
  id: string
  name: string
  type: string
  currency: string
}

export interface ExplorerTransaction {
  id: string
  date: string
  description: string
  amount: number
  currency: string
  category: string | null
  account: TxnAccount
}

interface Props {
  transactions: ExplorerTransaction[]
  usdToThb: number
  // Dashboard-level period filter. Widgets do not own this state — a single
  // PeriodSelector at the top of the page drives every period-aware widget.
  period: PeriodFilter
  customFrom: string
  customTo: string
}

export function TxnExplorer({ transactions, usdToThb, period, customFrom, customTo }: Props) {
  const [direction, setDirection] = useState<FlowDirection>('all')
  const [accountType, setAccountType] = useState<AccountTypeFilter>('all')
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set())

  // Distinct category list, sorted; an "Uncategorized" pseudo-tag for nulls.
  const tags = useMemo(() => {
    const set = new Set<string>()
    let hasUncat = false
    for (const t of transactions) {
      if (t.category) set.add(t.category)
      else hasUncat = true
    }
    const list = Array.from(set).sort()
    if (hasUncat) list.push(UNCATEGORIZED)
    return list
  }, [transactions])

  const toThb = (amount: number, currency: string) =>
    currency === 'USD' ? amount * usdToThb : amount

  const filtered = useMemo(() => {
    const { from, to } = resolvePeriod(period, customFrom, customTo)
    return transactions.filter((t) => {
      if (direction === 'in' && t.amount <= 0) return false
      if (direction === 'out' && t.amount >= 0) return false
      if (accountType !== 'all' && t.account.type !== accountType) return false
      if (from || to) {
        const d = new Date(t.date)
        if (from && d < from) return false
        if (to && d >= to) return false
      }
      if (selectedTags.size > 0) {
        const key = t.category ?? UNCATEGORIZED
        if (!selectedTags.has(key)) return false
      }
      return true
    })
  }, [transactions, direction, accountType, period, customFrom, customTo, selectedTags])

  const summary = useMemo(() => {
    let income = 0
    let expense = 0
    for (const t of filtered) {
      const thb = toThb(t.amount, t.currency)
      if (thb >= 0) income += thb
      else expense += Math.abs(thb)
    }
    return { income, expense, net: income - expense }
  }, [filtered, usdToThb])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Summary strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        <SummaryCell label="Income" value={formatThb(summary.income)} color="var(--positive)" />
        <SummaryCell label="Expense" value={formatThb(summary.expense)} color="var(--negative)" />
        <SummaryCell
          label="Net"
          value={formatThb(summary.net)}
          color={summary.net >= 0 ? 'var(--positive)' : 'var(--negative)'}
        />
      </div>

      <TxnFilters
        direction={direction}
        onDirectionChange={setDirection}
        accountType={accountType}
        onAccountTypeChange={setAccountType}
        tags={tags}
        selectedTags={selectedTags}
        onSelectedTagsChange={setSelectedTags}
      />

      {/* List */}
      <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', maxHeight: 480, overflowY: 'auto' }}>
        {filtered.length === 0 ? (
          <p style={{ textAlign: 'center', padding: '32px 0', fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
            No transactions match these filters.
          </p>
        ) : (
          filtered.slice(0, 100).map((t, i) => {
            const thb = toThb(t.amount, t.currency)
            return (
              <div
                key={t.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '14px 16px',
                  borderTop: i === 0 ? 'none' : '1px solid var(--border)',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 14, color: 'var(--text)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.description}
                  </p>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {new Date(t.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)', background: 'var(--section-bg)', padding: '2px 8px', borderRadius: 10 }}>
                      {t.account.name}
                    </span>
                    {t.category && (
                      <span style={{ fontSize: 10, color: 'var(--text-subtle)', background: 'var(--section-bg)', padding: '2px 8px', borderRadius: 10 }}>
                        {t.category}
                      </span>
                    )}
                  </div>
                </div>
                <span style={{ fontSize: 14, fontWeight: 500, color: thb >= 0 ? 'var(--positive)' : 'var(--negative)', whiteSpace: 'nowrap' }}>
                  {thb >= 0 ? '+' : ''}{formatThb(thb)}
                </span>
              </div>
            )
          })
        )}
      </div>

      <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: 0, textAlign: 'right' }}>
        {filtered.length} transaction{filtered.length === 1 ? '' : 's'} · USD shown in THB at {usdToThb.toFixed(2)}
      </p>
    </div>
  )
}

function SummaryCell({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ padding: '14px 16px', background: 'var(--section-bg)', borderRadius: 8 }}>
      <p className="label" style={{ marginBottom: 6 }}>{label}</p>
      <p style={{ fontSize: 18, fontWeight: 500, color, margin: 0 }}>{value}</p>
    </div>
  )
}
