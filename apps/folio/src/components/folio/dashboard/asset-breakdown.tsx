'use client'

import { formatThb } from '@/lib/currency'

interface AssetBreakdownProps {
  cash: number
  investments: number
  creditCards: number
  gold: number
  total: number
}

const ITEMS = [
  { key: 'cash' as const, label: 'Cash', color: '#7A9B76' },
  { key: 'investments' as const, label: 'Investments', color: '#C4A55A' },
  { key: 'creditCards' as const, label: 'Credit Cards', color: '#C4786A' },
  { key: 'gold' as const, label: 'Gold', color: '#8A7F76' },
]

export function AssetBreakdown({ cash, investments, creditCards, gold, total }: AssetBreakdownProps) {
  const values: Record<string, number> = { cash, investments, creditCards, gold }

  const pct = (val: number) =>
    total !== 0 ? ((Math.abs(val) / Math.abs(total)) * 100).toFixed(1) : '0.0'

  return (
    <div className="grid grid-cols-2 gap-3">
      {ITEMS.map(({ key, label, color }) => {
        const val = values[key]
        const isCreditCard = key === 'creditCards'
        return (
          <div key={key} className="card flex flex-col gap-1.5 py-3 px-4">
            <div className="flex items-center gap-1.5">
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: color,
                  flexShrink: 0,
                  display: 'inline-block',
                }}
              />
              <span
                className="label"
                style={{ fontSize: 9, letterSpacing: '0.06em' }}
              >
                {label}
              </span>
            </div>
            <p
              className="text-lg font-medium"
              style={{ color: isCreditCard ? 'var(--negative)' : 'var(--text)' }}
            >
              {formatThb(val)}
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {pct(val)}% of total
            </p>
          </div>
        )
      })}
    </div>
  )
}
