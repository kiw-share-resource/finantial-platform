"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

export interface BacktestParams {
  max_holding_bars: number;
  slope_n: number;
  divergence_lookback: number;
  stacked_min_ratio: string;
  value_area_coverage: string;
}

export interface BacktestFormValues {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
  params: BacktestParams;
}

export const DEFAULT_PARAMS: BacktestParams = {
  max_holding_bars: 30,
  slope_n: 20,
  divergence_lookback: 8,
  stacked_min_ratio: "3",
  value_area_coverage: "0.70",
};

export interface BacktestFormProps {
  onSubmit: (v: BacktestFormValues) => void;
  pending?: boolean;
}

export function BacktestForm({ onSubmit, pending = false }: BacktestFormProps) {
  const sp = useSearchParams();
  const [symbol, setSymbol] = useState(() => sp?.get("symbol") ?? "BTCUSDT");
  const [start, setStart] = useState(() => sp?.get("start") ?? "");
  const [end, setEnd] = useState(() => sp?.get("end") ?? "");
  const [capital, setCapital] = useState("10000");
  const [params, setParams] = useState<BacktestParams>(() => ({
    max_holding_bars: sp?.get("max_holding_bars") !== null ? Number(sp?.get("max_holding_bars")) || DEFAULT_PARAMS.max_holding_bars : DEFAULT_PARAMS.max_holding_bars,
    divergence_lookback: sp?.get("divergence_lookback") !== null ? Number(sp?.get("divergence_lookback")) || DEFAULT_PARAMS.divergence_lookback : DEFAULT_PARAMS.divergence_lookback,
    slope_n: sp?.get("slope_n") !== null ? Number(sp?.get("slope_n")) || DEFAULT_PARAMS.slope_n : DEFAULT_PARAMS.slope_n,
    stacked_min_ratio: DEFAULT_PARAMS.stacked_min_ratio,
    value_area_coverage: DEFAULT_PARAMS.value_area_coverage,
  }));

  const setParam = <K extends keyof BacktestParams>(key: K, value: BacktestParams[K]) =>
    setParams((p) => ({ ...p, [key]: value }));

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
          params,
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
      <details
        style={{
          gridColumn: "span 2",
          background: "var(--section-bg)",
          border: "1px dashed var(--border)",
          borderRadius: 4,
          padding: "10px 12px",
        }}
      >
        <summary
          style={{
            cursor: "pointer",
            fontSize: 11,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--text-muted)",
          }}
        >
          Advanced parameters
        </summary>
        <div
          style={{
            marginTop: 10,
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 10,
            fontSize: 12,
          }}
        >
          <label>
            max holding bars
            <input
              aria-label="max holding bars"
              type="number"
              value={params.max_holding_bars}
              min={1}
              max={5000}
              onChange={(e) => setParam("max_holding_bars", Number(e.target.value))}
              style={{ display: "block", marginTop: 4, padding: "4px 6px", width: "100%", border: "1px solid var(--border)", borderRadius: 3, background: "var(--card)", color: "var(--text)" }}
            />
          </label>
          <label>
            divergence lookback
            <input
              aria-label="divergence lookback"
              type="number"
              value={params.divergence_lookback}
              min={2}
              max={100}
              onChange={(e) => setParam("divergence_lookback", Number(e.target.value))}
              style={{ display: "block", marginTop: 4, padding: "4px 6px", width: "100%", border: "1px solid var(--border)", borderRadius: 3, background: "var(--card)", color: "var(--text)" }}
            />
          </label>
          <label>
            cvd slope n
            <input
              aria-label="cvd slope n"
              type="number"
              value={params.slope_n}
              min={1}
              max={500}
              onChange={(e) => setParam("slope_n", Number(e.target.value))}
              style={{ display: "block", marginTop: 4, padding: "4px 6px", width: "100%", border: "1px solid var(--border)", borderRadius: 3, background: "var(--card)", color: "var(--text)" }}
            />
          </label>
          <label>
            stacked min ratio
            <input
              aria-label="stacked min ratio"
              value={params.stacked_min_ratio}
              onChange={(e) => setParam("stacked_min_ratio", e.target.value)}
              style={{ display: "block", marginTop: 4, padding: "4px 6px", width: "100%", border: "1px solid var(--border)", borderRadius: 3, background: "var(--card)", color: "var(--text)" }}
            />
          </label>
          <label>
            value area coverage
            <input
              aria-label="value area coverage"
              value={params.value_area_coverage}
              onChange={(e) => setParam("value_area_coverage", e.target.value)}
              style={{ display: "block", marginTop: 4, padding: "4px 6px", width: "100%", border: "1px solid var(--border)", borderRadius: 3, background: "var(--card)", color: "var(--text)" }}
            />
          </label>
          <button
            type="button"
            onClick={() => setParams(DEFAULT_PARAMS)}
            style={{
              alignSelf: "end",
              padding: "4px 10px",
              fontSize: 11,
              background: "transparent",
              color: "var(--text-muted)",
              border: "1px solid var(--border)",
              borderRadius: 3,
              cursor: "pointer",
            }}
          >
            Reset
          </button>
        </div>
      </details>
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
