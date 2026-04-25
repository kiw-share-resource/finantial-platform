"use client";

export interface GroupContextHeaderProps {
  name: string;
  description?: string | null;
  strategyId: string;
  symbol: string;
  datasetLabel?: string | null;
  onEdit?: () => void;
}

export function GroupContextHeader({ name, description, strategyId, symbol, datasetLabel, onEdit }: GroupContextHeaderProps) {
  return (
    <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
      <div className="label">Backtest group</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>{name}</h1>
        {onEdit ? (
          <button onClick={onEdit} className="pill" style={{ background: "var(--section-bg)", color: "var(--text-muted)", border: "1px solid var(--border)", cursor: "pointer", fontSize: 11 }}>edit</button>
        ) : null}
      </div>
      {description ? <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>{description}</p> : null}
      <div style={{ display: "flex", gap: 16, marginTop: 14, fontSize: 12, color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
        <span>strategy: {strategyId}</span>
        <span>symbol: {symbol}</span>
        <span>data: {datasetLabel ?? "ad-hoc"}</span>
      </div>
    </header>
  );
}
