import Link from "next/link"

type Stat = { label: string; value: string | number }

type StatusItem = { label: string; active: boolean }

type Props = {
  /** Where the "open →" CTA points */
  href: string
  /** Card title — rendered as h2 */
  title: string
  /** One-line subtitle */
  subtitle: string
  /** Release version shown next to the title (e.g., "0.1.0") */
  version?: string
  /** Ordered key metrics shown with tabular-nums */
  stats?: Stat[]
  /** Status block for live-ish indicators (e.g., recorder sessions) */
  status?: { label: string; items: StatusItem[] }
  /** Small footnote bottom-left (e.g., timestamp, phase note) */
  footnote?: string
  /** aria-label override for the entire card link */
  ariaLabel?: string
}

/**
 * Landing-page summary tile.
 *
 * UX/UI notes:
 * - Large click target (Fitts's Law).
 * - Single primary action per card (Hick's Law: keep choices minimal).
 * - Hover + focus-visible state from globals.css (Feedback principle).
 * - Semantic <article>/<h2>/<dl> structure (Accessibility).
 * - Visual hierarchy: title (22) > stat values (18) > labels (11 uppercase).
 * - Empty-state friendly: stats/status/footnote are all optional.
 */
export function SummaryCard({ href, title, subtitle, version, stats, status, footnote, ariaLabel }: Props) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel ?? `Open ${title}`}
      className="landing-summary-card"
    >
      <article style={{ display: "contents" }}>
        <header>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <h2 className="landing-card-title">{title}</h2>
            {version && (
              <span className="landing-card-version" aria-label={`version ${version}`}>
                v{version}
              </span>
            )}
          </div>
          <p className="landing-card-subtitle">{subtitle}</p>
        </header>

        {stats && stats.length > 0 && (
          <dl className="landing-stat-list" aria-label={`${title} metrics`}>
            {stats.map((s) => (
              <div key={s.label} className="landing-stat-row">
                <dt className="landing-stat-label">{s.label}</dt>
                <dd className="landing-stat-value">{s.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {status && (
          <section className="landing-status-section" aria-label={`${title} status`}>
            <div className="landing-stat-label">{status.label}</div>
            {status.items.map((it) => (
              <div key={it.label} className="landing-status-row">
                <span
                  aria-hidden
                  className={`landing-status-dot ${it.active ? "landing-status-dot--active" : "landing-status-dot--idle"}`}
                />
                <span className="landing-status-label">{it.label}</span>
                <span className="landing-status-pill" aria-label={it.active ? "live" : "idle"}>
                  {it.active ? "live" : "idle"}
                </span>
              </div>
            ))}
          </section>
        )}

        <footer className="landing-card-footer">
          {footnote && <span className="landing-card-footnote">{footnote}</span>}
          <span className="landing-card-cta" aria-hidden>
            open →
          </span>
        </footer>
      </article>
    </Link>
  )
}
