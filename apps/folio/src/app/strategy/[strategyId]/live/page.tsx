export default function LiveTradingPage() {
  return (
    <section style={{ maxWidth: 720, margin: "0 auto", padding: "60px 24px", color: "var(--text)" }}>
      <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--text-muted)", fontWeight: 500, textAlign: "center" }}>
        Strategy · Live trading
      </div>
      <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "10px 0 16px", textAlign: "center" }}>
        Strategy runner
      </h1>

      <div
        style={{
          background: "var(--card)",
          border: "1px solid var(--border)",
          borderRadius: 6,
          padding: 20,
          opacity: 0.7,
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, fontSize: 12 }}>
          <label>
            Symbol
            <select disabled style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text-muted)" }}>
              <option>BTCUSDT</option>
            </select>
          </label>
          <label>
            Strategy
            <select disabled style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text-muted)" }}>
              <option>divergence_v1</option>
            </select>
          </label>
        </div>
      </div>

      <div
        style={{
          marginTop: 18,
          padding: "14px 16px",
          background: "color-mix(in srgb, var(--text-muted) 8%, var(--card))",
          border: "1px solid var(--border)",
          borderRadius: 6,
          fontSize: 13,
          color: "var(--text-subtle)",
          lineHeight: 1.6,
          textAlign: "center",
        }}
      >
        Live runner — alert feed, manual-execute, auto-paper-trade — lands in <strong>Spec #4</strong>.
      </div>
    </section>
  );
}
