"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { BacktestForm, type BacktestFormValues } from "@/components/strategy/BacktestForm";

interface BacktestRunSummary {
  id: string;
  symbol: string;
  start: string;
  end: string;
  status: string;
  final_equity: string | null;
  sharpe: number | null;
  created_at: string;
}

export default function BacktestIndexPage() {
  const router = useRouter();
  const [runs, setRuns] = useState<BacktestRunSummary[] | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetch("/api/strategy/backtest")
      .then((r) => r.json())
      .then(setRuns)
      .catch(() => setRuns([]));
  }, []);

  const submit = async (v: BacktestFormValues) => {
    setPending(true);
    const r = await fetch("/api/strategy/backtest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        symbol: v.symbol,
        start: new Date(v.start).toISOString(),
        end: new Date(v.end).toISOString(),
        strategy: v.strategy,
        starting_capital: v.starting_capital,
        params: v.params,
      }),
    });
    const body = await r.json();
    setPending(false);
    if (r.ok && body.id) router.push(`/strategy/order-flow/backtest/${body.id}`);
  };

  return (
    <section style={{ maxWidth: 900, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <nav style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
        <Link href="/strategy" style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>
          ← strategy
        </Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--text-muted)", fontWeight: 500, marginBottom: 10 }}>
          Strategy · Backtest
        </div>
        <h1 style={{ fontSize: 32, fontWeight: 300, letterSpacing: "-0.02em", margin: 0 }}>
          Backtest
        </h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
          Replay a built-in strategy over a date range.
        </p>
      </header>

      <BacktestForm onSubmit={submit} pending={pending} />

      <h2 style={{ fontSize: 14, fontWeight: 500, margin: "28px 0 12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.12em" }}>
        Recent runs
      </h2>
      {runs === null ? (
        <div style={{ color: "var(--text-muted)" }}>Loading…</div>
      ) : runs.length === 0 ? (
        <div style={{ color: "var(--text-muted)" }}>No runs yet.</div>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {runs.map((r) => (
            <li key={r.id}>
              <Link
                href={`/strategy/order-flow/backtest/${r.id}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: "100px 1fr 80px 120px 120px",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 14px",
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: 4,
                  color: "var(--text)",
                  fontSize: 13,
                  textDecoration: "none",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span>{r.symbol}</span>
                <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>
                  {r.start.slice(0, 16).replace("T", " ")} → {r.end.slice(0, 16).replace("T", " ")}
                </span>
                <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: r.status === "done" ? "var(--positive)" : r.status === "error" ? "var(--negative)" : "var(--text-muted)" }}>
                  {r.status}
                </span>
                <span>{r.final_equity ?? "—"}</span>
                <span style={{ color: "var(--text-subtle)", fontSize: 11 }}>
                  Sharpe {r.sharpe?.toFixed(2) ?? "—"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
