"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface StrategySidebarProps {
  strategyId: string;
  strategyName: string;
  defaultSymbol?: string;
}

interface Section {
  slug: string;
  label: string;
  soon?: boolean;
}

const SECTIONS: Section[] = [
  { slug: "chart", label: "Chart & features" },
  { slug: "docs", label: "Documentation" },
  { slug: "backtest", label: "Backtest" },
  { slug: "sweep", label: "Sweep" },
  { slug: "live", label: "Live trading", soon: true },
];

export function StrategySidebar({
  strategyId,
  strategyName,
  defaultSymbol = "BTCUSDT",
}: StrategySidebarProps) {
  const pathname = usePathname() ?? "";
  const activeSlug = (() => {
    const m = pathname.match(new RegExp(`^/strategy/${strategyId}/([^/]+)`));
    return m ? m[1] : "";
  })();

  return (
    <nav
      aria-label="Strategy sections"
      style={{
        width: 160,
        flexShrink: 0,
        background: "var(--card)",
        borderRight: "1px solid var(--border)",
        padding: "10px 8px",
        minHeight: "calc(100vh - 64px)",
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      <Link
        href="/strategy"
        style={{
          display: "block",
          padding: "6px 10px",
          fontSize: 11,
          color: "var(--text-muted)",
          textDecoration: "none",
          borderBottom: "1px solid var(--border)",
          marginBottom: 10,
        }}
      >
        ← back to strategies
      </Link>

      <div
        style={{
          fontSize: 9,
          textTransform: "uppercase",
          letterSpacing: "0.12em",
          color: "var(--text-muted)",
          fontWeight: 500,
          padding: "0 10px",
          marginBottom: 8,
        }}
      >
        {strategyName}
      </div>

      {SECTIONS.map((s) => {
        const active = s.slug === activeSlug;
        const href =
          s.slug === "chart"
            ? `/strategy/${strategyId}/chart/${defaultSymbol}`
            : `/strategy/${strategyId}/${s.slug}`;
        return (
          <Link
            key={s.slug}
            href={href}
            aria-current={active ? "page" : undefined}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 10px",
              fontSize: 12,
              fontWeight: active ? 500 : 400,
              color: active ? "var(--text)" : "var(--text-muted)",
              background: active ? "var(--section-bg)" : "transparent",
              borderLeft: active ? "2px solid var(--positive)" : "2px solid transparent",
              textDecoration: "none",
              minHeight: 36,
            }}
          >
            <span>{s.label}</span>
            {s.soon && (
              <span
                style={{
                  fontSize: 9,
                  background: "var(--border)",
                  color: "var(--text-muted)",
                  padding: "1px 5px",
                  borderRadius: 2,
                }}
              >
                soon
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
