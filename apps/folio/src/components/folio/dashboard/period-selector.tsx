'use client'

import type { PeriodFilter } from '@/components/folio/dashboard/txn-filters'

interface Props {
  period: PeriodFilter
  onPeriodChange: (v: PeriodFilter) => void
  customFrom: string
  customTo: string
  onCustomRangeChange: (from: string, to: string) => void
}

const PERIOD_OPTIONS: { value: PeriodFilter; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'mtd', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'ytd', label: 'Year to date' },
  { value: 'custom', label: 'Custom range…' },
]

const selectStyle: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 500,
  padding: '8px 36px 8px 18px',
  borderRadius: 9999,
  border: 'none',
  background: 'var(--section-bg)',
  color: 'var(--text)',
  outline: 'none',
  cursor: 'pointer',
  appearance: 'none',
  WebkitAppearance: 'none',
  MozAppearance: 'none',
  backgroundImage:
    "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path fill='none' stroke='%23A09890' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round' d='M1 1l4 4 4-4'/></svg>\")",
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 16px center',
}

const dateInputStyle: React.CSSProperties = {
  fontSize: 13,
  padding: '8px 14px',
  borderRadius: 9999,
  border: 'none',
  background: 'var(--section-bg)',
  color: 'var(--text)',
  outline: 'none',
  cursor: 'pointer',
}

export function PeriodSelector({
  period, onPeriodChange,
  customFrom, customTo, onCustomRangeChange,
}: Props) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
        Period
      </span>
      <select
        value={period}
        onChange={(e) => onPeriodChange(e.target.value as PeriodFilter)}
        style={selectStyle}
      >
        {PERIOD_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {period === 'custom' && (
        <>
          <input
            type="date"
            value={customFrom}
            onChange={(e) => onCustomRangeChange(e.target.value, customTo)}
            style={dateInputStyle}
          />
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>→</span>
          <input
            type="date"
            value={customTo}
            onChange={(e) => onCustomRangeChange(customFrom, e.target.value)}
            style={dateInputStyle}
          />
        </>
      )}
    </div>
  )
}
