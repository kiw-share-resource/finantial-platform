"use client";

import Link from "next/link";

export interface GroupListItem {
  id: string;
  name: string;
  description: string | null;
  strategy_id: string;
  dataset_id: string | null;
  symbol: string;
  launch_count: number;
  last_activity: string;
}

export interface GroupListProps {
  groups: GroupListItem[];
  strategyId: string;
}

export function GroupList({ groups, strategyId }: GroupListProps) {
  if (groups.length === 0) {
    return (
      <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "16px 0" }}>
        No groups yet — click <strong>+ New group</strong> to create your first.
      </div>
    );
  }
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
      {groups.map((g) => (
        <li key={g.id}>
          <Link href={`/strategy/${strategyId}/backtest/${g.id}`}
            style={{ display: "grid", gridTemplateColumns: "1fr 130px 100px 90px 110px", gap: 12, alignItems: "center",
                     padding: "10px 12px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 4,
                     color: "var(--text)", textDecoration: "none", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
            <span><strong style={{ fontWeight: 500 }}>{g.name}</strong>{g.description ? <span style={{ color: "var(--text-muted)" }}> · {g.description}</span> : null}</span>
            <span style={{ color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{g.strategy_id}</span>
            <span style={{ color: "var(--text-subtle)" }}>{g.symbol}</span>
            <span style={{ color: "var(--text-subtle)" }}>{g.launch_count} launch{g.launch_count === 1 ? "" : "es"}</span>
            <span style={{ color: "var(--text-muted)", fontSize: 11 }}>{new Date(g.last_activity).toLocaleDateString()}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
