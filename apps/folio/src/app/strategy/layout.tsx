import type { ReactNode } from "react"
import { Nav } from "@/components/ui/nav"

const STRATEGY_LINKS = [
  { href: "/strategy", label: "Home", exact: true },
  { href: "/strategy/book", label: "Book" },
  { href: "/strategy/replay", label: "Replay" },
  { href: "/strategy/sessions", label: "Sessions" },
]

export default function StrategyLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Nav currentApp="strategy" links={STRATEGY_LINKS} maxWidth={1400} />
      <main style={{ maxWidth: 1400, width: "100%", margin: "0 auto", padding: "16px 24px" }}>
        {children}
      </main>
    </>
  )
}
