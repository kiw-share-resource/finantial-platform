"use client";

import { useState } from "react";
import { FeatureSnapshotCard, type FeatureSnapshotPayload } from "@/components/strategy/FeatureSnapshotCard";

export interface BacktestTrade {
  entry_time: string;
  exit_time: string;
  side: "long" | "short";
  entry_price: string;
  exit_price: string;
  size: string;
  pnl: string;
  fees: string;
  exit_reason?: string | null;
  entry_snapshot: FeatureSnapshotPayload | null;
  exit_snapshot: FeatureSnapshotPayload | null;
}

export interface BacktestTradeTableProps {
  trades: BacktestTrade[];
}

function fmt(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

function TradeRow({ trade, index }: { trade: BacktestTrade; index: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr style={{ borderTop: index === 0 ? "none" : "1px solid var(--border)" }}>
        <td style={{ padding: "6px 10px", width: 30 }}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`trade-${index}-detail`}
            onClick={() => setOpen((o) => !o)}
            style={{
              position: "relative",
              background: "transparent",
              border: "none",
              color: "var(--text-muted)",
              cursor: "pointer",
              fontSize: 12,
              padding: 0,
              width: 20,
              height: 20,
              transform: open ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 120ms ease",
            }}
          >
            <span aria-hidden>▸</span>
            <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
              {open ? "Collapse" : "Expand"} trade {index + 1}
            </span>
          </button>
        </td>
        <td style={{ padding: "8px 12px" }}>{fmt(trade.entry_time)}</td>
        <td style={{ padding: "8px 12px" }}>{fmt(trade.exit_time)}</td>
        <td style={{ padding: "8px 12px", color: trade.side === "long" ? "var(--positive)" : "var(--negative)" }}>{trade.side}</td>
        <td style={{ padding: "8px 12px" }}>{trade.entry_price}</td>
        <td style={{ padding: "8px 12px" }}>{trade.exit_price}</td>
        <td style={{ padding: "8px 12px" }}>{trade.size}</td>
        <td style={{ padding: "8px 12px", color: parseFloat(trade.pnl) >= 0 ? "var(--positive)" : "var(--negative)" }}>{trade.pnl}</td>
        <td style={{ padding: "8px 12px" }}>{trade.fees}</td>
        <td style={{ padding: "8px 12px" }}>{trade.exit_reason ?? '—'}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={10} style={{ padding: "10px 14px 14px 40px", background: "var(--section-bg)", borderTop: "1px solid var(--border)" }}>
            <section
              id={`trade-${index}-detail`}
              role="region"
              aria-label={`Trade ${index + 1} snapshots`}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
              }}
            >
              <FeatureSnapshotCard kind="entry" timestamp={trade.entry_time} snapshot={trade.entry_snapshot} side={trade.side} />
              <FeatureSnapshotCard kind="exit"  timestamp={trade.exit_time}  snapshot={trade.exit_snapshot}  side={trade.side} />
            </section>
          </td>
        </tr>
      )}
    </>
  );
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
            {["", "Entry", "Exit", "Side", "Entry $", "Exit $", "Size", "PnL", "Fees", "Exit Reason"].map((h) => (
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
            <TradeRow key={i} trade={t} index={i} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
