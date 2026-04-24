'use client'

import { EquityChart, type EquityPoint } from '@/components/strategy/EquityChart'

export function EquityCurveCard({ points }: { points: EquityPoint[] }) {
  return (
    <>
      <div className="label" style={{ marginBottom: 14 }}>Equity curve · drawdown envelope</div>
      <EquityChart points={points} showDrawdown height={320} />
      <p style={{ fontSize: 13, color: 'var(--text-subtle)', lineHeight: 1.65, marginTop: 10 }}>
        Red shading = unrecovered drawdown from the running peak. A smooth monotonic bleed is a structural mismatch; jagged bursts suggest a regime break.
      </p>
    </>
  )
}
