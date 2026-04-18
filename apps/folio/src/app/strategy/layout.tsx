import type { ReactNode } from "react"
import Link from "next/link"
import { AppSwitcher } from "@/components/ui/app-switcher"
import { UserMenu } from "@/components/ui/user-menu"
import { getSession } from "@/shared/auth/session"

export default async function StrategyLayout({ children }: { children: ReactNode }) {
  const session = await getSession()
  return (
    <>
      <header
        style={{
          borderBottom: "1px solid var(--border, #D9D5CC)",
          background: "var(--background, #FAF8F5)",
        }}
      >
        <div
          style={{
            maxWidth: 1400,
            margin: "0 auto",
            padding: "12px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 24,
          }}
        >
          <Link
            href="/"
            style={{ fontSize: 16, fontWeight: 500, letterSpacing: "0.02em", textDecoration: "none", color: "inherit" }}
          >
            ◆ financial-platform
          </Link>
          <AppSwitcher current="strategy" />
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <Link href="/strategy" style={{ fontSize: 14, textDecoration: "none", color: "inherit" }}>Home</Link>
            <Link href="/strategy/sessions" style={{ fontSize: 14, textDecoration: "none", color: "inherit" }}>Sessions</Link>
            <UserMenu email={session?.user?.email} />
          </div>
        </div>
      </header>
      <main style={{ maxWidth: 1400, width: "100%", margin: "0 auto", padding: "16px 24px" }}>
        {children}
      </main>
    </>
  )
}
