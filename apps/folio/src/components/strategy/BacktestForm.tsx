"use client";

import { useState } from "react";

export interface BacktestFormValues {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
}

export interface BacktestFormProps {
  onSubmit: (v: BacktestFormValues) => void;
  pending?: boolean;
}

export function BacktestForm({ onSubmit, pending = false }: BacktestFormProps) {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [capital, setCapital] = useState("10000");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          symbol,
          start,
          end,
          strategy: "divergence_v1",
          starting_capital: capital,
        });
      }}
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 14,
        padding: 16,
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 6,
      }}
    >
      <label style={{ fontSize: 12, color: "var(--text-muted)" }}>
        Symbol
        <input
          aria-label="symbol"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value.toUpperCase())}
          style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)" }}
        />
      </label>
      <label style={{ fontSize: 12, color: "var(--text-muted)" }}>
        Strategy
        <select
          aria-label="strategy"
          value="divergence_v1"
          onChange={() => {}}
          disabled
          style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)" }}
        >
          <option value="divergence_v1">divergence_v1</option>
        </select>
      </label>
      <label style={{ fontSize: 12, color: "var(--text-muted)" }}>
        Start
        <input
          aria-label="start"
          type="datetime-local"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)" }}
        />
      </label>
      <label style={{ fontSize: 12, color: "var(--text-muted)" }}>
        End
        <input
          aria-label="end"
          type="datetime-local"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)" }}
        />
      </label>
      <label style={{ fontSize: 12, color: "var(--text-muted)", gridColumn: "span 2" }}>
        Starting capital (USD)
        <input
          aria-label="starting capital"
          value={capital}
          onChange={(e) => setCapital(e.target.value)}
          style={{ display: "block", marginTop: 4, padding: "6px 8px", width: "100%", border: "1px solid var(--border)", borderRadius: 4, background: "var(--card)", color: "var(--text)" }}
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        style={{
          gridColumn: "span 2",
          padding: "8px 16px",
          border: "1px solid var(--positive)",
          background: "var(--positive)",
          color: "var(--card)",
          borderRadius: 4,
          cursor: pending ? "not-allowed" : "pointer",
          fontSize: 13,
          fontWeight: 500,
          opacity: pending ? 0.6 : 1,
        }}
      >
        {pending ? "Run backtest (running…)" : "Run backtest"}
      </button>
    </form>
  );
}
