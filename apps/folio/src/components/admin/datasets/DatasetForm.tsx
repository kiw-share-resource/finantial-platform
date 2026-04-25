"use client";

import { useEffect, useState } from "react";

export interface DatasetFormValues {
  label: string;
  description: string;
  symbol: string;
  start: string;
  end: string;
}

export interface DatasetFormProps {
  initial?: Partial<DatasetFormValues>;
  onSubmit: (v: DatasetFormValues) => void;
  pending?: boolean;
  submitLabel?: string;
}

export function DatasetForm({ initial, onSubmit, pending, submitLabel = "Save" }: DatasetFormProps) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [symbol, setSymbol] = useState(initial?.symbol ?? "BTCUSDT");
  const [start, setStart] = useState(initial?.start ?? "2025-04-25T00:00");
  const [end, setEnd] = useState(initial?.end ?? "2026-04-23T23:59");
  const [symbols, setSymbols] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/strategy/symbols")
      .then((r) => r.ok ? r.json() : [])
      .then((rows: Array<{ symbol: string }>) => setSymbols(rows.map((r) => r.symbol)))
      .catch(() => setSymbols([]));
  }, []);

  function handle() {
    onSubmit({
      label: label.trim(),
      description: description.trim(),
      symbol: symbol.toUpperCase(),
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
    });
  }

  const inputStyle: React.CSSProperties = {
    padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 4,
    background: "var(--card)", color: "var(--text)", fontSize: 13,
  };

  return (
    <section className="card" style={{ padding: 20 }}>
      <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center", marginBottom: 10 }}>
        <label className="label">Label</label>
        <input style={inputStyle} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="BTCUSDT 2025 Q3" />

        <label className="label">Description</label>
        <input style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="optional" />

        <label className="label">Symbol</label>
        {symbols.length > 0 ? (
          <select style={inputStyle} value={symbol} onChange={(e) => setSymbol(e.target.value)}>
            {symbols.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        ) : (
          <input style={inputStyle} value={symbol} onChange={(e) => setSymbol(e.target.value)} />
        )}

        <label className="label">Start</label>
        <input style={inputStyle} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />

        <label className="label">End</label>
        <input style={inputStyle} type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
        <button
          onClick={handle}
          disabled={pending || label.trim().length === 0 || symbol.trim().length === 0}
          className="pill"
          style={{
            background: pending ? "var(--section-bg)" : "var(--text)",
            color: pending ? "var(--text-muted)" : "var(--bg)",
            border: "1px solid var(--border)",
            cursor: pending ? "default" : "pointer",
          }}
        >
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </section>
  );
}
