"use client";

import { Fragment } from "react";

export interface BacktestLaunchProgressRow {
  params: Record<string, number>;
  status: string;
}

export interface BacktestLaunchProgressGridProps {
  axes: Record<string, number[]>;
  rows: BacktestLaunchProgressRow[];
}

function glyph(status: string): string {
  if (status === "done") return "✓";
  if (status === "running") return "⟳";
  if (status === "error") return "✗";
  return "·";
}

function color(status: string): string {
  if (status === "done") return "var(--positive)";
  if (status === "running") return "var(--warning)";
  if (status === "error") return "var(--negative)";
  return "var(--text-muted)";
}

export function BacktestLaunchProgressGrid({ axes, rows }: BacktestLaunchProgressGridProps) {
  const axisNames = Object.keys(axes);
  const byParams = new Map(rows.map((r) => [JSON.stringify(r.params), r.status]));

  if (axisNames.length === 2) {
    const [a, b] = axisNames;
    return (
      <div className="card" style={{ padding: 16 }}>
        <div className="label" style={{ marginBottom: 10 }}>Progress · {a} × {b}</div>
        <div style={{ display: "grid", gridTemplateColumns: `80px repeat(${axes[b].length}, 1fr)`, gap: 4 }}>
          <div />
          {axes[b].map((v) => (
            <div key={v} style={{ fontSize: 11, color: "var(--text-muted)", textAlign: "center", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{a === b ? "" : `${b}=${v}`}</div>
          ))}
          {axes[a].map((av) => (
            <Fragment key={`row-${av}`}>
              <div style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{a}={av}</div>
              {axes[b].map((bv) => {
                const status = byParams.get(JSON.stringify({ [a]: av, [b]: bv })) ?? "pending";
                return (
                  <div key={`${av}-${bv}`} style={{ padding: 8, textAlign: "center", color: color(status), background: "var(--section-bg)", borderRadius: 4, fontSize: 14 }}>
                    {glyph(status)}
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="card" style={{ padding: 16 }}>
      <div className="label" style={{ marginBottom: 10 }}>Progress · {rows.filter((r) => r.status === "done").length} / {rows.length} done</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {rows.map((r, i) => (
          <span key={i} title={JSON.stringify(r.params)} style={{ padding: "4px 8px", borderRadius: 4, background: "var(--section-bg)", color: color(r.status), fontSize: 12, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {glyph(r.status)}
          </span>
        ))}
      </div>
    </div>
  );
}
