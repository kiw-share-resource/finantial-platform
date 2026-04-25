"use client";

import { useState } from "react";
import { DatasetPicker, type DatasetPickerValue } from "@/components/strategy/backtest-group/DatasetPicker";
import { BACKTEST_STRATEGIES } from "@/lib/backtest-strategies";

export interface NewGroupSubmit {
  name: string;
  description?: string;
  strategyId: string;
  datasetId?: string;
  symbol: string;
}

export interface NewGroupModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (v: NewGroupSubmit) => Promise<void> | void;
}

export function NewGroupModal({ open, onClose, onSubmit }: NewGroupModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [strategy, setStrategy] = useState<string>(Object.keys(BACKTEST_STRATEGIES)[0] ?? "divergence_v1");
  const [picker, setPicker] = useState<DatasetPickerValue>({
    kind: "custom", symbol: "BTCUSDT", start: "2025-04-25T00:00", end: "2026-04-23T23:59",
  });
  const [pending, setPending] = useState(false);
  if (!open) return null;

  const canSubmit = name.trim().length > 0 && strategy && picker.symbol && !pending;

  async function submit() {
    if (!canSubmit) return;
    setPending(true);
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim() || undefined,
        strategyId: strategy,
        datasetId: picker.kind === "dataset" ? picker.datasetId : undefined,
        symbol: picker.symbol,
      });
    } finally { setPending(false); }
  }

  const inputStyle: React.CSSProperties = {
    padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 4,
    background: "var(--card)", color: "var(--text)", fontSize: 13,
  };

  return (
    <div role="dialog" aria-modal="true"
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", zIndex: 50 }}
      onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 6, padding: 24, width: 520, maxWidth: "90vw" }}>
        <div className="label" style={{ marginBottom: 14 }}>New backtest group</div>

        <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center" }}>
          <label className="label">Name</label>
          <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. divergence v1 — Q1 2025" />
          <label className="label">Description</label>
          <textarea style={{ ...inputStyle, minHeight: 60, fontFamily: "inherit" }} value={description} onChange={(e) => setDescription(e.target.value)} />
          <label className="label">Strategy</label>
          <select style={inputStyle} value={strategy} onChange={(e) => setStrategy(e.target.value)}>
            {Object.keys(BACKTEST_STRATEGIES).map((k) => (<option key={k} value={k}>{k}</option>))}
          </select>
        </div>

        <div style={{ marginTop: 12 }}>
          <DatasetPicker value={picker} onChange={setPicker} />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
          <button className="pill" onClick={onClose} style={{ background: "var(--section-bg)", color: "var(--text-muted)", border: "1px solid var(--border)", cursor: "pointer" }}>Cancel</button>
          <button className="pill" onClick={submit} disabled={!canSubmit}
            style={{ background: canSubmit ? "var(--text)" : "var(--section-bg)", color: canSubmit ? "var(--bg)" : "var(--text-muted)", border: "1px solid var(--border)", cursor: canSubmit ? "pointer" : "default" }}>
            {pending ? "Creating…" : "Create group"}
          </button>
        </div>
      </div>
    </div>
  );
}
