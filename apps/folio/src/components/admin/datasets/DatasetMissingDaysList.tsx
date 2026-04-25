"use client";

import { useState } from "react";

export interface DatasetMissingDaysListProps {
  dates: string[];
  truncated?: boolean;
  defaultOpen?: boolean;
}

export function DatasetMissingDaysList({ dates, truncated = false, defaultOpen = false }: DatasetMissingDaysListProps) {
  const [open, setOpen] = useState(defaultOpen || dates.length <= 50);
  if (dates.length === 0) {
    return (
      <section className="card" style={{ padding: 16 }}>
        <div className="label" style={{ marginBottom: 8 }}>Missing days</div>
        <p style={{ color: "var(--positive)", fontSize: 13 }}>None — full coverage.</p>
      </section>
    );
  }
  return (
    <section className="card" style={{ padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div className="label">Missing days · {dates.length}{truncated ? " (truncated)" : ""}</div>
        <button onClick={() => setOpen((o) => !o)} className="pill" style={{ background: "var(--section-bg)", color: "var(--text-subtle)", border: "1px solid var(--border)", cursor: "pointer" }}>
          {open ? "Hide" : "Show"}
        </button>
      </div>
      {open && (
        <div style={{ maxHeight: 320, overflowY: "auto", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12 }}>
          {dates.map((d) => (
            <div key={d} style={{ padding: "2px 0", color: "var(--text-subtle)" }}>{d}</div>
          ))}
          {truncated && (
            <div style={{ padding: "6px 0", color: "var(--text-muted)", fontStyle: "italic" }}>
              …more than {dates.length} days missing; list truncated.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
