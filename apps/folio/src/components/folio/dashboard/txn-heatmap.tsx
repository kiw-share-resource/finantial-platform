'use client'

import { useMemo, useState } from 'react'
import { SpendingHeatmap } from '@/components/folio/charts/spending-heatmap'
import type { ExplorerTransaction } from '@/components/folio/dashboard/txn-explorer'
import {
  TxnFilters,
  UNCATEGORIZED,
  resolvePeriod,
  type FlowDirection,
  type AccountTypeFilter,
  type PeriodFilter,
} from '@/components/folio/dashboard/txn-filters'

interface Props {
  transactions: ExplorerTransaction[]
  usdToThb: number
  period: PeriodFilter
  customFrom: string
  customTo: string
}

export function TxnHeatmap({ transactions, usdToThb, period, customFrom, customTo }: Props) {
  // Default to Expense since "where did my money go?" is the usual heatmap
  // question; All/Income are still available from the dropdown.
  const [direction, setDirection] = useState<FlowDirection>('out')
  const [accountType, setAccountType] = useState<AccountTypeFilter>('all')
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set())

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

  // The SpendingHeatmap uses the day `amount` as a positive magnitude and
  // derives colour intensity from it. The Flow dropdown already decides
  // what's included, so we pass the absolute value regardless.
  const heatmapData = useMemo(() => {
    const { from, to } = resolvePeriod(period, customFrom, customTo)
    const byDay = new Map<string, { amount: number; txns: ExplorerTransaction[] }>()
    for (const t of transactions) {
      if (direction === 'in' && t.amount <= 0) continue
      if (direction === 'out' && t.amount >= 0) continue
      if (accountType !== 'all' && t.account.type !== accountType) continue
      if (from || to) {
        const d = new Date(t.date)
        if (from && d < from) continue
        if (to && d >= to) continue
      }
      if (selectedTags.size > 0) {
        const key = t.category ?? UNCATEGORIZED
        if (!selectedTags.has(key)) continue
      }
      const day = new Date(t.date).toISOString().slice(0, 10)
      const thb = Math.abs(toThb(t.amount, t.currency))
      const prev = byDay.get(day) ?? { amount: 0, txns: [] }
      prev.amount += thb
      prev.txns.push(t)
      byDay.set(day, prev)
    }
    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({
        date,
        amount: v.amount,
        transactions: v.txns.map((tx) => ({
          description: tx.description,
          amount: toThb(tx.amount, tx.currency),
          account: tx.account.name,
          category: tx.category ?? '',
        })),
      }))
  }, [transactions, direction, accountType, period, customFrom, customTo, selectedTags, usdToThb])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <TxnFilters
        direction={direction}
        onDirectionChange={setDirection}
        accountType={accountType}
        onAccountTypeChange={setAccountType}
        tags={tags}
        selectedTags={selectedTags}
        onSelectedTagsChange={setSelectedTags}
      />

      {heatmapData.length > 0 ? (
        <SpendingHeatmap data={heatmapData} squareCells />
      ) : (
        <p style={{ textAlign: 'center', padding: '32px 0', fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
          No transactions match these filters.
        </p>
      )}
    </div>
  )
}
