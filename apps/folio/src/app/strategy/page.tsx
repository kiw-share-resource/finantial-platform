import Link from 'next/link'

interface Strategy {
  id: string
  title: string
  tagline: string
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
    tagline: 'Footprint, volume profile, delta divergence.',
    description:
      'See every trade at every price: who pressed the bid, who lifted the ask, where volume clustered, and when cumulative delta diverged from price.',
    chartHref: '/strategy/BTCUSDT',
    guideHref: '/strategy/order-flow',
    status: 'live',
    bullets: [
      'Bid×Ask cells with HVN outlines and stacked-imbalance highlights',
      'Volume profile aggregated across the visible window',
      'Per-candle delta + total volume under every candle',
      'Cumulative-delta line + price/delta divergence overlay',
    ],
  },
]

export default function StrategyHomePage() {
  return (
    <section style={{ maxWidth: 960, margin: '0 auto', padding: '16px 24px 48px', color: 'var(--text)' }}>
      {/* Hero */}
      <header style={{ padding: '24px 0 28px' }}>
        <div
          style={{
            fontSize: 10,
            textTransform: 'uppercase',
            letterSpacing: '0.12em',
            color: 'var(--text-muted)',
            fontWeight: 500,
            marginBottom: 8,
          }}
        >
          Strategy
        </div>
        <h1 style={{ fontSize: 30, fontWeight: 300, letterSpacing: '-0.02em', margin: 0 }}>
          Order-flow analytics
        </h1>
        <p
          style={{
            fontSize: 14,
            color: 'var(--text-subtle)',
            marginTop: 10,
            maxWidth: 620,
            lineHeight: 1.6,
          }}
        >
          Each strategy has a live chart you trade from and a guide that tells you what to look
          for, how it makes money, and how it loses.
        </p>
      </header>

      {/* Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 14 }}>
        {STRATEGIES.map((s) => (
          <article
            key={s.id}
            className="ofx-card"
            style={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: 6,
              padding: '22px 24px',
            }}
          >
            <header
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                gap: 16,
                marginBottom: 4,
              }}
            >
              <div>
                <h2 style={{ fontSize: 19, fontWeight: 500, margin: 0, letterSpacing: '-0.01em' }}>
                  {s.title}
                </h2>
                <p
                  style={{
                    fontSize: 13,
                    color: 'var(--text-muted)',
                    marginTop: 2,
                    fontStyle: 'italic',
                  }}
                >
                  {s.tagline}
                </p>
              </div>
              <span
                aria-label={`Status: ${s.status}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 10,
                  textTransform: 'uppercase',
                  letterSpacing: '0.12em',
                  fontWeight: 600,
                  color: s.status === 'live' ? 'var(--positive)' : 'var(--text-muted)',
                  padding: '4px 8px',
                  borderRadius: 3,
                  background:
                    s.status === 'live'
                      ? 'color-mix(in srgb, var(--positive) 14%, var(--card))'
                      : 'color-mix(in srgb, var(--text-muted) 10%, var(--card))',
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: s.status === 'live' ? 'var(--positive)' : 'var(--text-muted)',
                  }}
                />
                {s.status}
              </span>
            </header>
            <p style={{ fontSize: 14, color: 'var(--text)', marginTop: 12, lineHeight: 1.65 }}>
              {s.description}
            </p>
            <ul
              style={{
                fontSize: 13,
                color: 'var(--text-subtle)',
                marginTop: 14,
                paddingLeft: 20,
                lineHeight: 1.8,
              }}
            >
              {s.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
              <Link
                href={s.chartHref}
                className="ofx-btn ofx-btn--primary"
                style={{
                  padding: '8px 16px',
                  borderRadius: 4,
                  fontSize: 13,
                  fontWeight: 500,
                  textDecoration: 'none',
                }}
              >
                Open live chart →
              </Link>
              <Link
                href={s.guideHref}
                className="ofx-btn ofx-btn--muted"
                style={{
                  padding: '8px 16px',
                  borderRadius: 4,
                  fontSize: 13,
                  fontWeight: 500,
                  textDecoration: 'none',
                }}
              >
                Read guide
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
