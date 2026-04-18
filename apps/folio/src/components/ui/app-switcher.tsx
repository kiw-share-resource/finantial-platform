"use client"

import Link from "next/link"

type Section = "folio" | "strategy"

const APPS: readonly { id: Section; label: string; href: string }[] = [
  { id: "folio", label: "folio", href: "/folio" },
  { id: "strategy", label: "strategy", href: "/strategy" },
] as const

export function AppSwitcher({ current }: { current: Section }) {
  return (
    <nav className="flex items-center gap-6" aria-label="App switcher">
      {APPS.map((app) => (
        <Link
          key={app.id}
          href={app.href}
          className="flex items-center gap-2"
          aria-current={app.id === current ? "page" : undefined}
          style={{ textDecoration: "none", color: "inherit" }}
        >
          <span
            aria-hidden
            style={{
              display: "inline-block",
              width: 8,
              height: 8,
              borderRadius: 9999,
              background: app.id === current ? "var(--sage, #7A9B76)" : "var(--border, #D9D5CC)",
            }}
          />
          <span
            style={{
              fontSize: 14,
              fontWeight: app.id === current ? 500 : 400,
              color: app.id === current ? "inherit" : "var(--muted, #7a7367)",
            }}
          >
            {app.label}
          </span>
        </Link>
      ))}
    </nav>
  )
}
