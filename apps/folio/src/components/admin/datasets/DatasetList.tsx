"use client";

import Link from "next/link";

export interface DatasetListItem {
  id: string;
  label: string;
  symbol: string;
  start: string;
  end: string;
  verified_at: string | null;
  total_days: number | null;
  present_days: number | null;
  fully_verified_days: number | null;
  gap_count: number | null;
}

export interface DatasetListProps {
  datasets: DatasetListItem[];
}

function statusPill(d: DatasetListItem): { label: string; color: string } {
  if (!d.verified_at) return { label: "not verified", color: "var(--text-muted)" };
  if ((d.gap_count ?? 0) === 0 && d.present_days === d.total_days) return { label: "verified", color: "var(--positive)" };
  return { label: `gaps: ${d.gap_count}`, color: "var(--warning)" };
}

export function DatasetList({ datasets }: DatasetListProps) {
  if (datasets.length === 0) {
    return <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No datasets yet.</p>;
  }
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
      {datasets.map((d) => {
        const pill = statusPill(d);
        return (
          <li key={d.id}>
            <Link
              href={`/admin/datasets/${d.id}`}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 120px 180px 100px",
                gap: 12,
                alignItems: "center",
                padding: "10px 14px",
                background: "var(--card)",
                border: "1px solid var(--border)",
                borderRadius: 4,
                color: "var(--text)",
                textDecoration: "none",
                fontSize: 13,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <div>
                <div style={{ fontWeight: 500 }}>{d.label}</div>
                <div style={{ color: "var(--text-subtle)", fontSize: 12, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                  {d.symbol} · {d.start.slice(0, 10)} → {d.end.slice(0, 10)}
                </div>
              </div>
              <span style={{ color: pill.color, fontSize: 11, textTransform: "uppercase", letterSpacing: ".08em" }}>{pill.label}</span>
              <span style={{ color: "var(--text-subtle)", fontSize: 12, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                {d.present_days ?? "—"} / {d.total_days ?? "—"} present · {d.fully_verified_days ?? "—"} verified
              </span>
              <span style={{ color: "var(--text-muted)", fontSize: 11 }}>
                {d.verified_at ? new Date(d.verified_at).toLocaleString() : "—"}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
