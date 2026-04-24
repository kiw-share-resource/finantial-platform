'use client'

import { BacktestTradeTable, type BacktestTrade } from '@/components/strategy/BacktestTradeTable'

export function TradesTableCard({ trades }: { trades: BacktestTrade[] }) {
  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Trades · {trades.length}</div>
      <BacktestTradeTable trades={trades} />
    </>
  )
}
