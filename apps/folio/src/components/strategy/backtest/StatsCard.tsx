'use client'

import { BacktestStats, type BacktestStatsValues } from '@/components/strategy/BacktestStats'

export function StatsCard({ stats }: { stats: BacktestStatsValues | null }) {
  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Top-line stats</div>
      <BacktestStats stats={stats} />
    </>
  )
}
