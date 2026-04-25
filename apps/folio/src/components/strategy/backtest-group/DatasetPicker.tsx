"use client";

import { useEffect, useState } from "react";

export interface DatasetOption {
  id: string;
  label: string;
  symbol: string;
  start: string;
  end: string;
  verified_at: string | null;
  total_days: number | null;
  present_days: number | null;
}

export interface DatasetPickerValue {
  // Either selected from the list, or "custom" (manual fields).
  kind: "dataset" | "custom";
  datasetId?: string;
  symbol: string;
  start: string;
  end: string;
}

export interface DatasetPickerProps {
  value: DatasetPickerValue;
  onChange: (v: DatasetPickerValue) => void;
}

const CUSTOM = "__custom__";

export function DatasetPicker({ value, onChange }: DatasetPickerProps) {
  const [datasets, setDatasets] = useState<DatasetOption[] | null>(null);

  useEffect(() => {
    fetch("/api/datasets")
      .then((r) => (r.ok ? r.json() : []))
      .then(setDatasets)
      .catch(() => setDatasets([]));
  }, []);

  function pick(id: string) {
    if (id === CUSTOM) {
      onChange({ kind: "custom", symbol: value.symbol, start: value.start, end: value.end });
      return;
    }
    const d = (datasets ?? []).find((x) => x.id === id);
    if (!d) return;
    onChange({ kind: "dataset", datasetId: d.id, symbol: d.symbol, start: d.start, end: d.end });
  }

  const selectStyle: React.CSSProperties = {
    padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 4,
    background: "var(--card)", color: "var(--text)", fontSize: 13,
  };
  const inputStyle: React.CSSProperties = {
    ...selectStyle, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  };

  if (datasets === null) {
    return <div style={{ color: "var(--text-muted)", fontSize: 12 }}>Loading datasets…</div>;
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center" }}>
      <label className="label">Dataset</label>
      <select
        style={selectStyle}
        value={value.kind === "dataset" && value.datasetId ? value.datasetId : CUSTOM}
        onChange={(e) => pick(e.target.value)}
      >
        <option value={CUSTOM}>Custom (manual)</option>
        {datasets.map((d) => (
          <option key={d.id} value={d.id}>
            {d.label} · {d.symbol} · {d.start.slice(0, 10)} → {d.end.slice(0, 10)}
            {d.verified_at && d.total_days ? ` · ${d.present_days}/${d.total_days}` : " · not verified"}
          </option>
        ))}
      </select>

      <label className="label">Symbol</label>
      <input
        style={inputStyle}
        value={value.symbol}
        readOnly={value.kind === "dataset"}
        onChange={(e) => onChange({ ...value, kind: "custom", datasetId: undefined, symbol: e.target.value })}
      />

      <label className="label">Start</label>
      <input
        style={inputStyle}
        type="datetime-local"
        value={value.start.slice(0, 16)}
        readOnly={value.kind === "dataset"}
        onChange={(e) => onChange({ ...value, kind: "custom", datasetId: undefined, start: e.target.value })}
      />

      <label className="label">End</label>
      <input
        style={inputStyle}
        type="datetime-local"
        value={value.end.slice(0, 16)}
        readOnly={value.kind === "dataset"}
        onChange={(e) => onChange({ ...value, kind: "custom", datasetId: undefined, end: e.target.value })}
      />
    </div>
  );
}
