interface VersionEntry {
  date: string;
  spec: string;
  title: string;
  summary: string;
}

const ENTRIES: VersionEntry[] = [
  {
    date: "2026-04-19",
    spec: "#3",
    title: "Backtest engine",
    summary:
      "Replay Parquet → features → divergence_v1 strategy → next-bar-open fills → PnL. New /strategy/backtest UI. Persisted per-user to Postgres.",
  },
  {
    date: "2026-04-19",
    spec: "#2.5",
    title: "Historical bulk ingest (binance.vision)",
    summary:
      "Daily CSV agg-trade dumps normalised to the recorder's Parquet schema. Notebook + CLI under apps/strategy-api/import_data/. Dockerised DuckDB web UI for SQL exploration.",
  },
  {
    date: "2026-04-19",
    spec: "#2",
    title: "Order-flow features",
    summary:
      "8 pure features (Δ-trade, CVD, Δ-bar, PoC, Value Area, stacked imbalance, CVD slope, divergence) delivered on the WS candle stream. Feature Inspector drawer ships alongside.",
  },
];

export default function VersionsPage() {
  return (
    <section style={{ maxWidth: 900, margin: "0 auto", padding: "24px 24px 48px", color: "var(--text)" }}>
      <header style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--text-muted)", fontWeight: 500 }}>
          Strategy · Documentation
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 4px" }}>Versions</h1>
        <p style={{ fontSize: 13, color: "var(--text-subtle)", lineHeight: 1.6 }}>
          Reverse-chronological changelog. Each shipped spec gets one entry.
        </p>
      </header>

      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {ENTRIES.map((e, i) => (
          <li
            key={i}
            style={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 6,
              padding: "14px 16px",
            }}
          >
            <div style={{ display: "flex", gap: 12, alignItems: "baseline" }}>
              <span
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                }}
              >
                {e.date}
              </span>
              <span style={{ fontSize: 11, color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                Spec {e.spec}
              </span>
            </div>
            <h2 style={{ fontSize: 15, fontWeight: 500, margin: "4px 0 6px" }}>{e.title}</h2>
            <p style={{ fontSize: 13, color: "var(--text-subtle)", lineHeight: 1.6, margin: 0 }}>{e.summary}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
