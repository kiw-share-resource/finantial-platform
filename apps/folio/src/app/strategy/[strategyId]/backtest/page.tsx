"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { BacktestGroupForm, type BacktestGroupFormValues } from "@/components/strategy/backtest-group/BacktestGroupForm";
import { BacktestGroupHistoryList, type BacktestGroupListItem } from "@/components/strategy/backtest-group/BacktestGroupHistoryList";
import { runBacktestGroup, type SweepCell } from "@/lib/backtest-runner";

export default function BacktestIndexPage(props: { params: Promise<{ strategyId: string }> }) {
  const { strategyId } = use(props.params);
  const router = useRouter();
  const [sweeps, setSweeps] = useState<BacktestGroupListItem[] | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetch("/api/strategy/backtest-group")
      .then((r) => (r.ok ? r.json() : []))
      .then(setSweeps)
      .catch(() => setSweeps([]));
  }, []);

  async function submit(v: BacktestGroupFormValues) {
    setPending(true);
    try {
      const r = await fetch("/api/strategy/backtest-group", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(v),
      });
      if (!r.ok) { setPending(false); return; }
      const body = (await r.json()) as { id: string; runs: SweepCell[] };
      router.push(`/strategy/${strategyId}/backtest/${body.id}`);
      void runBacktestGroup(body.id, body.runs, {
        symbol: v.symbol, start: v.start, end: v.end, strategy: v.strategy, starting_capital: v.starting_capital,
      }, () => {});
    } finally {
      setPending(false);
    }
  }

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div className="label">Strategy · Backtests</div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>Backtest groups</h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
          Single runs and N-axis grids. Launch one, drill into a run, refine into a follow-up.
        </p>
      </header>

      <h2 className="label" style={{ margin: "0 0 12px" }}>Past groups</h2>
      {sweeps === null ? (
        <div style={{ color: "var(--text-muted)" }}>Loading…</div>
      ) : (
        <BacktestGroupHistoryList sweeps={sweeps} strategyId={strategyId} />
      )}

      <div style={{ marginTop: 32 }}>
        <BacktestGroupForm onSubmit={submit} pending={pending} />
      </div>
    </section>
  );
}
