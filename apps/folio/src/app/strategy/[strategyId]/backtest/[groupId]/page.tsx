"use client";

import { use, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { GroupContextHeader } from "@/components/strategy/backtest-group/GroupContextHeader";
import { BestSoFarStrip, type BestSoFarRun } from "@/components/strategy/backtest-group/BestSoFarStrip";
import { AllRunsTable, type AllRunsRow } from "@/components/strategy/backtest-group/AllRunsTable";
import { BacktestLaunchForm, type BacktestLaunchFormValues } from "@/components/strategy/backtest-launch/BacktestLaunchForm";
import { runBacktestLaunch, type SweepCell } from "@/lib/backtest-runner";

interface GroupDetail {
  id: string;
  name: string;
  description: string | null;
  strategy_id: string;
  dataset_id: string | null;
  symbol: string;
  launches: Array<{
    id: string;
    mode: "single" | "set";
    status: string;
    label: string | null;
    total_count: number;
    completed_count: number;
    starting_capital: string;
    start: string;
    end: string;
    axes: Record<string, number[]>;
    parent_launch_id: string | null;
    rationale: string | null;
    created_at: string;
  }>;
}

type Tab = "launches" | "runs" | "charts";

export default function GroupDetailPage(props: { params: Promise<{ strategyId: string; groupId: string }> }) {
  const { strategyId, groupId } = use(props.params);
  const router = useRouter();
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [tab, setTab] = useState<Tab>("launches");
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [allRuns, setAllRuns] = useState<AllRunsRow[]>([]);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetch(`/api/strategy/backtest-group/${groupId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setGroup)
      .catch(() => setGroup(null));
  }, [groupId]);

  useEffect(() => {
    if (!group) return;
    Promise.all(group.launches.map((l) =>
      fetch(`/api/strategy/backtest-group/${groupId}/launch/${l.id}`).then((r) => (r.ok ? r.json() : null)),
    )).then((details) => {
      const rows: AllRunsRow[] = [];
      for (const d of details) {
        if (!d) continue;
        for (const r of d.runs ?? []) {
          rows.push({
            id: r.id,
            launch_id: d.id,
            launch_label: d.label,
            launch_mode: d.mode,
            status: r.status,
            params: r.params,
            final_equity: r.final_equity,
            sharpe: r.sharpe,
            win_rate: r.win_rate,
            profit_factor: r.profit_factor,
            trade_count: r.trade_count,
            max_drawdown_pct: r.max_drawdown_pct,
          });
        }
      }
      setAllRuns(rows);
    });
  }, [group, groupId]);

  const best = useMemo<BestSoFarRun | null>(() => {
    let bestRow: AllRunsRow | null = null;
    for (const r of allRuns) {
      if (r.sharpe == null) continue;
      if (!bestRow || (bestRow.sharpe ?? -Infinity) < r.sharpe) bestRow = r;
    }
    if (!bestRow) return null;
    return {
      run_id: bestRow.id, launch_id: bestRow.launch_id, launch_label: bestRow.launch_label,
      sharpe: bestRow.sharpe, final_equity: bestRow.final_equity, params: bestRow.params,
    };
  }, [allRuns]);

  async function submitLaunch(v: BacktestLaunchFormValues) {
    if (!group) return;
    setPending(true);
    try {
      const r = await fetch(`/api/strategy/backtest-group/${groupId}/launch`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode: v.mode,
          label: undefined,
          axes: v.axes,
          start: v.start, end: v.end,
          starting_capital: v.starting_capital,
        }),
      });
      if (!r.ok) { setPending(false); return; }
      const body = (await r.json()) as { id: string; runs: SweepCell[] };
      router.push(`/strategy/${strategyId}/backtest/${groupId}/launch/${body.id}`);
      void runBacktestLaunch(groupId, body.id, body.runs, {
        symbol: group.symbol, start: v.start, end: v.end, strategy: group.strategy_id, starting_capital: v.starting_capital,
      }, () => {});
    } finally {
      setPending(false);
    }
  }

  if (!group) return <section style={{ padding: 32 }}>Loading…</section>;

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <GroupContextHeader name={group.name} description={group.description}
        strategyId={group.strategy_id} symbol={group.symbol}
        datasetLabel={group.dataset_id ? group.dataset_id : null} />

      <BestSoFarStrip best={best} strategyId={strategyId} groupId={groupId} />

      <div style={{ display: "flex", gap: 6, marginBottom: 18 }}>
        {(["launches", "runs", "charts"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className="pill"
            style={{ background: tab === t ? "var(--text)" : "var(--section-bg)", color: tab === t ? "var(--bg)" : "var(--text-subtle)", border: "1px solid var(--border)", cursor: "pointer" }}>
            {t === "launches" ? "Launches" : t === "runs" ? "All runs" : "Charts"}
          </button>
        ))}
        <button onClick={() => setLauncherOpen((o) => !o)} className="pill"
          style={{ marginLeft: "auto", background: "var(--text)", color: "var(--bg)", border: "1px solid var(--border)", cursor: "pointer" }}>
          {launcherOpen ? "Close" : "+ New launch"}
        </button>
      </div>

      {launcherOpen && (
        <div style={{ marginBottom: 24 }}>
          <BacktestLaunchForm onSubmit={submitLaunch} pending={pending}
            locked={{ strategy: group.strategy_id, symbol: group.symbol }} />
        </div>
      )}

      {tab === "launches" && (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {group.launches.length === 0 ? (
            <li style={{ color: "var(--text-muted)", fontSize: 13 }}>No launches yet.</li>
          ) : group.launches.map((l) => (
            <li key={l.id}>
              <Link href={`/strategy/${strategyId}/backtest/${groupId}/launch/${l.id}`}
                style={{ display: "grid", gridTemplateColumns: "1fr 80px 100px 120px 110px", gap: 12, alignItems: "center", padding: "10px 12px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 4, color: "var(--text)", textDecoration: "none", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
                <span>{l.label ?? <span style={{ color: "var(--text-muted)" }}>(unlabeled)</span>}</span>
                <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: ".08em", color: "var(--text-subtle)" }}>{l.mode}</span>
                <span style={{ color: "var(--text-subtle)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{l.completed_count}/{l.total_count} {l.status}</span>
                <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>{new Date(l.start).toLocaleDateString()} → {new Date(l.end).toLocaleDateString()}</span>
                <span style={{ color: "var(--text-muted)", fontSize: 11 }}>{new Date(l.created_at).toLocaleString()}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {tab === "runs" && <AllRunsTable rows={allRuns} strategyId={strategyId} groupId={groupId} />}

      {tab === "charts" && (
        <div style={{ color: "var(--text-muted)", fontSize: 13, padding: "16px 0" }}>
          Charts (group-level Scatter, Heatmap when launches share 2 axes) — see follow-up.
        </div>
      )}
    </section>
  );
}
