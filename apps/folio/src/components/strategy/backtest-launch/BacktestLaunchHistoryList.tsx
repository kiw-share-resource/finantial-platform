"use client";

import Link from "next/link";

export interface BacktestLaunchListItem {
  id: string;
  label: string | null;
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  status: string;
  completed_count: number;
  total_count: number;
  parent_group_id: string | null;
  created_at: string;
  best_sharpe: number | null;
  best_final_equity: number | null;
  mode: 'single' | 'set';
}

export interface BacktestLaunchHistoryListProps {
  sweeps: BacktestLaunchListItem[];
  strategyId: string;
}

export function BacktestLaunchHistoryList({ sweeps, strategyId }: BacktestLaunchHistoryListProps) {
  if (sweeps.length === 0) {
    return <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No sweeps yet. Launch your first one below.</p>;
  }

  const byParent = new Map<string | null, BacktestLaunchListItem[]>();
  for (const s of sweeps) {
    const key = s.parent_group_id;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(s);
  }

  const rows: Array<{ s: BacktestLaunchListItem; depth: number }> = [];
  function visit(parentId: string | null, depth: number) {
    const children = byParent.get(parentId) ?? [];
    for (const child of children) {
      rows.push({ s: child, depth });
      visit(child.id, depth + 1);
    }
  }
  visit(null, 0);
  for (const s of sweeps) {
    if (s.parent_group_id && !sweeps.some((x) => x.id === s.parent_group_id) && !rows.some((r) => r.s.id === s.id)) {
      rows.push({ s, depth: 0 });
    }
  }

  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4 }}>
      {rows.map(({ s, depth }) => (
        <li key={s.id}>
          <Link
            href={`/backtest/${s.id}`}
            style={{
              display: "grid",
              gridTemplateColumns: "100px 1fr 80px 90px 100px 90px",
              gap: 10,
              alignItems: "center",
              padding: "8px 12px",
              paddingLeft: 12 + depth * 20,
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 4,
              color: "var(--text)",
              textDecoration: "none",
              fontSize: 13,
              fontVariantNumeric: "tabular-nums",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            }}
          >
            <span>{s.symbol}</span>
            <span style={{
              fontSize: 10, textTransform: "uppercase", letterSpacing: ".08em",
              padding: "2px 6px", border: "1px solid var(--border)", borderRadius: 9999,
              color: "var(--text-subtle)", background: "var(--section-bg)",
            }}>
              {s.mode}
            </span>
            <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>
              {s.label ? s.label + " · " : ""}{s.start.slice(0, 10)} → {s.end.slice(0, 10)}
            </span>
            <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em",
              color: s.status === "done" ? "var(--positive)" : s.status === "error" ? "var(--negative)" : "var(--text-muted)" }}>
              {s.status}
            </span>
            <span>{s.completed_count}/{s.total_count}</span>
            <span>{s.best_final_equity != null ? `$${Math.round(s.best_final_equity)}` : "—"}</span>
            <span style={{ color: "var(--text-subtle)", fontSize: 11 }}>
              Sharpe {s.best_sharpe?.toFixed(2) ?? "—"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
