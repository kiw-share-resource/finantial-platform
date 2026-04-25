"use client";

import Link from "next/link";

export interface AllRunsRow {
  id: string;
  launch_id: string;
  launch_label: string | null;
  launch_mode: "single" | "set";
  status: string;
  params: Record<string, number>;
  final_equity: string | null;
  sharpe: number | null;
  win_rate: number | null;
  profit_factor: number | null;
  trade_count: number | null;
  max_drawdown_pct: number | null;
}

export interface AllRunsTableProps {
  rows: AllRunsRow[];
  strategyId: string;
  groupId: string;
}

const headerStyle: React.CSSProperties = { textAlign: "left", padding: "8px 10px", borderBottom: "1px solid var(--border)", fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase", letterSpacing: ".08em" };
const cellStyle: React.CSSProperties = { padding: "8px 10px", borderBottom: "1px solid var(--border)", fontSize: 12, fontVariantNumeric: "tabular-nums", color: "var(--text)" };

function fmt(n: number | null, digits = 2) { return n == null ? "—" : n.toFixed(digits); }

export function AllRunsTable({ rows, strategyId, groupId }: AllRunsTableProps) {
  if (rows.length === 0) return <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "16px 0" }}>No runs yet.</div>;
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
      <thead>
        <tr>
          <th style={headerStyle}>Params</th>
          <th style={headerStyle}>Launch</th>
          <th style={headerStyle}>Equity</th>
          <th style={headerStyle}>Sharpe</th>
          <th style={headerStyle}>Win%</th>
          <th style={headerStyle}>PF</th>
          <th style={headerStyle}>Trades</th>
          <th style={headerStyle}>MaxDD%</th>
          <th style={headerStyle}>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td style={cellStyle}>
              <Link href={`/strategy/${strategyId}/backtest/${groupId}/launch/${r.launch_id}/run/${r.id}`}
                style={{ color: "var(--text)", textDecoration: "none" }}>
                {Object.entries(r.params).map(([k, v]) => `${k}=${v}`).join(" ")}
              </Link>
            </td>
            <td style={cellStyle}>{r.launch_label ?? r.launch_id.slice(0, 6)} · {r.launch_mode}</td>
            <td style={cellStyle}>{r.final_equity ?? "—"}</td>
            <td style={cellStyle}>{fmt(r.sharpe)}</td>
            <td style={cellStyle}>{r.win_rate == null ? "—" : (r.win_rate * 100).toFixed(1)}</td>
            <td style={cellStyle}>{fmt(r.profit_factor)}</td>
            <td style={cellStyle}>{r.trade_count ?? "—"}</td>
            <td style={cellStyle}>{fmt(r.max_drawdown_pct)}</td>
            <td style={cellStyle}>{r.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
