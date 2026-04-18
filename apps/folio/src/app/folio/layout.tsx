import type { ReactNode } from "react"
import Link from "next/link"
import { Nav } from "@/components/ui/nav"
import { AppSwitcher } from "@/components/ui/app-switcher"
import { UserMenu } from "@/components/ui/user-menu"
import { getSession } from "@/shared/auth/session"

export default async function FolioLayout({ children }: { children: ReactNode }) {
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
            maxWidth: 1200,
            margin: "0 auto",
            padding: "16px 24px",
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
          <AppSwitcher current="folio" />
          <UserMenu email={session?.user?.email} />
        </div>
      </header>
      <Nav />
      <main style={{ maxWidth: 960, width: "100%", margin: "0 auto", padding: "24px 20px" }}>
        {children}
      </main>
    </>
  )
}
