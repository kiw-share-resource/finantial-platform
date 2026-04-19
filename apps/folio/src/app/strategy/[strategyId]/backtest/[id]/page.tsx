"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";

import { BacktestStats, type BacktestStatsValues } from "@/components/strategy/BacktestStats";
import { BacktestTradeTable, type BacktestTrade } from "@/components/strategy/BacktestTradeTable";
import { EquityChart, type EquityPoint } from "@/components/strategy/EquityChart";

interface BacktestDetail {
  id: string;
  symbol: string;
  start: string;
  end: string;
  status: string;
  error_message: string | null;
  final_equity: string | null;
  sharpe: number | null;
  max_drawdown_pct: number | null;
  win_rate: number | null;
  profit_factor: number | null;
  trade_count: number | null;
  trades: BacktestTrade[];
  equity: EquityPoint[];
}

export default function BacktestDetailPage(
  props: { params: Promise<{ id: string }> },
) {
  const { id } = use(props.params);
  const [run, setRun] = useState<BacktestDetail | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await fetch(`/api/strategy/backtest/${id}`);
      if (!r.ok || cancelled) return;
      const body: BacktestDetail = await r.json();
      if (!cancelled) setRun(body);
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const stats: BacktestStatsValues | null =
    run && run.status === "done" && run.final_equity !== null
      ? {
          final_equity: run.final_equity,
          sharpe: run.sharpe ?? 0,
          max_drawdown_pct: run.max_drawdown_pct ?? 0,
          win_rate: run.win_rate ?? 0,
          profit_factor: run.profit_factor ?? 0,
          trade_count: run.trade_count ?? 0,
        }
      : null;

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <nav style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
        <Link href="/strategy/order-flow/backtest" style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>
          ← backtest
        </Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--text-muted)", fontWeight: 500, marginBottom: 10 }}>
          Strategy · Backtest · {id.slice(0, 8)}
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: 0 }}>
          {run ? `${run.symbol} · ${run.start.slice(0, 16).replace("T", " ")} → ${run.end.slice(0, 16).replace("T", " ")}` : "Loading…"}
        </h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
          Status: {run?.status ?? "—"} {run?.error_message ? `· ${run.error_message}` : ""}
        </p>
      </header>

      <BacktestStats stats={stats} />

      <h2 style={{ fontSize: 14, fontWeight: 500, margin: "28px 0 12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.12em" }}>
        Equity curve
      </h2>
      <EquityChart points={run?.equity ?? []} />

      <h2 style={{ fontSize: 14, fontWeight: 500, margin: "28px 0 12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.12em" }}>
        Trades
      </h2>
      <BacktestTradeTable trades={run?.trades ?? []} />
    </section>
  );
}
