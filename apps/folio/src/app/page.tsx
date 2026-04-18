import { redirect } from "next/navigation"
import { getSession } from "@/shared/auth/session"
import { prisma } from "@folio/db"
import { SummaryCard } from "@/components/landing/summary-card"
import { UserMenu } from "@/components/ui/user-menu"

/**
 * Landing page.
 *
 * Applied principles:
 *  – User-centricity: at-a-glance status + 2 primary actions (morning-check mental model).
 *  – Visual hierarchy: hero (h1) > summary cards (h2) > labels (uppercase 11px).
 *  – Consistency: folio MUJI tokens (--bg, --card, --border, --text-*, --positive).
 *  – Simplicity: no extraneous chrome; 2 cards only.
 *  – Visibility of system status: timestamp + live/idle dots on each card.
 *  – Hick's Law: 2 primary choices; drill-in is progressive.
 *  – Fitts's Law: large card click targets, well spaced.
 *  – Empty states: strategy card gracefully narrates "recorder lives in Phase 5".
 *  – Accessibility: semantic landmarks, aria-labels, focus-visible from globals.css.
 */
export default async function LandingPage() {
  const session = await getSession()
  if (!session?.user) redirect("/login")

  const userId = (session.user as { id?: string }).id
  if (!userId) redirect("/login")

  const [accountCount, holdingCount, transactionCount] = await Promise.all([
    prisma.account.count({ where: { userId } }),
    prisma.holding.count({ where: { userId } }),
    prisma.transaction.count({ where: { account: { userId } } }),
  ])

  const now = new Date()
  const dateLabel = now.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  })
  const timeLabel = now.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  })

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", position: "relative" }}>
      <div className="landing-topbar">
        <UserMenu email={session.user.email} />
      </div>

      <header className="landing-hero">
        <h1>welcome back{session.user.name ? `, ${session.user.name}` : ""}</h1>
        <div className="hero-sub">
          {dateLabel} · {timeLabel}
        </div>
      </header>

      <main className="landing-cards" aria-label="Applications">
        <SummaryCard
          href="/folio"
          title="folio"
          subtitle="portfolio & tracking"
          version="0.1.0"
          ariaLabel="Open folio — portfolio and tracking"
          stats={[
            { label: "accounts", value: accountCount },
            { label: "holdings", value: holdingCount },
            { label: "transactions", value: transactionCount },
          ]}
          footnote={`as of ${timeLabel}`}
        />
        <SummaryCard
          href="/strategy"
          title="strategy"
          subtitle="order flow & replay"
          version="0.0.0-pre"
          ariaLabel="Open strategy — order flow and replay"
          status={{
            label: "recorder",
            items: [
              { label: "BTCUSDT", active: false },
              { label: "ETHUSDT", active: false },
            ],
          }}
          footnote="recorder lives in Phase 5"
        />
      </main>
    </div>
  )
}
