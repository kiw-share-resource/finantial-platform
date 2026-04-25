"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface BacktestRunsTableRun {
  id: string;
  params: Record<string, number>;
  sharpe: number | null;
  final_equity: string | null;
  win_rate: number | null;
  profit_factor: number | null;
  trade_count: number | null;
}

export interface BacktestRunsTableProps {
  runs: BacktestRunsTableRun[];
  axisNames: string[];
  strategyId: string;
  groupId: string;
  launchId: string;
}

type SortKey = "sharpe" | "final_equity" | "win_rate" | "profit_factor" | "trade_count";

function paretoIndices(runs: BacktestRunsTableRun[]): Set<number> {
  const points = runs.map((r, i) => ({
    i,
    s: r.sharpe ?? -Infinity,
    f: r.final_equity ? parseFloat(r.final_equity) : -Infinity,
  }));
  const out = new Set<number>();
  for (const p of points) {
    const dominated = points.some((q) => q !== p && q.s >= p.s && q.f >= p.f && (q.s > p.s || q.f > p.f));
    if (!dominated) out.add(p.i);
  }
  return out;
}

export function BacktestRunsTable({ runs, axisNames, strategyId, groupId, launchId }: BacktestRunsTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("sharpe");
  const [desc, setDesc] = useState(true);

  const sorted = useMemo(() => {
    const copy = [...runs];
    copy.sort((a, b) => {
      const av = (a as unknown as Record<string, number | string | null>)[sortKey];
      const bv = (b as unknown as Record<string, number | string | null>)[sortKey];
      const an = typeof av === "string" ? parseFloat(av) : (av ?? -Infinity);
      const bn = typeof bv === "string" ? parseFloat(bv) : (bv ?? -Infinity);
      return desc ? Number(bn) - Number(an) : Number(an) - Number(bn);
    });
    return copy;
  }, [runs, sortKey, desc]);

  const pareto = useMemo(() => paretoIndices(runs), [runs]);
  const runIdToOriginalIndex = useMemo(() => new Map(runs.map((r, i) => [r.id, i])), [runs]);

  function flip(k: SortKey) {
    if (sortKey === k) setDesc((d) => !d);
    else { setSortKey(k); setDesc(true); }
  }

  const HeaderCell = ({ k, label, align }: { k: SortKey; label: string; align?: "right" }) => (
    <th onClick={() => flip(k)} style={{ cursor: "pointer", textAlign: align ?? "left", padding: "8px 10px", borderBottom: "1px solid var(--border)", fontSize: 10, textTransform: "uppercase", letterSpacing: ".12em", color: "var(--text-muted)", fontWeight: 500 }}>
      {label} {sortKey === k ? (desc ? "↓" : "↑") : ""}
    </th>
  );

  return (
    <div className="card" style={{ padding: 0, overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontVariantNumeric: "tabular-nums", fontSize: 13 }}>
        <thead>
          <tr>
            {axisNames.map((n) => (
              <th key={n} style={{ textAlign: "left", padding: "8px 10px", borderBottom: "1px solid var(--border)", fontSize: 10, textTransform: "uppercase", letterSpacing: ".12em", color: "var(--text-muted)", fontWeight: 500 }}>{n}</th>
            ))}
            <HeaderCell k="sharpe" label="sharpe" align="right" />
            <HeaderCell k="final_equity" label="final $" align="right" />
            <HeaderCell k="win_rate" label="win %" align="right" />
            <HeaderCell k="profit_factor" label="pf" align="right" />
            <HeaderCell k="trade_count" label="trades" align="right" />
            <th style={{ width: 60 }} />
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const origIdx = runIdToOriginalIndex.get(r.id) ?? -1;
            const isPareto = pareto.has(origIdx);
            return (
              <tr key={r.id} style={{ background: isPareto ? "color-mix(in srgb, var(--positive) 8%, transparent)" : undefined }}>
                {axisNames.map((n) => <td key={n} style={{ padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>{r.params[n]}</td>)}
                <td style={{ textAlign: "right", padding: "6px 10px", borderBottom: "1px solid var(--section-bg)", color: (r.sharpe ?? 0) >= 0 ? "var(--positive)" : "var(--negative)" }}>{r.sharpe?.toFixed(2) ?? "—"}</td>
                <td style={{ textAlign: "right", padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>{r.final_equity ? `$${Math.round(parseFloat(r.final_equity))}` : "—"}</td>
                <td style={{ textAlign: "right", padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>{r.win_rate != null ? `${(r.win_rate * 100).toFixed(0)}%` : "—"}</td>
                <td style={{ textAlign: "right", padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>{r.profit_factor != null && isFinite(r.profit_factor) ? r.profit_factor.toFixed(2) : "—"}</td>
                <td style={{ textAlign: "right", padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>{r.trade_count ?? "—"}</td>
                <td style={{ padding: "6px 10px", borderBottom: "1px solid var(--section-bg)" }}>
                  <Link href={`/strategy/${strategyId}/backtest/${groupId}/launch/${launchId}/run/${r.id}`} style={{ fontSize: 11, color: "var(--text-muted)" }}>open →</Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
