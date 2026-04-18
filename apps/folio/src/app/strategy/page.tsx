import Link from 'next/link'

interface Strategy {
  id: string
  title: string
  description: string
  chartHref: string
  guideHref: string
  status: 'live' | 'soon'
  bullets: string[]
}

const STRATEGIES: Strategy[] = [
  {
    id: 'order-flow',
    title: 'Order Flow',
    description:
      'Footprint chart showing every trade at every price. See which side (bid vs ask) controls each candle, where volume clusters, and when cumulative delta diverges from price.',
    chartHref: '/strategy/BTCUSDT',
    guideHref: '/strategy/order-flow',
    status: 'live',
    bullets: [
      'Bid×Ask per-price cells with HVN and stacked-imbalance highlights',
      'Volume profile aggregated across the visible window',
      'Per-candle delta + total volume under every candle',
      'Cumulative delta + price/delta divergence panel',
    ],
  },
]

export default function StrategyHomePage() {
  return (
    <section style={{ maxWidth: 960, margin: '0 auto' }}>
      <h1 style={{ fontSize: 22, marginBottom: 4 }}>strategy</h1>
      <p style={{ fontSize: 13, color: 'var(--text-muted, #7a7367)', marginBottom: 24 }}>
        Order-flow analytics and recorded-session tools. Each strategy has a live chart and a guide explaining
        how it makes money and how it loses.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12 }}>
        {STRATEGIES.map((s) => (
          <div
            key={s.id}
            style={{
              border: '1px solid #2a2a2a',
              borderRadius: 6,
              padding: 20,
              background: '#0f0f0f',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <h2 style={{ fontSize: 18, margin: 0 }}>{s.title}</h2>
              <span
                style={{
                  fontSize: 10,
                  color: s.status === 'live' ? '#26a69a' : '#7a7367',
                  textTransform: 'uppercase',
                  letterSpacing: 1,
                }}
              >
                {s.status}
              </span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-muted, #7a7367)', marginTop: 8, lineHeight: 1.5 }}>
              {s.description}
            </p>
            <ul
              style={{
                fontSize: 12,
                color: 'var(--text-muted, #7a7367)',
                marginTop: 12,
                paddingLeft: 20,
                lineHeight: 1.8,
              }}
            >
              {s.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <Link
                href={s.chartHref}
                style={{
                  padding: '6px 14px',
                  border: '1px solid #26a69a',
                  borderRadius: 4,
                  fontSize: 12,
                  color: '#26a69a',
                  textDecoration: 'none',
                }}
              >
                Open live chart
              </Link>
              <Link
                href={s.guideHref}
                style={{
                  padding: '6px 14px',
                  border: '1px solid #3a3a3a',
                  borderRadius: 4,
                  fontSize: 12,
                  color: '#aaa',
                  textDecoration: 'none',
                }}
              >
                Read guide
              </Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
