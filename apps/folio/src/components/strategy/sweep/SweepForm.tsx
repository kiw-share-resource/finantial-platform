"use client";

import { useMemo, useState } from "react";
import { SWEEP_STRATEGIES, type SweepableParam } from "@/lib/sweep-strategies";

const MAX_CELLS = 64;

export interface SweepFormValues {
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
  axes: Record<string, number[]>;
}

export interface SweepFormProps {
  onSubmit: (v: SweepFormValues) => void;
  pending?: boolean;
}

function parseValues(s: string): number[] | null {
  const parts = s.split(",").map((x) => x.trim()).filter(Boolean);
  const nums: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isFinite(n)) return null;
    nums.push(n);
  }
  return nums.length ? nums : null;
}

export function SweepForm({ onSubmit, pending = false }: SweepFormProps) {
  const [strategy, setStrategy] = useState("divergence_v1");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [start, setStart] = useState("2025-04-25T00:00");
  const [end, setEnd] = useState("2026-04-23T23:59");
  const [capital, setCapital] = useState("10000");

  const params = SWEEP_STRATEGIES[strategy] ?? [];
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(params.map((p) => [p.key, true])),
  );
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(params.map((p) => [p.key, p.defaultValues.join(", ")])),
  );

  const axes: Record<string, number[]> = useMemo(() => {
    const out: Record<string, number[]> = {};
    for (const p of params) {
      if (!checked[p.key]) continue;
      const nums = parseValues(values[p.key] ?? "");
      if (!nums) continue;
      out[p.key] = nums;
    }
    return out;
  }, [checked, values, params]);

  const totalCells = Object.values(axes).reduce((acc, arr) => acc * arr.length, 1);
  const validCount = Object.keys(axes).length > 0;
  const overCap = totalCells > MAX_CELLS;
  const canLaunch = validCount && !overCap && !pending;

  function submit() {
    onSubmit({
      symbol,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      strategy,
      starting_capital: capital,
      axes,
    });
  }

  const inputStyle: React.CSSProperties = {
    padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 4,
    background: "var(--card)", color: "var(--text)", fontSize: 13,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  };

  return (
    <section className="card" style={{ padding: 20 }}>
      <div className="label" style={{ marginBottom: 14 }}>Launch a new sweep</div>
      <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center", marginBottom: 10 }}>
        <label className="label">Symbol</label>
        <input style={inputStyle} value={symbol} onChange={(e) => setSymbol(e.target.value)} />
        <label className="label">Strategy</label>
        <select style={inputStyle} value={strategy} onChange={(e) => setStrategy(e.target.value)}>
          {Object.keys(SWEEP_STRATEGIES).map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <label className="label">Start</label>
        <input style={inputStyle} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
        <label className="label">End</label>
        <input style={inputStyle} type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        <label className="label">Capital ($)</label>
        <input style={inputStyle} value={capital} onChange={(e) => setCapital(e.target.value)} />
      </div>

      <div className="label" style={{ margin: "18px 0 8px" }}>Axes · tick to sweep, comma-separated values</div>
      {params.map((p: SweepableParam) => (
        <div key={p.key} style={{ display: "grid", gridTemplateColumns: "28px 220px 1fr 80px", gap: 10, alignItems: "center", margin: "6px 0" }}>
          <input type="checkbox" checked={checked[p.key] ?? false} onChange={(e) => setChecked((c) => ({ ...c, [p.key]: e.target.checked }))} />
          <span style={{ fontSize: 13, color: "var(--text)" }}>{p.label}</span>
          <input style={{ ...inputStyle, opacity: checked[p.key] ? 1 : 0.4 }} disabled={!checked[p.key]}
                 value={values[p.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [p.key]: e.target.value }))} />
          <span style={{ fontSize: 12, color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {parseValues(values[p.key] ?? "")?.length ?? 0} values
          </span>
        </div>
      ))}

      <div style={{ marginTop: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 13, color: overCap ? "var(--negative)" : "var(--text-subtle)" }}>
          Total cells: <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{totalCells}</span>
          {overCap && ` · exceeds cap of ${MAX_CELLS}`}
          {!overCap && validCount && ` · est. ${Math.ceil(totalCells * 10 / 4)}s at concurrency=4`}
        </div>
        <button
          onClick={submit}
          disabled={!canLaunch}
          className="pill"
          style={{ background: canLaunch ? "var(--text)" : "var(--section-bg)", color: canLaunch ? "var(--bg)" : "var(--text-muted)", border: "1px solid var(--border)", cursor: canLaunch ? "pointer" : "default" }}
        >
          {pending ? "Launching…" : "Launch"}
        </button>
      </div>
    </section>
  );
}
