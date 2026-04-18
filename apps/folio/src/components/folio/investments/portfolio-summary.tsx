'use client'

import { formatThb } from '@/lib/currency'

interface PortfolioSummaryProps {
  totalValue: number
  totalCost: number
  dailyChange: number
}

export function PortfolioSummary({ totalValue, totalCost, dailyChange }: PortfolioSummaryProps) {
  const allTimeChange = totalValue - totalCost
  const allTimeChangePct = totalCost > 0 ? (allTimeChange / totalCost) * 100 : 0
  const dailyChangePct = totalValue > 0 ? (dailyChange / (totalValue - dailyChange)) * 100 : 0

  const allTimePositive = allTimeChange >= 0
  const dailyPositive = dailyChange >= 0

  return (
    <div>
      <p
        className="label"
        style={{ marginBottom: 6 }}
      >
        Portfolio Value
      </p>
      <p
        style={{
          fontSize: 32,
          fontWeight: 300,
          color: 'var(--text)',
          lineHeight: 1.1,
          marginBottom: 8,
        }}
      >
        {formatThb(totalValue)}
      </p>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        {/* All-time change */}
        <span
          style={{
            fontSize: 13,
            color: allTimePositive ? 'var(--positive)' : 'var(--negative)',
          }}
        >
          {allTimePositive ? '+' : ''}
          {formatThb(allTimeChange)} ({allTimeChangePct >= 0 ? '+' : ''}
          {allTimeChangePct.toFixed(2)}%) all-time
        </span>

        {/* Separator */}
        <span style={{ color: 'var(--border)', fontSize: 13 }}>|</span>

        {/* Daily change */}
        <span
          style={{
            fontSize: 13,
            color: dailyPositive ? 'var(--positive)' : 'var(--negative)',
          }}
        >
          {dailyPositive ? '+' : ''}
          {formatThb(dailyChange)} ({dailyChangePct >= 0 ? '+' : ''}
          {dailyChangePct.toFixed(2)}%) today
        </span>
      </div>
    </div>
  )
}
