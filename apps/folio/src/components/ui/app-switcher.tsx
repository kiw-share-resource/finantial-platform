"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"

type Section = "folio" | "strategy"

const APPS: readonly { id: Section; label: string; href: string; subtitle: string; version: string }[] = [
  { id: "folio", label: "folio", href: "/folio", subtitle: "portfolio & tracking", version: "0.1.0" },
  { id: "strategy", label: "strategy", href: "/strategy", subtitle: "order flow & replay", version: "0.0.0-pre" },
] as const

/**
 * Vertical drop-down app selector.
 * Compact trigger button; opens a vertical menu of apps with version badges.
 *
 * Keyboard:
 *  - Enter/Space on the trigger toggles the menu
 *  - Esc closes
 *  - ArrowDown focuses the first item
 *  - Clicking outside closes
 */
export function AppSwitcher({ current }: { current: Section }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const firstItemRef = useRef<HTMLAnchorElement>(null)
  const currentApp = APPS.find((a) => a.id === current) ?? APPS[0]

  useEffect(() => {
    if (!open) return
    function onDocClick(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", onDocClick)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDocClick)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  useEffect(() => {
    if (open) firstItemRef.current?.focus()
  }, [open])

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault()
            setOpen(true)
          }
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          background: "transparent",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: "6px 10px",
          fontSize: 13,
          color: "var(--text)",
          cursor: "pointer",
          fontFamily: "inherit",
          lineHeight: 1,
        }}
      >
        <span
          aria-hidden
          style={{
            display: "inline-block",
            width: 6,
            height: 6,
            borderRadius: 9999,
            background: "var(--positive)",
          }}
        />
        <span>{currentApp.label}</span>
        <span
          aria-hidden
          style={{
            fontSize: 10,
            color: "var(--text-muted)",
            transform: open ? "rotate(180deg)" : "rotate(0)",
            transition: "transform 150ms ease",
          }}
        >
          ▾
        </span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Applications"
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            minWidth: 240,
            background: "var(--card)",
            border: "1px solid var(--border)",
            borderRadius: 10,
            boxShadow: "0 8px 24px rgba(0,0,0,0.08)",
            padding: 4,
            zIndex: 20,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {APPS.map((app, idx) => {
            const isCurrent = app.id === current
            return (
              <Link
                key={app.id}
                ref={idx === 0 ? firstItemRef : undefined}
                role="menuitem"
                href={app.href}
                onClick={() => setOpen(false)}
                aria-current={isCurrent ? "page" : undefined}
                className="app-switcher-item"
                style={{
                  display: "grid",
                  gridTemplateColumns: "auto 1fr auto",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 14px",
                  borderRadius: 6,
                  textDecoration: "none",
                  color: "inherit",
                  background: isCurrent ? "var(--section-bg)" : "transparent",
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 9999,
                    background: isCurrent ? "var(--positive)" : "var(--border)",
                  }}
                />
                <span style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  <span style={{ fontSize: 14, fontWeight: isCurrent ? 500 : 400, lineHeight: 1.2 }}>
                    {app.label}
                  </span>
                  <span style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.2 }}>
                    {app.subtitle}
                  </span>
                </span>
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                    fontSize: 11,
                    color: "var(--text-subtle)",
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                    borderRadius: 4,
                    padding: "2px 6px",
                    letterSpacing: "0.02em",
                  }}
                >
                  v{app.version}
                </span>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
