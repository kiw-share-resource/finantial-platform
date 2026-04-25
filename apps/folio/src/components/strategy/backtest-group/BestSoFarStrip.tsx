"use client";

import Link from "next/link";

export interface BestSoFarRun {
  run_id: string;
  launch_id: string;
  launch_label: string | null;
  sharpe: number | null;
  final_equity: string | null;
  params: Record<string, number>;
}

export interface BestSoFarStripProps {
  best: BestSoFarRun | null;
  strategyId: string;
  groupId: string;
}

export function BestSoFarStrip({ best, strategyId, groupId }: BestSoFarStripProps) {
  if (!best) return null;
  const paramStr = Object.entries(best.params).map(([k, v]) => `${k}=${v}`).join(" ");
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 14px", background: "var(--section-bg)", border: "1px solid var(--border)", borderRadius: 4, fontSize: 12, marginBottom: 18 }}>
      <span style={{ color: "var(--text-subtle)", textTransform: "uppercase", letterSpacing: ".08em" }}>Best so far</span>
      <span style={{ color: "var(--text)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
        sharpe {best.sharpe?.toFixed(2) ?? "—"} · equity {best.final_equity ?? "—"} · {paramStr}
      </span>
      <Link href={`/strategy/${strategyId}/backtest/${groupId}/launch/${best.launch_id}/run/${best.run_id}`}
        style={{ marginLeft: "auto", color: "var(--text-subtle)", textDecoration: "none" }}>
        Open run →
      </Link>
    </div>
  );
}
