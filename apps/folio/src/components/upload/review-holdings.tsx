'use client'

import type { ExtractedCash, ExtractedHolding } from '@/types'

interface ReviewHoldingsProps {
  holdings: ExtractedHolding[]
  cashBalances?: ExtractedCash[]
  holdingDedup?: { ticker: string; isUpdate: boolean }[]
  existingTickers?: string[] // to show new vs update badge
  onConfirm: (holdings: ExtractedHolding[], cashBalances: ExtractedCash[]) => void
  onCancel: () => void
  onRescan?: () => void
}

function fmt(amount: number, currency: string) {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

function Badge({ label, variant }: { label: string; variant: 'new' | 'update' }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        borderRadius: '9999px',
        fontSize: '11px',
        fontWeight: 600,
        letterSpacing: '0.3px',
        textTransform: 'uppercase',
        flexShrink: 0,
        backgroundColor:
          variant === 'new' ? 'rgba(122,155,118,0.15)' : 'var(--section-bg)',
        color: variant === 'new' ? 'var(--positive)' : 'var(--text-muted)',
      }}
    >
      {label}
    </span>
  )
}

function HoldingRow({
  holding,
  isNew,
}: {
  holding: ExtractedHolding
  isNew: boolean
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '10px 16px',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <p
          style={{
            margin: '0 0 2px',
            fontSize: '13px',
            fontWeight: 600,
            color: 'var(--text)',
          }}
        >
          {holding.ticker}
        </p>
        <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-muted)' }}>
          {holding.assetName} · {holding.assetType}
        </p>
      </div>
      <div style={{ textAlign: 'right', fontSize: '12px', color: 'var(--text-muted)', flexShrink: 0 }}>
        <p style={{ margin: '0 0 2px', fontWeight: 500 }}>
          {holding.quantity.toLocaleString()} units
        </p>
        <p style={{ margin: 0 }}>
          Cost {fmt(holding.costBasis, holding.currency)}
        </p>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0, minWidth: '90px' }}>
        <p style={{ margin: '0 0 4px', fontSize: '13px', fontWeight: 600, color: 'var(--text)' }}>
          {fmt(holding.currentValue, holding.currency)}
        </p>
        <Badge label={isNew ? 'new' : 'update'} variant={isNew ? 'new' : 'update'} />
      </div>
    </div>
  )
}

export function ReviewHoldings({
  holdings,
  cashBalances = [],
  holdingDedup = [],
  existingTickers = [],
  onConfirm,
  onCancel,
  onRescan,
}: ReviewHoldingsProps) {
  // Merge dedup info into existingTickers for badge display
  const knownTickers = existingTickers.length > 0
    ? existingTickers
    : holdingDedup.filter((d) => d.isUpdate).map((d) => d.ticker)

  function handleConfirm() {
    onConfirm(holdings, cashBalances)
  }
  // Group by currency
  const byCurrency = holdings.reduce<Record<string, ExtractedHolding[]>>((acc, h) => {
    const key = h.currency
    if (!acc[key]) acc[key] = []
    acc[key].push(h)
    return acc
  }, {})

  const currencies = Object.keys(byCurrency).sort()

  const cashByCurrency = cashBalances.reduce<Record<string, ExtractedCash[]>>((acc, c) => {
    const key = c.currency
    if (!acc[key]) acc[key] = []
    acc[key].push(c)
    return acc
  }, {})

  return (
    <div>
      {/* Holdings grouped by currency */}
      {currencies.map((currency) => (
        <div key={currency} style={{ marginBottom: '20px' }}>
          <p
            className="label"
            style={{ marginBottom: '8px' }}
          >
            {currency} Holdings
          </p>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {byCurrency[currency].map((h, i) => (
              <div key={h.ticker}>
                <HoldingRow
                  holding={h}
                  isNew={!knownTickers.includes(h.ticker)}
                />
                {i < byCurrency[currency].length - 1 && (
                  <div className="divider" />
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Cash balances */}
      {cashBalances.length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <p className="label" style={{ marginBottom: '8px' }}>
            Cash Balances
          </p>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {cashBalances.map((c, i) => (
              <div key={`${c.currency}-${i}`}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 16px',
                  }}
                >
                  <div>
                    <p style={{ margin: '0 0 2px', fontSize: '13px', fontWeight: 500, color: 'var(--text)' }}>
                      {c.label}
                    </p>
                    <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-muted)' }}>
                      {c.currency}
                    </p>
                  </div>
                  <p style={{ margin: 0, fontSize: '13px', fontWeight: 600, color: 'var(--text)' }}>
                    {fmt(c.amount, c.currency)}
                  </p>
                </div>
                {i < cashBalances.length - 1 && <div className="divider" />}
              </div>
            ))}
          </div>
        </div>
      )}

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
          style={{
            padding: '8px 16px',
            fontSize: '13px',
            fontWeight: 500,
            borderRadius: '8px',
            border: 'none',
            backgroundColor: 'var(--text)',
            color: 'var(--bg)',
            cursor: 'pointer',
          }}
        >
          Import {holdings.length} holding{holdings.length !== 1 ? 's' : ''}
          {cashBalances.length > 0 ? ` + ${cashBalances.length} cash` : ''}
        </button>
      </div>
    </div>
  )
}
