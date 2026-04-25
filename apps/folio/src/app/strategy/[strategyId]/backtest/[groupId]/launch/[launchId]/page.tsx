"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { BacktestLaunchProgressGrid, type BacktestLaunchProgressRow } from "@/components/strategy/backtest-launch/BacktestLaunchProgressGrid";
import { BacktestRunsTable } from "@/components/strategy/backtest-launch/BacktestRunsTable";
import { BacktestLaunchHeatmap } from "@/components/strategy/backtest-launch/BacktestLaunchHeatmap";
import { BacktestLaunchScatter } from "@/components/strategy/backtest-launch/BacktestLaunchScatter";
import { BacktestLaunchRefineCard } from "@/components/strategy/backtest-launch/BacktestLaunchRefineCard";
import { buildSweepSuggestion } from "@/lib/build-sweep-suggestion";
import { VerdictCard } from "@/components/strategy/backtest/VerdictCard";
import { buildVerdict, type VerdictParams } from "@/lib/build-verdict";

interface SweepRun {
  id: string;
  params: Record<string, number>;
  status: string;
  final_equity: string | null;
  sharpe: number | null;
  max_drawdown_pct: number | null;
  win_rate: number | null;
  profit_factor: number | null;
  trade_count: number | null;
}

interface SweepDetail {
  id: string;
  label: string | null;
  symbol: string;
  start: string;
  end: string;
  strategy: string;
  starting_capital: string;
  axes: Record<string, number[]>;
  status: string;
  mode: 'single' | 'set';
  completed_count: number;
  total_count: number;
  parent: { id: string; label: string | null } | null;
  parent_launch_id: string | null;
  children: Array<{ id: string; label: string | null; status: string }>;
  rationale: string | null;
  runs: SweepRun[];
}

type Tab = "table" | "heatmap" | "scatter";

export default function BacktestLaunchDetailPage(props: { params: Promise<{ strategyId: string; groupId: string; launchId: string }> }) {
  const { strategyId, groupId, launchId } = use(props.params);
  const router = useRouter();
  const [sweep, setSweep] = useState<SweepDetail | null>(null);
  const [tab, setTab] = useState<Tab>("table");
  const [refining, setRefining] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);

  const statusRef = useRef<string | null>(null);
  useEffect(() => { statusRef.current = sweep?.status ?? null; }, [sweep?.status]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const r = await fetch(`/api/strategy/backtest-group/${groupId}/launch/${launchId}`);
      if (!r.ok || cancelled) return;
      const body = (await r.json()) as SweepDetail;
      if (!cancelled) setSweep(body);
    }
    load();
    const t = setInterval(() => {
      const s = statusRef.current;
      if (s === "queued" || s === "running") load();
    }, 2000);
    return () => { cancelled = true; clearInterval(t); };
  }, [groupId, launchId]);

  const axisNames = useMemo(() => (sweep ? Object.keys(sweep.axes) : []), [sweep]);

  useEffect(() => {
    if (tab === "heatmap" && axisNames.length !== 2) setTab("table");
  }, [tab, axisNames.length]);

  const suggestion = useMemo(() => {
    if (!sweep || sweep.status !== "done") return null;
    return buildSweepSuggestion({
      axes: sweep.axes,
      runs: sweep.runs.map((r) => ({ params: r.params, sharpe: r.sharpe })),
    });
  }, [sweep]);

  async function handleRefine(newAxes: Record<string, number[]>, rationale: string) {
    if (!sweep) return;
    setRefining(true);
    setRefineError(null);
    try {
      const r = await fetch(`/api/strategy/backtest-group/${groupId}/launch/${launchId}/refine`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ axes: newAxes, rationale }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({ error: `HTTP ${r.status}` }))) as { error?: string };
        setRefineError(body.error ?? `Refine failed (HTTP ${r.status}).`);
        return;
      }
      const body = (await r.json()) as { id: string };
      router.push(`/strategy/${strategyId}/backtest/${groupId}/launch/${body.id}`);
    } catch (e: unknown) {
      setRefineError(e instanceof Error ? e.message : "Refine failed.");
    } finally {
      setRefining(false);
    }
  }

  const progressRows: BacktestLaunchProgressRow[] = useMemo(() => {
    if (!sweep) return [];
    return sweep.runs.map((r) => ({ params: r.params, status: r.status === "done" ? "done" : r.status === "error" ? "error" : r.status === "running" ? "running" : "pending" }));
  }, [sweep]);

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <nav style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
        <Link href={`/strategy/${strategyId}/backtest/${groupId}`} style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>← group</Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div className="label">Strategy · Backtest · {groupId.slice(0, 8)} · Launch · {launchId.slice(0, 8)}</div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>
          {sweep ? `${sweep.symbol} · ${sweep.start.slice(0, 10)} → ${sweep.end.slice(0, 10)}` : "Loading…"}
        </h1>
        {sweep && (
          <p style={{ fontSize: 13, color: "var(--text-subtle)", margin: "10px 0 0" }}>
            Status: {sweep.status} · {sweep.completed_count}/{sweep.total_count} complete
            {sweep.parent && <> · parent: <Link href={`/strategy/${strategyId}/backtest/${groupId}/launch/${sweep.parent.id}`} style={{ color: "var(--text-muted)" }}>{sweep.parent.id.slice(0, 8)}</Link></>}
          </p>
        )}
      </header>

      {sweep && sweep.rationale && sweep.parent && (
        <div className="card" style={{ background: "var(--warning-bg)", border: "1px solid var(--warning)", padding: "14px 18px", marginBottom: 20 }}>
          <div className="label" style={{ color: "var(--warning)", marginBottom: 6 }}>Refined from parent</div>
          <div style={{ fontSize: 13 }}>{sweep.rationale}</div>
        </div>
      )}

      {sweep && sweep.status === "done" && sweep.mode === "single" && sweep.runs.length === 1 && (() => {
        const r = sweep.runs[0];
        const verdict = buildVerdict({
          starting_capital: sweep.starting_capital,
          final_equity: r.final_equity ?? sweep.starting_capital,
          trades: [],
          params: (r.params as unknown as VerdictParams) ?? { max_holding_bars: 30, divergence_lookback: 8, slope_n: 20 },
        });
        return (
          <div style={{ marginBottom: 20 }}>
            <VerdictCard verdict={verdict} onRerun={undefined} />
          </div>
        );
      })()}

      {sweep && (sweep.status === "queued" || sweep.status === "running") && (
        <div style={{ marginBottom: 20 }}>
          <BacktestLaunchProgressGrid axes={sweep.axes} rows={progressRows} />
        </div>
      )}

      {sweep && sweep.status === "done" && sweep.mode === "set" && suggestion && (
        <div style={{ marginBottom: 20 }}>
          <BacktestLaunchRefineCard suggestion={suggestion} onRefine={handleRefine} pending={refining} />
        </div>
      )}

      {refineError && (
        <div style={{ marginBottom: 20, color: "var(--negative)", fontSize: 13 }}>
          {refineError}
        </div>
      )}

      {sweep && (
        <>
          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
            {([["table", "Table"], ["heatmap", "Heatmap"], ["scatter", "Scatter"]] as Array<[Tab, string]>).map(([k, label]) => {
              const disabled = k === "heatmap" && axisNames.length !== 2;
              const selected = tab === k;
              return (
                <button
                  key={k}
                  onClick={() => !disabled && setTab(k)}
                  disabled={disabled}
                  className="pill"
                  style={{ background: selected ? "var(--text)" : "var(--section-bg)", color: selected ? "var(--bg)" : disabled ? "var(--text-muted)" : "var(--text-subtle)", border: "1px solid var(--border)", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1 }}
                >
                  {label}{disabled && " (N=2 only)"}
                </button>
              );
            })}
          </div>
          {tab === "table" && <BacktestRunsTable runs={sweep.runs.map((r) => ({ id: r.id, params: r.params, sharpe: r.sharpe, final_equity: r.final_equity, win_rate: r.win_rate, profit_factor: r.profit_factor, trade_count: r.trade_count }))} axisNames={axisNames} strategyId={strategyId} groupId={groupId} launchId={launchId} />}
          {tab === "heatmap" && <BacktestLaunchHeatmap axes={sweep.axes} runs={sweep.runs.map((r) => ({ params: r.params, sharpe: r.sharpe, final_equity: r.final_equity, profit_factor: r.profit_factor }))} />}
          {tab === "scatter" && <BacktestLaunchScatter axisNames={axisNames} runs={sweep.runs.map((r) => ({ params: r.params, sharpe: r.sharpe, final_equity: r.final_equity, profit_factor: r.profit_factor, trade_count: r.trade_count }))} />}
        </>
      )}
    </section>
  );
}
