import { redirect } from "next/navigation"
import { getSession } from "@/shared/auth/session"
import { AppCard } from "@/components/landing/app-card"
import { UserMenu } from "@/components/ui/user-menu"

export default async function LandingPage() {
  const session = await getSession()
  if (!session) redirect("/login")

  return (
    <div style={{ minHeight: "100vh", background: "var(--background, #FAF8F5)", position: "relative" }}>
      <div style={{ position: "absolute", top: 24, right: 24 }}>
        <UserMenu email={session.user?.email} />
      </div>

      <main
        style={{
          display: "flex",
          minHeight: "100vh",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: 32,
        }}
      >
        <h1 style={{ fontSize: 24, letterSpacing: "0.02em", marginBottom: 8 }}>
          financial-platform
        </h1>
        <p style={{ fontSize: 14, color: "var(--muted, #7a7367)", marginBottom: 64 }}>
          welcome back{session.user?.name ? `, ${session.user.name}` : ""}
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 32,
            width: "100%",
            maxWidth: 960,
          }}
        >
          <AppCard
            href="/folio"
            title="folio"
            subtitle="portfolio & tracking"
            tags={["accounts", "holdings", "transactions"]}
          />
          <AppCard
            href="/strategy"
            title="strategy"
            subtitle="order flow & replay"
            tags={["live book", "replay", "liquidations"]}
          />
        </div>
      </main>
    </div>
  )
}
