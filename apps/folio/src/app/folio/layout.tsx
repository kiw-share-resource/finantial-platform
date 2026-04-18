import type { ReactNode } from "react"
import { Nav } from "@/components/ui/nav"

const FOLIO_LINKS = [
  { href: "/folio", label: "Dashboard", exact: true },
  { href: "/folio/accounts", label: "Accounts" },
  { href: "/folio/investments", label: "Investments" },
  { href: "/folio/upload", label: "Upload" },
  { href: "/folio/settings", label: "Settings" },
]

export default function FolioLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Nav currentApp="folio" links={FOLIO_LINKS} maxWidth={960} />
      <main style={{ maxWidth: 960, width: "100%", margin: "0 auto", padding: "24px 20px" }}>
        {children}
      </main>
    </>
  )
}
