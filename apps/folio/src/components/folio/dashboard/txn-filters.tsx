'use client'

import { useEffect, useRef, useState } from 'react'

export type FlowDirection = 'all' | 'in' | 'out'
// Internal values must match the `type` column on `Account` — that's
// `credit_card` not `credit`, otherwise the filter matches nothing.
export type AccountTypeFilter = 'all' | 'savings' | 'cash' | 'credit_card'
export type PeriodFilter = 'all' | '7d' | '30d' | '90d' | 'mtd' | 'last_month' | 'ytd' | 'custom'
export const UNCATEGORIZED = '__uncategorized__'

/**
 * Resolves a `PeriodFilter` (plus optional custom dates) into a `[from, to]`
 * pair, inclusive start / exclusive end. Either bound can be null meaning
 * "unbounded". Callers should use `txn.date >= from && txn.date < to`.
 */
export function resolvePeriod(
  period: PeriodFilter,
  customFrom?: string,
  customTo?: string
): { from: Date | null; to: Date | null } {
  const now = new Date()
  if (period === 'all') return { from: null, to: null }
  if (period === 'custom') {
    return {
      from: customFrom ? new Date(customFrom) : null,
      // Include the `to` day: add 1 day and treat end as exclusive.
      to: customTo ? new Date(new Date(customTo).getTime() + 86400000) : null,
    }
  }
  if (period === '7d') return { from: daysAgo(now, 7), to: null }
  if (period === '30d') return { from: daysAgo(now, 30), to: null }
  if (period === '90d') return { from: daysAgo(now, 90), to: null }
  if (period === 'mtd') return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: null }
  if (period === 'ytd') return { from: new Date(now.getFullYear(), 0, 1), to: null }
  if (period === 'last_month') {
    return {
      from: new Date(now.getFullYear(), now.getMonth() - 1, 1),
      to: new Date(now.getFullYear(), now.getMonth(), 1),
    }
  }
  return { from: null, to: null }
}

function daysAgo(now: Date, n: number): Date {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - n)
  return d
}

interface Props {
  direction: FlowDirection
  onDirectionChange: (v: FlowDirection) => void
  accountType: AccountTypeFilter
  onAccountTypeChange: (v: AccountTypeFilter) => void
  tags: string[]
  selectedTags: Set<string>
  onSelectedTagsChange: (v: Set<string>) => void
}

const FLOW_OPTIONS: { value: FlowDirection; label: string }[] = [
  { value: 'all', label: 'All flows' },
  { value: 'in', label: 'Income only' },
  { value: 'out', label: 'Expense only' },
]

const ACCOUNT_OPTIONS: { value: AccountTypeFilter; label: string }[] = [
  { value: 'all', label: 'All accounts' },
  { value: 'savings', label: 'Savings' },
  { value: 'credit_card', label: 'Credit' },
  { value: 'cash', label: 'Cash' },
]

// Pill-shaped control to match the rest of the overview UI.
// Same radius/background as `.pill-inactive` but taller to read as a dropdown.
const controlStyle: React.CSSProperties = {
  width: '100%',
  fontSize: 14,
  fontWeight: 500,
  padding: '10px 18px',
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
  paddingRight: 36,
}

export function TxnFilters({
  direction, onDirectionChange,
  accountType, onAccountTypeChange,
  tags, selectedTags, onSelectedTagsChange,
}: Props) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
      <FilterField label="Flow">
        <select
          value={direction}
          onChange={(e) => onDirectionChange(e.target.value as FlowDirection)}
          style={controlStyle}
        >
          {FLOW_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </FilterField>

      <FilterField label="Account">
        <select
          value={accountType}
          onChange={(e) => onAccountTypeChange(e.target.value as AccountTypeFilter)}
          style={controlStyle}
        >
          {ACCOUNT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </FilterField>

      {tags.length > 0 && (
        <FilterField label="Tags">
          <TagMultiSelect
            tags={tags}
            selected={selectedTags}
            onChange={onSelectedTagsChange}
          />
        </FilterField>
      )}
    </div>
  )
}

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, margin: '0 0 6px' }}>
        {label}
      </p>
      {children}
    </div>
  )
}

function TagMultiSelect({
  tags, selected, onChange,
}: { tags: string[]; selected: Set<string>; onChange: (v: Set<string>) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    if (open) document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  function toggle(tag: string) {
    const next = new Set(selected)
    if (next.has(tag)) next.delete(tag)
    else next.add(tag)
    onChange(next)
  }

  const summary = selected.size === 0
    ? 'All tags'
    : selected.size === 1
      ? labelForTag(Array.from(selected)[0])
      : `${selected.size} tags selected`

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          // Override the <select> background chevron — the button has its own.
          ...controlStyle,
          backgroundImage: 'none',
          paddingRight: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          textAlign: 'left',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary}</span>
        <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 8 }}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
          zIndex: 30,
          background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8,
          boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
          maxHeight: 260, overflowY: 'auto',
          padding: 6,
        }}>
          {selected.size > 0 && (
            <button
              type="button"
              onClick={() => onChange(new Set())}
              style={{ width: '100%', textAlign: 'left', padding: '6px 10px', fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', borderBottom: '1px solid var(--border)', marginBottom: 4 }}
            >
              Clear all
            </button>
          )}
          {tags.map((tag) => {
            const isSel = selected.has(tag)
            return (
              <label
                key={tag}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '8px 10px', cursor: 'pointer', borderRadius: 6,
                  background: isSel ? 'var(--section-bg)' : 'transparent',
                  fontSize: 13, color: 'var(--text)',
                }}
              >
                <input
                  type="checkbox"
                  checked={isSel}
                  onChange={() => toggle(tag)}
                  style={{ cursor: 'pointer' }}
                />
                {labelForTag(tag)}
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}

function labelForTag(tag: string): string {
  return tag === UNCATEGORIZED ? 'Uncategorized' : tag
}
