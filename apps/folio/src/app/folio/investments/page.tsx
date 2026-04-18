'use client'

import { useEffect, useState } from 'react'
import { PortfolioSummary } from '@/components/folio/investments/portfolio-summary'
import { AllocationBar } from '@/components/folio/investments/allocation-bar'
import { formatCurrency } from '@/lib/currency'

// Colors by asset type
const ASSET_TYPE_COLORS: Record<string, string> = {
  stock: '#7A9B76',
  etf: '#7A9B76',
  crypto: '#C4A55A',
  fund: '#8A7F76',
  gold: '#C4786A',
}

const ASSET_TYPE_LABELS: Record<string, string> = {
  stock: 'Stocks',
  etf: 'Stocks',
  crypto: 'Crypto',
  fund: 'Funds',
  gold: 'Gold',
}

interface HoldingWithPlatform {
  id: string
  userId: string
  platformId: string
  assetSymbol: string
  assetName: string
  quantity: number
  costBasis: number
  currency: string
  assetType: string
  createdAt: string
  updatedAt: string
  platform: {
    id: string
    name: string
    type: string
    brandColor: string
  }
}

type ViewMode = 'asset' | 'platform'

export default function InvestmentsPage() {
  const [holdings, setHoldings] = useState<HoldingWithPlatform[]>([])
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('asset')
  const [expandedAssets, setExpandedAssets] = useState<Set<string>>(new Set())
  const [updatingPrices, setUpdatingPrices] = useState(false)
  const [usdToThb, setUsdToThb] = useState<number>(35.0) // fallback

  useEffect(() => {
    fetch('/api/folio/holdings')
      .then((res) => res.json())
      .then((data) => {
        setHoldings(Array.isArray(data) ? data : [])
        setLoading(false)
      })
      .catch(() => setLoading(false))

    fetch('https://api.exchangerate-api.com/v4/latest/USD')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.rates?.THB) setUsdToThb(d.rates.THB) })
      .catch(() => {})
  }, [])

  async function handleUpdatePrices(e: React.MouseEvent) {
    e.preventDefault()
    setUpdatingPrices(true)
    try {
      await fetch('/api/folio/prices', { method: 'POST' })
    } finally {
      setUpdatingPrices(false)
    }
  }

  // costBasis is the TOTAL cost of the position (not per-share), so it is
  // used directly without multiplying by quantity. Values in non-THB currencies
  // are converted to THB via the live FX rate.
  function toThb(amount: number, currency: string): number {
    if (currency === 'THB') return amount
    if (currency === 'USD') return amount * usdToThb
    return amount
  }

  const totalCostThb = holdings.reduce((sum, h) => sum + toThb(h.costBasis, h.currency), 0)
  const totalValueThb = totalCostThb

  const allocationMap = new Map<string, number>()
  for (const h of holdings) {
    const type = h.assetType.toLowerCase()
    const key = ASSET_TYPE_LABELS[type] ?? h.assetType
    allocationMap.set(key, (allocationMap.get(key) ?? 0) + toThb(h.costBasis, h.currency))
  }

  const allocationCategories = Array.from(allocationMap.entries()).map(([label, value]) => {
    const assetTypeKey = Object.keys(ASSET_TYPE_LABELS).find(
      (k) => ASSET_TYPE_LABELS[k] === label
    )
    return {
      label,
      value,
      color: ASSET_TYPE_COLORS[assetTypeKey ?? ''] ?? '#A09890',
    }
  })

  // --- By Asset grouping ---
  const assetGroups = new Map<
    string,
    { symbol: string; name: string; assetType: string; currency: string; platforms: HoldingWithPlatform[] }
  >()
  for (const h of holdings) {
    if (!assetGroups.has(h.assetSymbol)) {
      assetGroups.set(h.assetSymbol, {
        symbol: h.assetSymbol,
        name: h.assetName,
        assetType: h.assetType,
        currency: h.currency,
        platforms: [],
      })
    }
    assetGroups.get(h.assetSymbol)!.platforms.push(h)
  }

  // --- By Platform grouping ---
  const platformGroups = new Map<
    string,
    { platformId: string; platformName: string; holdings: HoldingWithPlatform[] }
  >()
  for (const h of holdings) {
    if (!platformGroups.has(h.platformId)) {
      platformGroups.set(h.platformId, {
        platformId: h.platformId,
        platformName: h.platform.name,
        holdings: [],
      })
    }
    platformGroups.get(h.platformId)!.holdings.push(h)
  }

  function toggleAsset(symbol: string) {
    setExpandedAssets((prev) => {
      const next = new Set(prev)
      if (next.has(symbol)) {
        next.delete(symbol)
      } else {
        next.add(symbol)
      }
      return next
    })
  }

  function pnlPct(costBasis: number, currentValue?: number): number {
    if (costBasis === 0) return 0
    const value = currentValue ?? costBasis
    return ((value - costBasis) / costBasis) * 100
  }

  if (loading) {
    return (
      <div style={{ paddingTop: 40, color: 'var(--text-muted)', fontSize: 14 }}>
        Loading...
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Portfolio Summary — all totals normalized to THB */}
      <div className="card">
        <PortfolioSummary
          totalValue={totalValueThb}
          totalCost={totalCostThb}
          dailyChange={0}
        />
        {holdings.length > 0 && (
          <>
            <div className="divider" style={{ margin: '16px 0' }} />
            <AllocationBar categories={allocationCategories} total={totalValueThb} />
            <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: '10px 0 0', textAlign: 'right' }}>
              USD converted at 1 USD = {usdToThb.toFixed(2)} THB
            </p>
          </>
        )}
      </div>

      {holdings.length === 0 ? (
        <div
          className="card"
          style={{
            textAlign: 'center',
            padding: '40px 20px',
            color: 'var(--text-muted)',
            fontSize: 14,
          }}
        >
          No holdings yet — Upload a Dime screenshot to get started
        </div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          {/* Toolbar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 20px',
            }}
          >
            {/* Pill toggle */}
            <div
              style={{
                display: 'flex',
                gap: 4,
                backgroundColor: 'var(--section-bg)',
                borderRadius: 9999,
                padding: 3,
              }}
            >
              <button
                onClick={() => setViewMode('asset')}
                className={`pill ${viewMode === 'asset' ? 'pill-active' : 'pill-inactive'}`}
                style={{ cursor: 'pointer', border: 'none' }}
              >
                By Asset
              </button>
              <button
                onClick={() => setViewMode('platform')}
                className={`pill ${viewMode === 'platform' ? 'pill-active' : 'pill-inactive'}`}
                style={{ cursor: 'pointer', border: 'none' }}
              >
                By Platform
              </button>
            </div>

            {/* Update prices */}
            <a
              href="#"
              onClick={handleUpdatePrices}
              style={{
                fontSize: 13,
                color: 'var(--text-muted)',
                textDecoration: 'none',
              }}
            >
              {updatingPrices ? 'Updating…' : 'Update prices'}
            </a>
          </div>

          <div className="divider" />

          {/* By Asset view */}
          {viewMode === 'asset' && (
            <div>
              {Array.from(assetGroups.values()).map((group, idx) => {
                const totalQty = group.platforms.reduce((s, h) => s + h.quantity, 0)
                const totalGroupCost = group.platforms.reduce((s, h) => s + h.costBasis, 0)
                const totalGroupCostThb = group.platforms.reduce((s, h) => s + toThb(h.costBasis, h.currency), 0)
                const isMultiPlatform = group.platforms.length > 1
                const isExpanded = expandedAssets.has(group.symbol)
                const pnl = pnlPct(totalGroupCost)
                const pnlPositive = pnl >= 0
                const isLast = idx === assetGroups.size - 1

                return (
                  <div key={group.symbol}>
                    {/* Main row */}
                    <div
                      onClick={isMultiPlatform ? () => toggleAsset(group.symbol) : undefined}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        padding: '12px 20px',
                        cursor: isMultiPlatform ? 'pointer' : 'default',
                        gap: 12,
                      }}
                    >
                      {/* Symbol + name */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontWeight: 500, fontSize: 14, color: 'var(--text)' }}>
                            {group.symbol}
                          </span>
                          {isMultiPlatform && (
                            <span
                              style={{
                                fontSize: 11,
                                color: 'var(--text-muted)',
                                transform: isExpanded ? 'rotate(90deg)' : 'rotate(0)',
                                transition: 'transform 0.15s ease',
                                display: 'inline-block',
                              }}
                            >
                              ›
                            </span>
                          )}
                          {!isMultiPlatform && (
                            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              {group.platforms[0].platform.name}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 1 }}>
                          {totalQty.toLocaleString('en-US', { maximumFractionDigits: 6 })} units
                        </div>
                      </div>

                      {/* Value + P&L (native currency + THB equivalent when different) */}
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 14, color: 'var(--text)' }}>
                          {formatCurrency(totalGroupCost, group.currency)}
                        </div>
                        {group.currency !== 'THB' && (
                          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            ≈ {formatCurrency(totalGroupCostThb, 'THB')}
                          </div>
                        )}
                        <div
                          style={{
                            fontSize: 12,
                            color: pnlPositive ? 'var(--positive)' : 'var(--negative)',
                          }}
                        >
                          {pnlPositive ? '+' : ''}
                          {pnl.toFixed(2)}%
                        </div>
                      </div>
                    </div>

                    {/* Expanded sub-rows for multi-platform */}
                    {isMultiPlatform && isExpanded && (
                      <div
                        style={{
                          backgroundColor: 'var(--section-bg)',
                          borderTop: '1px solid var(--border)',
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        {group.platforms.map((h) => {
                          const subPnl = pnlPct(h.costBasis)
                          const subPositive = subPnl >= 0
                          return (
                            <div
                              key={h.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                padding: '10px 20px 10px 36px',
                                gap: 12,
                              }}
                            >
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 13, color: 'var(--text-subtle)' }}>
                                  {h.platform.name}
                                </div>
                                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 1 }}>
                                  {h.quantity.toLocaleString('en-US', { maximumFractionDigits: 6 })} units
                                </div>
                              </div>
                              <div style={{ textAlign: 'right' }}>
                                <div style={{ fontSize: 13, color: 'var(--text)' }}>
                                  {formatCurrency(h.costBasis, h.currency)}
                                </div>
                                {h.currency !== 'THB' && (
                                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                    ≈ {formatCurrency(toThb(h.costBasis, h.currency), 'THB')}
                                  </div>
                                )}
                                <div
                                  style={{
                                    fontSize: 12,
                                    color: subPositive ? 'var(--positive)' : 'var(--negative)',
                                  }}
                                >
                                  {subPositive ? '+' : ''}
                                  {subPnl.toFixed(2)}%
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {!isLast && <div className="divider" />}
                  </div>
                )
              })}
            </div>
          )}

          {/* By Platform view */}
          {viewMode === 'platform' && (
            <div>
              {Array.from(platformGroups.values()).map((group, idx) => {
                const platformTotalThb = group.holdings.reduce((s, h) => s + toThb(h.costBasis, h.currency), 0)
                const isLast = idx === platformGroups.size - 1

                return (
                  <div key={group.platformId}>
                    {/* Platform header */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 20px',
                        backgroundColor: 'var(--section-bg)',
                      }}
                    >
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: 'var(--text)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                        }}
                      >
                        {group.platformName}
                      </span>
                      <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                        {group.holdings.length > 0 ? formatCurrency(platformTotalThb, 'THB') : '—'}
                      </span>
                    </div>

                    {/* Holdings under this platform */}
                    {group.holdings.map((h, hIdx) => {
                      const pnl = pnlPct(h.costBasis)
                      const pnlPositive = pnl >= 0
                      const isLastHolding = hIdx === group.holdings.length - 1

                      return (
                        <div key={h.id}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              padding: '12px 20px',
                              gap: 12,
                            }}
                          >
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 500, fontSize: 14, color: 'var(--text)' }}>
                                {h.assetSymbol}
                              </div>
                              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 1 }}>
                                {h.quantity.toLocaleString('en-US', { maximumFractionDigits: 6 })} units
                              </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: 14, color: 'var(--text)' }}>
                                {formatCurrency(h.costBasis, h.currency)}
                              </div>
                              {h.currency !== 'THB' && (
                                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                  ≈ {formatCurrency(toThb(h.costBasis, h.currency), 'THB')}
                                </div>
                              )}
                              <div
                                style={{
                                  fontSize: 12,
                                  color: pnlPositive ? 'var(--positive)' : 'var(--negative)',
                                }}
                              >
                                {pnlPositive ? '+' : ''}
                                {pnl.toFixed(2)}%
                              </div>
                            </div>
                          </div>
                          {!isLastHolding && <div className="divider" />}
                        </div>
                      )
                    })}

                    {!isLast && <div className="divider" />}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
