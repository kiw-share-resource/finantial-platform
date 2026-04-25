"use client";

import Link from "next/link";

interface UsageGroup {
  id: string;
  name: string;
  strategy_id: string;
  launch_count: number;
  last_activity: string;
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
      <div className="label" style={{ marginBottom: 12 }}>Usage · {groups.length} group{groups.length === 1 ? "" : "s"}</div>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {groups.map((g) => (
          <li key={g.id}>
            <Link href={`/strategy/${strategyId}/backtest/${g.id}`}
              style={{ display: "grid", gridTemplateColumns: "1fr 130px 110px 90px", gap: 12, alignItems: "center", padding: "8px 12px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 4, color: "var(--text)", textDecoration: "none", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
              <span>{g.name}</span>
              <span style={{ color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{g.strategy_id}</span>
              <span style={{ color: "var(--text-subtle)" }}>{g.launch_count} launch{g.launch_count === 1 ? "" : "es"}</span>
              <span style={{ color: "var(--text-muted)", fontSize: 11 }}>{new Date(g.last_activity).toLocaleDateString()}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
