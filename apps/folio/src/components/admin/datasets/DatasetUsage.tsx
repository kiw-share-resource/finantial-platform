"use client";

import Link from "next/link";

interface UsageGroup {
  id: string;
  label: string | null;
  status: string;
  mode: "single" | "set";
  total_count: number;
  completed_count: number;
  created_at: string;
}

export interface DatasetUsageProps {
  groups: UsageGroup[];
  strategyId?: string;
}

export function DatasetUsage({ groups, strategyId = "order-flow" }: DatasetUsageProps) {
  if (groups.length === 0) {
    return (
      <section className="card" style={{ padding: 16 }}>
        <div className="label" style={{ marginBottom: 8 }}>Usage</div>
        <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No backtest groups reference this dataset yet.</p>
      </section>
    );
  }
  return (
    <section className="card" style={{ padding: 16 }}>
      <div className="label" style={{ marginBottom: 12 }}>Usage · {groups.length} backtest group{groups.length === 1 ? "" : "s"}</div>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {groups.map((g) => (
          <li key={g.id}>
            <Link href={`/strategy/${strategyId}/backtest/${g.id}`}
              style={{ display: "grid", gridTemplateColumns: "1fr 80px 100px 90px", gap: 12, alignItems: "center", padding: "8px 12px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 4, color: "var(--text)", textDecoration: "none", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
              <span>{g.label ?? <span style={{ color: "var(--text-muted)" }}>(unlabeled)</span>}</span>
              <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".08em", color: "var(--text-subtle)" }}>{g.mode}</span>
              <span style={{ color: "var(--text-subtle)", fontSize: 12, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                {g.completed_count}/{g.total_count} {g.status}
              </span>
              <span style={{ color: "var(--text-muted)", fontSize: 11 }}>
                {new Date(g.created_at).toLocaleDateString()}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
