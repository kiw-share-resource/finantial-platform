"use client";

import { useMemo, useState } from "react";
import { BACKTEST_STRATEGIES } from "@/lib/backtest-strategies";
import { parseAxisValues } from "@/lib/parse-axis-values";
import { DatasetPicker, type DatasetPickerValue } from "@/components/strategy/backtest-group/DatasetPicker";

const MAX_CELLS = 64;

export interface BacktestLaunchFormValues {
  symbol: string;
  start: string;        // ISO
  end: string;          // ISO
  strategy: string;
  starting_capital: string;
  axes: Record<string, number[]>;
  mode: "single" | "set";
  datasetId?: string;
}

export interface BacktestLaunchFormProps {
  onSubmit: (v: BacktestLaunchFormValues) => void;
  pending?: boolean;
  locked?: { strategy?: string; symbol?: string; datasetLabel?: string };
}

type Mode = "single" | "set";

export function BacktestLaunchForm({ onSubmit, pending = false, locked }: BacktestLaunchFormProps) {
  const [mode, setMode] = useState<Mode>("single");
  const [strategy, setStrategy] = useState(locked?.strategy ?? "divergence_v1");
  const [capital, setCapital] = useState("10000");
  const [picker, setPicker] = useState<DatasetPickerValue>({
    kind: "custom",
    symbol: locked?.symbol ?? "BTCUSDT",
    start: "2025-04-25T00:00",
    end: "2026-04-23T23:59",
  });
  const [lockedStart, setLockedStart] = useState("2025-04-25T00:00");
  const [lockedEnd, setLockedEnd] = useState("2026-04-23T23:59");

  const params = BACKTEST_STRATEGIES[strategy] ?? [];

  const [singleValues, setSingleValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(params.map((p) => [p.key, String(p.defaultValues[0] ?? "")])),
  );
  const [setText, setSetText] = useState<Record<string, string>>(() =>
    Object.fromEntries(params.map((p) => [p.key, p.defaultValues.join(", ")])),
  );
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(params.map((p) => [p.key, true])),
  );

  const { axes, errors } = useMemo(() => {
    const out: Record<string, number[]> = {};
    const errs: Record<string, string> = {};
    if (mode === "single") {
      for (const p of params) {
        if (!checked[p.key]) continue;
        const n = Number(singleValues[p.key] ?? "");
        if (!Number.isFinite(n)) { errs[p.key] = "not a number"; continue; }
        out[p.key] = [n];
      }
    } else {
      for (const p of params) {
        if (!checked[p.key]) continue;
        const r = parseAxisValues(setText[p.key] ?? "");
        if (r.error) { errs[p.key] = r.error; continue; }
        out[p.key] = r.values!;
      }
    }
    return { axes: out, errors: errs };
  }, [mode, params, checked, singleValues, setText]);

  const totalCells = Object.values(axes).reduce((acc, arr) => acc * arr.length, 1);
  const validCount = Object.keys(axes).length > 0;
  const overCap = totalCells > MAX_CELLS;
  const hasErrors = Object.keys(errors).length > 0;
  const canLaunch = validCount && !overCap && !hasErrors && !pending;

  function submit() {
    if (locked?.symbol) {
      onSubmit({
        symbol: locked.symbol,
        start: new Date(lockedStart).toISOString(),
        end: new Date(lockedEnd).toISOString(),
        strategy,
        starting_capital: capital,
        axes,
        mode,
      });
    } else {
      onSubmit({
        symbol: picker.symbol,
        start: new Date(picker.start).toISOString(),
        end: new Date(picker.end).toISOString(),
        strategy,
        starting_capital: capital,
        axes,
        mode,
        datasetId: picker.datasetId,
      });
    }
  }

  const inputStyle: React.CSSProperties = {
    padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 4,
    background: "var(--card)", color: "var(--text)", fontSize: 13,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  };

  const readonlyStyle: React.CSSProperties = {
    ...inputStyle,
    background: "var(--section-bg)",
    color: "var(--text-subtle)",
    cursor: "not-allowed",
  };

  return (
    <section className="card" style={{ padding: 20 }}>
      <div className="label" style={{ marginBottom: 14 }}>New backtest group</div>

      <div style={{ display: "flex", gap: 6, marginBottom: 18 }}>
        {(["single", "set"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className="pill"
            style={{
              background: mode === m ? "var(--text)" : "var(--section-bg)",
              color: mode === m ? "var(--bg)" : "var(--text-subtle)",
              border: "1px solid var(--border)",
              cursor: "pointer",
            }}
          >
            {m === "single" ? "Single run" : "Parameter set"}
          </button>
        ))}
      </div>

      {locked?.symbol ? (
        <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center", marginBottom: 10 }}>
          <label className="label">Symbol</label>
          <input style={readonlyStyle} value={locked.symbol} readOnly />
          <label className="label">Start</label>
          <input style={inputStyle} value={lockedStart} onChange={(e) => setLockedStart(e.target.value)} />
          <label className="label">End</label>
          <input style={inputStyle} value={lockedEnd} onChange={(e) => setLockedEnd(e.target.value)} />
        </div>
      ) : (
        <DatasetPicker value={picker} onChange={setPicker} />
      )}

      <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 10, alignItems: "center", marginTop: 10 }}>
        <label className="label">Strategy</label>
        {locked?.strategy ? (
          <input style={readonlyStyle} value={locked.strategy} readOnly />
        ) : (
          <select style={inputStyle} value={strategy} onChange={(e) => setStrategy(e.target.value)}>
            {Object.keys(BACKTEST_STRATEGIES).map((k) => (<option key={k} value={k}>{k}</option>))}
          </select>
        )}
        <label className="label">Capital ($)</label>
        <input style={inputStyle} value={capital} onChange={(e) => setCapital(e.target.value)} />
      </div>

      <div className="label" style={{ margin: "18px 0 8px" }}>
        Params · {mode === "single" ? "single value each" : "comma-separated, range, or step/count"}
      </div>
      {params.map((p) => (
        <div key={p.key} style={{ display: "grid", gridTemplateColumns: "28px 220px 1fr 80px", gap: 10, alignItems: "center", margin: "6px 0" }}>
          <input type="checkbox" checked={checked[p.key] ?? false} onChange={(e) => setChecked((c) => ({ ...c, [p.key]: e.target.checked }))} />
          <span style={{ fontSize: 13, color: "var(--text)" }}>{p.label}</span>
          {mode === "single" ? (
            <input style={{ ...inputStyle, opacity: checked[p.key] ? 1 : 0.4 }} disabled={!checked[p.key]}
                   value={singleValues[p.key] ?? ""} onChange={(e) => setSingleValues((v) => ({ ...v, [p.key]: e.target.value }))} />
          ) : (
            <input style={{ ...inputStyle, opacity: checked[p.key] ? 1 : 0.4 }} disabled={!checked[p.key]}
                   value={setText[p.key] ?? ""} onChange={(e) => setSetText((v) => ({ ...v, [p.key]: e.target.value }))} />
          )}
          <span style={{ fontSize: 12, color: errors[p.key] ? "var(--negative)" : "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {errors[p.key] ? errors[p.key] : axes[p.key] ? `${axes[p.key].length} val${axes[p.key].length === 1 ? "" : "s"}` : ""}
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
          style={{
            background: canLaunch ? "var(--text)" : "var(--section-bg)",
            color: canLaunch ? "var(--bg)" : "var(--text-muted)",
            border: "1px solid var(--border)",
            cursor: canLaunch ? "pointer" : "default",
          }}
        >
          {pending ? "Launching…" : "Launch"}
        </button>
      </div>
    </section>
  );
}
