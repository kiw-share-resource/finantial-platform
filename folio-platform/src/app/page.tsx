'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { WidgetGrid } from '@/components/dashboard/widget-grid'
import { WidgetWrapper } from '@/components/dashboard/widget-wrapper'
import { NetWorth } from '@/components/dashboard/net-worth'
import { AssetBreakdown } from '@/components/dashboard/asset-breakdown'
import { RecentTransactions } from '@/components/dashboard/recent-transactions'
import { QuickActions } from '@/components/dashboard/quick-actions'
import { WIDGET_DEFINITIONS } from '@/lib/widgets'
import type { WidgetConfig } from '@/types'

interface Account {
  id: string
  type: string
  balance: number
  currency: string
}

interface Holding {
  id: string
  assetType: string
  costBasis: number
  currency: string
}

function buildDefaultConfigs(): WidgetConfig[] {
  return WIDGET_DEFINITIONS.map((def, i) => ({
    id: def.id,
    enabled: def.defaultEnabled,
    order: i,
  }))
}

export default function DashboardPage() {
  const [widgetConfigs, setWidgetConfigs] = useState<WidgetConfig[]>(buildDefaultConfigs)

  const [cash, setCash] = useState(0)
  const [creditCards, setCreditCards] = useState(0)
  const [investments, setInvestments] = useState(0)
  const [gold, setGold] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchData() {
      try {
        const [accountsRes, holdingsRes, widgetsRes] = await Promise.all([
          fetch('/api/accounts'),
          fetch('/api/holdings'),
          fetch('/api/widgets'),
        ])

        // Load saved widget config
        if (widgetsRes.ok) {
          const saved = await widgetsRes.json()
          if (saved.widgets && saved.widgets.length > 0) {
            setWidgetConfigs(saved.widgets)
          }
        }

        if (accountsRes.ok) {
          const accounts: Account[] = await accountsRes.json()
          let cashSum = 0
          let ccSum = 0
          for (const acc of accounts) {
            if (acc.type === 'savings' || acc.type === 'cash') {
              cashSum += acc.balance
            } else if (acc.type === 'credit') {
              ccSum += acc.balance
            }
          }
          setCash(cashSum)
          setCreditCards(ccSum)
        }

        if (holdingsRes.ok) {
          const holdings: Holding[] = await holdingsRes.json()
          let invSum = 0
          let goldSum = 0
          for (const h of holdings) {
            if (h.assetType === 'gold') {
              goldSum += h.costBasis
            } else {
              invSum += h.costBasis
            }
          }
          setInvestments(invSum)
          setGold(goldSum)
        }
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [])

  const total = cash + investments + gold + creditCards
  const monthlyChange = 0 // placeholder — no historical data yet

  async function handleConfigChange(configs: WidgetConfig[]) {
    setWidgetConfigs(configs)
    try {
      await fetch('/api/widgets', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ widgets: configs, preset: 'custom' }),
      })
    } catch {
      // non-blocking — UI already updated optimistically
    }
  }

  const getDefinition = (id: string) => WIDGET_DEFINITIONS.find((d) => d.id === id)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 style={{ fontSize: 18, fontWeight: 500, color: 'var(--text)', margin: 0 }}>
          Dashboard
        </h1>
        <Link
          href="/settings"
          style={{ fontSize: 12, color: 'var(--text-muted)', textDecoration: 'underline' }}
        >
          Customize
        </Link>
      </div>

      {loading ? (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading…</p>
      ) : (
        <WidgetGrid configs={widgetConfigs} onConfigChange={handleConfigChange}>
          {({ isEnabled, onHide }) => (
            <>
              {/* Net Worth — always on */}
              <WidgetWrapper
                id="net-worth"
                title="Net Worth"
                size="full"
                alwaysOn
                onHide={onHide}
              >
                <NetWorth total={total} monthlyChange={monthlyChange} />
              </WidgetWrapper>

              {/* Asset Breakdown */}
              {isEnabled('asset-breakdown') && (
                <WidgetWrapper
                  id="asset-breakdown"
                  title="Asset Breakdown"
                  size={getDefinition('asset-breakdown')?.size ?? 'full'}
                  onHide={onHide}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <p className="label">Asset Breakdown</p>
                    <AssetBreakdown
                      cash={cash}
                      investments={investments}
                      creditCards={creditCards}
                      gold={gold}
                      total={Math.abs(cash) + Math.abs(investments) + Math.abs(gold) + Math.abs(creditCards)}
                    />
                  </div>
                </WidgetWrapper>
              )}

              {/* Recent Transactions */}
              {isEnabled('recent-transactions') && (
                <WidgetWrapper
                  id="recent-transactions"
                  title="Recent Transactions"
                  size="full"
                  onHide={onHide}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <p className="label">Recent Transactions</p>
                    <RecentTransactions />
                  </div>
                </WidgetWrapper>
              )}

              {/* Quick Actions */}
              {isEnabled('quick-actions') && (
                <WidgetWrapper
                  id="quick-actions"
                  title="Quick Actions"
                  size="full"
                  onHide={onHide}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <p className="label">Quick Actions</p>
                    <QuickActions />
                  </div>
                </WidgetWrapper>
              )}
            </>
          )}
        </WidgetGrid>
      )}
    </div>
  )
}
