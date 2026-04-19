interface ReleaseEntry {
  spec: string;
  title: string;
  status: "shipped" | "planned" | "future";
  note: string;
}

const ENTRIES: ReleaseEntry[] = [
  { spec: "#2", title: "Order-flow features (8 pure functions + Feature Inspector)", status: "shipped", note: "Live features delivered on the WS candle stream." },
  { spec: "#2.5", title: "Historical bulk ingest (binance.vision)", status: "shipped", note: "Daily CSV dumps normalised to the recorder's Parquet schema. Notebook + CLI under apps/strategy-api/import_data/." },
  { spec: "#3", title: "Backtest engine (bar-level, divergence_v1)", status: "shipped", note: "Replay Parquet, reconstruct features, simulate next-bar-open fills, persist runs to Postgres." },
  { spec: "#3.1", title: "Dataset catalog (backtest form picks from what's in MinIO)", status: "planned", note: "GET /api/backtest/datasets lists symbols + available date ranges; BacktestForm consumes it." },
  { spec: "#4", title: "Strategy runner + signals", status: "planned", note: "Live strategies emit signals on the WS stream; alert feed + manual-execute UI." },
  { spec: "#5", title: "Paper trading", status: "planned", note: "Trade-level fills, queue position, latency. Same Strategy Protocol as backtest." },
  { spec: "#6+", title: "Multi-exchange, observability, live trading", status: "future", note: "Bybit + OKX adapters, Prometheus metrics, real-money integration." },
];

const STATUS_STYLE: Record<ReleaseEntry["status"], { bg: string; fg: string; label: string }> = {
  shipped: { bg: "color-mix(in srgb, var(--positive) 14%, var(--card))", fg: "var(--positive)", label: "shipped" },
  planned: { bg: "color-mix(in srgb, var(--text-muted) 14%, var(--card))", fg: "var(--text-muted)", label: "planned" },
  future: { bg: "var(--section-bg)", fg: "var(--text-muted)", label: "future" },
};

export default function ReleasePlanPage() {
  return (
    <section style={{ maxWidth: 900, margin: "0 auto", padding: "24px 24px 48px", color: "var(--text)" }}>
      <header style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--text-muted)", fontWeight: 500 }}>
          Strategy · Documentation
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 4px" }}>Release plan</h1>
        <p style={{ fontSize: 13, color: "var(--text-subtle)", lineHeight: 1.6 }}>
          What&apos;s shipped, what&apos;s next, and what&apos;s coming.
        </p>
      </header>

      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {ENTRIES.map((e) => {
          const s = STATUS_STYLE[e.status];
          return (
            <li
              key={e.spec}
              style={{
                background: "var(--card)",
                border: "1px solid var(--border)",
                borderRadius: 6,
                padding: "14px 16px",
              }}
            >
              <div style={{ display: "flex", gap: 12, alignItems: "baseline", justifyContent: "space-between" }}>
                <div>
                  <span style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                    Spec {e.spec}
                  </span>
                  <h2 style={{ fontSize: 15, fontWeight: 500, margin: "2px 0 0" }}>{e.title}</h2>
                </div>
                <span
                  style={{
                    fontSize: 10,
                    textTransform: "uppercase",
                    letterSpacing: "0.12em",
                    fontWeight: 600,
                    color: s.fg,
                    background: s.bg,
                    padding: "3px 8px",
                    borderRadius: 3,
                  }}
                >
                  {s.label}
                </span>
              </div>
              <p style={{ fontSize: 13, color: "var(--text-subtle)", marginTop: 6, lineHeight: 1.6 }}>{e.note}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
