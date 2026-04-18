import Link from 'next/link'

const STRATEGIES = [
  {
    id: 'order-flow',
    title: 'Order Flow',
    description:
      'Live footprint chart with volume profile, per-candle delta, cumulative delta, and price/delta divergence overlay.',
    href: '/strategy/BTCUSDT',
    status: 'live',
  },
] as const

export default function StrategyHomePage() {
  return (
    <section>
      <h1 style={{ fontSize: 22, marginBottom: 4 }}>strategy</h1>
      <p style={{ fontSize: 13, color: 'var(--text-muted, #7a7367)', marginBottom: 24 }}>
        Order-flow analytics and recorded-session tools.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
        {STRATEGIES.map((s) => (
          <Link
            key={s.id}
            href={s.href}
            style={{
              display: 'block',
              border: '1px solid #2a2a2a',
              borderRadius: 6,
              padding: 16,
              textDecoration: 'none',
              color: 'inherit',
              background: '#0f0f0f',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <h2 style={{ fontSize: 16, margin: 0 }}>{s.title}</h2>
              <span
                style={{
                  fontSize: 10,
                  color: '#26a69a',
                  textTransform: 'uppercase',
                  letterSpacing: 1,
                }}
              >
                {s.status}
              </span>
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-muted, #7a7367)', marginTop: 8, lineHeight: 1.5 }}>
              {s.description}
            </p>
          </Link>
        ))}
      </div>
    </section>
  )
}
