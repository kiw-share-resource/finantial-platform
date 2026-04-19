"use client";

export interface BacktestTrade {
  entry_time: string;
  exit_time: string;
  side: "long" | "short";
  entry_price: string;
  exit_price: string;
  size: string;
  pnl: string;
  fees: string;
}

export interface BacktestTradeTableProps {
  trades: BacktestTrade[];
}

function fmt(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

export function BacktestTradeTable({ trades }: BacktestTradeTableProps) {
  if (trades.length === 0) {
    return (
      <div
        style={{
          padding: 24,
          textAlign: "center",
          color: "var(--text-muted)",
          fontSize: 13,
          background: "var(--card)",
          border: "1px solid var(--border)",
          borderRadius: 6,
        }}
      >
        No trades
      </div>
    );
  }
  return (
    <div
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 6,
        overflow: "hidden",
      }}
    >
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 12,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <thead>
          <tr style={{ background: "var(--section-bg)" }}>
            {[
              "Entry",
              "Exit",
              "Side",
              "Entry $",
              "Exit $",
              "Size",
              "PnL",
              "Fees",
            ].map((h) => (
              <th
                key={h}
                style={{
                  textAlign: "left",
                  padding: "8px 12px",
                  fontSize: 10,
                  textTransform: "uppercase",
                  letterSpacing: "0.12em",
                  color: "var(--text-muted)",
                  fontWeight: 500,
                  fontFamily: "Inter, sans-serif",
                  borderBottom: "1px solid var(--border)",
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {trades.map((t, i) => (
            <tr key={i} style={{ borderTop: i === 0 ? "none" : "1px solid var(--border)" }}>
              <td style={{ padding: "8px 12px" }}>{fmt(t.entry_time)}</td>
              <td style={{ padding: "8px 12px" }}>{fmt(t.exit_time)}</td>
              <td style={{ padding: "8px 12px", color: t.side === "long" ? "var(--positive)" : "var(--negative)" }}>{t.side}</td>
              <td style={{ padding: "8px 12px" }}>{t.entry_price}</td>
              <td style={{ padding: "8px 12px" }}>{t.exit_price}</td>
              <td style={{ padding: "8px 12px" }}>{t.size}</td>
              <td style={{ padding: "8px 12px", color: parseFloat(t.pnl) >= 0 ? "var(--positive)" : "var(--negative)" }}>{t.pnl}</td>
              <td style={{ padding: "8px 12px" }}>{t.fees}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
