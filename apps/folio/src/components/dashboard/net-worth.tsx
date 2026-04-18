'use client'

import { formatThb } from '@/lib/currency'

interface NetWorthProps {
  total: number
  monthlyChange: number
}

export function NetWorth({ total, monthlyChange }: NetWorthProps) {
  const isPositive = monthlyChange >= 0
  const changeColor = isPositive ? 'var(--positive)' : 'var(--negative)'
  const changeSign = isPositive ? '+' : ''
  const changePercent = total !== 0 ? ((monthlyChange / (total - monthlyChange)) * 100).toFixed(1) : '0.0'

  return (
    <div className="flex flex-col items-center text-center gap-2 py-2">
      <p className="label tracking-widest">Net Worth</p>
      <p style={{ fontSize: '42px', fontWeight: 300, lineHeight: 1.1, color: 'var(--text)' }}>
        {formatThb(total)}
      </p>
      <p className="text-sm" style={{ color: changeColor }}>
        {changeSign}{formatThb(monthlyChange)} ({changeSign}{changePercent}%) this month
      </p>
    </div>
  )
}
