"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface DocsSidebarProps {
  strategyId: string;
}

const PAGES = [
  { slug: "reference", label: "Reference" },
  { slug: "release-plan", label: "Release plan" },
  { slug: "versions", label: "Versions" },
] as const;

export function DocsSidebar({ strategyId }: DocsSidebarProps) {
  const pathname = usePathname() ?? "";
  const active = (() => {
    const m = pathname.match(new RegExp(`^/strategy/${strategyId}/docs/([^/]+)`));
    return m ? m[1] : "";
  })();

  return (
    <nav
      aria-label="Documentation"
      style={{
        width: 140,
        flexShrink: 0,
        background: "var(--section-bg)",
        borderRight: "1px solid var(--border)",
        padding: "12px 8px",
        minHeight: "calc(100vh - 64px)",
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      <div
        style={{
          fontSize: 9,
          textTransform: "uppercase",
          letterSpacing: "0.12em",
          color: "var(--text-muted)",
          fontWeight: 500,
          padding: "0 8px",
          marginBottom: 8,
        }}
      >
        Documentation
      </div>
      {PAGES.map((p) => {
        const isActive = p.slug === active;
        return (
          <Link
            key={p.slug}
            href={`/strategy/${strategyId}/docs/${p.slug}`}
            aria-current={isActive ? "page" : undefined}
            style={{
              display: "block",
              padding: "6px 8px",
              fontSize: 11,
              color: isActive ? "var(--text)" : "var(--text-muted)",
              fontWeight: isActive ? 500 : 400,
              background: isActive ? "var(--card)" : "transparent",
              borderLeft: isActive ? "2px solid var(--positive)" : "2px solid transparent",
              textDecoration: "none",
              minHeight: 32,
            }}
          >
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}
