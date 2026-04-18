import type { ReactNode } from "react"
import { Nav } from "@/components/ui/nav"

const STRATEGY_LINKS = [
  { href: "/strategy", label: "Home", exact: true },
  { href: "/strategy/book", label: "Book" },
  { href: "/strategy/replay", label: "Replay" },
  { href: "/strategy/sessions", label: "Sessions" },
]

// Strategy area uses the full viewport width — trading charts and order-flow
// panels benefit from every pixel. Individual content pages can still cap
// their own width (e.g. the guide keeps a 1180 readable measure), but the
// outer shell is unconstrained so chart views can fill a 1920px+ screen.
export default function StrategyLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Nav currentApp="strategy" links={STRATEGY_LINKS} maxWidth={1920} />
      <main style={{ width: "100%", margin: "0 auto", padding: "16px 24px" }}>
        {children}
      </main>
    </>
  )
}
